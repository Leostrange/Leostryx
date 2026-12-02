package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"os"
	"os/user"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

type rpcClient struct {
	mu          sync.Mutex
	closed      bool
	initialized bool
	readOnly    bool // true, если major-версия клиента не совпадает с серверной (п. 10.1, A28)
	principal   string
	clientVer   string
	subCount    int
	out         chan any
	flushed     chan struct{}
	conn        net.Conn
}

func newRPCClient(conn net.Conn, principal string) *rpcClient {
	c := &rpcClient{
		principal: principal,
		out:       make(chan any, 1024),
		flushed:   make(chan struct{}),
		conn:      conn,
	}
	go func() {
		defer close(c.flushed)
		enc := json.NewEncoder(conn)
		enc.SetEscapeHTML(false)
		for v := range c.out {
			if enc.Encode(v) != nil {
				_ = conn.Close()
				for range c.out {
				}
				return
			}
		}
	}()
	return c
}

func (c *rpcClient) send(v any) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closed {
		return
	}
	select {
	case c.out <- v:
	default:
		// Медленный клиент отключается и догоняет историю через sessions.subscribe(afterSeq), не тормозя агента (п. 11 ТЗ, A22).
		c.closed = true
		close(c.out)
		_ = c.conn.Close()
	}
}

func (c *rpcClient) finish() {
	c.mu.Lock()
	if !c.closed {
		c.closed = true
		close(c.out)
	}
	c.mu.Unlock()
	<-c.flushed
}

type Controller struct {
	mu          sync.Mutex
	serverID    string
	startedAt   time.Time
	registry    *ProjectRegistry
	ops         *OperationStore
	audit       *AuditLogger
	adapters    map[string]Adapter
	adapterList []Adapter
	sessions    map[string]*ManagedSession
	rpcCount    atomic.Int64
	rejectedOps atomic.Int64
}

func NewController(baseDir string) (*Controller, error) {
	if err := os.MkdirAll(filepath.Join(baseDir, "sessions"), 0o700); err != nil {
		return nil, err
	}
	serverIDPath := filepath.Join(baseDir, "server.id")
	srvIDBytes, err := os.ReadFile(serverIDPath)
	srvID := strings.TrimSpace(string(srvIDBytes))
	if err != nil || srvID == "" {
		srvID = newID("srv")
		_ = os.WriteFile(serverIDPath, []byte(srvID+"\n"), 0o600)
	}

	reg := NewProjectRegistry(projectsFilePath())
	ops := NewOperationStore(filepath.Join(baseDir, "operations.json"))
	aud := NewAuditLogger(filepath.Join(baseDir, "audit.jsonl"))

	claudeAd := NewClaudeAdapter()
	codexAd := NewCodexAdapter()
	adList := []Adapter{claudeAd, codexAd}
	adMap := map[string]Adapter{
		claudeAd.ID(): claudeAd,
		codexAd.ID():  codexAd,
	}

	c := &Controller{
		serverID:    srvID,
		startedAt:   time.Now().UTC(),
		registry:    reg,
		ops:         ops,
		audit:       aud,
		adapters:    adMap,
		adapterList: adList,
		sessions:    map[string]*ManagedSession{},
	}

	entries, _ := os.ReadDir(filepath.Join(baseDir, "sessions"))
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		ms, loadErr := LoadManagedSession(filepath.Join(baseDir, "sessions", e.Name()), reg)
		if loadErr != nil {
			fmt.Fprintln(os.Stderr, "arc: skip session", e.Name()+":", loadErr)
			continue
		}
		c.sessions[ms.meta.SessionID] = ms
	}
	return c, nil
}

func (c *Controller) Close() {
	c.mu.Lock()
	var procs []AgentProcess
	for _, s := range c.sessions {
		s.mu.Lock()
		if s.proc != nil {
			procs = append(procs, s.proc)
			s.proc = nil
		}
		if s.logf != nil {
			_ = s.logf.Close()
		}
		s.mu.Unlock()
	}
	c.mu.Unlock()
	for _, p := range procs {
		_ = p.Close()
	}
}

func runDaemon() error {
	baseDir := arcDir()
	sp := sockPath()
	if conn, err := net.DialTimeout("unix", sp, 500*time.Millisecond); err == nil {
		_ = conn.Close()
		return fmt.Errorf("controller already listening on %s", sp)
	}
	_ = os.Remove(sp)
	if err := os.MkdirAll(filepath.Dir(sp), 0o700); err != nil {
		return err
	}
	ln, err := net.Listen("unix", sp)
	if err != nil {
		return err
	}
	defer ln.Close()
	_ = os.Chmod(sp, 0o600)

	ctrl, err := NewController(baseDir)
	if err != nil {
		return err
	}
	defer ctrl.Close()

	for {
		conn, err := ln.Accept()
		if err != nil {
			return err
		}
		go ctrl.ServeConn(conn)
	}
}

func peerPrincipal(conn net.Conn) string {
	// Серверная проверка identity через SO_PEERCRED Unix-сокета, не доверяя user ID из RPC (п. 5.4 ТЗ).
	if uc, ok := conn.(*net.UnixConn); ok {
		if raw, err := uc.SyscallConn(); err == nil {
			var uid uint32
			var credOk bool
			_ = raw.Control(func(fd uintptr) {
				if ucred, err := syscall.GetsockoptUcred(int(fd), syscall.SOL_SOCKET, syscall.SO_PEERCRED); err == nil && ucred != nil {
					uid = ucred.Uid
					credOk = true
				}
			})
			if credOk {
				if u, err := user.LookupId(strconv.FormatUint(uint64(uid), 10)); err == nil && u.Username != "" {
					return u.Username
				}
				return fmt.Sprintf("uid:%d", uid)
			}
		}
	}
	if u, err := user.Current(); err == nil && u.Username != "" {
		return u.Username
	}
	return "local"
}

// readBoundedLine читает одну NDJSON-строку с жёстким лимитом MaxFrameBytes,
// безопасно отбрасывая слишком длинную строку без падения соединения (A23).
func readBoundedLine(r *bufio.Reader, maxBytes int) ([]byte, bool, error) {
	var buf bytes.Buffer
	oversized := false
	for {
		frag, isPrefix, err := r.ReadLine()
		if len(frag) > 0 && !oversized {
			if buf.Len()+len(frag) > maxBytes {
				oversized = true
				buf.Reset()
			} else {
				buf.Write(frag)
			}
		}
		if err != nil {
			if err == io.EOF && buf.Len() > 0 {
				return buf.Bytes(), oversized, nil
			}
			return nil, oversized, err
		}
		if !isPrefix {
			return buf.Bytes(), oversized, nil
		}
	}
}

