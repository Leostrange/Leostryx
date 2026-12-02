package main

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"syscall"
	"time"
)

// OperationRecord — устойчивая запись идемпотентности мутирующей операции (п. 11 ТЗ, A17, A18).
type OperationRecord struct {
	OperationID string          `json:"operationId"`
	Principal   string          `json:"principal"`
	Method      string          `json:"method"`
	ParamsHash  string          `json:"paramsHash"`
	Status      string          `json:"status"` // "pending" | "completed" | "failed"
	Result      json.RawMessage `json:"result,omitempty"`
	Error       *RPCError       `json:"error,omitempty"`
	CreatedAt   string          `json:"createdAt"`
	UpdatedAt   string          `json:"updatedAt"`
}

type OperationStore struct {
	mu       sync.Mutex
	filePath string
	records  map[string]*OperationRecord
}

func NewOperationStore(path string) *OperationStore {
	osStore := &OperationStore{
		filePath: path,
		records:  map[string]*OperationRecord{},
	}
	if raw, err := os.ReadFile(path); err == nil {
		var list []*OperationRecord
		if json.Unmarshal(raw, &list) == nil {
			for _, rec := range list {
				if rec != nil && rec.OperationID != "" {
					osStore.records[rec.Principal+":"+rec.OperationID] = rec
				}
			}
		}
	}
	return osStore
}

