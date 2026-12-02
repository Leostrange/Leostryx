package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"
)

type ClaudeAdapter struct {
	mu           sync.Mutex
	cachedModels []ModelDTO
	cachedAt     time.Time
}

func NewClaudeAdapter() *ClaudeAdapter {
	return &ClaudeAdapter{}
}

func (a *ClaudeAdapter) ID() string   { return "claude" }
func (a *ClaudeAdapter) Name() string { return "Claude Code" }

func (a *ClaudeAdapter) Capabilities() AgentCapabilities {
	return AgentCapabilities{
		Create:          true,
		Resume:          true,
		LiveAttach:      false, // внешний CLI не открывает сокет для безопасного live attach (п. 8 ТЗ)
		Streaming:       true,
		Interrupt:       true,
		Approvals:       true,
		Queue:           true,
		Steer:           false,
		ModelSelect:     true,
		DynamicModelSet: true,
	}
}

func (a *ClaudeAdapter) Info() AgentInfoDTO {
	binPath, ok := resolveAgentBinary("claude", "claude")
	info := AgentInfoDTO{
		ID:           a.ID(),
		Name:         a.Name(),
		Available:    ok,
		Capabilities: a.Capabilities(),
	}
	if ok {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		if out, err := exec.CommandContext(ctx, binPath, "--version").Output(); err == nil {
			info.Version = strings.TrimSpace(firstLine(string(out)))
		}
	}
	return info
}

func (a *ClaudeAdapter) ListModels(projectPath string) ([]ModelDTO, *RPCError) {
	a.mu.Lock()
	if len(a.cachedModels) > 0 && time.Since(a.cachedAt) < 2*time.Minute {
		cp := make([]ModelDTO, len(a.cachedModels))
		copy(cp, a.cachedModels)
		a.mu.Unlock()
		return cp, nil
	}
	a.mu.Unlock()

	binPath, ok := resolveAgentBinary("claude", "claude")
	if !ok {
		return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Claude Code CLI is not installed on this server.", false)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, binPath,
		"--output-format", "stream-json",
		"--verbose",
		"--input-format", "stream-json",
		"--permission-prompt-tool", "stdio",
	)
	if projectPath != "" {
		cmd.Dir = projectPath
	}
	cmd.Env = append(cleanAgentEnv(), "CLAUDE_CODE_ENTRYPOINT=arc")
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, appErr(JSONRPCAppError, ErrCodeInternal, "Failed to open Claude stdio pipe.", true)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, appErr(JSONRPCAppError, ErrCodeInternal, "Failed to open Claude stdout pipe.", true)
	}
	if err := cmd.Start(); err != nil {
		return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Failed to start Claude Code CLI.", true)
	}
	defer func() {
		_ = stdin.Close()
		if cmd.Process != nil {
			_ = cmd.Process.Kill()
		}
		_ = cmd.Wait()
	}()

	initReq := map[string]any{
		"type":       "control_request",
		"request_id": "req_models_init",
		"request": map[string]any{
			"subtype": "initialize",
			"hooks":   nil,
		},
	}
	raw, _ := json.Marshal(initReq)
	_, _ = stdin.Write(append(raw, '\n'))

	sc := bufio.NewScanner(stdout)
	sc.Buffer(make([]byte, 64*1024), 2*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if !strings.HasPrefix(line, "{") {
			continue
		}
		var env struct {
			Type     string `json:"type"`
			Response struct {
				Subtype   string `json:"subtype"`
				RequestID string `json:"request_id"`
				Error     string `json:"error"`
				Response  struct {
					Models []struct {
						Value       string `json:"value"`
						ID          string `json:"id"`
						DisplayName string `json:"displayName"`
						Name        string `json:"name"`
						Description string `json:"description"`
						IsDefault   bool   `json:"isDefault"`
					} `json:"models"`
				} `json:"response"`
			} `json:"response"`
		}
		if json.Unmarshal([]byte(line), &env) != nil {
			continue
		}
		if env.Type == "control_response" && env.Response.RequestID == "req_models_init" {
			if env.Response.Subtype == "error" {
				if strings.Contains(strings.ToLower(env.Response.Error), "auth") || strings.Contains(strings.ToLower(env.Response.Error), "login") {
					return nil, appErr(JSONRPCAppError, ErrCodeProviderAuthRequired, "Claude Code requires authentication on the server.", false)
				}
				return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Claude Code failed to initialize model list.", true)
			}
			var models []ModelDTO
			for i, m := range env.Response.Response.Models {
				id := firstNonEmptyStr(m.Value, m.ID)
				if !validIdentifier(id, 200) {
					continue
				}
				name := firstNonEmptyStr(m.DisplayName, m.Name, id)
				models = append(models, ModelDTO{
					ID:          id,
					Name:        name,
					Description: m.Description,
					IsDefault:   m.IsDefault || i == 0,
				})
			}
			if len(models) == 0 {
				// Если версия CLI не отдала список в initialize, возвращаем стандартные серверные алиасы Claude Code.
				models = defaultClaudeAliases()
			}
			a.mu.Lock()
			a.cachedModels = models
			a.cachedAt = time.Now()
			a.mu.Unlock()
			return models, nil
		}
	}
	return defaultClaudeAliases(), nil
}