func (c *Controller) ServeConn(conn net.Conn) {
	defer conn.Close()
	principal := peerPrincipal(conn)
	cl := newRPCClient(conn, principal)
	defer cl.finish()
	defer c.unsubscribeAll(cl)

	reader := bufio.NewReaderSize(conn, 64*1024)
	for {
		line, oversized, err := readBoundedLine(reader, MaxFrameBytes)
		if oversized {
			c.rejectedOps.Add(1)
			cl.send(RPCResponse{
				JSONRPC: "2.0",
				ID:      json.RawMessage("null"),
				Error:   appErr(JSONRPCInvalidRequest, ErrCodeResourceLimit, "RPC frame exceeds maximum allowed size (1 MiB).", false),
			})
			continue
		}
		if err != nil {
			return
		}
		trimmed := bytes.TrimSpace(line)
		if len(trimmed) == 0 {
			continue
		}

		c.rpcCount.Add(1)
		var req RPCRequest
		if uerr := json.Unmarshal(trimmed, &req); uerr != nil {
			c.rejectedOps.Add(1)
			cl.send(RPCResponse{
				JSONRPC: "2.0",
				ID:      json.RawMessage("null"),
				Error:   appErr(JSONRPCParseError, ErrCodeInvalidParams, "Malformed JSON-RPC frame.", false),
			})
			continue
		}
		if req.JSONRPC != "2.0" || strings.TrimSpace(req.Method) == "" {
			c.rejectedOps.Add(1)
			id := req.ID
			if len(id) == 0 {
				id = json.RawMessage("null")
			}
			cl.send(RPCResponse{
				JSONRPC: "2.0",
				ID:      id,
				Error:   appErr(JSONRPCInvalidRequest, ErrCodeInvalidParams, "JSON-RPC 2.0 envelope with method is required.", false),
			})
			continue
		}

		res, rpcErr := c.dispatch(cl, req)
		if len(req.ID) == 0 || string(req.ID) == "null" {
			continue
		}
		if rpcErr != nil {
			c.rejectedOps.Add(1)
			cl.send(RPCResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Error:   rpcErr,
			})
		} else {
			cl.send(RPCResponse{
				JSONRPC: "2.0",
				ID:      req.ID,
				Result:  res,
			})
		}
	}
}

func (c *Controller) unsubscribeAll(cl *rpcClient) {
	c.mu.Lock()
	list := make([]*ManagedSession, 0, len(c.sessions))
	for _, s := range c.sessions {
		list = append(list, s)
	}
	c.mu.Unlock()
	for _, s := range list {
		s.Unsubscribe(cl)
	}
}

func isWriteMethod(method string) bool {
	switch method {
	case "sessions.create", "sessions.resume", "sessions.archive",
		"turns.start", "turns.enqueue", "turns.steer", "turns.interrupt",
		"approvals.respond":
		return true
	default:
		return false
	}
}

func (c *Controller) dispatch(cl *rpcClient, req RPCRequest) (any, *RPCError) {
	if req.Method == "initialize" {
		return c.handleInitialize(cl, req.Params)
	}
	if req.Method == "health.get" {
		return c.handleHealth(), nil
	}

	cl.mu.Lock()
	inited := cl.initialized
	ro := cl.readOnly
	cl.mu.Unlock()

	if !inited {
		return nil, appErr(JSONRPCInvalidRequest, ErrCodeInvalidState, "Client must call initialize before invoking RPC methods.", false)
	}
	if ro && isWriteMethod(req.Method) {
		return nil, appErr(JSONRPCAppError, ErrCodeProtocolIncompatible, "Incompatible major protocol version: write operations are blocked.", false)
	}

	switch req.Method {
	case "projects.list":
		return c.handleProjectsList(cl, req.Params)
	case "projects.get":
		return c.handleProjectsGet(cl, req.Params)
	case "agents.list":
		return c.handleAgentsList(cl, req.Params)
	case "models.list":
		return c.handleModelsList(cl, req.Params)
	case "sessions.list":
		return c.handleSessionsList(cl, req.Params)
	case "sessions.get":
		return c.handleSessionsGet(cl, req.Params)
	case "sessions.create":
		return c.handleSessionsCreate(cl, req.Params)
	case "sessions.resume":
		return c.handleSessionsResume(cl, req.Params)
	case "sessions.subscribe":
		return c.handleSessionsSubscribe(cl, req.Params)
	case "sessions.unsubscribe":
		return c.handleSessionsUnsubscribe(cl, req.Params)
	case "messages.list":
		return c.handleMessagesList(cl, req.Params)
	case "turns.start":
		return c.handleTurnsStart(cl, req.Params, false)
	case "turns.enqueue":
		return c.handleTurnsStart(cl, req.Params, true)
	case "turns.steer":
		return c.handleTurnsSteer(cl, req.Params)
	case "turns.interrupt":
		return c.handleTurnsInterrupt(cl, req.Params)
	case "approvals.list":
		return c.handleApprovalsList(cl, req.Params)
	case "approvals.respond":
		return c.handleApprovalsRespond(cl, req.Params)
	case "sessions.archive":
		return c.handleSessionsArchive(cl, req.Params)
	case "operations.get":
		return c.handleOperationsGet(cl, req.Params)
	default:
		return nil, appErr(JSONRPCMethodNotFound, ErrCodeCapabilityUnsupported, "Unsupported RPC method: "+req.Method, false)
	}
}

func (c *Controller) handleInitialize(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		ProtocolVersion string `json:"protocolVersion"`
		ClientVersion   string `json:"clientVersion"`
	}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &p); err != nil {
			return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid initialize parameters.", false)
		}
	}
	maj, _, ok := parseMajorMinor(p.ProtocolVersion)
	if !ok {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeProtocolIncompatible, "Valid protocolVersion (major.minor) is required.", false)
	}
	compatible := maj == ProtocolMajor
	cl.mu.Lock()
	cl.initialized = true
	cl.readOnly = !compatible
	cl.clientVer = truncateUTF8(p.ClientVersion, 80)
	cl.mu.Unlock()

	agentSummaries := make([]AgentInfoDTO, 0, len(c.adapterList))
	for _, ad := range c.adapterList {
		agentSummaries = append(agentSummaries, ad.Info())
	}

	return map[string]any{
		"protocolVersion": ProtocolVersion,
		"serverVersion":   ServerVersion,
		"serverId":        c.serverID,
		"principal":       cl.principal,
		"compatible":      compatible,
		"readOnly":        !compatible,
		"capabilities": ServerCapabilities{
			Sessions:        true,
			EventReplay:     true,
			MessageHistory:  true,
			Approvals:       true,
			TurnQueue:       true,
			Idempotency:     true,
			ProjectRegistry: true,
		},
		"agents": agentSummaries,
	}, nil
}

