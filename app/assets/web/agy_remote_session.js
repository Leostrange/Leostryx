(() => {
  "use strict";

  const key = "leostryx.remoteControl.demo.v1";
  const projects = [
    {id: "demo-web", name: "Demo Workspace"},
    {id: "demo-api", name: "Demo API"}
  ];
  const agents = [
    {id: "claude", name: "Claude Code", model: "Sonnet · Demo"},
    {id: "codex", name: "Codex", model: "Codex · Demo"},
    {id: "opencode", name: "OpenCode", model: "OpenCode · Demo"}
  ];

  function identifier() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function view(sessionId) {
    return {sessionId, seq: 0, timeline: [], turns: new Map(), entries: new Map(), active: null, last: null};
  }

  function apply(state, event) {
    if (event.sessionId !== state.sessionId || event.seq <= state.seq) return false;
    if (!Number.isSafeInteger(event.seq) || event.seq !== state.seq + 1) throw new Error("HISTORY_GAP");
    const data = event.payload;
    const type = event.type;
    if (type === "turn.started") {
      const turn = {id: data.turnId, status: "running", elapsed: 0, startedAt: event.timestamp};
      state.turns.set(turn.id, turn);
      state.active = turn;
    } else if (type === "turn.completed" || type === "turn.interrupted" || type === "turn.failed") {
      const turn = state.turns.get(data.turnId);
      if (turn) {
        turn.status = type.slice(5);
        turn.elapsed = Math.max(0, event.timestamp - turn.startedAt);
        if (state.active === turn) state.active = null;
        state.last = turn;
      }
      for (const entry of state.timeline) {
        if (entry.turnId !== data.turnId) continue;
        if (entry.kind === "tool" && entry.status === "running") entry.status = turn?.status || "interrupted";
        if (entry.kind === "message" && entry.status === "streaming") entry.status = turn?.status || "interrupted";
        if (entry.kind === "approval" && entry.status === "pending") entry.status = "expired";
      }
    } else {
      const kind = type.split(".")[0];
      const id = data.messageId || data.stepId || data.approvalId;
      if (id && ["message", "tool", "approval"].includes(kind)) {
        let entry = state.entries.get(id);
        if (!entry) {
          entry = {id, kind, turnId: data.turnId, text: ""};
          state.entries.set(id, entry);
          state.timeline.push(entry);
        }
        if (type === "message.delta") entry.text += data.text || "";
        else if (typeof data.text === "string") entry.text = data.text;
        if (data.role) entry.role = data.role;
        if (data.label) entry.label = data.label;
        if (data.deadline) entry.deadline = data.deadline;
        entry.status = data.status || entry.status;
        if (kind === "approval" && state.active?.id === data.turnId) {
          state.active.status = entry.status === "pending" ? "waiting_for_approval" : "running";
        }
      }
    }
    state.seq = event.seq;
    return true;
  }

  function createDemo(storage = localStorage, now = Date.now) {
    const raw = storage.getItem(key);
    let state = raw ? JSON.parse(raw) : {sessions: [], selected: null};
    function transact(action) {
      const before = JSON.stringify(state);
      try {
        const result = action();
        const next = JSON.stringify(state);
        if (next.length > 1_500_000) throw new Error("DEMO_STORAGE_LIMIT");
        storage.setItem(key, next);
        return result;
      } catch (problem) {
        state = JSON.parse(before);
        throw problem;
      }
    }
    function get(id) {
      const session = state.sessions.find(item => item.id === id);
      if (!session) throw new Error("SESSION_NOT_FOUND");
      return session;
    }
    function emit(session, timestamp, type, payload) {
      const seq = session.events.length + 1;
      session.events.push({sessionId: session.id, seq, eventId: session.id + ":" + seq, timestamp, type, payload});
    }
    function close(session, when, type) {
      emit(session, when, type, {turnId: session.job.id});
      session.job = null;
    }
    function tool(session, at, suffix, label, finished) {
      const job = session.job;
      emit(session, at, finished ? "tool.completed" : "tool.started", {
        turnId: job.id, stepId: job.id + ":" + suffix, label, status: finished ? "completed" : "running"
      });
    }
    function message(session, at, role, text) {
      const job = session.job;
      emit(session, at, "message.completed", {
        turnId: job.id, messageId: job.id + ":" + role, role, text, status: "completed"
      });
    }
    function advance(session, at) {
      if (!session.job || session.job.due > at) return;
      transact(() => {
        while (session.job && session.job.due <= at) {
          const job = session.job;
          const when = job.due;
          if (job.stage === "inspect") {
            tool(session, when, "inspect", "inspect", true);
            tool(session, when, "logs", "logs", false);
            job.stage = "approval";
            job.due += 700;
          } else if (job.stage === "approval") {
            tool(session, when, "logs", "logs", true);
            message(session, when, "assistant",
              job.ru ? "Посмотрел структуру проекта и журнал в демо-среде. Можно продолжить проверкой тестов."
                     : "I reviewed the project structure and logs in the demo. The next step is running tests.");
            job.stage = "wait";
            job.due += 90000;
            emit(session, when, "approval.requested", {turnId: job.id, approvalId: job.id + ":approval",
              label: "tests", status: "pending", deadline: job.due});
          } else if (job.stage === "wait") {
            emit(session, when, "approval.resolved", {
              turnId: job.id, approvalId: job.id + ":approval", status: "expired"
            });
            close(session, when, "turn.interrupted");
          } else if (job.stage === "tests") {
            tool(session, when, "tests", "tests", true);
            const response = {turnId: job.id, messageId: job.id + ":result", role: "assistant", status: "streaming"};
            emit(session, when, "message.started", response);
            job.stage = "reply";
            job.part = 0;
            job.due += 400;
          } else {
            const chunks = job.ru
              ? ["Демо-проверка завершилась.\n\n", "В примере прошли **3 теста**.\n\n", "Ход работы сохранён в истории этой сессии."]
              : ["The demo check finished.\n\n", "**3 example tests** passed.\n\n", "Progress is saved in this session history."];
            const response = {turnId: job.id, messageId: job.id + ":result", role: "assistant"};
            if (job.part < chunks.length) {
              emit(session, when, "message.delta", {...response, text: chunks[job.part++]});
              job.due += 450;
            } else {
              emit(session, when, "message.completed", {...response, text: chunks.join(""), status: "completed"});
              close(session, when, "turn.completed");
            }
          }
        }
      });
    }

    return {
      projects, agents,
      lastSession: () => state.selected,
      list(projectId, agentId) {
        return state.sessions.filter(item => item.projectId === projectId && item.agentId === agentId)
          .map(({id, title, projectId, agentId}) => ({id, title, projectId, agentId}));
      },
      summary(id) {
        const {title, projectId, agentId} = get(id);
        return {id, title, projectId, agentId};
      },
      select(id) {
        if (id) get(id);
        transact(() => { state.selected = id; });
      },
      create(projectId, agentId) {
        if (!projects.some(item => item.id === projectId) || !agents.some(item => item.id === agentId)) {
          throw new Error("INVALID_SELECTION");
        }
        if (state.sessions.length >= 16) throw new Error("DEMO_SESSION_LIMIT");
        const id = identifier();
        transact(() => {
          state.sessions.push({id, projectId, agentId, title: "", events: [], operations: {}, job: null});
          state.selected = id;
        });
        return id;
      },
      replay(id, afterSeq) {
        const session = get(id);
        advance(session, now());
        return session.events.slice(afterSeq);
      },
      start(id, rawText, operationId, russian) {
        const session = get(id);
        const timestamp = now();
        const text = rawText.trim();
        if (!text || text.length > 10000) throw new Error("INVALID_TEXT");
        if (Object.hasOwn(session.operations, operationId)) {
          const operation = session.operations[operationId];
          if (operation.text !== text) throw new Error("OPERATION_CONFLICT");
          return operation.turnId;
        }
        advance(session, timestamp);
        if (session.job) throw new Error("SESSION_BUSY");
        if (Object.keys(session.operations).length >= 24) throw new Error("DEMO_TURN_LIMIT");
        const turnId = identifier();
        transact(() => {
          session.operations[operationId] = {text, turnId};
          session.job = {id: turnId, stage: "inspect", due: timestamp + 650, ru: russian};
          if (!session.title) session.title = text.replace(/\s+/g, " ").slice(0, 55);
          emit(session, timestamp, "turn.started", {turnId});
          message(session, timestamp, "user", text);
          tool(session, timestamp, "inspect", "inspect", false);
        });
        return turnId;
      },
      respond(id, approvalId, allow) {
        const session = get(id);
        const timestamp = now();
        advance(session, timestamp);
        const job = session.job;
        if (job?.stage !== "wait" || job.id + ":approval" !== approvalId) throw new Error("APPROVAL_EXPIRED");
        transact(() => {
          emit(session, timestamp, "approval.resolved", {turnId: job.id, approvalId, status: allow ? "approved" : "denied"});
          if (allow) {
            tool(session, timestamp, "tests", "tests", false);
            job.stage = "tests";
            job.due = timestamp + 1400;
          } else close(session, timestamp, "turn.interrupted");
        });
      },
      stop(id, turnId) {
        const session = get(id);
        const timestamp = now();
        advance(session, timestamp);
        if (session.job?.id !== turnId) return false;
        transact(() => close(session, timestamp, "turn.interrupted"));
        return true;
      }
    };
  }

  window.__agyRemoteSession = {createDemo, view, apply, identifier};
})();