func defaultClaudeAliases() []ModelDTO {
	return []ModelDTO{
		{ID: "sonnet", Name: "Claude Sonnet (Server Default)", IsDefault: true},
		{ID: "opus", Name: "Claude Opus"},
		{ID: "haiku", Name: "Claude Haiku"},
	}
}

var uuidFileRe = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)
var nonAlphaNumRe = regexp.MustCompile(`[^a-zA-Z0-9]`)

// DiscoverSavedSessions ищет сохранённые сессии Claude в ~/.claude/projects/<sanitized_cwd>/*.jsonl
// по точному алгоритму claude-agent-sdk-python (_internal/sessions.py).
func (a *ClaudeAdapter) DiscoverSavedSessions(projectPath string) []SavedNativeSession {
	cfgDir := os.Getenv("CLAUDE_CONFIG_DIR")
	if cfgDir == "" {
		if h, err := os.UserHomeDir(); err == nil && h != "" {
			cfgDir = filepath.Join(h, ".claude")
		}
	}
	if cfgDir == "" || projectPath == "" {
		return nil
	}
	projectsRoot := filepath.Join(cfgDir, "projects")
	sanitized := nonAlphaNumRe.ReplaceAllString(filepath.Clean(projectPath), "-")
	var candidateDirs []string
	if len(sanitized) <= 200 {
		candidateDirs = append(candidateDirs, filepath.Join(projectsRoot, sanitized))
	} else {
		prefix := sanitized[:200] + "-"
		if entries, err := os.ReadDir(projectsRoot); err == nil {
			for _, e := range entries {
				if e.IsDir() && strings.HasPrefix(e.Name(), prefix) {
					candidateDirs = append(candidateDirs, filepath.Join(projectsRoot, e.Name()))
				}
			}
		}
	}

	var out []SavedNativeSession
	for _, dir := range candidateDirs {
		entries, err := os.ReadDir(dir)
		if err != nil {
			continue
		}
		for _, e := range entries {
			if e.IsDir() || !strings.HasSuffix(e.Name(), ".jsonl") {
				continue
			}
			stem := strings.TrimSuffix(e.Name(), ".jsonl")
			if !uuidFileRe.MatchString(stem) {
				continue
			}
			fullPath := filepath.Join(dir, e.Name())
			st, err := e.Info()
			if err != nil || st.Size() == 0 {
				continue
			}
			meta, ok := readClaudeSessionLite(fullPath, stem, st.ModTime())
			if ok {
				out = append(out, meta)
			}
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].UpdatedAt > out[j].UpdatedAt })
	return out
}