func (c *Controller) handleHealth() map[string]any {
	c.mu.Lock()
	totalSessions := len(c.sessions)
	activeSessions := 0
	queuedTurns := 0
	for _, s := range c.sessions {
		snap := s.Snapshot()
		if snap.Status == SessionActive {
			activeSessions++
		}
		queuedTurns += snap.QueuedCount
	}
	c.mu.Unlock()

	storageErr := CheckStorageAvailable(arcDir())
	adapters := make([]AgentInfoDTO, 0, len(c.adapterList))
	for _, ad := range c.adapterList {
		adapters = append(adapters, ad.Info())
	}
	return map[string]any{
		"ok":             storageErr == nil,
		"serverId":       c.serverID,
		"serverVersion":  ServerVersion,
		"protocol":       ProtocolVersion,
		"uptimeSeconds":  int64(time.Since(c.startedAt).Seconds()),
		"totalSessions":  totalSessions,
		"activeSessions": activeSessions,
		"queuedTurns":    queuedTurns,
		"rpcCount":       c.rpcCount.Load(),
		"rejectedOps":    c.rejectedOps.Load(),
		"storageHealthy": storageErr == nil,
		"adapters":       adapters,
		"timestamp":      nowISO(),
	}
}

func (c *Controller) buildProjectDTO(cfg ProjectConfig, principal string) ProjectDTO {
	status := "available"
	if _, _, rpcErr := c.registry.Resolve(cfg.ID, principal); rpcErr != nil {
		status = "unavailable"
	}
	availAgents := cfg.AvailableAgents
	if len(availAgents) == 0 {
		availAgents = []string{"claude", "codex"}
	}
	var filteredAgents []string
	for _, aid := range availAgents {
		if ad, ok := c.adapters[aid]; ok {
			filteredAgents = append(filteredAgents, ad.ID())
		}
	}

	activeCount := 0
	lastAct := ""
	c.mu.Lock()
	for _, s := range c.sessions {
		snap := s.Snapshot()
		if snap.ProjectID == cfg.ID && snap.Owner == principal {
			if snap.Status == SessionActive {
				activeCount++
			}
			if snap.UpdatedAt > lastAct {
				lastAct = snap.UpdatedAt
			}
		}
	}
	c.mu.Unlock()

	disp := cfg.DisplayPath
	if disp == "" {
		disp = maskHomePath(cfg.Path)
	}
	return ProjectDTO{
		ID:                 cfg.ID,
		Name:               cfg.Name,
		Description:        cfg.Description,
		DisplayPath:        disp,
		AvailableAgents:    filteredAgents,
		Status:             status,
		ActiveSessionCount: activeCount,
		LastActivity:       lastAct,
	}
}

func (c *Controller) handleProjectsList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	_ = c.registry.Reload()
	var p struct {
		Cursor string `json:"cursor"`
		Limit  int    `json:"limit"`
		Query  string `json:"query"`
	}
	if len(raw) > 0 {
		if json.Unmarshal(raw, &p) != nil {
			return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid projects.list parameters.", false)
		}
	}
	if p.Limit <= 0 || p.Limit > 100 {
		p.Limit = 50
	}
	start := 0
	if p.Cursor != "" {
		if idx, err := strconv.Atoi(p.Cursor); err == nil && idx >= 0 {
			start = idx
		} else {
			return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid pagination cursor.", false)
		}
	}
	all := c.registry.ListForPrincipal(cl.principal, p.Query)
	if start >= len(all) {
		return map[string]any{"projects": []ProjectDTO{}, "nextCursor": ""}, nil
	}
	end := start + p.Limit
	nextCursor := ""
	if end < len(all) {
		nextCursor = strconv.Itoa(end)
	} else {
		end = len(all)
	}
	dtos := make([]ProjectDTO, 0, end-start)
	for _, cfg := range all[start:end] {
		dtos = append(dtos, c.buildProjectDTO(cfg, cl.principal))
	}
	return map[string]any{"projects": dtos, "nextCursor": nextCursor}, nil
}

func (c *Controller) handleProjectsGet(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	_ = c.registry.Reload()
	var p struct {
		ProjectID string `json:"projectId"`
	}
	if json.Unmarshal(raw, &p) != nil || !validIdentifier(p.ProjectID, 80) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Valid projectId is required.", false)
	}
	cfg, _, rpcErr := c.registry.Resolve(p.ProjectID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}
	return map[string]any{"project": c.buildProjectDTO(cfg, cl.principal)}, nil
}

func (c *Controller) handleAgentsList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		ProjectID string `json:"projectId"`
	}
	if len(raw) > 0 && json.Unmarshal(raw, &p) != nil {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid agents.list parameters.", false)
	}
	allowed := map[string]bool{"claude": true, "codex": true}
	if p.ProjectID != "" {
		cfg, _, rpcErr := c.registry.Resolve(p.ProjectID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		if len(cfg.AvailableAgents) > 0 {
			allowed = map[string]bool{}
			for _, id := range cfg.AvailableAgents {
				allowed[id] = true
			}
		}
	}
	var out []AgentInfoDTO
	for _, ad := range c.adapterList {
		if allowed[ad.ID()] {
			out = append(out, ad.Info())
		}
	}
	return map[string]any{"agents": out}, nil
}

func (c *Controller) handleModelsList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		ProjectID string `json:"projectId"`
		AgentID   string `json:"agentId"`
	}
	if json.Unmarshal(raw, &p) != nil || !validIdentifier(p.AgentID, 40) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Valid agentId is required.", false)
	}
	ad, ok := c.adapters[p.AgentID]
	if !ok {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeCapabilityUnsupported, "Unknown agent adapter: "+p.AgentID, false)
	}
	projPath := ""
	if p.ProjectID != "" {
		_, canon, rpcErr := c.registry.Resolve(p.ProjectID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		projPath = canon
	}
	models, rpcErr := ad.ListModels(projPath)
	if rpcErr != nil {
		return nil, rpcErr
	}
	return map[string]any{"models": models}, nil
}

func (c *Controller) managedPIDs() map[int]bool {
	out := map[int]bool{}
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, s := range c.sessions {
		s.mu.Lock()
		switch pr := s.proc.(type) {
		case *claudeProcess:
			if pr != nil && pr.cmd != nil && pr.cmd.Process != nil {
				out[pr.cmd.Process.Pid] = true
			}
		case *codexProcess:
			if pr != nil && pr.cmd != nil && pr.cmd.Process != nil {
				out[pr.cmd.Process.Pid] = true
			}
		}
		s.mu.Unlock()
	}
	return out
}

