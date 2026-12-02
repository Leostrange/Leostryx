package main

import (
	"bufio"
	"encoding/json"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// writeFakeClaude создаёт исполняемый mock-скрипт, эмулирующий реальный протокол
// Claude Code CLI (--input-format stream-json --output-format stream-json --permission-prompt-tool stdio --include-partial-messages).
func writeFakeClaude(t *testing.T, dir string) string {
	t.Helper()
	pyBin, err := exec.LookPath("python3")
	if err != nil {
		t.Skip("python3 not available")
	}
	script := "#!" + pyBin + "\n" + `import json, sys, time

if "--version" in sys.argv:
    print("2.1.265 (Claude Code)")
    sys.exit(0)

session_id = "84afb479-17ae-49af-8f2b-666ac2530c3a"
for a in sys.argv:
    if a.startswith("--resume="):
        session_id = a.split("=", 1)[1]

def emit(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()

pending_approval = False

while True:
    raw = sys.stdin.readline()
    if not raw:
        break
    raw = raw.strip()
    if not raw:
        continue
    msg = json.loads(raw)
    mtype = msg.get("type")
    if mtype == "control_request":
        req = msg.get("request", {})
        sub = req.get("subtype")
        req_id = msg.get("request_id")
        if sub == "initialize":
            emit({
                "type": "control_response",
                "response": {
                    "subtype": "success",
                    "request_id": req_id,
                    "response": {
                        "models": [
                            {"value": "claude-sonnet-4-5", "displayName": "Claude Sonnet 4.5", "isDefault": True},
                            {"value": "claude-opus-4-5", "displayName": "Claude Opus 4.5", "isDefault": False}
                        ]
                    }
                }
            })
        elif sub == "interrupt":
            emit({
                "type": "control_response",
                "response": {"subtype": "success", "request_id": req_id, "response": {}}
            })
            emit({
                "type": "result",
                "subtype": "success",
                "session_id": session_id,
                "is_error": False,
                "terminal_reason": "aborted_streaming",
                "result": ""
            })
        elif sub == "set_model":
            emit({
                "type": "control_response",
                "response": {"subtype": "success", "request_id": req_id, "response": {}}
            })
    elif mtype == "user":
        content = msg.get("message", {}).get("content", "")
        emit({"type": "system", "subtype": "init", "session_id": session_id, "model": "claude-sonnet-4-5"})
        if "WAIT_FOR_INTERRUPT" in content:
            emit({"type": "stream_event", "session_id": session_id, "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Working..."}}})
            continue
        if "NEED_APPROVAL" in content:
            pending_approval = True
            emit({
                "type": "control_request",
                "request_id": "cli_appr_1",
                "request": {
                    "subtype": "can_use_tool",
                    "tool_name": "Bash",
                    "title": "Run test suite",
                    "input": {"command": "pytest -q", "description": "Run tests"}
                }
            })
            continue
        # Обычный ход со стримингом и вызовом инструмента
        emit({
            "type": "assistant",
            "session_id": session_id,
            "message": {
                "content": [
                    {"type": "tool_use", "id": "toolu_1", "name": "Read", "input": {"file_path": "README.md"}}
                ]
            }
        })
        emit({
            "type": "user",
            "session_id": session_id,
            "message": {
                "content": [
                    {"type": "tool_result", "tool_use_id": "toolu_1", "is_error": False}
                ]
            }
        })
        for chunk in ["Анализирую ", "проект: ", content]:
            emit({
                "type": "stream_event",
                "session_id": session_id,
                "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": chunk}}
            })
        emit({
            "type": "result",
            "subtype": "success",
            "session_id": session_id,
            "is_error": False,
            "terminal_reason": "completed",
            "result": "Анализирую проект: " + content,
            "usage": {"input_tokens": 100, "output_tokens": 25},
            "total_cost_usd": 0.0025
        })
    elif mtype == "control_response" and pending_approval:
        pending_approval = False
        resp = msg.get("response", {}).get("response", {})
        beh = resp.get("behavior")
        if beh == "allow":
            assert isinstance(resp.get("updatedInput"), dict), "updatedInput must be a dict!"
            emit({"type": "stream_event", "session_id": session_id, "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Approved and executed!"}}})
            emit({"type": "result", "subtype": "success", "session_id": session_id, "is_error": False, "terminal_reason": "completed", "result": "Approved and executed!"})
        else:
            emit({"type": "stream_event", "session_id": session_id, "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Command was denied by user."}}})
            emit({"type": "result", "subtype": "success", "session_id": session_id, "is_error": False, "terminal_reason": "completed", "result": "Command was denied by user."})
`
	p := filepath.Join(dir, "fake-claude")
	if err := os.WriteFile(p, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

// writeFakeCodex эмулирует протокол Codex App Server (БЕЗ поля "jsonrpc":"2.0" в ответах сервера, как в codex-rs!).
func writeFakeCodex(t *testing.T, dir string) string {
	t.Helper()
	pyBin, err := exec.LookPath("python3")
	if err != nil {
		t.Skip("python3 not available")
	}
	script := "#!" + pyBin + "\n" + `import json, sys

if "--version" in sys.argv:
    print("codex-cli 0.42.0")
    sys.exit(0)

def emit(obj):
    # Намеренно БЕЗ "jsonrpc": "2.0", как в настоящем codex-rs/app-server-protocol/src/rpc.rs!
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()

thread_id = "0195f000-1111-2222-3333-444455556666"
active_turn = "codex-turn-1"
waiting_approval_turn = None

while True:
    raw = sys.stdin.readline()
    if not raw:
        break
    raw = raw.strip()
    if not raw:
        continue
    msg = json.loads(raw)
    req_id = msg.get("id")
    method = msg.get("method", "")
    params = msg.get("params") or {}

    # Ответ клиента на серверный запрос approval (есть id и result, нет method)
    if req_id is not None and method == "" and "result" in msg:
        dec = msg["result"].get("decision")
        txt = "Codex command accepted!" if dec == "accept" else "Codex command declined."
        emit({"method": "item/agentMessage/delta", "params": {"threadId": thread_id, "turnId": active_turn, "itemId": "m1", "delta": txt}})
        emit({"method": "item/completed", "params": {"threadId": thread_id, "turnId": active_turn, "item": {"type": "agentMessage", "id": "m1", "text": txt}}})
        emit({"method": "turn/completed", "params": {"threadId": thread_id, "turn": {"id": active_turn, "status": "completed"}}})
        continue

    if method == "initialize":
        emit({"id": req_id, "result": {"userAgent": "codex_cli_rs/0.42.0", "platformOs": "linux"}})
    elif method == "initialized":
        pass
    elif method == "model/list":
        emit({"id": req_id, "result": {
            "data": [
                {"id": "gpt-5-codex", "model": "gpt-5-codex", "displayName": "GPT-5 Codex", "hidden": False, "isDefault": True}
            ],
            "nextCursor": None
        }})
    elif method == "thread/list":
        emit({"id": req_id, "result": {
            "data": [
                {"id": "saved-codex-thread-99", "name": "Saved Refactor Thread", "preview": "Fix tests", "createdAt": 1730000000, "updatedAt": 1730000500}
            ],
            "nextCursor": None
        }})
    elif method in ("thread/start", "thread/resume"):
        tid = params.get("threadId") or thread_id
        thread_id = tid
        emit({"id": req_id, "result": {"thread": {"id": thread_id, "status": {"type": "idle"}}}})
    elif method == "turn/start":
        text = (params.get("input") or [{}])[0].get("text", "")
        emit({"id": req_id, "result": {"turn": {"id": active_turn, "status": "inProgress"}}})
        emit({"method": "turn/started", "params": {"threadId": thread_id, "turn": {"id": active_turn}}})
        if "CODEX_APPROVAL" in text:
            emit({"id": 777, "method": "item/commandExecution/requestApproval", "params": {
                "threadId": thread_id, "turnId": active_turn, "itemId": "cmd1", "command": "go test ./...", "cwd": params.get("cwd", "")
            }})
        elif "CODEX_WAIT" in text:
            emit({"method": "item/agentMessage/delta", "params": {"threadId": thread_id, "turnId": active_turn, "itemId": "m_wait", "delta": "Starting..."}})
        else:
            emit({"method": "item/started", "params": {"threadId": thread_id, "turnId": active_turn, "item": {"type": "commandExecution", "id": "c1", "command": "ls -la"}}})
            emit({"method": "item/completed", "params": {"threadId": thread_id, "turnId": active_turn, "item": {"type": "commandExecution", "id": "c1", "command": "ls -la", "status": "completed", "aggregatedOutput": "ok"}}})
            reply = "Codex reply: " + text
            emit({"method": "item/agentMessage/delta", "params": {"threadId": thread_id, "turnId": active_turn, "itemId": "m1", "delta": reply}})
            emit({"method": "item/completed", "params": {"threadId": thread_id, "turnId": active_turn, "item": {"type": "agentMessage", "id": "m1", "text": reply}}})
            emit({"method": "turn/completed", "params": {"threadId": thread_id, "turn": {"id": active_turn, "status": "completed"}}})
    elif method == "turn/steer":
        steer_txt = (params.get("input") or [{}])[0].get("text", "")
        emit({"id": req_id, "result": {"turnId": active_turn}})
        emit({"method": "item/agentMessage/delta", "params": {"threadId": thread_id, "turnId": active_turn, "itemId": "m_wait", "delta": " Steered: " + steer_txt}})
        emit({"method": "turn/completed", "params": {"threadId": thread_id, "turn": {"id": active_turn, "status": "completed"}}})
    elif method == "turn/interrupt":
        emit({"id": req_id, "result": {}})
        emit({"method": "turn/completed", "params": {"threadId": thread_id, "turn": {"id": active_turn, "status": "interrupted"}}})
`
	p := filepath.Join(dir, "fake-codex")
	if err := os.WriteFile(p, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

type testRPCConn struct {
	t      *testing.T
	conn   net.Conn
	reader *bufio.Reader
	events chan SessionEvent
	resps  map[int]RPCResponse
	nextID int
}

func dialTestController(t *testing.T, ctrl *Controller) *testRPCConn {
	t.Helper()
	sock := filepath.Join(arcDir(), newID("tsock")+".sock")
	ln, err := net.Listen("unix", sock)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = ln.Close()
		_ = os.Remove(sock)
	})
	go func() {
		if srvConn, err := ln.Accept(); err == nil {
			ctrl.ServeConn(srvConn)
		}
	}()
	c2, err := net.Dial("unix", sock)
	if err != nil {
		t.Fatal(err)
	}
	tc := &testRPCConn{
		t:      t,
		conn:   c2,
		reader: bufio.NewReaderSize(c2, 64*1024),
		events: make(chan SessionEvent, 256),
		resps:  map[int]RPCResponse{},
	}
	return tc
}

func (tc *testRPCConn) call(method string, params any) RPCResponse {
	tc.t.Helper()
	tc.nextID++
	id := tc.nextID
	req := map[string]any{
		"jsonrpc": "2.0",
		"id":      id,
		"method":  method,
		"params":  params,
	}
	raw, _ := json.Marshal(req)
	if _, err := tc.conn.Write(append(raw, '\n')); err != nil {
		tc.t.Fatalf("write %s failed: %v", method, err)
	}
	deadline := time.Now().Add(8 * time.Second)
	_ = tc.conn.SetReadDeadline(deadline)
	for {
		line, err := tc.reader.ReadBytes('\n')
		if err != nil {
			tc.t.Fatalf("read response for %s failed: %v", method, err)
		}
		var env struct {
			ID     *int            `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		_ = json.Unmarshal(line, &env)
		if env.Method == "session.event" {
			var ev SessionEvent
			if json.Unmarshal(env.Params, &ev) == nil {
				tc.events <- ev
			}
			continue
		}
		var resp RPCResponse
		if err := json.Unmarshal(line, &resp); err != nil {
			tc.t.Fatalf("unmarshal response: %v (%s)", err, string(line))
		}
		if env.ID != nil && *env.ID == id {
			return resp
		}
	}
}

func (tc *testRPCConn) waitForEvent(evType string, timeout time.Duration) SessionEvent {
	tc.t.Helper()
	deadline := time.Now().Add(timeout)
	for {
		select {
		case ev := <-tc.events:
			if ev.Type == evType {
				return ev
			}
		default:
			if time.Now().After(deadline) {
				tc.t.Fatalf("timed out waiting for event %s", evType)
			}
			_ = tc.conn.SetReadDeadline(time.Now().Add(150 * time.Millisecond))
			line, err := tc.reader.ReadBytes('\n')
			if err != nil {
				continue
			}
			var env struct {
				Method string          `json:"method"`
				Params json.RawMessage `json:"params"`
			}
			if json.Unmarshal(line, &env) == nil && env.Method == "session.event" {
				var ev SessionEvent
				if json.Unmarshal(env.Params, &ev) == nil {
					if ev.Type == evType {
						return ev
					}
					tc.events <- ev
				}
			}
		}
	}
}

func TestArcProtocolV1EndToEnd(t *testing.T) {
	// Используем tmp внутри домашнего каталога (внутренняя память с правами exec для mock-скриптов на Android!).
	homeDir, _ := os.UserHomeDir()
	tmpRoot, err := os.MkdirTemp(homeDir, ".arc-unit-*")
	if err != nil {
		t.Fatal(err)
	}
	defer os.RemoveAll(tmpRoot)

	arcHome := filepath.Join(tmpRoot, "arc-home")
	projDir := filepath.Join(tmpRoot, "sample-project")
	claudeCfg := filepath.Join(tmpRoot, "claude-cfg")
	_ = os.MkdirAll(projDir, 0o700)
	_ = os.MkdirAll(claudeCfg, 0o700)

	claudeBin := writeFakeClaude(t, tmpRoot)
	codexBin := writeFakeCodex(t, tmpRoot)

	t.Setenv("ARC_HOME", arcHome)
	t.Setenv("ARC_PROJECTS_FILE", filepath.Join(arcHome, "projects.json"))
	t.Setenv("ARC_CLAUDE_BIN", claudeBin)
	t.Setenv("ARC_CODEX_BIN", codexBin)
	t.Setenv("CLAUDE_CONFIG_DIR", claudeCfg)

	// Создадим также сохранённую нативную сессию Claude на диске для проверки A09!
	canonProj, _ := filepath.EvalSymlinks(projDir)
	sanitized := nonAlphaNumRe.ReplaceAllString(filepath.Clean(canonProj), "-")
	savedClaudeDir := filepath.Join(claudeCfg, "projects", sanitized)
	_ = os.MkdirAll(savedClaudeDir, 0o700)
	savedUUID := "11111111-2222-3333-4444-555555555555"
	_ = os.WriteFile(filepath.Join(savedClaudeDir, savedUUID+".jsonl"),
		[]byte(`{"type":"user","timestamp":"2026-11-24T10:00:00Z","message":{"role":"user","content":"Previous saved prompt"}}`+"\n"), 0o600)

	ctrl, err := NewController(arcHome)
	if err != nil {
		t.Fatal(err)
	}
	defer ctrl.Close()

	// 1. Проверка реестра проектов и защиты от симлинков (A05, A06).
	if err := ctrl.registry.Upsert(ProjectConfig{
		ID:              "agenthello",
		Name:            "AgentHello.ai",
		Description:     "API Gateway & Services",
		Path:            projDir,
		AvailableAgents: []string{"claude", "codex"},
	}); err != nil {
		t.Fatalf("register project: %v", err)
	}
	symlinkDir := filepath.Join(tmpRoot, "evil-link")
	_ = os.Symlink("/etc", symlinkDir)
	if err := ctrl.registry.Upsert(ProjectConfig{ID: "evil", Name: "Evil", Path: symlinkDir}); err == nil {
		t.Fatalf("expected symlink project registration to be rejected (A06)")
	}

	// 2. Проверка A28: несовместимая major-версия протокола блокирует операции записи.
	badClient := dialTestController(t, ctrl)
	defer badClient.conn.Close()
	initBad := badClient.call("initialize", map[string]any{"protocolVersion": "2.0", "clientVersion": "test"})
	if initBad.Error != nil {
		t.Fatalf("initialize 2.0 returned error: %+v", initBad.Error)
	}
	writeAttempt := badClient.call("sessions.create", map[string]any{
		"projectId": "agenthello", "agentId": "claude", "operationId": "op-bad-1",
	})
	if writeAttempt.Error == nil || writeAttempt.Error.Data.Code != ErrCodeProtocolIncompatible {
		t.Fatalf("expected PROTOCOL_INCOMPATIBLE on major v2 write, got: %+v", writeAttempt.Error)
	}

	// 3. Полноценный клиент Protocol v1.0.
	cl := dialTestController(t, ctrl)
	defer cl.conn.Close()

	initRes := cl.call("initialize", map[string]any{"protocolVersion": "1.0", "clientVersion": "leostryx-android-3.2"})
	if initRes.Error != nil {
		t.Fatalf("initialize failed: %+v", initRes.Error)
	}

	// Список проектов и моделей обоих агентов (A01, A11).
	projRes := cl.call("projects.list", map[string]any{})
	if projRes.Error != nil {
		t.Fatalf("projects.list: %+v", projRes.Error)
	}
	claudeModels := cl.call("models.list", map[string]any{"projectId": "agenthello", "agentId": "claude"})
	if claudeModels.Error != nil || !strings.Contains(mustJSON(claudeModels.Result), "claude-sonnet-4-5") {
		t.Fatalf("claude models.list failed: %+v / %s", claudeModels.Error, mustJSON(claudeModels.Result))
	}
	codexModels := cl.call("models.list", map[string]any{"projectId": "agenthello", "agentId": "codex"})
	if codexModels.Error != nil || !strings.Contains(mustJSON(codexModels.Result), "gpt-5-codex") {
		t.Fatalf("codex models.list failed: %+v / %s", codexModels.Error, mustJSON(codexModels.Result))
	}

	// 4. Идемпотентность sessions.create и OPERATION_CONFLICT (A17, A18).
	sCreate1 := cl.call("sessions.create", map[string]any{
		"projectId": "agenthello", "agentId": "claude", "modelId": "claude-sonnet-4-5", "operationId": "op-create-claude",
	})
	if sCreate1.Error != nil {
		t.Fatalf("sessions.create claude: %+v", sCreate1.Error)
	}
	sCreateDup := cl.call("sessions.create", map[string]any{
		"projectId": "agenthello", "agentId": "claude", "modelId": "claude-sonnet-4-5", "operationId": "op-create-claude",
	})
	if mustJSON(sCreate1.Result) != mustJSON(sCreateDup.Result) {
		t.Fatalf("idempotent retry returned different session: %s vs %s", mustJSON(sCreate1.Result), mustJSON(sCreateDup.Result))
	}
	sCreateConflict := cl.call("sessions.create", map[string]any{
		"projectId": "agenthello", "agentId": "codex", "modelId": "claude-sonnet-4-5", "operationId": "op-create-claude",
	})
	if sCreateConflict.Error == nil || sCreateConflict.Error.Data.Code != ErrCodeOperationConflict {
		t.Fatalf("expected OPERATION_CONFLICT (A18), got: %+v", sCreateConflict.Error)
	}

	claudeSessionID := extractNestedString(sCreate1.Result, "session", "sessionId")
	subRes := cl.call("sessions.subscribe", map[string]any{"sessionId": claudeSessionID, "afterSeq": 0})
	if subRes.Error != nil {
		t.Fatalf("sessions.subscribe: %+v", subRes.Error)
	}

	// 5. Claude turn + streaming + tool events (A07).
	tStart := cl.call("turns.start", map[string]any{
		"sessionId": claudeSessionID, "text": "Проверь API Gateway", "operationId": "op-turn-1",
	})
	if tStart.Error != nil {
		t.Fatalf("turns.start claude: %+v", tStart.Error)
	}
	cl.waitForEvent(EvTurnCompleted, 5*time.Second)

	// 6. Claude interactive Approval: запрос -> отключение/переподключение -> явный Allow (A12, A13, A16).
	tAppr := cl.call("turns.start", map[string]any{
		"sessionId": claudeSessionID, "text": "NEED_APPROVAL", "operationId": "op-turn-appr",
	})
	if tAppr.Error != nil {
		t.Fatalf("turns.start approval: %+v", tAppr.Error)
	}
	apprEv := cl.waitForEvent(EvApprovalRequested, 5*time.Second)
	approvalID, _ := apprEv.Payload["approvalId"].(string)
	if approvalID == "" {
		t.Fatalf("missing approvalId in event: %+v", apprEv)
	}

	// Имитируем переподключение второго клиента и проверяем, что approval НЕ подтвердился сам, а висит в pendingApprovals!
	cl2 := dialTestController(t, ctrl)
	defer cl2.conn.Close()
	cl2.call("initialize", map[string]any{"protocolVersion": "1.0", "clientVersion": "reconnect-client"})
	sub2 := cl2.call("sessions.subscribe", map[string]any{"sessionId": claudeSessionID, "afterSeq": apprEv.Seq - 1})
	if sub2.Error != nil || !strings.Contains(mustJSON(sub2.Result), approvalID) {
		t.Fatalf("reconnect subscribe missed pending approval: %+v / %s", sub2.Error, mustJSON(sub2.Result))
	}

	respAppr := cl2.call("approvals.respond", map[string]any{
		"sessionId": claudeSessionID, "approvalId": approvalID, "decision": "allow", "operationId": "op-appr-1",
	})
	if respAppr.Error != nil {
		t.Fatalf("approvals.respond failed: %+v", respAppr.Error)
	}
	cl2.waitForEvent(EvTurnCompleted, 5*time.Second)

	// 7. Codex App Server сессия + Approval + Steer + Interrupt (A08, A12, A14).
	sCodex := cl.call("sessions.create", map[string]any{
		"projectId": "agenthello", "agentId": "codex", "modelId": "gpt-5-codex", "operationId": "op-create-codex",
	})
	if sCodex.Error != nil {
		t.Fatalf("sessions.create codex: %+v", sCodex.Error)
	}
	codexSessID := extractNestedString(sCodex.Result, "session", "sessionId")
	cl.call("sessions.subscribe", map[string]any{"sessionId": codexSessID, "afterSeq": 0})

	cTurn1 := cl.call("turns.start", map[string]any{
		"sessionId": codexSessID, "text": "CODEX_APPROVAL", "operationId": "op-codex-1",
	})
	if cTurn1.Error != nil {
		t.Fatalf("codex turns.start: %+v", cTurn1.Error)
	}
	cApprEv := cl.waitForEvent(EvApprovalRequested, 5*time.Second)
	cApprID, _ := cApprEv.Payload["approvalId"].(string)
	cl.call("approvals.respond", map[string]any{
		"sessionId": codexSessID, "approvalId": cApprID, "decision": "deny", "operationId": "op-codex-deny",
	})
	cl.waitForEvent(EvTurnCompleted, 5*time.Second)

	// Codex Interrupt (A14):
	cTurnWait := cl.call("turns.start", map[string]any{
		"sessionId": codexSessID, "text": "CODEX_WAIT", "operationId": "op-codex-wait",
	})
	waitTurnID := extractTopString(cTurnWait.Result, "turnId")
	cl.waitForEvent(EvMessageDelta, 5*time.Second)
	intrRes := cl.call("turns.interrupt", map[string]any{
		"sessionId": codexSessID, "turnId": waitTurnID, "operationId": "op-codex-intr",
	})
	if intrRes.Error != nil {
		t.Fatalf("turns.interrupt failed: %+v", intrRes.Error)
	}
	cl.waitForEvent(EvTurnInterrupted, 5*time.Second)

	// 8. Обнаружение сохранённых сессий на диске и безопасное sessions.resume (A09).
	sList := cl.call("sessions.list", map[string]any{"projectId": "agenthello"})
	sListStr := mustJSON(sList.Result)
	if !strings.Contains(sListStr, savedUUID) || !strings.Contains(sListStr, "saved-codex-thread-99") {
		t.Fatalf("sessions.list did not discover saved Claude & Codex sessions: %s", sListStr)
	}
	resumed := cl.call("sessions.resume", map[string]any{
		"sessionId": "native:claude:agenthello:" + savedUUID, "operationId": "op-resume-1",
	})
	if resumed.Error != nil || extractNestedString(resumed.Result, "session", "nativeId") != savedUUID {
		t.Fatalf("sessions.resume failed: %+v / %s", resumed.Error, mustJSON(resumed.Result))
	}

	// 9. Проверка фильтрации секретов (A25) и запрета SSH_ORIGINAL_COMMAND (A03).
	redacted := redactSecrets("Error with Authorization: Bearer sk-ant-api03-supersecretvalue1234567890")
	if strings.Contains(redacted, "supersecretvalue") {
		t.Fatalf("secret redaction failed: %s", redacted)
	}
	t.Setenv("SSH_ORIGINAL_COMMAND", "scp -t /etc/passwd")
	if err := validateOriginalSSHCommand(); err == nil {
		t.Fatalf("expected SSH_ORIGINAL_COMMAND scp to be rejected (A03)")
	}
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func extractNestedString(v any, k1, k2 string) string {
	raw, _ := json.Marshal(v)
	var m map[string]map[string]any
	_ = json.Unmarshal(raw, &m)
	s, _ := m[k1][k2].(string)
	return s
}

func extractTopString(v any, k string) string {
	raw, _ := json.Marshal(v)
	var m map[string]any
	_ = json.Unmarshal(raw, &m)
	s, _ := m[k].(string)
	return s
}