func readClaudeSessionLite(path, nativeID string, modTime time.Time) (SavedNativeSession, bool) {
	f, err := os.Open(path)
	if err != nil {
		return SavedNativeSession{}, false
	}
	defer f.Close()

	var title, summary, createdAt string
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64*1024), 1024*1024)
	linesRead := 0
	for sc.Scan() && linesRead < 120 {
		linesRead++
		raw := sc.Bytes()
		if linesRead == 1 && (strings.Contains(string(raw), `"isSidechain":true`) || strings.Contains(string(raw), `"isSidechain": true`)) {
			return SavedNativeSession{}, false
		}
		var row struct {
			Type        string `json:"type"`
			Timestamp   string `json:"timestamp"`
			CustomTitle string `json:"customTitle"`
			AITitle     string `json:"aiTitle"`
			Summary     string `json:"summary"`
			IsMeta      bool   `json:"isMeta"`
			Message     struct {
				Role    string          `json:"role"`
				Content json.RawMessage `json:"content"`
			} `json:"message"`
		}
		if json.Unmarshal(raw, &row) != nil {
			continue
		}
		if createdAt == "" && row.Timestamp != "" {
			createdAt = row.Timestamp
		}
		if row.CustomTitle != "" {
			title = row.CustomTitle
		} else if title == "" && row.AITitle != "" {
			title = row.AITitle
		}
		if row.Summary != "" {
			summary = row.Summary
		}
		if row.Type == "user" && !row.IsMeta && title == "" {
			var strContent string
			if json.Unmarshal(row.Message.Content, &strContent) == nil && strings.TrimSpace(strContent) != "" {
				title = truncateUTF8(firstLine(strings.TrimSpace(strContent)), 70)
			}
		}
	}
	if title == "" && summary == "" {
		return SavedNativeSession{}, false
	}
	if title == "" {
		title = truncateUTF8(summary, 70)
	}
	if createdAt == "" {
		createdAt = modTime.UTC().Format(time.RFC3339Nano)
	}
	return SavedNativeSession{
		NativeID:    nativeID,
		AgentID:     "claude",
		Title:       title,
		LastSummary: summary,
		CreatedAt:   createdAt,
		UpdatedAt:   modTime.UTC().Format(time.RFC3339Nano),
	}, true
}

// claudeProcess управляет постоянным двусторонним процессом Claude Code CLI по stdio.
type claudeProcess struct {
	mu           sync.Mutex
	cmd          *exec.Cmd
	stdin        io.WriteCloser
	cb           SessionCallbacks
	nativeID     string
	currentModel string
	activeTurnID string
	msgID        string
	streamedText strings.Builder
	openTools    map[string]string
	origInputs   map[string]map[string]any // request_id -> original tool input (обязателен для updatedInput!)
	closed       bool
}

func (a *ClaudeAdapter) Spawn(projectPath, nativeID, modelID string, cb SessionCallbacks) (AgentProcess, error) {
	binPath, ok := resolveAgentBinary("claude", "claude")
	if !ok {
		return nil, fmt.Errorf("claude binary not found on server")
	}

	args := []string{
		"--output-format", "stream-json",
		"--verbose",
		"--input-format", "stream-json",
		"--permission-prompt-tool", "stdio",
		"--include-partial-messages",
	}
	if nativeID != "" {
		args = append(args, "--resume="+nativeID)
	}
	if modelID != "" {
		args = append(args, "--model", modelID)
	}
	if mode := strings.TrimSpace(os.Getenv("ARC_CLAUDE_PERMISSION_MODE")); mode != "" {
		args = append(args, "--permission-mode", mode)
	}

	cmd := exec.Command(binPath, args...)
	cmd.Dir = projectPath
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Env = append(cleanAgentEnv(),
		"CLAUDE_CODE_ENTRYPOINT=arc",
		"CLAUDE_CODE_SDK_READS_SESSION_STATE=1",
	)

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	var stderrBuf strings.Builder
	cmd.Stderr = &stderrBuf

	if err := cmd.Start(); err != nil {
		return nil, err
	}

	cp := &claudeProcess{
		cmd:          cmd,
		stdin:        stdin,
		cb:           cb,
		nativeID:     nativeID,
		currentModel: modelID,
		openTools:    map[string]string{},
		origInputs:   map[string]map[string]any{},
	}

	// Отправляем initialize control_request сразу после запуска (п. 2.2A SDK).
	_ = cp.writeJSON(map[string]any{
		"type":       "control_request",
		"request_id": newID("init"),
		"request": map[string]any{
			"subtype": "initialize",
			"hooks":   nil,
		},
	})

	go cp.readLoop(stdout, &stderrBuf)
	return cp, nil
}

func (cp *claudeProcess) writeJSON(v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	cp.mu.Lock()
	defer cp.mu.Unlock()
	if cp.closed {
		return fmt.Errorf("claude process is closed")
	}
	_, err = cp.stdin.Write(append(raw, '\n'))
	return err
}