func (c *Controller) handleSessionsList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		ProjectID string `json:"projectId"`
		AgentID   string `json:"agentId"`
		Status    string `json:"status"`
		Cursor    string `json:"cursor"`
		Limit     int    `json:"limit"`
	}
	if len(raw) > 0 && json.Unmarshal(raw, &p) != nil {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid sessions.list parameters.", false)
	}
	if p.Limit <= 0 || p.Limit > 100 {
		p.Limit = 50
	}

	var canonPath string
	var projCfg ProjectConfig
	if p.ProjectID != "" {
		var rpcErr *RPCError
		projCfg, canonPath, rpcErr = c.registry.Resolve(p.ProjectID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
	}

	knownNative := map[string]bool{}
	var items []SessionMeta

	c.mu.Lock()
	for _, s := range c.sessions {
		snap := s.Snapshot()
		if snap.Owner != cl.principal {
			continue
		}
		if p.ProjectID != "" && snap.ProjectID != p.ProjectID {
			continue
		}
		if p.AgentID != "" && snap.AgentID != p.AgentID {
			continue
		}
		if p.Status != "" && snap.Status != p.Status {
			continue
		}
		if snap.NativeID != "" {
			knownNative[snap.AgentID+":"+snap.NativeID] = true
		}
		items = append(items, snap)
	}
	c.mu.Unlock()

	// Обнаруживаем сохранённые нативные сессии агентов в этом проекте (Saved resumable / External active — п. 8 ТЗ, A09, A10).
	if canonPath != "" && p.Status != SessionArchived {
		pids := c.managedPIDs()
		for _, ad := range c.adapterList {
			if p.AgentID != "" && ad.ID() != p.AgentID {
				continue
			}
			for _, saved := range ad.DiscoverSavedSessions(canonPath) {
				if knownNative[ad.ID()+":"+saved.NativeID] {
					continue
				}
				extActive := isNativeSessionHeldExternally(saved.NativeID, pids)
				sType := SessionTypeSavedResumable
				sStatus := SessionIdle
				unavailReason := ""
				caps := ad.Capabilities()
				if extActive {
					sType = SessionTypeExternalActive
					sStatus = SessionUnavailable
					unavailReason = "Session is currently active in an external terminal outside Remote Control."
					caps.Resume = false
				}
				if p.Status != "" && sStatus != p.Status {
					continue
				}
				items = append(items, SessionMeta{
					SessionID:      "native:" + ad.ID() + ":" + p.ProjectID + ":" + saved.NativeID,
					NativeID:       saved.NativeID,
					ProjectID:      p.ProjectID,
					ProjectName:    projCfg.Name,
					AgentID:        ad.ID(),
					Title:          saved.Title,
					Owner:          cl.principal,
					Status:         sStatus,
					SessionType:    sType,
					UnavailableWhy: unavailReason,
					CreatedAt:      saved.CreatedAt,
					UpdatedAt:      saved.UpdatedAt,
					LastSummary:    saved.LastSummary,
					Capabilities:   caps,
				})
			}
		}
	}

	sort.Slice(items, func(i, j int) bool { return items[i].UpdatedAt > items[j].UpdatedAt })

	start := 0
	if p.Cursor != "" {
		if idx, err := strconv.Atoi(p.Cursor); err == nil && idx >= 0 {
			start = idx
		}
	}
	if start >= len(items) {
		return map[string]any{"sessions": []SessionMeta{}, "nextCursor": ""}, nil
	}
	end := start + p.Limit
	nextCursor := ""
	if end < len(items) {
		nextCursor = strconv.Itoa(end)
	} else {
		end = len(items)
	}
	return map[string]any{"sessions": items[start:end], "nextCursor": nextCursor}, nil
}

func (c *Controller) getOwnedSession(sessionID, principal string) (*ManagedSession, *RPCError) {
	c.mu.Lock()
	ms := c.sessions[sessionID]
	c.mu.Unlock()
	if ms == nil {
		return nil, appErr(JSONRPCAppError, ErrCodeSessionNotFound, "Session not found.", false)
	}
	if ms.Snapshot().Owner != principal {
		return nil, appErr(JSONRPCAppError, ErrCodeAuthDenied, "You do not own this session.", false)
	}
	return ms, nil
}

func (c *Controller) handleSessionsGet(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID string `json:"sessionId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId is required.", false)
	}
	ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}
	return map[string]any{
		"session":          ms.Snapshot(),
		"pendingApprovals": ms.PendingApprovals(),
	}, nil
}

// withIdempotency выполняет мутацию идемпотентно по operationId (п. 11 ТЗ, A17, A18).
func (c *Controller) withIdempotency(principal, opID, method string, canonicalParams any, fn func() (any, *RPCError)) (any, *RPCError) {
	existing, isNew, conflictErr := c.ops.Reserve(principal, opID, method, canonicalParams)
	if conflictErr != nil {
		c.audit.Log(principal, method, "", "", opID, "conflict", conflictErr.Data.Code)
		return nil, conflictErr
	}
	if !isNew {
		if existing.Status == "completed" {
			var out any
			_ = json.Unmarshal(existing.Result, &out)
			return out, nil
		}
		if existing.Status == "failed" && existing.Error != nil {
			return nil, existing.Error
		}
		return nil, appErr(JSONRPCAppError, ErrCodeSessionBusy, "Operation with this operationId is currently in progress.", true)
	}
	if storageErr := CheckStorageAvailable(arcDir()); storageErr != nil {
		c.ops.Complete(principal, opID, nil, storageErr)
		c.audit.Log(principal, method, "", "", opID, "storage_full", "")
		return nil, storageErr
	}
	res, err := fn()
	c.ops.Complete(principal, opID, res, err)
	return res, err
}

func (c *Controller) handleSessionsCreate(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		ProjectID   string `json:"projectId"`
		AgentID     string `json:"agentId"`
		ModelID     string `json:"modelId"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || !validIdentifier(p.ProjectID, 80) || !validIdentifier(p.AgentID, 40) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Valid projectId, agentId and operationId are required.", false)
	}
	if p.ModelID != "" && !validIdentifier(p.ModelID, 200) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid modelId format.", false)
	}
	canonical := map[string]string{"projectId": p.ProjectID, "agentId": p.AgentID, "modelId": p.ModelID}

	return c.withIdempotency(cl.principal, p.OperationID, "sessions.create", canonical, func() (any, *RPCError) {
		projCfg, canonPath, rpcErr := c.registry.Resolve(p.ProjectID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		ad, ok := c.adapters[p.AgentID]
		if !ok {
			return nil, appErr(JSONRPCAppError, ErrCodeCapabilityUnsupported, "Unsupported agent: "+p.AgentID, false)
		}
		info := ad.Info()
		if !info.Available {
			return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, ad.Name()+" CLI is not installed on this server.", false)
		}

		now := nowISO()
		meta := SessionMeta{
			SessionID:      newID("sess"),
			ProjectID:      projCfg.ID,
			ProjectName:    projCfg.Name,
			AgentID:        ad.ID(),
			AdapterVersion: info.Version,
			ModelID:        p.ModelID,
			Owner:          cl.principal,
			Status:         SessionIdle,
			SessionType:    SessionTypeManagedIdle,
			CreatedAt:      now,
			UpdatedAt:      now,
			FirstSeq:       1,
			LastSeq:        0,
			Capabilities:   ad.Capabilities(),
		}
		ms, err := NewManagedSession(meta, canonPath)
		if err != nil {
			return nil, appErr(JSONRPCInternalError, ErrCodeInternal, "Failed to create session store.", true)
		}
		c.mu.Lock()
		c.sessions[meta.SessionID] = ms
		c.mu.Unlock()

		ms.Emit(EvSessionUpdated, map[string]any{"session": ms.Snapshot()})
		c.audit.Log(cl.principal, "sessions.create", projCfg.ID, meta.SessionID, p.OperationID, "ok", ad.ID())
		return map[string]any{"session": ms.Snapshot()}, nil
	})
}