func hashCanonicalParams(v any) string {
	raw, _ := json.Marshal(v)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

// Reserve проверяет идемпотентность перед выполнением мутации.
// Если запись уже есть и параметры совпадают — возвращает (existing, false, nil).
// Если параметры отличаются — возвращает OPERATION_CONFLICT (A18).
func (s *OperationStore) Reserve(principal, opID, method string, canonicalParams any) (*OperationRecord, bool, *RPCError) {
	if !validIdentifier(opID, 128) {
		return nil, false, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Valid operationId is required for write operations.", false)
	}
	pHash := hashCanonicalParams(canonicalParams)
	key := principal + ":" + opID

	s.mu.Lock()
	defer s.mu.Unlock()
	if existing, ok := s.records[key]; ok {
		if existing.Method != method || existing.ParamsHash != pHash {
			return nil, false, appErr(JSONRPCAppError, ErrCodeOperationConflict, "operationId was already used with different method or parameters.", false)
		}
		cp := *existing
		return &cp, false, nil
	}
	now := nowISO()
	rec := &OperationRecord{
		OperationID: opID,
		Principal:   principal,
		Method:      method,
		ParamsHash:  pHash,
		Status:      "pending",
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	s.records[key] = rec
	s.persistLocked()
	cp := *rec
	return &cp, true, nil
}

func (s *OperationStore) Complete(principal, opID string, result any, rpcErr *RPCError) {
	key := principal + ":" + opID
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.records[key]
	if !ok {
		return
	}
	rec.UpdatedAt = nowISO()
	if rpcErr != nil {
		rec.Status = "failed"
		rec.Error = rpcErr
		rec.Result = nil
	} else {
		rec.Status = "completed"
		raw, _ := json.Marshal(result)
		rec.Result = raw
		rec.Error = nil
	}
	s.persistLocked()
}

func (s *OperationStore) Get(principal, opID string) (*OperationRecord, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.records[principal+":"+opID]
	if !ok {
		return nil, false
	}
	cp := *rec
	return &cp, true
}

func (s *OperationStore) persistLocked() {
	// Храним не более 2000 последних операций.
	list := make([]*OperationRecord, 0, len(s.records))
	for _, r := range s.records {
		list = append(list, r)
	}
	if len(list) > 2000 {
		list = list[len(list)-2000:]
	}
	_ = os.MkdirAll(filepath.Dir(s.filePath), 0o700)
	raw, err := json.Marshal(list)
	if err != nil {
		return
	}
	tmp := s.filePath + ".tmp"
	if os.WriteFile(tmp, raw, 0o600) == nil {
		_ = os.Rename(tmp, s.filePath)
	}
}

// AuditLogger пишет отдельный журнал безопасности без текста пользовательских промптов (п. 12 ТЗ).
type AuditLogger struct {
	mu   sync.Mutex
	file *os.File
}

func NewAuditLogger(path string) *AuditLogger {
	_ = os.MkdirAll(filepath.Dir(path), 0o700)
	f, _ := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	return &AuditLogger{file: f}
}

func (a *AuditLogger) Log(principal, method, projectID, sessionID, opID, outcome, detail string) {
	if a == nil || a.file == nil {
		return
	}
	entry := map[string]any{
		"timestamp": nowISO(),
		"principal": principal,
		"method":    method,
		"outcome":   outcome,
	}
	if projectID != "" {
		entry["projectId"] = projectID
	}
	if sessionID != "" {
		entry["sessionId"] = sessionID
	}
	if opID != "" {
		entry["operationId"] = opID
	}
	if detail != "" {
		entry["detail"] = redactSecrets(detail)
	}
	raw, err := json.Marshal(entry)
	if err != nil {
		return
	}
	a.mu.Lock()
	_, _ = a.file.Write(append(raw, '\n'))
	a.mu.Unlock()
}

// CheckStorageAvailable проверяет свободное место и лимит диска (п. 11, п. 17 A29 ТЗ).
func CheckStorageAvailable(dir string) *RPCError {
	if os.Getenv("ARC_TEST_FORCE_STORAGE_FULL") == "1" {
		return appErr(JSONRPCAppError, ErrCodeStorageFull, "Server event storage is full. Contact the administrator.", false)
	}
	var stat syscall.Statfs_t
	if err := syscall.Statfs(dir, &stat); err == nil {
		availBytes := stat.Bavail * uint64(stat.Bsize)
		const minFreeBytes = 32 * 1024 * 1024 // 32 MiB резерв безопасности
		if availBytes < minFreeBytes {
			return appErr(JSONRPCAppError, ErrCodeStorageFull, "Insufficient disk space on server to start new operations.", false)
		}
	}
	return nil
}

// ApprovalItem — ожидающий или завершённый запрос подтверждения действия агента (п. 9.3 ТЗ).
type ApprovalItem struct {
	ApprovalID  string         `json:"approvalId"`
	SessionID   string         `json:"sessionId"`
	TurnID      string         `json:"turnId"`
	AgentID     string         `json:"agentId"`
	ProjectID   string         `json:"projectId"`
	Kind        string         `json:"kind"`        // "command" | "file_change" | "tool" | "permissions"
	Title       string         `json:"title"`       // краткое описание
	ToolName    string         `json:"toolName"`    // например "Bash", "Edit"
	Command     string         `json:"command,omitempty"`
	Path        string         `json:"path,omitempty"`
	Reason      string         `json:"reason,omitempty"`
	Arguments   map[string]any `json:"arguments,omitempty"`
	Decisions   []string       `json:"decisions"` // ["allow", "deny"]
	Status      string         `json:"status"`    // "pending" | "approved" | "denied" | "expired"
	CreatedAt   string         `json:"createdAt"`
	ExpiresAt   string         `json:"expiresAt"`
	ResolvedAt  string         `json:"resolvedAt,omitempty"`
	NativeReqID string         `json:"-"`
}

// TurnRecord — отдельный ход внутри сессии.
type TurnRecord struct {
	TurnID      string `json:"turnId"`
	NativeID    string `json:"nativeId,omitempty"`
	Text        string `json:"text"`
	Status      string `json:"status"`
	StartedAt   string `json:"startedAt,omitempty"`
	StartedUnix int64  `json:"startedUnix,omitempty"`
	CompletedAt string `json:"completedAt,omitempty"`
	Error       string `json:"error,omitempty"`
}

// TimelineItem — агрегированный элемент истории для messages.list (п. 9.2, 10.2 ТЗ).
type TimelineItem struct {
	ID        string         `json:"id"`
	Seq       int64          `json:"seq"`
	TurnID    string         `json:"turnId,omitempty"`
	Kind      string         `json:"kind"` // "message" | "tool" | "approval" | "diff"
	Role      string         `json:"role,omitempty"`
	Text      string         `json:"text,omitempty"`
	ToolName  string         `json:"toolName,omitempty"`
	Title     string         `json:"title,omitempty"`
	Status    string         `json:"status,omitempty"`
	Timestamp string         `json:"timestamp"`
	Meta      map[string]any `json:"meta,omitempty"`
}

// SessionMeta — устойчивые метаданные сессии (п. 4.5, 8 ТЗ).
type SessionMeta struct {
	SessionID      string            `json:"sessionId"`
	NativeID       string            `json:"nativeId,omitempty"`
	ProjectID      string            `json:"projectId"`
	ProjectName    string            `json:"projectName,omitempty"`
	AgentID        string            `json:"agentId"`
	AdapterVersion string            `json:"adapterVersion,omitempty"`
	ModelID        string            `json:"modelId,omitempty"`
	Title          string            `json:"title,omitempty"`
	Owner          string            `json:"owner"`
	Status         string            `json:"status"`      // idle | active | archived | unavailable | unknown
	SessionType    string            `json:"sessionType"` // managed_active | managed_idle | saved_resumable | external_active | archived | unavailable
	UnavailableWhy string            `json:"unavailableReason,omitempty"`
	CreatedAt      string            `json:"createdAt"`
	UpdatedAt      string            `json:"updatedAt"`
	FirstSeq       int64             `json:"firstSeq"`
	LastSeq        int64             `json:"lastSeq"`
	ActiveTurn     *TurnRecord       `json:"activeTurn,omitempty"`
	QueuedCount    int               `json:"queuedCount"`
	LastSummary    string            `json:"lastSummary,omitempty"`
	Capabilities   AgentCapabilities `json:"capabilities"`
}

type ManagedSession struct {
	mu          sync.Mutex
	meta        SessionMeta
	dir         string
	projectPath string
	events      []SessionEvent
	timeline    []TimelineItem
	timelineIdx map[string]int
	approvals   map[string]*ApprovalItem
	queue       []*TurnRecord
	logf        *os.File
	subs        map[*rpcClient]bool
	proc        AgentProcess
}

func sessionsRootDir() string {
	return filepath.Join(arcDir(), "sessions")
}

func NewManagedSession(meta SessionMeta, projectPath string) (*ManagedSession, error) {
	dir := filepath.Join(sessionsRootDir(), meta.SessionID)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	f, err := os.OpenFile(filepath.Join(dir, "events.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, err
	}
	if meta.FirstSeq == 0 {
		meta.FirstSeq = 1
	}
	ms := &ManagedSession{
		meta:        meta,
		dir:         dir,
		projectPath: projectPath,
		timelineIdx: map[string]int{},
		approvals:   map[string]*ApprovalItem{},
		logf:        f,
		subs:        map[*rpcClient]bool{},
	}
	ms.saveMetaLocked()
	return ms, nil
}

func LoadManagedSession(dir string, registry *ProjectRegistry) (*ManagedSession, error) {
	raw, err := os.ReadFile(filepath.Join(dir, "meta.json"))
	if err != nil {
		return nil, err
	}
	var meta SessionMeta
	if err := json.Unmarshal(raw, &meta); err != nil {
		return nil, err
	}
	ms := &ManagedSession{
		meta:        meta,
		dir:         dir,
		timelineIdx: map[string]int{},
		approvals:   map[string]*ApprovalItem{},
		subs:        map[*rpcClient]bool{},
	}
	if cfg, canon, rpcErr := registry.Resolve(meta.ProjectID, meta.Owner); rpcErr == nil {
		ms.projectPath = canon
		ms.meta.ProjectName = cfg.Name
	}
	if f, err := os.Open(filepath.Join(dir, "events.jsonl")); err == nil {
		sc := bufio.NewScanner(f)
		sc.Buffer(make([]byte, 64*1024), 4*1024*1024)
		for sc.Scan() {
			var ev SessionEvent
			if json.Unmarshal(sc.Bytes(), &ev) == nil {
				ms.applyToTimelineLocked(ev)
				ms.events = append(ms.events, ev)
				if len(ms.events) > MaxMemoryEventsPerSession {
					ms.events = ms.events[len(ms.events)-MaxMemoryEventsPerSession:]
				}
			}
		}
		_ = f.Close()
	}
	if len(ms.events) > 0 {
		ms.meta.LastSeq = ms.events[len(ms.events)-1].Seq
		if ms.meta.FirstSeq == 0 {
			ms.meta.FirstSeq = 1
		}
	}
	logf, err := os.OpenFile(filepath.Join(dir, "events.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, err
	}
	ms.logf = logf

	// Reconcile после перезапуска контроллера (п. 8 ТЗ, A21): не обещать автоматическое продолжение вычислений.
	if ms.meta.Status == SessionActive || ms.meta.ActiveTurn != nil {
		prevTurnID := ""
		if ms.meta.ActiveTurn != nil {
			prevTurnID = ms.meta.ActiveTurn.TurnID
		}
		ms.meta.ActiveTurn = nil
		ms.meta.QueuedCount = 0
		if ms.meta.Status != SessionArchived {
			ms.meta.Status = SessionIdle
			ms.meta.SessionType = SessionTypeManagedIdle
		}
		for _, ap := range ms.approvals {
			if ap.Status == "pending" {
				ap.Status = "expired"
				ap.ResolvedAt = nowISO()
			}
		}
		if prevTurnID != "" {
			ms.emitLocked(EvTurnInterrupted, map[string]any{
				"turnId": prevTurnID,
				"reason": "Controller restarted; previous in-flight turn ended. Session can be safely resumed.",
			})
		}
		ms.saveMetaLocked()
	}
	return ms, nil
}

func (ms *ManagedSession) saveMetaLocked() {
	raw, err := json.MarshalIndent(ms.meta, "", "  ")
	if err != nil {
		return
	}
	tmp := filepath.Join(ms.dir, "meta.json.tmp")
	if os.WriteFile(tmp, raw, 0o600) == nil {
		_ = os.Rename(tmp, filepath.Join(ms.dir, "meta.json"))
	}
}

func (ms *ManagedSession) Snapshot() SessionMeta {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	cp := ms.meta
	if ms.meta.ActiveTurn != nil {
		t := *ms.meta.ActiveTurn
		cp.ActiveTurn = &t
	}
	return cp
}

func (ms *ManagedSession) Emit(evType string, payload map[string]any) SessionEvent {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	return ms.emitLocked(evType, payload)
}

func (ms *ManagedSession) emitLocked(evType string, payload map[string]any) SessionEvent {
	ms.meta.LastSeq++
	if ms.meta.FirstSeq == 0 {
		ms.meta.FirstSeq = 1
	}
	seq := ms.meta.LastSeq
	ts := nowISO()
	if payload == nil {
		payload = map[string]any{}
	}
	ev := SessionEvent{
		SessionID: ms.meta.SessionID,
		Seq:       seq,
		EventID:   ms.meta.SessionID + ":" + strconv.FormatInt(seq, 10),
		Type:      evType,
		Timestamp: ts,
		Payload:   payload,
	}
	ms.meta.UpdatedAt = ts
	ms.applyToTimelineLocked(ev)
	ms.events = append(ms.events, ev)
	if len(ms.events) > MaxMemoryEventsPerSession {
		ms.events = ms.events[len(ms.events)-MaxMemoryEventsPerSession:]
	}
	if raw, err := json.Marshal(ev); err == nil && ms.logf != nil {
		_, _ = ms.logf.Write(append(raw, '\n'))
	}
	note := RPCNotification{
		JSONRPC: "2.0",
		Method:  "session.event",
		Params:  ev,
	}
	for sub := range ms.subs {
		sub.send(note)
	}
	return ev
}

func (ms *ManagedSession) applyToTimelineLocked(ev SessionEvent) {
	p := ev.Payload
	turnID, _ := p["turnId"].(string)

	switch ev.Type {
	case EvMessageStarted, EvMessageDelta, EvMessageCompleted:
		msgID, _ := p["messageId"].(string)
		if msgID == "" {
			return
		}
		role, _ := p["role"].(string)
		idx, exists := ms.timelineIdx[msgID]
		if !exists {
			idx = len(ms.timeline)
			ms.timelineIdx[msgID] = idx
			ms.timeline = append(ms.timeline, TimelineItem{
				ID:        msgID,
				Seq:       ev.Seq,
				TurnID:    turnID,
				Kind:      "message",
				Role:      role,
				Status:    "streaming",
				Timestamp: ev.Timestamp,
			})
		}
		item := &ms.timeline[idx]
		if role != "" {
			item.Role = role
		}
		if text, ok := p["text"].(string); ok {
			if ev.Type == EvMessageDelta {
				item.Text += text
			} else if ev.Type == EvMessageCompleted || item.Text == "" {
				item.Text = text
			}
		}
		if ev.Type == EvMessageCompleted {
			item.Status = "completed"
			if item.Role == "assistant" && item.Text != "" {
				ms.meta.LastSummary = truncateUTF8(firstLine(item.Text), 120)
			}
		}

	case EvToolStarted, EvToolProgress, EvToolCompleted:
		stepID, _ := p["stepId"].(string)
		if stepID == "" {
			return
		}
		toolName, _ := p["toolName"].(string)
		title, _ := p["title"].(string)
		idx, exists := ms.timelineIdx[stepID]
		if !exists {
			idx = len(ms.timeline)
			ms.timelineIdx[stepID] = idx
			ms.timeline = append(ms.timeline, TimelineItem{
				ID:        stepID,
				Seq:       ev.Seq,
				TurnID:    turnID,
				Kind:      "tool",
				ToolName:  toolName,
				Title:     title,
				Status:    "running",
				Timestamp: ev.Timestamp,
				Meta:      map[string]any{},
			})
		}
		item := &ms.timeline[idx]
		if toolName != "" {
			item.ToolName = toolName
		}
		if title != "" {
			item.Title = title
		}
		if out, ok := p["output"].(string); ok && out != "" {
			item.Text = truncateUTF8(redactSecrets(out), 2000)
		}
		if st, ok := p["status"].(string); ok && st != "" {
			item.Status = st
		} else if ev.Type == EvToolCompleted {
			item.Status = "completed"
		}

	case EvApprovalRequested, EvApprovalResolved:
		apID, _ := p["approvalId"].(string)
		if apID == "" {
			return
		}
		idx, exists := ms.timelineIdx[apID]
		if !exists {
			idx = len(ms.timeline)
			ms.timelineIdx[apID] = idx
			title, _ := p["title"].(string)
			cmd, _ := p["command"].(string)
			path, _ := p["path"].(string)
			reason, _ := p["reason"].(string)
			toolName, _ := p["toolName"].(string)
			expiresAt, _ := p["expiresAt"].(string)
			ms.timeline = append(ms.timeline, TimelineItem{
				ID:        apID,
				Seq:       ev.Seq,
				TurnID:    turnID,
				Kind:      "approval",
				ToolName:  toolName,
				Title:     title,
				Status:    "pending",
				Timestamp: ev.Timestamp,
				Meta: map[string]any{
					"command":   cmd,
					"path":      path,
					"reason":    reason,
					"expiresAt": expiresAt,
				},
			})
		}
		item := &ms.timeline[idx]
		if st, ok := p["status"].(string); ok && st != "" {
			item.Status = st
		}

	case EvTurnCompleted, EvTurnFailed, EvTurnInterrupted:
		termStatus := "completed"
		if ev.Type == EvTurnFailed {
			termStatus = "failed"
		} else if ev.Type == EvTurnInterrupted {
			termStatus = "interrupted"
		}
		for i := range ms.timeline {
			it := &ms.timeline[i]
			if turnID != "" && it.TurnID != turnID {
				continue
			}
			if it.Kind == "tool" && it.Status == "running" {
				it.Status = termStatus
			}
			if it.Kind == "message" && it.Status == "streaming" {
				it.Status = termStatus
			}
			if it.Kind == "approval" && it.Status == "pending" {
				it.Status = "expired"
			}
		}
	}
}

func firstLine(s string) string {
	for i, r := range s {
		if r == '\n' || r == '\r' {
			return s[:i]
		}
	}
	return s
}

// Subscribe атомарно считывает пропущенные события с afterSeq и подписывает клиента (п. 11 ТЗ, A16).
func (ms *ManagedSession) Subscribe(cl *rpcClient, afterSeq int64) (SessionMeta, []SessionEvent, bool, *RPCError) {
	ms.mu.Lock()
	defer ms.mu.Unlock()

	if afterSeq < 0 || afterSeq > ms.meta.LastSeq {
		return ms.meta, nil, true, appErr(JSONRPCAppError, ErrCodeHistoryGap, "Client cursor is ahead of server history; resync from snapshot.", false)
	}

	var replay []SessionEvent
	if afterSeq < ms.meta.LastSeq {
		// Проверим, хватает ли окна в RAM; если нет — дочитаем с диска events.jsonl.
		if len(ms.events) > 0 && ms.events[0].Seq <= afterSeq+1 {
			for _, ev := range ms.events {
				if ev.Seq > afterSeq {
					replay = append(replay, ev)
				}
			}
		} else {
			diskEvents, ok := ms.readEventsFromDiskLocked(afterSeq)
			if !ok {
				return ms.meta, nil, true, appErr(JSONRPCAppError, ErrCodeHistoryGap, "Requested event cursor has been compacted; load snapshot and messages.list.", false)
			}
			replay = diskEvents
		}
	}
	ms.subs[cl] = true
	cp := ms.meta
	return cp, replay, false, nil
}

func (ms *ManagedSession) readEventsFromDiskLocked(afterSeq int64) ([]SessionEvent, bool) {
	f, err := os.Open(filepath.Join(ms.dir, "events.jsonl"))
	if err != nil {
		return nil, false
	}
	defer f.Close()
	var out []SessionEvent
	var sawFirst bool
	var firstDiskSeq int64
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64*1024), 4*1024*1024)
	for sc.Scan() {
		var ev SessionEvent
		if json.Unmarshal(sc.Bytes(), &ev) == nil {
			if !sawFirst {
				sawFirst = true
				firstDiskSeq = ev.Seq
			}
			if ev.Seq > afterSeq {
				out = append(out, ev)
			}
		}
	}
	if sawFirst && afterSeq+1 < firstDiskSeq {
		return nil, false
	}
	return out, true
}

func (ms *ManagedSession) Unsubscribe(cl *rpcClient) {
	ms.mu.Lock()
	delete(ms.subs, cl)
	ms.mu.Unlock()
}

// ListMessages возвращает страничную историю элементов чата с конца к началу или по курсору (A22).
func (ms *ManagedSession) ListMessages(cursor string, limit int) ([]TimelineItem, string) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	ms.mu.Lock()
	defer ms.mu.Unlock()
	total := len(ms.timeline)
	if total == 0 {
		return []TimelineItem{}, ""
	}
	end := total
	if cursor != "" {
		if parsed, err := strconv.Atoi(cursor); err == nil && parsed >= 0 && parsed < total {
			end = parsed
		}
	}
	start := end - limit
	if start < 0 {
		start = 0
	}
	slice := make([]TimelineItem, end-start)
	copy(slice, ms.timeline[start:end])
	nextCursor := ""
	if start > 0 {
		nextCursor = strconv.Itoa(start)
	}
	return slice, nextCursor
}

func (ms *ManagedSession) PendingApprovals() []*ApprovalItem {
	ms.mu.Lock()
	defer ms.mu.Unlock()
	now := time.Now().UTC()
	out := []*ApprovalItem{}
	for _, ap := range ms.approvals {
		if ap.Status == "pending" {
			if exp, err := time.Parse(time.RFC3339Nano, ap.ExpiresAt); err == nil && now.After(exp) {
				ap.Status = "expired"
				ap.ResolvedAt = nowISO()
				continue
			}
			cp := *ap
			out = append(out, &cp)
		}
	}
	return out
}