func (cp *claudeProcess) StartTurn(turnID, text, modelID string) error {
	if modelID != "" {
		cp.mu.Lock()
		changed := modelID != cp.currentModel
		if changed {
			cp.currentModel = modelID
		}
		cp.mu.Unlock()
		if changed {
			_ = cp.writeJSON(map[string]any{
				"type":       "control_request",
				"request_id": newID("model"),
				"request": map[string]any{
					"subtype": "set_model",
					"model":   modelID,
				},
			})
		}
	}

	cp.mu.Lock()
	cp.activeTurnID = turnID
	cp.msgID = turnID + ":assistant"
	cp.streamedText.Reset()
	sessID := cp.nativeID
	if sessID == "" {
		sessID = "default"
	}
	cp.mu.Unlock()

	// Промпт передаётся СТРОГО по stdin (не в argv!), с client_composed: true (п. 2.2B SDK).
	return cp.writeJSON(map[string]any{
		"type": "user",
		"message": map[string]any{
			"role":    "user",
			"content": text,
		},
		"parent_tool_use_id": nil,
		"session_id":         sessID,
		"uuid":               turnID,
		"client_composed":    true,
	})
}

func (cp *claudeProcess) SteerTurn(turnID, text string) error {
	return fmt.Errorf("CAPABILITY_UNSUPPORTED")
}

func (cp *claudeProcess) InterruptTurn(turnID string) error {
	return cp.writeJSON(map[string]any{
		"type":       "control_request",
		"request_id": newID("intr"),
		"request": map[string]any{
			"subtype": "interrupt",
		},
	})
}

func (cp *claudeProcess) RespondApproval(ap *ApprovalItem, decision string) error {
	cp.mu.Lock()
	origInput := cp.origInputs[ap.NativeReqID]
	delete(cp.origInputs, ap.NativeReqID)
	cp.mu.Unlock()
	if origInput == nil {
		origInput = map[string]any{}
	}

	var respPayload map[string]any
	if decision == "allow" {
		respPayload = map[string]any{
			"behavior":     "allow",
			"updatedInput": origInput,
		}
	} else {
		respPayload = map[string]any{
			"behavior":  "deny",
			"message":   "Action denied by user in Leostryx Remote Control.",
			"interrupt": false,
		}
	}
	return cp.writeJSON(map[string]any{
		"type": "control_response",
		"response": map[string]any{
			"subtype":    "success",
			"request_id": ap.NativeReqID,
			"response":   respPayload,
		},
	})
}

func (cp *claudeProcess) Close() error {
	cp.mu.Lock()
	if cp.closed {
		cp.mu.Unlock()
		return nil
	}
	cp.closed = true
	_ = cp.stdin.Close()
	proc := cp.cmd.Process
	cp.mu.Unlock()
	if proc != nil {
		_ = syscall.Kill(-proc.Pid, syscall.SIGTERM)
	}
	return nil
}

func (cp *claudeProcess) readLoop(stdout io.Reader, stderrBuf *strings.Builder) {
	sc := bufio.NewScanner(stdout)
	sc.Buffer(make([]byte, 64*1024), 16*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if !strings.HasPrefix(line, "{") {
			continue
		}
		cp.handleLine([]byte(line))
	}
	werr := cp.cmd.Wait()
	cp.mu.Lock()
	cp.closed = true
	turnID := cp.activeTurnID
	cp.activeTurnID = ""
	cp.mu.Unlock()

	if turnID != "" {
		errMsg := strings.TrimSpace(stderrBuf.String())
		if errMsg == "" && werr != nil {
			errMsg = werr.Error()
		}
		cp.cb.OnTurnDone(turnID, TurnFailed, redactSecrets(truncateUTF8(errMsg, 1000)))
	}
	cp.cb.OnProcExit(werr)
}