func (c *Controller) handleSessionsResume(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId and operationId are required.", false)
	}
	canonical := map[string]string{"sessionId": p.SessionID}

	return c.withIdempotency(cl.principal, p.OperationID, "sessions.resume", canonical, func() (any, *RPCError) {
		// Случай 1: уже управляемая сессия контроллера.
		c.mu.Lock()
		existing := c.sessions[p.SessionID]
		c.mu.Unlock()
		if existing != nil {
			snap := existing.Snapshot()
			if snap.Owner != cl.principal {
				return nil, appErr(JSONRPCAppError, ErrCodeAuthDenied, "You do not own this session.", false)
			}
			if snap.Status == SessionArchived {
				return nil, appErr(JSONRPCAppError, ErrCodeInvalidState, "Archived session cannot be resumed.", false)
			}
			_, canonPath, rpcErr := c.registry.Resolve(snap.ProjectID, cl.principal)
			if rpcErr != nil {
				return nil, rpcErr
			}
			existing.mu.Lock()
			existing.projectPath = canonPath
			existing.mu.Unlock()
			if snap.NativeID != "" && isNativeSessionHeldExternally(snap.NativeID, c.managedPIDs()) {
				return nil, appErr(JSONRPCAppError, ErrCodeSessionBusy, "Session is currently active in an external terminal; close it there before resuming.", false)
			}
			c.audit.Log(cl.principal, "sessions.resume", snap.ProjectID, snap.SessionID, p.OperationID, "ok", "managed")
			return map[string]any{"session": existing.Snapshot()}, nil
		}

		// Случай 2: импорт/возобновление найденной нативной сессии ("native:<agent>:<projectId>:<nativeId>").
		if !strings.HasPrefix(p.SessionID, "native:") {
			return nil, appErr(JSONRPCAppError, ErrCodeSessionNotFound, "Session not found.", false)
		}
		parts := strings.SplitN(p.SessionID, ":", 4)
		if len(parts) != 4 {
			return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Malformed native session reference.", false)
		}
		agentID, projectID, nativeID := parts[1], parts[2], parts[3]
		projCfg, canonPath, rpcErr := c.registry.Resolve(projectID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		ad, ok := c.adapters[agentID]
		if !ok || !ad.Capabilities().Resume {
			return nil, appErr(JSONRPCAppError, ErrCodeCapabilityUnsupported, "Resume is not supported for this agent.", false)
		}
		if isNativeSessionHeldExternally(nativeID, c.managedPIDs()) {
			return nil, appErr(JSONRPCAppError, ErrCodeSessionBusy, "External session is currently active outside Remote Control; refusing duplicate attach.", false)
		}

		// Проверяем, не создана ли уже управляемая обёртка для этого nativeID.
		c.mu.Lock()
		for _, s := range c.sessions {
			sn := s.Snapshot()
			if sn.Owner == cl.principal && sn.AgentID == agentID && sn.NativeID == nativeID {
				c.mu.Unlock()
				return map[string]any{"session": sn}, nil
			}
		}
		c.mu.Unlock()

		title := "Resumed Session"
		for _, sv := range ad.DiscoverSavedSessions(canonPath) {
			if sv.NativeID == nativeID && sv.Title != "" {
				title = sv.Title
				break
			}
		}
		info := ad.Info()
		now := nowISO()
		meta := SessionMeta{
			SessionID:      newID("sess"),
			NativeID:       nativeID,
			ProjectID:      projCfg.ID,
			ProjectName:    projCfg.Name,
			AgentID:        ad.ID(),
			AdapterVersion: info.Version,
			Title:          title,
			Owner:          cl.principal,
			Status:         SessionIdle,
			SessionType:    SessionTypeManagedIdle,
			CreatedAt:      now,
			UpdatedAt:      now,
			FirstSeq:       1,
			Capabilities:   ad.Capabilities(),
		}
		ms, err := NewManagedSession(meta, canonPath)
		if err != nil {
			return nil, appErr(JSONRPCInternalError, ErrCodeInternal, "Failed to initialize resumed session store.", true)
		}
		c.mu.Lock()
		c.sessions[meta.SessionID] = ms
		c.mu.Unlock()

		ms.Emit(EvSessionUpdated, map[string]any{"session": ms.Snapshot()})
		c.audit.Log(cl.principal, "sessions.resume", projCfg.ID, meta.SessionID, p.OperationID, "ok", "native:"+nativeID)
		return map[string]any{"session": ms.Snapshot()}, nil
	})
}

