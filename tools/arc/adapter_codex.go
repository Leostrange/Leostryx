package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

type CodexAdapter struct {
	mu           sync.Mutex
	cachedModels []ModelDTO
	cachedAt     time.Time
}

func NewCodexAdapter() *CodexAdapter {
	return &CodexAdapter{}
}

func (a *CodexAdapter) ID() string   { return "codex" }
func (a *CodexAdapter) Name() string { return "Codex" }

func (a *CodexAdapter) Capabilities() AgentCapabilities {
	return AgentCapabilities{
		Create:          true,
		Resume:          true,
		LiveAttach:      false,
		Streaming:       true,
		Interrupt:       true,
		Approvals:       true,
		Queue:           true,
		Steer:           true, // Codex App Server поддерживает turn/steer нативно!
		ModelSelect:     true,
		DynamicModelSet: true,
	}
}

func (a *CodexAdapter) Info() AgentInfoDTO {
	binPath, ok := resolveAgentBinary("codex", "codex")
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

func (a *CodexAdapter) ListModels(projectPath string) ([]ModelDTO, *RPCError) {
	a.mu.Lock()
	if len(a.cachedModels) > 0 && time.Since(a.cachedAt) < 2*time.Minute {
		cp := make([]ModelDTO, len(a.cachedModels))
		copy(cp, a.cachedModels)
		a.mu.Unlock()
		return cp, nil
	}
	a.mu.Unlock()

	client, err := startEphemeralCodexServer(projectPath)
	if err != nil {
		return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Codex App Server is not available on this server.", false)
	}
	defer client.Close()

	var models []ModelDTO
	var cursor any
	for page := 0; page < 5; page++ {
		params := map[string]any{
			"includeHidden": false,
			"limit":         100,
		}
		if cursor != nil {
			params["cursor"] = cursor
		}
		resRaw, callErr := client.call("model/list", params, 10*time.Second)
		if callErr != nil {
			if strings.Contains(strings.ToLower(callErr.Error()), "auth") || strings.Contains(strings.ToLower(callErr.Error()), "login") {
				return nil, appErr(JSONRPCAppError, ErrCodeProviderAuthRequired, "Codex requires authentication on the server.", false)
			}
			return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Codex failed to list models.", true)
		}
		var pageRes struct {
			Data []struct {
				ID          string `json:"id"`
				Model       string `json:"model"`
				DisplayName string `json:"displayName"`
				Description string `json:"description"`
				Hidden      bool   `json:"hidden"`
				IsDefault   bool   `json:"isDefault"`
				Efforts     []struct {
					Effort string `json:"reasoningEffort"`
				} `json:"supportedReasoningEfforts"`
			} `json:"data"`
			NextCursor *string `json:"nextCursor"`
		}
		if json.Unmarshal(resRaw, &pageRes) != nil {
			break
		}
		for _, m := range pageRes.Data {
			if m.Hidden {
				continue
			}
			id := firstNonEmptyStr(m.Model, m.ID)
			if !validIdentifier(id, 200) {
				continue
			}
			var efforts []string
			for _, ef := range m.Efforts {
				if ef.Effort != "" {
					efforts = append(efforts, ef.Effort)
				}
			}
			models = append(models, ModelDTO{
				ID:          id,
				Name:        firstNonEmptyStr(m.DisplayName, id),
				Description: m.Description,
				IsDefault:   m.IsDefault,
				Efforts:     efforts,
			})
		}
		if pageRes.NextCursor == nil || *pageRes.NextCursor == "" {
			break
		}
		cursor = *pageRes.NextCursor
	}
	if len(models) > 0 {
		a.mu.Lock()
		a.cachedModels = models
		a.cachedAt = time.Now()
		a.mu.Unlock()
	}
	return models, nil
}

func (a *CodexAdapter) DiscoverSavedSessions(projectPath string) []SavedNativeSession {
	client, err := startEphemeralCodexServer(projectPath)
	if err != nil {
		return nil
	}
	defer client.Close()

	resRaw, err := client.call("thread/list", map[string]any{
		"limit":         30,
		"sortKey":       "updated_at",
		"sortDirection": "desc",
		"sourceKinds":   []string{"cli", "vscode", "appServer", "exec"},
		"archived":      false,
		"cwd":           projectPath,
	}, 8*time.Second)
	if err != nil {
		return nil
	}
	var listRes struct {
		Data []struct {
			ID        string `json:"id"`
			Name      string `json:"name"`
			Preview   string `json:"preview"`
			CreatedAt int64  `json:"createdAt"`
			UpdatedAt int64  `json:"updatedAt"`
		} `json:"data"`
	}
	if json.Unmarshal(resRaw, &listRes) != nil {
		return nil
	}
	var out []SavedNativeSession
	for _, th := range listRes.Data {
		if th.ID == "" {
			continue
		}
		title := firstNonEmptyStr(th.Name, truncateUTF8(firstLine(th.Preview), 70), "Codex Thread")
		cTime := time.Unix(th.CreatedAt, 0).UTC().Format(time.RFC3339Nano)
		uTime := time.Unix(th.UpdatedAt, 0).UTC().Format(time.RFC3339Nano)
		out = append(out, SavedNativeSession{
			NativeID:    th.ID,
			AgentID:     "codex",
			Title:       title,
			LastSummary: truncateUTF8(firstLine(th.Preview), 120),
			CreatedAt:   cTime,
			UpdatedAt:   uTime,
		})
	}
	return out
}

type codexProcess struct {
	mu             sync.Mutex
	cmd            *exec.Cmd
	stdin          io.WriteCloser
	cb             SessionCallbacks
	projectPath    string
	threadID       string
	modelID        string
	activeTurnID   string // внутренний turnID ARC
	codexTurnID    string // нативный turn.id в Codex App Server
	seqID          atomic.Int64
	pendingCalls   map[string]chan codexCallResult
	rawApprovalIDs map[string]json.RawMessage // approvalId -> raw JSON RequestId из Codex
	startedMsgs    map[string]bool
	msgTexts       map[string]*strings.Builder
	closed         bool
}

type codexCallResult struct {
	result json.RawMessage
	err    error
}

func startEphemeralCodexServer(projectPath string) (*codexProcess, error) {
	return spawnCodexServer(projectPath, SessionCallbacks{})
}

func spawnCodexServer(projectPath string, cb SessionCallbacks) (*codexProcess, error) {
	binPath, ok := resolveAgentBinary("codex", "codex")
	if !ok {
		return nil, fmt.Errorf("codex binary not found on server")
	}
	cmd := exec.Command(binPath, "app-server")
	if projectPath != "" {
		cmd.Dir = projectPath
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Env = cleanAgentEnv()

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, err
	}

	cp := &codexProcess{
		cmd:            cmd,
		stdin:          stdin,
		cb:             cb,
		projectPath:    projectPath,
		pendingCalls:   map[string]chan codexCallResult{},
		rawApprovalIDs: map[string]json.RawMessage{},
		startedMsgs:    map[string]bool{},
		msgTexts:       map[string]*strings.Builder{},
	}
	go cp.readLoop(stdout)

	// Handshake Codex App Server: initialize -> initialized (п. 1.1 исследования).
	_, err = cp.call("initialize", map[string]any{
		"clientInfo": map[string]any{
			"name":    "leostryx-arc",
			"title":   "Leostryx Remote Control",
			"version": ServerVersion,
		},
		"capabilities": map[string]any{
			"experimentalApi": true,
		},
	}, 10*time.Second)
	if err != nil {
		_ = cp.Close()
		return nil, fmt.Errorf("codex app-server initialize failed: %w", err)
	}
	_ = cp.writeRaw(map[string]any{"method": "initialized"})
	return cp, nil
}

func (a *CodexAdapter) Spawn(projectPath, nativeID, modelID string, cb SessionCallbacks) (AgentProcess, error) {
	cp, err := spawnCodexServer(projectPath, cb)
	if err != nil {
		return nil, err
	}
	cp.modelID = modelID

	var resRaw json.RawMessage
	if nativeID != "" {
		params := map[string]any{
			"threadId":          nativeID,
			"cwd":               projectPath,
			"approvalPolicy":    "on-request",
			"approvalsReviewer": "user",
			"sandbox":           "workspace-write",
			"excludeTurns":      true,
		}
		if modelID != "" {
			params["model"] = modelID
		}
		resRaw, err = cp.call("thread/resume", params, 15*time.Second)
	} else {
		params := map[string]any{
			"cwd":               projectPath,
			"approvalPolicy":    "on-request",
			"approvalsReviewer": "user",
			"sandbox":           "workspace-write",
			"ephemeral":         false,
		}
		if modelID != "" {
			params["model"] = modelID
		}
		resRaw, err = cp.call("thread/start", params, 15*time.Second)
	}
	if err != nil {
		_ = cp.Close()
		return nil, err
	}
	var thRes struct {
		Thread struct {
			ID string `json:"id"`
		} `json:"thread"`
	}
	if json.Unmarshal(resRaw, &thRes) != nil || thRes.Thread.ID == "" {
		_ = cp.Close()
		return nil, fmt.Errorf("codex did not return thread.id")
	}
	cp.threadID = thRes.Thread.ID
	if cb.OnNativeID != nil {
		cb.OnNativeID(cp.threadID)
	}
	return cp, nil
}

func (cp *codexProcess) writeRaw(v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	cp.mu.Lock()
	defer cp.mu.Unlock()
	if cp.closed {
		return fmt.Errorf("codex app-server closed")
	}
	_, err = cp.stdin.Write(append(raw, '\n'))
	return err
}

func (cp *codexProcess) call(method string, params any, timeout time.Duration) (json.RawMessage, error) {
	idNum := cp.seqID.Add(1)
	idKey := strconv.FormatInt(idNum, 10)
	ch := make(chan codexCallResult, 1)

	cp.mu.Lock()
	if cp.closed {
		cp.mu.Unlock()
		return nil, fmt.Errorf("codex app-server closed")
	}
	cp.pendingCalls[idKey] = ch
	cp.mu.Unlock()

	if err := cp.writeRaw(map[string]any{
		"id":     idNum,
		"method": method,
		"params": params,
	}); err != nil {
		cp.mu.Lock()
		delete(cp.pendingCalls, idKey)
		cp.mu.Unlock()
		return nil, err
	}

	select {
	case res := <-ch:
		return res.result, res.err
	case <-time.After(timeout):
		cp.mu.Lock()
		delete(cp.pendingCalls, idKey)
		cp.mu.Unlock()
		return nil, fmt.Errorf("codex %s timed out", method)
	}
}

func (cp *codexProcess) StartTurn(turnID, text, modelID string) error {
	cp.mu.Lock()
	cp.activeTurnID = turnID
	cp.codexTurnID = ""
	if modelID != "" {
		cp.modelID = modelID
	}
	curModel := cp.modelID
	threadID := cp.threadID
	cp.mu.Unlock()

	params := map[string]any{
		"threadId":            threadID,
		"clientUserMessageId": turnID,
		"input": []map[string]any{
			{"type": "text", "text": text},
		},
	}
	if curModel != "" {
		params["model"] = curModel
	}
	resRaw, err := cp.call("turn/start", params, 15*time.Second)
	if err != nil {
		cp.mu.Lock()
		cp.activeTurnID = ""
		cp.mu.Unlock()
		return err
	}
	var tRes struct {
		Turn struct {
			ID string `json:"id"`
		} `json:"turn"`
	}
	if json.Unmarshal(resRaw, &tRes) == nil && tRes.Turn.ID != "" {
		cp.mu.Lock()
		cp.codexTurnID = tRes.Turn.ID
		cp.mu.Unlock()
	}
	return nil
}

func (cp *codexProcess) SteerTurn(turnID, text string) error {
	cp.mu.Lock()
	if cp.activeTurnID != turnID || cp.codexTurnID == "" {
		cp.mu.Unlock()
		return fmt.Errorf("no matching active codex turn to steer")
	}
	expected := cp.codexTurnID
	threadID := cp.threadID
	cp.mu.Unlock()

	_, err := cp.call("turn/steer", map[string]any{
		"threadId":            threadID,
		"expectedTurnId":      expected,
		"clientUserMessageId": newID("steer"),
		"input": []map[string]any{
			{"type": "text", "text": text},
		},
	}, 10*time.Second)
	return err
}

func (cp *codexProcess) InterruptTurn(turnID string) error {
	cp.mu.Lock()
	cTurn := cp.codexTurnID
	threadID := cp.threadID
	cp.mu.Unlock()
	if cTurn == "" {
		return nil
	}
	_, err := cp.call("turn/interrupt", map[string]any{
		"threadId": threadID,
		"turnId":   cTurn,
	}, 10*time.Second)
	return err
}

func (cp *codexProcess) RespondApproval(ap *ApprovalItem, decision string) error {
	cp.mu.Lock()
	rawID, ok := cp.rawApprovalIDs[ap.ApprovalID]
	delete(cp.rawApprovalIDs, ap.ApprovalID)
	cp.mu.Unlock()
	if !ok {
		return fmt.Errorf("approval request expired or already answered")
	}
	codexDecision := "decline"
	if decision == "allow" {
		codexDecision = "accept"
	}
	return cp.writeRaw(map[string]any{
		"id": rawID,
		"result": map[string]any{
			"decision": codexDecision,
		},
	})
}

func (cp *codexProcess) Close() error {
	cp.mu.Lock()
	if cp.closed {
		cp.mu.Unlock()
		return nil
	}
	cp.closed = true
	_ = cp.stdin.Close()
	for k, ch := range cp.pendingCalls {
		delete(cp.pendingCalls, k)
		ch <- codexCallResult{err: fmt.Errorf("codex closed")}
	}
	proc := cp.cmd.Process
	cp.mu.Unlock()
	if proc != nil {
		_ = syscall.Kill(-proc.Pid, syscall.SIGTERM)
	}
	return nil
}

func normalizeRawIDKey(raw json.RawMessage) string {
	s := strings.TrimSpace(string(raw))
	if strings.HasPrefix(s, `"`) && strings.HasSuffix(s, `"`) && len(s) >= 2 {
		var unq string
		if json.Unmarshal(raw, &unq) == nil {
			return unq
		}
	}
	return s
}

func (cp *codexProcess) readLoop(stdout io.Reader) {
	sc := bufio.NewScanner(stdout)
	sc.Buffer(make([]byte, 64*1024), 16*1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if !strings.HasPrefix(line, "{") {
			continue
		}
		cp.handleFrame([]byte(line))
	}
	werr := cp.cmd.Wait()
	cp.mu.Lock()
	cp.closed = true
	turnID := cp.activeTurnID
	cp.activeTurnID = ""
	for k, ch := range cp.pendingCalls {
		delete(cp.pendingCalls, k)
		ch <- codexCallResult{err: fmt.Errorf("codex exited")}
	}
	cp.mu.Unlock()

	if turnID != "" && cp.cb.OnTurnDone != nil {
		errMsg := "Codex App Server terminated unexpectedly"
		if werr != nil {
			errMsg = werr.Error()
		}
		cp.cb.OnTurnDone(turnID, TurnFailed, redactSecrets(errMsg))
	}
	if cp.cb.OnProcExit != nil {
		cp.cb.OnProcExit(werr)
	}
}

func (cp *codexProcess) handleFrame(raw []byte) {
	// ВАЖНО: Codex App Server НЕ включает "jsonrpc":"2.0" в ответы/уведомления (codex-rs/app-server-protocol/src/rpc.rs:1).
	var env struct {
		ID     json.RawMessage `json:"id"`
		Method string          `json:"method"`
		Params json.RawMessage `json:"params"`
		Result json.RawMessage `json:"result"`
		Error  *struct {
			Code    int    `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(raw, &env) != nil {
		return
	}

	hasID := len(env.ID) > 0 && string(env.ID) != "null"
	// 1. Server-initiated Request (например, item/commandExecution/requestApproval): есть и id, и method.
	if hasID && env.Method != "" {
		cp.handleServerRequest(env.ID, env.Method, env.Params)
		return
	}
	// 2. Response на наш запрос: есть id и нет method.
	if hasID && env.Method == "" {
		idKey := normalizeRawIDKey(env.ID)
		cp.mu.Lock()
		ch, ok := cp.pendingCalls[idKey]
		if ok {
			delete(cp.pendingCalls, idKey)
		}
		cp.mu.Unlock()
		if ok {
			if env.Error != nil {
				ch <- codexCallResult{err: fmt.Errorf("%s (%d)", env.Error.Message, env.Error.Code)}
			} else {
				ch <- codexCallResult{result: env.Result}
			}
		}
		return
	}
	// 3. Server Notification: есть method, нет id.
	if env.Method != "" {
		cp.handleNotification(env.Method, env.Params)
	}
}

func (cp *codexProcess) handleServerRequest(rawID json.RawMessage, method string, params json.RawMessage) {
	cp.mu.Lock()
	turnID := cp.activeTurnID
	cp.mu.Unlock()

	switch method {
	case "item/commandExecution/requestApproval", "item/fileChange/requestApproval":
		var p struct {
			Command string `json:"command"`
			Cwd     string `json:"cwd"`
			Reason  string `json:"reason"`
			ItemID  string `json:"itemId"`
		}
		_ = json.Unmarshal(params, &p)
		apID := newID("appr")
		cp.mu.Lock()
		cp.rawApprovalIDs[apID] = append(json.RawMessage(nil), rawID...)
		cp.mu.Unlock()

		kind := "command"
		toolName := "Command"
		title := "Run command"
		if method == "item/fileChange/requestApproval" {
			kind = "file_change"
			toolName = "FileChange"
			title = "Apply file changes"
		} else if p.Command != "" {
			title = "Command · " + truncateUTF8(p.Command, 100)
		}
		now := time.Now().UTC()
		ap := &ApprovalItem{
			ApprovalID:  apID,
			TurnID:      turnID,
			AgentID:     "codex",
			Kind:        kind,
			Title:       title,
			ToolName:    toolName,
			Command:     truncateUTF8(p.Command, 500),
			Path:        p.Cwd,
			Reason:      p.Reason,
			Decisions:   []string{"allow", "deny"},
			Status:      "pending",
			CreatedAt:   now.Format(time.RFC3339Nano),
			ExpiresAt:   now.Add(10 * time.Minute).Format(time.RFC3339Nano),
			NativeReqID: normalizeRawIDKey(rawID),
		}
		if cp.cb.OnApproval != nil {
			cp.cb.OnApproval(ap)
		}

	case "item/permissions/requestApproval":
		// По умолчанию не расширяем песочницу автоматически без поддержки UI.
		_ = cp.writeRaw(map[string]any{
			"id":     rawID,
			"result": map[string]any{"permissions": map[string]any{}, "scope": "turn"},
		})

	default:
		_ = cp.writeRaw(map[string]any{
			"id":    rawID,
			"error": map[string]any{"code": -32601, "message": "unsupported client request"},
		})
	}
}

func (cp *codexProcess) handleNotification(method string, params json.RawMessage) {
	if cp.cb.Emit == nil {
		return
	}
	cp.mu.Lock()
	turnID := cp.activeTurnID
	cp.mu.Unlock()
	if turnID == "" {
		return
	}

	switch method {
	case "turn/started":
		var p struct {
			Turn struct {
				ID string `json:"id"`
			} `json:"turn"`
		}
		if json.Unmarshal(params, &p) == nil && p.Turn.ID != "" {
			cp.mu.Lock()
			cp.codexTurnID = p.Turn.ID
			cp.mu.Unlock()
		}

	case "item/agentMessage/delta":
		var p struct {
			ItemID string `json:"itemId"`
			Delta  string `json:"delta"`
		}
		if json.Unmarshal(params, &p) == nil && p.Delta != "" {
			msgID := turnID + ":" + firstNonEmptyStr(p.ItemID, "msg")
			cp.mu.Lock()
			first := !cp.startedMsgs[msgID]
			cp.startedMsgs[msgID] = true
			buf := cp.msgTexts[msgID]
			if buf == nil {
				buf = &strings.Builder{}
				cp.msgTexts[msgID] = buf
			}
			buf.WriteString(p.Delta)
			cp.mu.Unlock()
			if first {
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
				"text":      p.Delta,
			})
		}

	case "item/started", "item/completed":
		var p struct {
			Item struct {
				ID      string `json:"id"`
				Type    string `json:"type"`
				Text    string `json:"text"`
				Command string `json:"command"`
				Tool    string `json:"tool"`
				Query   string `json:"query"`
				Status  string `json:"status"`
				Output  string `json:"aggregatedOutput"`
				Changes []struct {
					Path string `json:"path"`
				} `json:"changes"`
			} `json:"item"`
		}
		if json.Unmarshal(params, &p) != nil {
			return
		}
		it := p.Item
		switch it.Type {
		case "agentMessage":
			if method == "item/completed" && it.Text != "" {
				msgID := turnID + ":" + firstNonEmptyStr(it.ID, "msg")
				cp.mu.Lock()
				delete(cp.startedMsgs, msgID)
				delete(cp.msgTexts, msgID)
				cp.mu.Unlock()
				cp.cb.Emit(EvMessageCompleted, map[string]any{
					"turnId":    turnID,
					"messageId": msgID,
					"role":      "assistant",
					"text":      it.Text,
				})
			}
		case "commandExecution", "fileChange", "mcpToolCall", "webSearch", "collabAgentToolCall":
			stepID := firstNonEmptyStr(it.ID, newID("step"))
			title := summarizeCodexItem(it.Type, it.Command, it.Tool, it.Query, it.Changes)
			if method == "item/started" {
				cp.cb.Emit(EvToolStarted, map[string]any{
					"turnId":   turnID,
					"stepId":   stepID,
					"toolName": it.Type,
					"title":    title,
					"status":   "running",
				})
			} else {
				st := "completed"
				if it.Status == "failed" || it.Status == "declined" {
					st = "failed"
				}
				cp.cb.Emit(EvToolCompleted, map[string]any{
					"turnId":   turnID,
					"stepId":   stepID,
					"toolName": it.Type,
					"title":    title,
					"status":   st,
					"output":   truncateUTF8(redactSecrets(it.Output), 1500),
				})
			}
		}

	case "item/commandExecution/outputDelta":
		var p struct {
			ItemID string `json:"itemId"`
			Delta  string `json:"delta"`
		}
		if json.Unmarshal(params, &p) == nil && p.ItemID != "" && p.Delta != "" {
			cp.cb.Emit(EvToolProgress, map[string]any{
				"turnId": turnID,
				"stepId": p.ItemID,
				"output": truncateUTF8(redactSecrets(p.Delta), 1000),
				"status": "running",
			})
		}

	case "thread/tokenUsage/updated":
		var p struct {
			TokenUsage map[string]any `json:"tokenUsage"`
		}
		if json.Unmarshal(params, &p) == nil && p.TokenUsage != nil {
			cp.cb.Emit(EvUsageUpdated, map[string]any{
				"turnId": turnID,
				"usage":  p.TokenUsage,
			})
		}

	case "turn/diff/updated":
		var p struct {
			Diff string `json:"diff"`
		}
		if json.Unmarshal(params, &p) == nil && p.Diff != "" {
			cp.cb.Emit(EvDiffSummary, map[string]any{
				"turnId": turnID,
				"diff":   truncateUTF8(p.Diff, 4000),
			})
		}

	case "turn/completed":
		var p struct {
			Turn struct {
				Status string `json:"status"`
				Error  *struct {
					Message string `json:"message"`
				} `json:"error"`
			} `json:"turn"`
		}
		_ = json.Unmarshal(params, &p)
		cp.mu.Lock()
		cp.activeTurnID = ""
		cp.codexTurnID = ""
		// Финализируем сообщения, если не было отдельного item/completed.
		for msgID, buf := range cp.msgTexts {
			if buf.Len() > 0 {
				cp.cb.Emit(EvMessageCompleted, map[string]any{
					"turnId":    turnID,
					"messageId": msgID,
					"role":      "assistant",
					"text":      buf.String(),
				})
			}
		}
		cp.startedMsgs = map[string]bool{}
		cp.msgTexts = map[string]*strings.Builder{}
		cp.mu.Unlock()

		finalStatus := TurnCompleted
		errText := ""
		switch p.Turn.Status {
		case "interrupted":
			finalStatus = TurnInterrupted
		case "failed":
			finalStatus = TurnFailed
			if p.Turn.Error != nil {
				errText = redactSecrets(p.Turn.Error.Message)
			}
		}
		if cp.cb.OnTurnDone != nil {
			cp.cb.OnTurnDone(turnID, finalStatus, errText)
		}
	}
}

func summarizeCodexItem(typ, cmd, tool, query string, changes []struct {
	Path string `json:"path"`
}) string {
	switch typ {
	case "commandExecution":
		if cmd != "" {
			return "Command · " + truncateUTF8(cmd, 100)
		}
		return "Running command"
	case "fileChange":
		if len(changes) > 0 && changes[0].Path != "" {
			if len(changes) > 1 {
				return fmt.Sprintf("Edit · %s (+%d)", changes[0].Path, len(changes)-1)
			}
			return "Edit · " + changes[0].Path
		}
		return "Editing files"
	case "mcpToolCall":
		return "MCP · " + firstNonEmptyStr(tool, "tool")
	case "webSearch":
		return "Search · " + firstNonEmptyStr(query, "web")
	default:
		return firstNonEmptyStr(tool, typ)
	}
}