func (cp *claudeProcess) handleLine(raw []byte) {
	var base struct {
		Type              string          `json:"type"`
		Subtype           string          `json:"subtype"`
		SessionID         string          `json:"session_id"`
		RequestID         string          `json:"request_id"`
		ParentToolUseID   *string         `json:"parent_tool_use_id"`
		IsError           bool            `json:"is_error"`
		TerminalReason    string          `json:"terminal_reason"`
		Result            string          `json:"result"`
		TotalCostUSD      float64         `json:"total_cost_usd"`
		Request           json.RawMessage `json:"request"`
		Event             json.RawMessage `json:"event"`
		Message           json.RawMessage `json:"message"`
		Usage             json.RawMessage `json:"usage"`
	}
	if json.Unmarshal(raw, &base) != nil {
		return
	}

	if base.SessionID != "" && base.SessionID != "default" {
		cp.mu.Lock()
		changed := cp.nativeID != base.SessionID
		cp.nativeID = base.SessionID
		cp.mu.Unlock()
		if changed && cp.cb.OnNativeID != nil {
			cp.cb.OnNativeID(base.SessionID)
		}
	}

	cp.mu.Lock()
	turnID := cp.activeTurnID
	msgID := cp.msgID
	cp.mu.Unlock()

	switch base.Type {
	case "stream_event":
		if turnID == "" || base.ParentToolUseID != nil {
			return
		}
		var se struct {
			Type  string `json:"type"`
			Delta struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"delta"`
		}
		if json.Unmarshal(base.Event, &se) == nil && se.Type == "content_block_delta" && se.Delta.Type == "text_delta" && se.Delta.Text != "" {
			cp.mu.Lock()
			wasEmpty := cp.streamedText.Len() == 0
			cp.streamedText.WriteString(se.Delta.Text)
			cp.mu.Unlock()
			if wasEmpty {
				cp.cb.Emit(EvMessageStarted, map[string]any{
					"turnId":    turnID,
					"messageId": msgID,
					"role":      "assistant",
				})
			}
			cp.cb.Emit(EvMessageDelta, map[string]any{
				"turnId":    turnID,
				"messageId": msgID,
				"role":      "assistant",
				"text":      se.Delta.Text,
			})
		}

	case "assistant":
		if turnID == "" {
			return
		}
		var msg struct {
			Content []struct {
				Type  string         `json:"type"`
				Text  string         `json:"text"`
				ID    string         `json:"id"`
				Name  string         `json:"name"`
				Input map[string]any `json:"input"`
			} `json:"content"`
		}
		if json.Unmarshal(base.Message, &msg) != nil {
			return
		}
		for _, b := range msg.Content {
			switch b.Type {
			case "text":
				if base.ParentToolUseID == nil && b.Text != "" {
					cp.mu.Lock()
					if cp.streamedText.Len() == 0 {
						cp.streamedText.WriteString(b.Text)
						cp.mu.Unlock()
						cp.cb.Emit(EvMessageStarted, map[string]any{
							"turnId":    turnID,
							"messageId": msgID,
							"role":      "assistant",
						})
						cp.cb.Emit(EvMessageDelta, map[string]any{
							"turnId":    turnID,
							"messageId": msgID,
							"role":      "assistant",
							"text":      b.Text,
						})
					} else {
						cp.mu.Unlock()
					}
				}
			case "tool_use":
				stepID := firstNonEmptyStr(b.ID, newID("step"))
				title := summarizeClaudeTool(b.Name, b.Input)
				cp.mu.Lock()
				cp.openTools[stepID] = title
				cp.mu.Unlock()
				cp.cb.Emit(EvToolStarted, map[string]any{
					"turnId":   turnID,
					"stepId":   stepID,
					"toolName": b.Name,
					"title":    title,
					"status":   "running",
				})
			}
		}

	case "user":
		if turnID == "" {
			return
		}
		var msg struct {
			Content []struct {
				Type      string `json:"type"`
				ToolUseID string `json:"tool_use_id"`
				IsError   bool   `json:"is_error"`
			} `json:"content"`
		}
		if json.Unmarshal(base.Message, &msg) != nil {
			return
		}
		for _, b := range msg.Content {
			if b.Type != "tool_result" || b.ToolUseID == "" {
				continue
			}
			cp.mu.Lock()
			title := cp.openTools[b.ToolUseID]
			delete(cp.openTools, b.ToolUseID)
			cp.mu.Unlock()
			st := "completed"
			if b.IsError {
				st = "failed"
			}
			cp.cb.Emit(EvToolCompleted, map[string]any{
				"turnId": turnID,
				"stepId": b.ToolUseID,
				"title":  title,
				"status": st,
			})
		}

	case "control_request":
		var req struct {
			Subtype     string         `json:"subtype"`
			ToolName    string         `json:"tool_name"`
			Input       map[string]any `json:"input"`
			Title       string         `json:"title"`
			DisplayName string         `json:"display_name"`
			Description string         `json:"description"`
			DecisionWhy string         `json:"decision_reason"`
		}
		if json.Unmarshal(base.Request, &req) != nil || req.Subtype != "can_use_tool" {
			return
		}
		cp.mu.Lock()
		if req.Input == nil {
			req.Input = map[string]any{}
		}
		cp.origInputs[base.RequestID] = req.Input
		cp.mu.Unlock()

		cmdStr, _ := req.Input["command"].(string)
		filePathStr, _ := req.Input["file_path"].(string)
		title := firstNonEmptyStr(req.Title, req.DisplayName, summarizeClaudeTool(req.ToolName, req.Input))
		kind := "tool"
		if strings.EqualFold(req.ToolName, "Bash") || cmdStr != "" {
			kind = "command"
		} else if filePathStr != "" {
			kind = "file_change"
		}
		now := time.Now().UTC()
		ap := &ApprovalItem{
			ApprovalID:  newID("appr"),
			TurnID:      turnID,
			AgentID:     "claude",
			Kind:        kind,
			Title:       title,
			ToolName:    req.ToolName,
			Command:     truncateUTF8(cmdStr, 500),
			Path:        filePathStr,
			Reason:      firstNonEmptyStr(req.Description, req.DecisionWhy),
			Decisions:   []string{"allow", "deny"},
			Status:      "pending",
			CreatedAt:   now.Format(time.RFC3339Nano),
			ExpiresAt:   now.Add(10 * time.Minute).Format(time.RFC3339Nano),
			NativeReqID: base.RequestID,
		}
		if cp.cb.OnApproval != nil {
			cp.cb.OnApproval(ap)
		}

	case "control_cancel_request":
		if base.RequestID != "" && cp.cb.CancelAppr != nil {
			cp.mu.Lock()
			delete(cp.origInputs, base.RequestID)
			cp.mu.Unlock()
			cp.cb.CancelAppr(base.RequestID)
		}

	case "result":
		if turnID == "" {
			return
		}
		cp.mu.Lock()
		fullText := cp.streamedText.String()
		cp.streamedText.Reset()
		cp.activeTurnID = ""
		open := cp.openTools
		cp.openTools = map[string]string{}
		cp.mu.Unlock()

		for id, title := range open {
			cp.cb.Emit(EvToolCompleted, map[string]any{
				"turnId": turnID,
				"stepId": id,
				"title":  title,
				"status": "completed",
			})
		}
		if fullText == "" && !base.IsError && base.Result != "" {
			fullText = base.Result
		}
		if fullText != "" {
			cp.cb.Emit(EvMessageCompleted, map[string]any{
				"turnId":    turnID,
				"messageId": msgID,
				"role":      "assistant",
				"text":      fullText,
			})
		}
		if len(base.Usage) > 0 {
			var usageMap map[string]any
			if json.Unmarshal(base.Usage, &usageMap) == nil {
				if base.TotalCostUSD > 0 {
					usageMap["totalCostUsd"] = base.TotalCostUSD
				}
				cp.cb.Emit(EvUsageUpdated, map[string]any{
					"turnId": turnID,
					"usage":  usageMap,
				})
			}
		}
		finalStatus := TurnCompleted
		errText := ""
		if strings.HasPrefix(base.TerminalReason, "aborted") {
			finalStatus = TurnInterrupted
		} else if base.IsError || strings.HasPrefix(base.Subtype, "error") {
			finalStatus = TurnFailed
			errText = redactSecrets(firstNonEmptyStr(base.Result, base.Subtype))
		}
		cp.cb.OnTurnDone(turnID, finalStatus, errText)
	}
}

func summarizeClaudeTool(name string, input map[string]any) string {
	for _, k := range []string{"description", "command", "file_path", "pattern", "url", "query"} {
		if v, ok := input[k].(string); ok && strings.TrimSpace(v) != "" {
			return name + " · " + truncateUTF8(strings.TrimSpace(v), 100)
		}
	}
	return firstNonEmptyStr(name, "Tool")
}

func firstNonEmptyStr(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}