func (c *Controller) handleSessionsSubscribe(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID string `json:"sessionId"`
		AfterSeq  int64  `json:"afterSeq"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId is required.", false)
	}
	ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}

	cl.mu.Lock()
	if cl.subCount >= MaxSubscriptionsPerClient {
		cl.mu.Unlock()
		return nil, appErr(JSONRPCAppError, ErrCodeResourceLimit, "Maximum concurrent session subscriptions exceeded.", false)
	}
	cl.subCount++
	cl.mu.Unlock()

	snap, replay, gap, subErr := ms.Subscribe(cl, p.AfterSeq)
	if subErr != nil {
		cl.mu.Lock()
		cl.subCount--
		cl.mu.Unlock()
		return nil, subErr
	}
	return map[string]any{
		"session":          snap,
		"events":           replay,
		"historyGap":       gap,
		"pendingApprovals": ms.PendingApprovals(),
	}, nil
}

func (c *Controller) handleSessionsUnsubscribe(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID string `json:"sessionId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId is required.", false)
	}
	ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}
	ms.Unsubscribe(cl)
	cl.mu.Lock()
	if cl.subCount > 0 {
		cl.subCount--
	}
	cl.mu.Unlock()
	return map[string]any{"unsubscribed": true}, nil
}

func (c *Controller) handleMessagesList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID string `json:"sessionId"`
		Cursor    string `json:"cursor"`
		Limit     int    `json:"limit"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId is required.", false)
	}
	ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}
	items, nextCursor := ms.ListMessages(p.Cursor, p.Limit)
	return map[string]any{
		"items":      items,
		"nextCursor": nextCursor,
	}, nil
}

func (c *Controller) ensureProcessLocked(ms *ManagedSession) (AgentProcess, *RPCError) {
	if ms.proc != nil {
		return ms.proc, nil
	}
	_, canonPath, rpcErr := c.registry.Resolve(ms.meta.ProjectID, ms.meta.Owner)
	if rpcErr != nil {
		return nil, rpcErr
	}
	ms.projectPath = canonPath
	ad, ok := c.adapters[ms.meta.AgentID]
	if !ok {
		return nil, appErr(JSONRPCAppError, ErrCodeCapabilityUnsupported, "Unknown agent adapter.", false)
	}

	cb := SessionCallbacks{
		OnNativeID: func(nativeID string) {
			ms.mu.Lock()
			if ms.meta.NativeID != nativeID {
				ms.meta.NativeID = nativeID
				ms.saveMetaLocked()
			}
			ms.mu.Unlock()
		},
		Emit: func(evType string, payload map[string]any) SessionEvent {
			return ms.Emit(evType, payload)
		},
		OnApproval: func(ap *ApprovalItem) {
			ms.mu.Lock()
			ap.SessionID = ms.meta.SessionID
			ap.ProjectID = ms.meta.ProjectID
			ms.approvals[ap.ApprovalID] = ap
			if ms.meta.ActiveTurn != nil {
				ms.meta.ActiveTurn.Status = TurnWaitingForApproval
			}
			ms.saveMetaLocked()
			ms.emitLocked(EvApprovalRequested, map[string]any{
				"approvalId": ap.ApprovalID,
				"turnId":     ap.TurnID,
				"agentId":    ap.AgentID,
				"projectId":  ap.ProjectID,
				"kind":       ap.Kind,
				"title":      ap.Title,
				"toolName":   ap.ToolName,
				"command":    ap.Command,
				"path":       ap.Path,
				"reason":     ap.Reason,
				"decisions":  ap.Decisions,
				"status":     "pending",
				"expiresAt":  ap.ExpiresAt,
			})
			ms.mu.Unlock()
		},
		CancelAppr: func(nativeReqID string) {
			ms.mu.Lock()
			for _, ap := range ms.approvals {
				if ap.NativeReqID == nativeReqID && ap.Status == "pending" {
					ap.Status = "expired"
					ap.ResolvedAt = nowISO()
					ms.emitLocked(EvApprovalResolved, map[string]any{
						"approvalId": ap.ApprovalID,
						"turnId":     ap.TurnID,
						"status":     "expired",
					})
				}
			}
			ms.mu.Unlock()
		},
		OnTurnDone: func(turnID, finalStatus, errMsg string) {
			c.finishTurnAndAdvanceQueue(ms, turnID, finalStatus, errMsg)
		},
		OnProcExit: func(err error) {
			ms.mu.Lock()
			ms.proc = nil
			for _, ap := range ms.approvals {
				if ap.Status == "pending" {
					ap.Status = "expired"
					ap.ResolvedAt = nowISO()
					ms.emitLocked(EvApprovalResolved, map[string]any{
						"approvalId": ap.ApprovalID,
						"turnId":     ap.TurnID,
						"status":     "expired",
					})
				}
			}
			ms.mu.Unlock()
		},
	}

	proc, err := ad.Spawn(canonPath, ms.meta.NativeID, ms.meta.ModelID, cb)
	if err != nil {
		return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Failed to start agent process: "+err.Error(), true)
	}
	ms.proc = proc
	return proc, nil
}

func (c *Controller) finishTurnAndAdvanceQueue(ms *ManagedSession, turnID, finalStatus, errMsg string) {
	ms.mu.Lock()
	if ms.meta.ActiveTurn != nil && ms.meta.ActiveTurn.TurnID == turnID {
		ms.meta.ActiveTurn = nil
	}
	switch finalStatus {
	case TurnInterrupted, TurnCancelled:
		ms.emitLocked(EvTurnInterrupted, map[string]any{"turnId": turnID})
	case TurnFailed:
		ms.emitLocked(EvTurnFailed, map[string]any{"turnId": turnID, "error": errMsg})
	default:
		ms.emitLocked(EvTurnCompleted, map[string]any{"turnId": turnID})
	}

	// Если в очереди есть следующий turn — запускаем его атомарно!
	if len(ms.queue) > 0 {
		next := ms.queue[0]
		ms.queue = ms.queue[1:]
		ms.meta.QueuedCount = len(ms.queue)
		next.Status = TurnRunning
		next.StartedAt = nowISO()
		next.StartedUnix = time.Now().Unix()
		ms.meta.ActiveTurn = next
		ms.meta.Status = SessionActive
		ms.meta.SessionType = SessionTypeManagedActive
		ms.saveMetaLocked()

		proc, rpcErr := c.ensureProcessLocked(ms)
		if rpcErr != nil {
			ms.meta.ActiveTurn = nil
			ms.meta.Status = SessionIdle
			ms.meta.SessionType = SessionTypeManagedIdle
			ms.emitLocked(EvTurnFailed, map[string]any{"turnId": next.TurnID, "error": rpcErr.Message})
			ms.saveMetaLocked()
			ms.mu.Unlock()
			return
		}
		ms.emitLocked(EvTurnStarted, map[string]any{"turnId": next.TurnID, "startedUnix": next.StartedUnix})
		ms.emitLocked(EvMessageCompleted, map[string]any{
			"turnId":    next.TurnID,
			"messageId": next.TurnID + ":user",
			"role":      "user",
			"text":      next.Text,
		})
		modelID := ms.meta.ModelID
		ms.mu.Unlock()
		if err := proc.StartTurn(next.TurnID, next.Text, modelID); err != nil {
			c.finishTurnAndAdvanceQueue(ms, next.TurnID, TurnFailed, err.Error())
		}
		return
	}

	if ms.meta.Status != SessionArchived {
		ms.meta.Status = SessionIdle
		ms.meta.SessionType = SessionTypeManagedIdle
	}
	ms.saveMetaLocked()
	ms.emitLocked(EvSessionUpdated, map[string]any{"session": ms.meta})
	ms.mu.Unlock()
}

func (c *Controller) handleTurnsStart(cl *rpcClient, raw json.RawMessage, allowQueue bool) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		Text        string `json:"text"`
		ModelID     string `json:"modelId"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId, text and operationId are required.", false)
	}
	text := strings.TrimSpace(p.Text)
	if text == "" || len([]rune(text)) > MaxPromptChars {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Message text must be non-empty and within allowed length.", false)
	}
	if p.ModelID != "" && !validIdentifier(p.ModelID, 200) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Invalid modelId format.", false)
	}
	methodName := "turns.start"
	if allowQueue {
		methodName = "turns.enqueue"
	}
	canonical := map[string]any{"sessionId": p.SessionID, "text": text, "modelId": p.ModelID, "queue": allowQueue}

	return c.withIdempotency(cl.principal, p.OperationID, methodName, canonical, func() (any, *RPCError) {
		ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}

		ms.mu.Lock()
		if ms.meta.Status == SessionArchived {
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeInvalidState, "Cannot send turns to an archived session.", false)
		}
		if p.ModelID != "" {
			ms.meta.ModelID = p.ModelID
		}
		if ms.meta.Title == "" {
			ms.meta.Title = truncateUTF8(firstLine(text), 65)
		}

		if ms.meta.ActiveTurn != nil {
			if !allowQueue {
				ms.mu.Unlock()
				return nil, appErr(JSONRPCAppError, ErrCodeSessionBusy, "Session already has a running turn. Use turns.enqueue or wait for completion.", true)
			}
			if len(ms.queue) >= 8 {
				ms.mu.Unlock()
				return nil, appErr(JSONRPCAppError, ErrCodeResourceLimit, "Session turn queue is full.", false)
			}
			queued := &TurnRecord{
				TurnID: newID("turn"),
				Text:   text,
				Status: TurnQueued,
			}
			ms.queue = append(ms.queue, queued)
			ms.meta.QueuedCount = len(ms.queue)
			ms.saveMetaLocked()
			ms.emitLocked(EvTurnQueued, map[string]any{"turnId": queued.TurnID, "position": len(ms.queue)})
			ms.mu.Unlock()
			c.audit.Log(cl.principal, methodName, ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, "queued", queued.TurnID)
			return map[string]any{
				"accepted": true,
				"turnId":   queued.TurnID,
				"status":   TurnQueued,
			}, nil
		}

		proc, procErr := c.ensureProcessLocked(ms)
		if procErr != nil {
			ms.mu.Unlock()
			return nil, procErr
		}

		turn := &TurnRecord{
			TurnID:      newID("turn"),
			Text:        text,
			Status:      TurnRunning,
			StartedAt:   nowISO(),
			StartedUnix: time.Now().Unix(),
		}
		ms.meta.ActiveTurn = turn
		ms.meta.Status = SessionActive
		ms.meta.SessionType = SessionTypeManagedActive
		ms.saveMetaLocked()
		ms.emitLocked(EvTurnStarted, map[string]any{
			"turnId":      turn.TurnID,
			"startedUnix": turn.StartedUnix,
		})
		ms.emitLocked(EvMessageCompleted, map[string]any{
			"turnId":    turn.TurnID,
			"messageId": turn.TurnID + ":user",
			"role":      "user",
			"text":      text,
		})
		modelID := ms.meta.ModelID
		projID := ms.meta.ProjectID
		sessID := ms.meta.SessionID
		ms.mu.Unlock()

		if err := proc.StartTurn(turn.TurnID, text, modelID); err != nil {
			c.finishTurnAndAdvanceQueue(ms, turn.TurnID, TurnFailed, err.Error())
			return nil, appErr(JSONRPCAppError, ErrCodeAgentUnavailable, "Failed to dispatch turn to agent: "+err.Error(), true)
		}

		c.audit.Log(cl.principal, methodName, projID, sessID, p.OperationID, "started", turn.TurnID)
		return map[string]any{
			"accepted": true,
			"turnId":   turn.TurnID,
			"status":   TurnRunning,
		}, nil
	})
}

func (c *Controller) handleTurnsSteer(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		TurnID      string `json:"turnId"`
		Text        string `json:"text"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" || p.TurnID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId, turnId, text and operationId are required.", false)
	}
	text := strings.TrimSpace(p.Text)
	if text == "" || len([]rune(text)) > MaxPromptChars {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Steer text must be non-empty.", false)
	}
	canonical := map[string]string{"sessionId": p.SessionID, "turnId": p.TurnID, "text": text}

	return c.withIdempotency(cl.principal, p.OperationID, "turns.steer", canonical, func() (any, *RPCError) {
		ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		ms.mu.Lock()
		if !ms.meta.Capabilities.Steer {
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeCapabilityUnsupported, "Active turn steering is not supported by this agent.", false)
		}
		if ms.meta.ActiveTurn == nil || ms.meta.ActiveTurn.TurnID != p.TurnID || ms.proc == nil {
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeInvalidState, "Target turn is no longer active.", false)
		}
		proc := ms.proc
		ms.emitLocked(EvMessageCompleted, map[string]any{
			"turnId":    p.TurnID,
			"messageId": newID("steermsg"),
			"role":      "user",
			"text":      text,
		})
		ms.mu.Unlock()

		if err := proc.SteerTurn(p.TurnID, text); err != nil {
			return nil, appErr(JSONRPCAppError, ErrCodeInvalidState, "Failed to steer active turn: "+err.Error(), false)
		}
		c.audit.Log(cl.principal, "turns.steer", ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, "ok", p.TurnID)
		return map[string]any{"steered": true, "turnId": p.TurnID}, nil
	})
}

func (c *Controller) handleTurnsInterrupt(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		TurnID      string `json:"turnId"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" || p.TurnID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId, turnId and operationId are required.", false)
	}
	canonical := map[string]string{"sessionId": p.SessionID, "turnId": p.TurnID}

	return c.withIdempotency(cl.principal, p.OperationID, "turns.interrupt", canonical, func() (any, *RPCError) {
		ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		ms.mu.Lock()
		// Если отменяется turn из очереди — удаляем только его, не трогая активный turn (A14)!
		for idx, q := range ms.queue {
			if q.TurnID == p.TurnID {
				ms.queue = append(ms.queue[:idx], ms.queue[idx+1:]...)
				ms.meta.QueuedCount = len(ms.queue)
				ms.saveMetaLocked()
				ms.emitLocked(EvTurnInterrupted, map[string]any{"turnId": p.TurnID})
				ms.mu.Unlock()
				c.audit.Log(cl.principal, "turns.interrupt", ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, "dequeued", p.TurnID)
				return map[string]any{"interrupted": true, "turnId": p.TurnID}, nil
			}
		}
		if ms.meta.ActiveTurn == nil || ms.meta.ActiveTurn.TurnID != p.TurnID {
			ms.mu.Unlock()
			return map[string]any{"interrupted": false, "turnId": p.TurnID}, nil
		}
		proc := ms.proc
		ms.mu.Unlock()

		if proc != nil {
			_ = proc.InterruptTurn(p.TurnID)
		}
		c.audit.Log(cl.principal, "turns.interrupt", ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, "ok", p.TurnID)
		return map[string]any{"interrupted": true, "turnId": p.TurnID}, nil
	})
}

func (c *Controller) handleApprovalsList(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID string `json:"sessionId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId is required.", false)
	}
	ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
	if rpcErr != nil {
		return nil, rpcErr
	}
	return map[string]any{"approvals": ms.PendingApprovals()}, nil
}

func (c *Controller) handleApprovalsRespond(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		ApprovalID  string `json:"approvalId"`
		Decision    string `json:"decision"` // "allow" | "deny"
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" || p.ApprovalID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId, approvalId, decision and operationId are required.", false)
	}
	if p.Decision != "allow" && p.Decision != "deny" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "decision must be 'allow' or 'deny'.", false)
	}
	canonical := map[string]string{"sessionId": p.SessionID, "approvalId": p.ApprovalID, "decision": p.Decision}

	return c.withIdempotency(cl.principal, p.OperationID, "approvals.respond", canonical, func() (any, *RPCError) {
		ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}

		ms.mu.Lock()
		ap, exists := ms.approvals[p.ApprovalID]
		if !exists || ap.Status != "pending" {
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeApprovalExpired, "Approval request is no longer pending.", false)
		}
		if exp, err := time.Parse(time.RFC3339Nano, ap.ExpiresAt); err == nil && time.Now().UTC().After(exp) {
			ap.Status = "expired"
			ap.ResolvedAt = nowISO()
			ms.emitLocked(EvApprovalResolved, map[string]any{
				"approvalId": ap.ApprovalID,
				"turnId":     ap.TurnID,
				"status":     "expired",
			})
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeApprovalExpired, "Approval request has expired.", false)
		}
		proc := ms.proc
		if proc == nil {
			ap.Status = "expired"
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeApprovalExpired, "Agent process is no longer active.", false)
		}
		resolvedStatus := "denied"
		if p.Decision == "allow" {
			resolvedStatus = "approved"
		}
		ap.Status = resolvedStatus
		ap.ResolvedAt = nowISO()
		if ms.meta.ActiveTurn != nil && ms.meta.ActiveTurn.Status == TurnWaitingForApproval {
			ms.meta.ActiveTurn.Status = TurnRunning
		}
		apCopy := *ap
		ms.emitLocked(EvApprovalResolved, map[string]any{
			"approvalId": ap.ApprovalID,
			"turnId":     ap.TurnID,
			"status":     resolvedStatus,
			"decision":   p.Decision,
		})
		ms.saveMetaLocked()
		ms.mu.Unlock()

		if err := proc.RespondApproval(&apCopy, p.Decision); err != nil {
			return nil, appErr(JSONRPCAppError, ErrCodeApprovalExpired, "Failed to deliver decision to agent: "+err.Error(), false)
		}
		c.audit.Log(cl.principal, "approvals.respond", ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, resolvedStatus, p.ApprovalID)
		return map[string]any{
			"approvalId": apCopy.ApprovalID,
			"status":     resolvedStatus,
		}, nil
	})
}

func (c *Controller) handleSessionsArchive(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		SessionID   string `json:"sessionId"`
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || p.SessionID == "" {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "sessionId and operationId are required.", false)
	}
	canonical := map[string]string{"sessionId": p.SessionID}

	return c.withIdempotency(cl.principal, p.OperationID, "sessions.archive", canonical, func() (any, *RPCError) {
		ms, rpcErr := c.getOwnedSession(p.SessionID, cl.principal)
		if rpcErr != nil {
			return nil, rpcErr
		}
		ms.mu.Lock()
		if ms.meta.ActiveTurn != nil {
			ms.mu.Unlock()
			return nil, appErr(JSONRPCAppError, ErrCodeSessionBusy, "Interrupt the running turn before archiving the session.", false)
		}
		proc := ms.proc
		ms.proc = nil
		ms.queue = nil
		ms.meta.QueuedCount = 0
		ms.meta.Status = SessionArchived
		ms.meta.SessionType = SessionTypeArchived
		ms.saveMetaLocked()
		ms.emitLocked(EvSessionUpdated, map[string]any{"session": ms.meta})
		ms.mu.Unlock()

		if proc != nil {
			_ = proc.Close()
		}
		c.audit.Log(cl.principal, "sessions.archive", ms.meta.ProjectID, ms.meta.SessionID, p.OperationID, "ok", "")
		return map[string]any{"archived": true, "session": ms.Snapshot()}, nil
	})
}

func (c *Controller) handleOperationsGet(cl *rpcClient, raw json.RawMessage) (any, *RPCError) {
	var p struct {
		OperationID string `json:"operationId"`
	}
	if json.Unmarshal(raw, &p) != nil || !validIdentifier(p.OperationID, 128) {
		return nil, appErr(JSONRPCInvalidParams, ErrCodeInvalidParams, "Valid operationId is required.", false)
	}
	rec, ok := c.ops.Get(cl.principal, p.OperationID)
	if !ok {
		return map[string]any{"found": false, "operationId": p.OperationID}, nil
	}
	var parsedResult any
	if len(rec.Result) > 0 {
		_ = json.Unmarshal(rec.Result, &parsedResult)
	}
	return map[string]any{
		"found":       true,
		"operationId": rec.OperationID,
		"method":      rec.Method,
		"status":      rec.Status,
		"result":      parsedResult,
		"error":       rec.Error,
		"createdAt":   rec.CreatedAt,
		"updatedAt":   rec.UpdatedAt,
	}, nil
}
