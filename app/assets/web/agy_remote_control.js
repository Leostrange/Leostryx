(() => {
  "use strict";

  const storageKey = "leostryx.remoteControl.profiles.v1";
  const profileLimit = 20;
  const ru = () => (window.__agyI18n?.getLanguage?.() || navigator.language).toLowerCase().startsWith("ru");
  const t = (russian, english) => ru() ? russian : english;
  let activeMount;

  const strings = {
    unset: () => t("Сервер не выбран", "No server selected"),
    newServer: () => t("Добавить сервер", "Add server"),
    choose: () => t("Выбрать сервер", "Choose server"),
    disconnected: () => t("Не подключён", "Disconnected"),
    offline: () => t("Подключение к серверу пока недоступно в этой сборке.", "Server connections are unavailable in this build."),
    selectAfter: () => t("Доступно после подключения", "Available after connecting")
  };

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function button(text, action, variant = "") {
    const element = node("button", text, `agy-rc-button ${variant}`);
    element.type = "button";
    element.addEventListener("click", action);
    return element;
  }

  function sshHost(input) {
    if (/^[\p{L}\p{N}.-]+$/u.test(input)) return new URL(`http://${input}`).hostname;
    if (/^\[?[a-f\d:.]+\]?$/i.test(input) && input.includes(":")) {
      return new URL(`http://[${input.replace(/^\[|\]$/g, "")}]`).hostname.slice(1, -1);
    }
    throw new Error();
  }

  function profileFrom(raw) {
    const name = (raw.name || "").trim();
    if (!name || name.length > 60) throw new Error(t("Укажи название сервера.", "Enter a server name."));
    if (raw.transport === "t3") {
      const input = (raw.endpoint || "").trim();
      try {
        const url = new URL(input);
        if (input.length > 512 || url.protocol !== "https:" || url.username || url.password ||
            input.includes("?") || input.includes("#") || /[\s\\]/.test(input) || url.pathname !== "/") throw new Error();
        return {name, transport: "t3", endpoint: url.origin};
      } catch {
        throw new Error(t("Укажи HTTPS-адрес сервера без пути, ссылки сопряжения и данных входа.", "Enter the server HTTPS address without a path, pairing link or sign-in details."));
      }
    }
    const port = Number(raw.port);
    const user = (raw.user || "").trim();
    if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(user) || user.startsWith("-")) {
      throw new Error(t("Укажи имя пользователя SSH.", "Enter the SSH username."));
    }
    if (!/^\d{1,5}$/.test(String(raw.port)) || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(t("Порт SSH должен быть от 1 до 65535.", "SSH port must be between 1 and 65535."));
    }
    try {
      const host = (raw.host || "").trim();
      if (host.length > 253) throw new Error();
      return {name, transport: "ssh", host: sshHost(host), port, user};
    } catch {
      throw new Error(t("Укажи домен или IP-адрес сервера без пути.", "Enter the server hostname or IP address without a path."));
    }
  }

  function load() {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    const profiles = [];
    for (const item of Array.isArray(saved.profiles) ? saved.profiles.slice(0, profileLimit) : []) {
      if (!item || typeof item.id !== "string" || profiles.some(profile => profile.id === item.id)) continue;
      try { profiles.push({id: item.id, ...profileFrom(item)}); } catch {}
    }
    return {profiles, selected: profiles.find(profile => profile.id === saved.selected)?.id || profiles[0]?.id || ""};
  }

  function subtitle(profile) {
    if (profile.transport === "t3") return `T3 Code · ${profile.endpoint}`;
    const host = profile.host.includes(":") ? `[${profile.host}]` : profile.host;
    return `SSH · ${profile.user}@${host}:${profile.port}`;
  }

  function mount(host) {
    if (host.firstElementChild?.classList.contains("agy-rc")) return;
    const root = node("section", undefined, "agy-rc");
    root.dataset.agyNoTranslate = "";
    root.dataset.testid = "leostryx-remote-control";
    host.append(root);

    let state;
    try { state = load(); }
    catch {
      root.append(node("p", t("Не удалось открыть сохранённые профили.", "Saved profiles could not be opened."), "agy-rc-error"));
      return;
    }

    let page = "chat";
    let draft = "";
    let active = null;
    let activePc = null;
    let focusAfterRender;
    const lifecycle = {goBack, root};
    activeMount = lifecycle;

    function goBack() {
      if (page === "chat") {
        if (!demo.open) return false;
        demo.open = false;
        render();
        return true;
      }
      if (page === "pcChat") {
        clearInterval(pcPollTimer);
        pcPollTimer = 0;
        activePc = null;
        page = "chat";
        focusAfterRender = "manage";
        render();
        return true;
      }
      page = (page === "form" || page === "delete") && state.profiles.length ? "servers" : "chat";
      focusAfterRender = page === "servers" ? "add" : "manage";
      render();
      return true;
    }

    function pcImagesPayload() {
      const imgs = pcState.attachments.filter(a => a.image).map(a => ({ mimeType: a.mime, base64Data: a.b64 }));
      return imgs.length ? imgs : undefined;
    }
    const PC_SESSION_KEY = "leostryx.pcBridge.last.v1";
    function saveLastPcSession() {
      try {
        if (!activePc || !activePc.url) { localStorage.removeItem(PC_SESSION_KEY); return; }
        localStorage.setItem(PC_SESSION_KEY, JSON.stringify({
          url: activePc.url,
          cascadeId: pcState.cascadeId || "",
          model: pcState.model || "",
          thinking: pcState.thinking || "auto",
          access: pcState.access || "ask"
        }));
      } catch {}
    }
    function loadLastPcSession() {
      try { return JSON.parse(localStorage.getItem(PC_SESSION_KEY) || "null"); } catch { return null; }
    }

    let pcPollTimer = 0;
    const pcState = { cascadeId: "", cascades: [], models: [], model: "", thinking: "auto", access: "ask", showList: false, attachments: [], messages: [], running: false, statusText: "", errText: "", busy: false, draft: "" };

    function save(next) {
      localStorage.setItem(storageKey, JSON.stringify(next));
      state = next;
    }

    function errorBox() {
      const box = node("p", undefined, "agy-rc-error");
      box.setAttribute("role", "alert");
      box.hidden = true;
      return box;
    }

    function showError(box, error) {
      box.hidden = false;
      box.textContent = error;
    }

    function open(next) {
      page = next;
      focusAfterRender = next === "form" ? "name" : "title";
      render();
    }

    function heading(title) {
      const element = node("h1", title, "agy-rc-title");
      element.tabIndex = -1;
      element.dataset.rcFocus = "title";
      return element;
    }

    const demo = {open: false, connected: true, project: "", agent: "", session: null,
      view: null, service: null, timer: 0, drafts: new Map(), problem: ""};

    function demoError(problem) {
      const messages = {
        DEMO_STORAGE_LIMIT: t("Память демочата заполнена.", "The demo chat storage is full."),
        DEMO_SESSION_LIMIT: t("Достигнут лимит демосессий.", "Demo session limit reached."),
        DEMO_TURN_LIMIT: t("В этой демосессии заполнена история. Открой новую сессию.", "This demo session is full. Start a new session."),
        SESSION_BUSY: t("Агент уже выполняет задачу.", "The agent is already working."),
        APPROVAL_EXPIRED: t("Подтверждение больше недоступно.", "This approval is no longer available."),
        HISTORY_GAP: t("Не удалось восстановить историю демосессии.", "The demo session could not be restored.")
      };
      return Object.hasOwn(messages, problem.message) ? messages[problem.message]
        : t("Не удалось сохранить изменения демосессии.", "Demo session changes could not be saved.");
    }

    function enterDemo() {
      try {
        const contract = window.__agyRemoteSession;
        demo.service ||= contract.createDemo();
        if (!demo.project) {
          const last = demo.service.lastSession();
          const saved = last && demo.service.summary(last);
          demo.project = saved?.projectId || demo.service.projects[0].id;
          demo.agent = saved?.agentId || demo.service.agents[0].id;
          demo.session = saved?.id || null;
        }
        demo.open = true;
        demo.connected = true;
        demo.problem = "";
        demo.view = demo.session ? contract.view(demo.session) : null;
        open("chat");
      } catch (problem) {
        demo.open = false;
        demo.problem = demoError(problem);
        render();
      }
    }

    function demoChoice(project, agent, session) {
      demo.project = project;
      demo.agent = agent;
      demo.session = session;
      demo.view = session ? window.__agyRemoteSession.view(session) : null;
      demo.problem = "";
      try { demo.service.select(session); }
      catch (problem) { demo.problem = demoError(problem); }
      render();
    }

    function appendInlineMd(target, text) {
      const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
      let last = 0;
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) target.append(node("span", text.slice(last, m.index)));
        const tok = m[0];
        if (tok.startsWith("`") && tok.endsWith("`")) {
          target.append(node("code", tok.slice(1, -1)));
        } else if (tok.startsWith("**") && tok.endsWith("**")) {
          target.append(node("strong", tok.slice(2, -2)));
        } else if (tok.startsWith("*") && tok.endsWith("*")) {
          target.append(node("em", tok.slice(1, -1)));
        } else {
          const lm = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(tok);
          if (lm) {
            const a = document.createElement("a");
            a.href = lm[2];
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.textContent = lm[1];
            target.append(a);
          } else {
            target.append(node("span", tok));
          }
        }
        last = re.lastIndex;
      }
      if (last < text.length) target.append(node("span", text.slice(last)));
    }

    function safeMessage(text, target) {
      // Safe Markdown subset matching the main chat (bold, italic, inline code, fenced code blocks, lists, quotes, headings, links, hr).
      const lines = String(text || "").split("\n");
      let code = null;
      let codeLang = "";
      let list = null;
      let listTag = "";
      const flushCode = () => {
        if (code === null) return;
        const wrap = node("div", undefined, "agy-pc-codeblock");
        if (codeLang) wrap.append(node("div", codeLang, "agy-pc-codelang"));
        wrap.append(node("pre", code.join("\n")));
        target.append(wrap);
        code = null;
        codeLang = "";
      };
      for (const line of lines) {
        const fence = /^```([a-zA-Z0-9_+-]*)\s*$/.exec(line.trim());
        if (fence) {
          if (code !== null) flushCode();
          else { code = []; codeLang = fence[1] || ""; list = null; listTag = ""; }
          continue;
        }
        if (code !== null) { code.push(line); continue; }
        const trimmed = line.trim();
        if (!trimmed) { list = null; listTag = ""; continue; }
        if (/^(?:---|\*\*\*|___)$/.test(trimmed)) {
          list = null; listTag = "";
          target.append(node("hr", undefined, "agy-pc-hr"));
          continue;
        }
        const quote = /^>\s?(.*)$/.exec(line);
        if (quote) {
          list = null; listTag = "";
          const bq = node("blockquote", undefined, "agy-pc-quote");
          appendInlineMd(bq, quote[1]);
          target.append(bq);
          continue;
        }
        const title = /^(#{1,4})\s+(.+)$/.exec(line);
        if (title) {
          list = null; listTag = "";
          const h = node("h" + Math.min(4, Math.max(2, title[1].length + 1)), undefined, "agy-pc-h");
          appendInlineMd(h, title[2]);
          target.append(h);
          continue;
        }
        const bullet = /^\s*(?:[-*•])\s+(.+)$/.exec(line);
        const numbered = /^\s*\d+\.\s+(.+)$/.exec(line);
        if (bullet || numbered) {
          const want = numbered ? "ol" : "ul";
          if (!list || listTag !== want) {
            list = node(want);
            listTag = want;
            target.append(list);
          }
          const li = node("li");
          appendInlineMd(li, (bullet || numbered)[1]);
          list.append(li);
          continue;
        }
        list = null; listTag = "";
        const p = node("p");
        appendInlineMd(p, line);
        target.append(p);
      }
      flushCode();
    }

    function clock(ms) {
      const seconds = Math.max(0, Math.floor(ms / 1000));
      return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    }

    function demoChat() {
      const {service} = demo;
      const draftKey = demo.session || `new:${demo.project}:${demo.agent}`;
      const provider = service.agents.find(agent => agent.id === demo.agent);
      const labels = {
        inspect: t("Анализ проекта", "Project analysis"),
        logs: t("Чтение журнала", "Reading logs"),
        tests: t("Запуск тестов", "Running tests")
      };
      const header = node("header", undefined, "agy-rc-header");
      header.append(heading(t("Удалённое управление", "Remote Control")), button(t("Выход из демо", "Exit demo"), () => {
        demo.open = false;
        open("chat");
      }));
      const session = node("section", undefined, "agy-rc-card agy-rc-session");
      const server = node("div", undefined, "agy-rc-server");
      const identity = node("div", undefined, "agy-rc-server-name");
      identity.append(node("strong", t("Демосервер", "Demo server")),
        node("small", t("Локальный пример · без VPS", "Local demo · no VPS")));
      const badge = node("span", demo.connected ? t("Демо", "Demo") : strings.disconnected(), "agy-rc-status");
      server.append(identity, badge);
      const fields = node("div", undefined, "agy-rc-fields");
      function picker(label, options, selected, onChange) {
        const wrapper = node("label", label, "agy-rc-label");
        const control = node("select");
        for (const item of options) {
          const option = node("option", item.name);
          option.value = item.id;
          control.append(option);
        }
        control.value = selected || "";
        control.disabled = !demo.connected;
        control.addEventListener("change", () => onChange(control.value));
        wrapper.append(control);
        window.__agyThemeSelect(control, label);
        fields.append(wrapper);
        return control;
      }
      picker(t("Проект", "Project"), service.projects, demo.project, project => demoChoice(project, demo.agent, null));
      picker(t("Агент", "Agent"), service.agents.map(agent => ({id: agent.id, name: agent.name + " · " + agent.model})),
        demo.agent, agent => demoChoice(demo.project, agent, null));
      function sessions() {
        return [{id: "", name: t("Новая сессия", "New session")}, ...service.list(demo.project, demo.agent)
          .map(item => ({id: item.id, name: item.title || t("Сессия без названия", "Untitled session")}))];
      }
      picker(t("Сессия", "Session"), sessions(), demo.session,
        id => demoChoice(demo.project, demo.agent, id || null));
      session.append(server, fields);

      const info = node("div", undefined, "agy-rc-demo-info");
      info.append(node("span", demo.connected
        ? t("Действия и ответы в демо имитируются.", "Actions and replies are simulated.")
        : t("Связь прервана. Вернись в демо, чтобы получить пропущенные события.", "Disconnected. Reconnect to replay missed events.")),
        button(demo.connected ? t("Имитировать обрыв", "Simulate disconnect") : t("Переподключиться", "Reconnect"), () => {
          demo.connected = !demo.connected;
          render();
        }));
      const conversation = node("section", undefined, "agy-rc-demo-conversation");
      conversation.setAttribute("aria-label", t("История сообщений", "Message history"));
      const status = node("p", undefined, "agy-rc-muted agy-rc-demo-status");
      status.setAttribute("role","status");
      const error = errorBox();
      const composer = node("form", undefined, "agy-rc-composer");
      const input = node("textarea");
      input.rows = 2;
      input.maxLength = 10000;
      input.placeholder = t("Сообщение агенту…", "Message the agent…");
      input.setAttribute("aria-label", input.placeholder);
      input.value = demo.drafts.get(draftKey) || "";
      const send = node("button", t("Отправить", "Send"), "agy-rc-button agy-rc-primary");
      send.type = "submit";
      send.disabled = true;
      const stop = button(t("Остановить", "Stop"), () => run(() => service.stop(demo.session, demo.view.active.id)));
      stop.hidden = true;
      composer.append(input, send, stop);

      function controls() {
        const active = demo.view?.active;
        send.disabled = !demo.connected || !!active || !input.value.trim();
        stop.hidden = !active;
        stop.disabled = !demo.connected;
        input.readOnly = !demo.connected;
        const terminal = {completed: t("Задача завершена · демо", "Task completed · demo"),
          interrupted: t("Задача остановлена · демо", "Task stopped · demo"), failed: t("Задача завершилась ошибкой · демо", "Task failed · demo")};
        const nextStatus = !demo.connected ? t("Демосеанс отключён", "Demo connection offline") : active
          ? (active.status === "waiting_for_approval" ? t("Ожидает подтверждения", "Waiting for approval") :
             t("Агент работает · демо", "Agent working · demo")) + " · " + clock(Date.now() - active.startedAt)
          : terminal[demo.view?.last?.status] || t("Демо готово", "Demo ready");
        if (status.textContent !== nextStatus) status.textContent = nextStatus;
      }

      function availableText(entry) {
        if (entry.status === "completed") return t("Готово", "Completed");
        if (entry.status === "running") return t("В работе", "Running");
        if (entry.status === "approved") return t("Разрешено", "Approved");
        if (entry.status === "denied") return t("Отклонено", "Denied");
        if (entry.status === "expired") return t("Запрос истёк", "Request expired");
        if (entry.status === "failed") return t("Ошибка", "Failed");
        return t("Остановлено", "Stopped");
      }

      const rendered = new Map();
      function addEntry(entry){
        const article = node("article", undefined, "agy-rc-entry agy-rc-entry-" + entry.kind);
        let update;
        if (entry.kind === "message") {
          article.classList.add(entry.role === "user" ? "agy-rc-message-user" : "agy-rc-message-agent");
          if (entry.role !== "user") article.append(node("strong", provider.name));
          const body = node("div", undefined, "agy-rc-message-body");
          article.append(body);
          let previousText = null;
          update = value => {
            if (value.text === previousText) return;
            previousText = value.text;
            body.replaceChildren();
            if (entry.role === "user") body.append(node("p", value.text));
            else safeMessage(value.text, body);
          };
        } else if (entry.kind === "tool") {
          const name = node("strong", labels[entry.label] || entry.label || t("Инструмент", "Tool"));
          const result = node("small");
          article.append(name, result);
          update = value => {
            result.textContent = availableText(value);
            article.dataset.status = value.status;
          };
        } else {
          article.append(node("strong", t("Подтверждение действия", "Action approval")),
            node("p", t("Разрешить имитацию команды ", "Allow the simulated command ") + "npm test?"));
          const actions = node("div", undefined, "agy-rc-actions");
          const deny = button(t("Отклонить", "Deny"), () => run(() => service.respond(demo.session, entry.id, false)));
          const approve = button(t("Разрешить", "Allow"), () => run(() => service.respond(demo.session, entry.id, true)), "agy-rc-primary");
          actions.append(deny, approve);
          const result = node("small");
          article.append(actions, result);
          update = value => {
            actions.hidden = value.status !== "pending";
            approve.disabled = deny.disabled = !demo.connected;
            result.textContent = value.status === "pending" && value.deadline
              ? t("Действует до ", "Expires at ") + new Date(value.deadline).toLocaleTimeString()
              : availableText(value);
          };
        }
        conversation.append(article);
        rendered.set(entry.id, update);
        return update;
      }

      const empty = node("p", t("Напиши сообщение, чтобы увидеть ход работы агента.", "Send a message to see how the agent works."), "agy-rc-demo-empty");
      conversation.append(empty);
      function timeline() {
        const bottom = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 60;
        const entries = demo.view?.timeline || [];
        empty.hidden = entries.length !== 0;
        for (const entry of entries) (rendered.get(entry.id) || addEntry(entry))(entry);
        if (bottom) conversation.scrollTop = conversation.scrollHeight;
      }

      function sync(force = false) {
        let changed = false;
        if (demo.session && demo.connected) {
          const contract = window.__agyRemoteSession;
          demo.view ||= contract.view(demo.session);
          try {
            for (const event of service.replay(demo.session, demo.view.seq)) {
              changed = contract.apply(demo.view, event) || changed;
            }
          } catch (problem) { showError(error, demoError(problem)); }
        }
        if (changed || force) timeline();
        controls();
      }

      function run(action) {
        if (!demo.connected) return;
        try { action(); error.hidden = true; demo.problem = ""; }
        catch (problem) { showError(error, demoError(problem)); }
        sync();
      }
      input.addEventListener("input", () => { demo.drafts.set(draftKey, input.value); controls(); });
      composer.addEventListener("submit", event => {
        event.preventDefault();
        if (send.disabled) return;
        const text = input.value;
        run(() => {
          const isNew = !demo.session;
          if (isNew) {
            demo.session = service.create(demo.project, demo.agent);
            demo.view = window.__agyRemoteSession.view(demo.session);
          }
          service.start(demo.session, text, window.__agyRemoteSession.identifier(), ru());
          demo.drafts.delete(draftKey);
          input.value = "";
          if (isNew) render();
        });
      });

      root.append(header, session, info, conversation, status, error, composer);
      root.classList.add("agy-rc-demo");
      if (demo.problem) showError(error, demo.problem);
      sync(true);
      demo.timer = setInterval(() => {
        if (!root.isConnected) { clearInterval(demo.timer); return; }
        sync();
      }, 350);
    }


  /* ---- fix28: Android Keystore identity, Biometric/PIN lock, QR pairing & device revocation ---- */
  const authWaiters = new Map();
  let lastAuthOkAt = 0;
  window.__agyRemoteAuthResult = function (res) {
    try {
      const p = res && authWaiters.get(res.reqId);
      if (!p) return;
      clearTimeout(p.timer);
      authWaiters.delete(res.reqId);
      p.resolve(res);
    } catch (_) {}
  };

  function readIdentity() {
    try {
      const b = window.AgyRemoteAuth;
      if (!b || typeof b.getDeviceIdentity !== "function") return null;
      return JSON.parse(b.getDeviceIdentity() || "null");
    } catch { return null; }
  }

  function ensureUnlocked(reason) {
    const b = window.AgyRemoteAuth;
    if (!b || typeof b.isLockRequired !== "function") return Promise.resolve({ ok: true, skipped: true });
    let required = false;
    try { required = !!b.isLockRequired(); } catch { required = false; }
    if (!required) return Promise.resolve({ ok: true, skipped: true });
    if (Date.now() - lastAuthOkAt < 5 * 60 * 1000) return Promise.resolve({ ok: true, cached: true });
    return new Promise(resolve => {
      const reqId = "ra_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      const timer = setTimeout(() => {
        authWaiters.delete(reqId);
        resolve({ ok: false, code: "TIMEOUT", message: t("Время ожидания подтверждения истекло.", "Verification timed out.") });
      }, 60000);
      authWaiters.set(reqId, {
        timer,
        resolve: r => {
          if (r && r.ok) lastAuthOkAt = Date.now();
          resolve(r || { ok: false, code: "CANCELLED" });
        }
      });
      try {
        b.authenticate(reqId, t("Подтверждение Remote Control", "Verify Remote Control"), reason || t("Подтвердите личность перед подключением", "Verify your identity before connecting"));
      } catch (e) {
        clearTimeout(timer);
        authWaiters.delete(reqId);
        resolve({ ok: false, code: "ERROR", message: String(e && e.message || e) });
      }
    });
  }
  window.__agyRequireRemoteAuth = async function (reason) {
    const res = await ensureUnlocked(reason);
    return !!(res && res.ok);
  };

  function normalizeHttpUrl(raw) {
    let s = String(raw || "").trim();
    if (!s || /[\s\x00-\x1f\x7f]/.test(s)) return null;
    // Unwrap double-encoded http%3A%2F%2F or https%3A%2F%2F if pasted from browser/QR
    if (/^https?%3a%2f%2f/i.test(s)) {
      try { s = decodeURIComponent(s); } catch {}
    }
    // Prepend http:// if bare host:port[/path] (common for local LAN PC Bridge)
    if (!/^https?:\/\//i.test(s) && /^(?:\[[a-f0-9:.]+\]|[a-z0-9-]+(?:\.[a-z0-9-]+)*|localhost)(?::\d{1,5})(?:\/\S*)?$/i.test(s)) {
      s = "http://" + s;
    }
    try {
      const u = new URL(s);
      if ((u.protocol === "https:" || u.protocol === "http:") && u.hostname) {
        return u;
      }
    } catch {}
    return null;
  }

  function friendlyNameForUrl(u) {
    try {
      if (u.hostname === "accounts.google.com") {
        const cont = u.searchParams.get("continue");
        if (cont) {
          const cu = normalizeHttpUrl(cont);
          if (cu) return cu.hostname.slice(0, 60);
        }
      }
      return String(u.hostname).slice(0, 60);
    } catch { return ""; }
  }

  function parseRemoteQrPayload(raw) {
    const s = String(raw || "").trim();
    if (!s) return null;
    // 1. JSON SSH or Companion config
    if (s.startsWith("{")) {
      try {
        const obj = JSON.parse(s);
        if (obj && typeof obj.url === "string") {
          const u = normalizeHttpUrl(obj.url);
          if (u) {
            return {
              kind: "companion",
              url: u.href,
              name: String(obj.name || friendlyNameForUrl(u)).slice(0, 60),
              token: typeof obj.token === "string" ? obj.token.trim().slice(0, 256) : ""
            };
          }
        }
        if (obj && obj.host && obj.user) {
          const port = Number(obj.port || 22);
          if (Number.isInteger(port) && port >= 1 && port <= 65535) {
            return { kind: "ssh", name: String(obj.name || obj.host).slice(0, 60), host: String(obj.host).trim(), port, user: String(obj.user).trim() };
          }
        }
      } catch {}
      return null;
    }
    // 2. leostryx://pair?... (supports both companion URL and SSH params)
    if (/^leostryx:\/\/pair\b/i.test(s)) {
      try {
        const u = new URL(s);
        const urlParam = u.searchParams.get("url") || u.searchParams.get("link") || "";
        if (urlParam) {
          const cu = normalizeHttpUrl(urlParam);
          if (cu) {
            return {
              kind: "companion",
              url: cu.href,
              name: String(u.searchParams.get("name") || friendlyNameForUrl(cu)).slice(0, 60),
              token: String(u.searchParams.get("token") || "").trim().slice(0, 256)
            };
          }
        }
        const host = u.searchParams.get("host");
        const user = u.searchParams.get("user");
        if (host && user) {
          const port = Number(u.searchParams.get("port") || 22);
          if (Number.isInteger(port) && port >= 1 && port <= 65535) {
            return { kind: "ssh", name: String(u.searchParams.get("name") || host).slice(0, 60), host: String(host).trim(), port, user: String(user).trim() };
          }
        }
      } catch {}
      return null;
    }
    // 3. ssh://user@host[:port]
    if (/^ssh:\/\//i.test(s)) {
      try {
        const u = new URL(s);
        if (u.username && u.hostname) {
          const port = u.port ? Number(u.port) : 22;
          if (Number.isInteger(port) && port >= 1 && port <= 65535) {
            return { kind: "ssh", name: String(u.hostname).slice(0, 60), host: u.hostname, port, user: decodeURIComponent(u.username) };
          }
        }
      } catch {}
      return null;
    }
    // 4. Companion HTTP/HTTPS URL (supports /r/..., /remote/..., AccountChooser wrappers, LAN IP, Tailscale, tunnels)
    const u = normalizeHttpUrl(s);
    if (u) {
      return { kind: "companion", url: u.href, name: friendlyNameForUrl(u) };
    }
    // 5. Bare host:port[/path] (e.g. 192.168.1.10:3000/r/abc or pc.local:8080)
    if (!/\s/.test(s) && /^(?:\[[a-f0-9:.]+\]|[a-z0-9-]+(?:\.[a-z0-9-]+)*|localhost)(?::\d{1,5})(?:\/\S*)?$/i.test(s)) {
      const bu = normalizeHttpUrl("http://" + s);
      if (bu) {
        return { kind: "companion", url: bu.href, name: friendlyNameForUrl(bu) };
      }
    }
    return null;
  }
  window.__agyParseRemoteQr = parseRemoteQrPayload;

  function utf8ToB64(str) {
    try {
      const bytes = new TextEncoder().encode(String(str || ""));
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    } catch { return ""; }
  }

  function openInLeostryxBrowser(rawUrl) {
    const u = normalizeHttpUrl(rawUrl);
    if (!u) return false;
    if (!(window.AgyTools && typeof window.AgyTools.start === "function")) return false;
    const urlB64 = utf8ToB64(u.href);
    if (!urlB64) return false;
    // Calls the built-in AgentBrowserActivity loopback server (reads ~/.gemini/agent-browser.json).
    const py = [
      "import base64,json,os,urllib.request;",
      "cfg=json.load(open(os.path.expanduser('~/.gemini/agent-browser.json')));",
      "u=base64.b64decode('" + urlB64 + "').decode('utf-8');",
      "body=json.dumps({'url':u,'timeoutMs':20000}).encode('utf-8');",
      "req=urllib.request.Request('http://'+str(cfg.get('host','127.0.0.1'))+':'+str(cfg.get('port',48185))+'/open',data=body,method='POST',headers={'Content-Type':'application/json','X-Agy-Browser-Token':str(cfg.get('token',''))});",
      "urllib.request.urlopen(req,timeout=25).read()"
    ].join("");
    const cmdB64 = utf8ToB64("python3 -c \"" + py.replace(/"/g, '\\"') + "\"");
    if (!cmdB64) return false;
    try {
      window.AgyTools.start("termrun", cmdB64);
      return true;
    } catch { return false; }
  }
  window.__agyOpenInLeostryx = openInLeostryxBrowser;

  function openExternalUrl(rawUrl) {
    const u = normalizeHttpUrl(rawUrl);
    if (!u) return false;
    const href = u.href;
    // Note: Do NOT call AgyTools.openPath (local folders only) or termrun xdg-open
    // (/system/bin/am fails with SecurityException for app uid). Use WebView native link/window handling.
    try {
      const a = document.createElement("a");
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.display = "none";
      document.body.append(a);
      a.click();
      a.remove();
      return true;
    } catch {}
    try {
      const w = window.open(href, "_blank", "noopener,noreferrer");
      if (w) return true;
    } catch {}
    return false;
  }
  window.__agyOpenRemoteUrl = openExternalUrl;

  async function readClipboardText() {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        const txt = await navigator.clipboard.readText();
        if (txt) return txt.trim();
      }
    } catch {}
    return "";
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(String(text || ""));
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = String(text || "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }

  async function createQrDetector() {
    if (typeof BarcodeDetector !== "function") return null;
    try {
      if (typeof BarcodeDetector.getSupportedFormats === "function") {
        const formats = await BarcodeDetector.getSupportedFormats();
        if (Array.isArray(formats) && !formats.includes("qr_code")) return null;
      }
      return new BarcodeDetector({ formats: ["qr_code"] });
    } catch {
      return null;
    }
  }

  function loadCompanionList() {
    try {
      const arr = JSON.parse(localStorage.getItem("leostryx.companion.v1") || "[]");
      if (!Array.isArray(arr)) return [];
      return arr.map((item, idx) => {
        if (!item || !item.url) return null;
        return {
          id: item.id || ("pc_" + idx + "_" + String(item.at || 0)),
          name: item.name || t("Компьютер", "Computer"),
          url: item.url,
          token: item.token || "",
          pairedAt: item.pairedAt || item.at || Date.now(),
          deviceFingerprint: item.deviceFingerprint || "",
          revoked: !!item.revoked
        };
      }).filter(Boolean);
    } catch { return []; }
  }
  function saveCompanionList(list) {
    try { localStorage.setItem("leostryx.companion.v1", JSON.stringify(list.slice(0, 12))); } catch {}
  }
  function addSshProfileFromQr(p) {
    try {
      const key = "leostryx.ssh.v1";
      const cur = JSON.parse(localStorage.getItem(key) || "{}");
      const profiles = Array.isArray(cur.profiles) ? cur.profiles : [];
      const pid = "qr_" + Date.now().toString(36);
      const next = { id: pid, name: p.name || p.host, host: p.host, port: p.port || 22, user: p.user, workspace: "~" };
      profiles.push(next);
      localStorage.setItem(key, JSON.stringify({ ...cur, profiles, selected: pid }));
      return next;
    } catch { return null; }
  }

  function openQrScannerModal(onPaired) {
    const old = document.getElementById("agy-qr-modal-bg");
    if (old) old.remove();
    const bg = document.createElement("div");
    bg.id = "agy-qr-modal-bg";
    bg.className = "agy-qr-backdrop";
    const modal = document.createElement("div");
    modal.className = "agy-qr-modal";

    const header = node("div", undefined, "agy-qr-head");
    const titleWrap = node("div", undefined, "agy-qr-titlewrap");
    titleWrap.append(
      node("strong", t("Сканер QR-кода", "QR Scanner")),
      node("small", t("ПК · SSH · Leostryx", "PC · SSH · Leostryx"), "agy-qr-sub")
    );
    const closeX = document.createElement("button");
    closeX.type = "button";
    closeX.className = "agy-qr-close";
    closeX.textContent = "✕";
    closeX.setAttribute("aria-label", t("Закрыть", "Close"));
    header.append(titleWrap, closeX);

    // Sleek camera viewfinder with corner brackets & animated scan line
    const frame = node("div", undefined, "agy-qr-frame");
    const video = document.createElement("video");
    video.className = "agy-qr-video";
    video.setAttribute("data-agy-no-player", "1");
    video.setAttribute("controlslist", "nodownload nofullscreen noremoteplayback");
    video.preload = "metadata";
    video.controls = false;
    video.disablePictureInPicture = true;
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    const reticle = node("div", undefined, "agy-qr-reticle");
    const cTL = node("i", undefined, "c tl");
    const cTR = node("i", undefined, "c tr");
    const cBL = node("i", undefined, "c bl");
    const cBR = node("i", undefined, "c br");
    const laser = node("div", undefined, "agy-qr-laser");
    reticle.append(cTL, cTR, cBL, cBR, laser);
    const status = node("div", t("Подключаю камеру…", "Starting camera…"), "agy-qr-status");
    frame.append(video, reticle, status);

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.style.display = "none";
    const pickPhoto = button(t("🖼 Из фото", "🖼 Photo"), () => fileInput.click(), "agy-qr-secbtn");
    const manual = document.createElement("input");
    manual.type = "text";
    manual.inputMode = "url";
    manual.autocomplete = "off";
    manual.autocapitalize = "off";
    manual.spellcheck = false;
    manual.className = "agy-qr-input";
    manual.placeholder = t("Вставьте leostryx://pair?… или URL", "Paste leostryx://pair?… or URL");
    const err = errorBox();

    let stream = null;
    let scanTimer = 0;
    let closed = false;
    let scanningBusy = false;
    function onKeyDown(ev) {
      if (ev.key === "Escape") { ev.preventDefault(); cleanup(); }
    }
    function cleanup() {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKeyDown, true);
      if (scanTimer) { clearInterval(scanTimer); scanTimer = 0; }
      try { video.pause(); } catch {}
      if (stream) {
        try { stream.getTracks().forEach(tr => { try { tr.stop(); } catch {} }); } catch {}
        stream = null;
      }
      try { video.srcObject = null; } catch {}
      bg.remove();
    }
    closeX.addEventListener("click", cleanup);

    function acceptPayload(raw, fromScanner) {
      if (closed) return false;
      const trimmed = String(raw || "").trim();
      if (trimmed) manual.value = trimmed;
      const parsed = parseRemoteQrPayload(trimmed);
      if (!parsed) {
        showError(err, t(
          "Не удалось распознать ссылку. Поддерживаются http/https, leostryx://pair?…, ssh://user@host:port и JSON.",
          "Could not recognize link. Supported: http/https, leostryx://pair?…, ssh://user@host:port, and JSON."
        ));
        return false;
      }
      if (fromScanner) {
        status.textContent = t("QR найден — подключаюсь…", "QR found — connecting…");
      }
      let entry = null;
      if (parsed.kind === "companion") {
        const idObj = readIdentity();
        const list = loadCompanionList().filter(x => String(x.url || "").replace(/\/+$/, "") !== String(parsed.url || "").replace(/\/+$/, ""));
        entry = {
          id: "pc_" + Date.now().toString(36),
          name: parsed.name || t("Компьютер", "Computer"),
          url: parsed.url,
          token: parsed.token || "",
          pairedAt: Date.now(),
          deviceFingerprint: (idObj && idObj.fingerprint) || "",
          revoked: false
        };
        list.unshift(entry);
        saveCompanionList(list);
      } else if (parsed.kind === "ssh") {
        entry = addSshProfileFromQr(parsed);
      }
      cleanup();
      // Let Chromium release the camera surface before switching views.
      setTimeout(() => {
        try {
          if (typeof onPaired === "function") onPaired(parsed, entry);
          else if (parsed.kind === "companion") openExternalUrl(parsed.url);
          else if (parsed.kind === "ssh") window.__agyOpenSsh?.("ssh");
        } catch {}
      }, 80);
      return true;
    }

    const applyManual = button(t("Подключить", "Connect"), () => acceptPayload(manual.value), "agy-rc-primary agy-qr-pairbtn");
    const pasteBtn = button(t("📋 Из буфера", "📋 Paste"), async () => {
      const txt = await readClipboardText();
      if (!txt) {
        showError(err, t("Буфер обмена пуст или недоступен — вставьте ссылку вручную.", "Clipboard is empty or unavailable — paste the link manually."));
        return;
      }
      manual.value = txt;
      err.hidden = true;
    }, "agy-qr-secbtn");

    const manualRow = node("div", undefined, "agy-qr-manualrow");
    manualRow.append(manual, applyManual);
    const toolRow = node("div", undefined, "agy-qr-toolrow");
    toolRow.append(pasteBtn, pickPhoto);
    const divider = node("div", t("или вставьте ссылку", "or paste link"), "agy-qr-divider");

    manual.addEventListener("keydown", ev => {
      if (ev.key === "Enter") { ev.preventDefault(); acceptPayload(manual.value); }
    });
    modal.append(header, frame, toolRow, divider, manualRow, err, fileInput);
    bg.append(modal);
    bg.addEventListener("click", ev => { if (ev.target === bg) cleanup(); });
    document.addEventListener("keydown", onKeyDown, true);
    document.body.append(bg);

    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!f) return;
      const det = await createQrDetector();
      if (!det) {
        showError(err, t("BarcodeDetector недоступен в этом WebView — вставьте ссылку из буфера или вручную.", "BarcodeDetector is unavailable in this WebView — paste the link from clipboard or manually."));
        return;
      }
      try {
        const bmp = await createImageBitmap(f);
        const codes = await det.detect(bmp);
        if (typeof bmp.close === "function") bmp.close();
        if (codes && codes[0] && codes[0].rawValue) acceptPayload(codes[0].rawValue, true);
        else showError(err, t("На выбранном изображении QR-код не найден.", "No QR code found in the selected image."));
      } catch {
        showError(err, t("Ошибка чтения изображения.", "Failed to scan image."));
      }
    });

    (async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        frame.classList.add("no-cam");
        status.textContent = t("Камера недоступна — выберите фото или вставьте ссылку", "Camera unavailable — pick a photo or paste link");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (closed) { stream.getTracks().forEach(tr => tr.stop()); return; }
        video.srcObject = stream;
        try { await video.play(); } catch {}
        const det = await createQrDetector();
        if (!det) {
          frame.classList.add("no-laser");
          status.textContent = t("Автосканирование недоступно — выберите фото или вставьте ссылку", "Live scan unsupported — pick a photo or paste link");
          return;
        }
        status.textContent = t("Наведите рамку на QR-код", "Align QR code in frame");
        scanTimer = setInterval(async () => {
          if (closed || scanningBusy || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
          scanningBusy = true;
          try {
            const codes = await det.detect(video);
            if (!closed && codes && codes[0] && codes[0].rawValue) acceptPayload(codes[0].rawValue, true);
          } catch {} finally { scanningBusy = false; }
        }, 300);
      } catch {
        frame.classList.add("no-cam");
        status.textContent = t("Нет доступа к камере — выберите фото или вставьте ссылку", "Camera denied — pick a photo or paste link");
      }
    })();
  }
  window.__agyOpenQrScanner = openQrScannerModal;

    function chat() {
      if (demo.open) { demoChat(); return; }
      /* fix12 п.9: heading above the block, not inside it. */
      const navSection = node("section", undefined, "agy-rc-section");
      const navigation = node("div", undefined, "agy-rc-card agy-rc-remote-navigation");
      navSection.append(heading(t("Удалённое управление", "Remote Control")), navigation);
      navigation.append(
        node("p", t("Серверы SSH и подключённые VPS.", "SSH servers and connected VPS."), "agy-rc-muted"));
      /* fix11 п.13: status line so the screen does not end in a
         large empty area with no connection state. */
      const chosenProfile = state.profiles.find(item => item.id === state.selected);
      navigation.append(node("p", state.profiles.length
        ? t(`Серверов: ${state.profiles.length}` + (chosenProfile ? ` · выбран: ${chosenProfile.name}` : " · сервер не выбран"),
            `Servers: ${state.profiles.length}` + (chosenProfile ? ` · selected: ${chosenProfile.name}` : " · none selected"))
        : t("Серверы не добавлены. Добавьте VPS в настройках серверов.",
            "No servers yet. Add a VPS in server settings."), "agy-rc-muted agy-rc-status-line"));
      navigation.append(
        button(t("Открыть настройки серверов", "Open server settings"), () => window.__agyOpenSsh?.("ssh")),
        button(t("Подключить по QR-коду", "Pair via QR code"), () => openQrScannerModal((parsed, entry) => {
          if (parsed && parsed.kind === "companion" && entry && entry.token) {
            openPcBridgeChat(entry);
          } else if (parsed && parsed.kind === "companion") {
            openInLeostryxBrowser(parsed.url) || openExternalUrl(parsed.url);
            render();
          } else if (parsed && parsed.kind === "ssh") {
            render();
            window.__agyOpenSsh?.("ssh");
          } else {
            render();
          }
        }))
      );
      root.append(navSection);
    }

    function servers() {
      const header = node("header", undefined, "agy-rc-header");
      const back = button(t("К чату", "Back to chat"), goBack);
      const identity = node("div", undefined, "agy-rc-identity");
      identity.append(heading(t("Серверы", "Servers")));
      header.append(identity, back);
      const list = node("ul", undefined, "agy-rc-list");
      const error = errorBox();
      for (const profile of state.profiles) {
        const row = node("li", undefined, "agy-rc-card agy-rc-profile");
        const details = node("div", undefined, "agy-rc-server-name");
        details.append(node("strong", profile.name), node("small", subtitle(profile)));
        const buttons = node("div", undefined, "agy-rc-actions");
        const chosen = state.selected === profile.id;
        const select = button(chosen ? t("Текущий", "Selected") : t("Выбрать", "Select"), () => {
          try { save({...state, selected: profile.id}); open("chat"); }
          catch { showError(error, t("Не удалось сохранить выбор.", "Could not save selection.")); }
        }, chosen ? "" : "agy-rc-primary");
        select.disabled = chosen;
        buttons.append(select, button(t("Изменить", "Edit"), () => { active = profile; open("form"); }));
        row.append(details, buttons);
        list.append(row);
      }
      const add = button(strings.newServer(), () => { active = null; open("form"); }, "agy-rc-primary");
      add.disabled = state.profiles.length >= profileLimit;
      add.dataset.rcFocus = "add";
      root.append(header, error, list, add);
    }

    function form() {
      const header = node("header", undefined, "agy-rc-header");
      header.append(heading(active ? t("Настройки сервера", "Server settings") : strings.newServer()));
      const panel = node("form", undefined, "agy-rc-card agy-rc-form");
      const error = errorBox();
      const typeLabel = node("label", t("Тип подключения", "Connection type"), "agy-rc-label");
      const transport = node("select");
      for (const [id, name] of [["ssh", "SSH"], ["t3", "T3 Code (HTTPS)"]]) {
        const option = node("option", name);
        option.value = id;
        transport.append(option);
      }
      transport.value = active?.transport || "ssh";
      typeLabel.append(transport);
      window.__agyThemeSelect(transport, typeLabel.firstChild.textContent);

      function field(key, label, placeholder, length, value) {
        const wrap = node("label", label, "agy-rc-label");
        const input = node("input");
        input.name = key;
        input.maxLength = length;
        input.autocomplete = "off";
        input.spellcheck = false;
        input.placeholder = placeholder;
        input.value = value || "";
        if (key === "port") input.inputMode = "numeric";
        if (key === "name") input.dataset.rcFocus = "name";
        wrap.append(input);
        return {wrap, input};
      }

      const name = field("name", t("Название", "Name"), t("Мой VPS", "My VPS"), 60, active?.name);
      const ssh = node("div", undefined, "agy-rc-form-fields");
      const host = field("host", t("Адрес сервера", "Server address"), "vps.example.org", 253, active?.host);
      const port = field("port", t("Порт SSH", "SSH port"), "22", 5, active?.port || 22);
      const user = field("user", t("Пользователь SSH", "SSH username"), "leostryx", 64, active?.user);
      ssh.append(host.wrap, port.wrap, user.wrap);

      const endpoint = field("endpoint", t("Адрес сервера T3 Code", "T3 Code server address"), "https://t3.example.org", 512, active?.endpoint);
      const hint = node("p", undefined, "agy-rc-muted");
      function showTransport() {
        const t3 = transport.value === "t3";
        ssh.hidden = t3;
        endpoint.wrap.hidden = !t3;
        hint.textContent = t3
          ? t("Укажи адрес своего сервера T3 Code. Сопряжение появится при подключении.", "Enter your T3 Code server address. Pairing will be available with server connections.")
          : t("Профиль сохраняет адрес и пользователя. Ключ SSH и проверка хоста будут доступны при подключении.", "The profile saves the address and username. SSH keys and host verification will be available with server connections.");
        error.hidden = true;
      }
      transport.addEventListener("change", showTransport);
      showTransport();

      const actions = node("div", undefined, "agy-rc-actions");
      if (active) actions.append(button(t("Удалить профиль", "Remove profile"), () => open("delete"), "agy-rc-danger"));
      actions.append(button(t("Отмена", "Cancel"), () => open(state.profiles.length ? "servers" : "chat")));
      const submit = node("button", t("Сохранить", "Save"), "agy-rc-button agy-rc-primary");
      submit.type = "submit";
      actions.append(submit);
      panel.addEventListener("submit", event => {
        event.preventDefault();
        let profile;
        try {
          profile = profileFrom({name: name.input.value, transport: transport.value, host: host.input.value,
            port: port.input.value, user: user.input.value, endpoint: endpoint.input.value});
        } catch (problem) { showError(error, problem.message); return; }
        if (!active && state.profiles.length >= profileLimit) return;
        try {
          const id = active?.id || Array.from(crypto.getRandomValues(new Uint8Array(16)),
            byte => byte.toString(16).padStart(2, "0")).join("");
          const profiles = active ? state.profiles.map(item => item.id === id ? {...profile, id} : item)
            : [...state.profiles, {...profile, id}];
          save({profiles, selected: id});
        } catch { showError(error, t("Не удалось сохранить профиль.", "Could not save the profile.")); return; }
        open("chat");
      });
      panel.append(name.wrap, typeLabel, ssh, endpoint.wrap, hint, error, actions);
      root.append(header, panel);
    }

    function deleteProfile() {
      const panel = node("section", undefined, "agy-rc-card agy-rc-form");
      const error = errorBox();
      const actions = node("div", undefined, "agy-rc-actions");
      actions.append(button(t("Отмена", "Cancel"), () => open("form")),
        button(t("Удалить", "Remove"), () => {
          const profiles = state.profiles.filter(item => item.id !== active.id);
          try { save({profiles, selected: state.selected === active.id ? profiles[0]?.id || "" : state.selected}); }
          catch { showError(error, t("Не удалось удалить профиль.", "Could not remove the profile.")); return; }
          active = null;
          open(profiles.length ? "servers" : "chat");
        }, "agy-rc-danger"));
      panel.append(heading(t("Удалить профиль?", "Remove the profile?")), node("p", active.name), error, actions);
      root.append(panel);
    }

    function securityCard() {
      const sec = node("section", undefined, "agy-rc-section");
      const card = node("div", undefined, "agy-rc-card");
      const error = errorBox();
      const ident = readIdentity();
      const lockRow = node("div", undefined, "agy-rc-sec-row");
      const lockLabel = node("span", t("Запрашивать биометрию / PIN перед подключением", "Require biometric / PIN before connecting"));
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = !!(ident && ident.lockRequired);
      const secSettingsBtn = button(t("Открыть настройки безопасности", "Open security settings"), () => {
        try { window.AgyRemoteAuth?.openSecuritySettings?.(); } catch {}
      });
      secSettingsBtn.hidden = !!(ident && ident.isDeviceSecure !== false);
      toggle.addEventListener("change", () => {
        const b = window.AgyRemoteAuth;
        if (!b || typeof b.setLockRequired !== "function") {
          toggle.checked = false;
          showError(error, t("Модуль блокировки недоступен.", "Security bridge unavailable."));
          return;
        }
        try {
          const res = JSON.parse(b.setLockRequired(toggle.checked) || "{}");
          if (!res.ok) {
            toggle.checked = false;
            showError(error, res.message || t("Сначала настройте PIN, пароль или биометрию на устройстве.", "Set up a screen lock or biometric first."));
            secSettingsBtn.hidden = false;
          } else {
            error.hidden = true;
          }
        } catch { toggle.checked = false; }
      });
      lockRow.append(lockLabel, toggle);
      card.append(
        node("p", t("Ключ устройства хранится в Android Keystore (EC P-256).", "Device key is stored in Android Keystore (EC P-256)."), "agy-rc-muted"),
        node("div", ident && ident.ok ? `ID: ${ident.deviceId}\nSHA-256: ${ident.fingerprint}` : t("Android Keystore недоступен в этом окружении.", "Android Keystore unavailable in this environment."), "agy-rc-fp"),
        lockRow, secSettingsBtn, error,
        button(t("Сбросить ключ и отозвать это устройство", "Reset key & revoke this device"), () => {
          if (!window.confirm(t("Сбросить ключ устройства? Все сопряжения будут помечены как отозванные и потребуют повторного QR-пейринга.", "Reset device key? All pairings will be marked revoked and require re-pairing via QR."))) return;
          try { window.AgyRemoteAuth?.revokeDeviceIdentity?.(); } catch {}
          const revoked = loadCompanionList().map(x => ({ ...x, revoked: true }));
          saveCompanionList(revoked);
          lastAuthOkAt = 0;
          render();
        }, "agy-rc-danger")
      );
      sec.append(heading(t("Безопасность и ключ устройства", "Security & device key")), card);
      root.append(sec);
    }

    function pcBridgeBase(entry) {
      return String((entry && entry.url) || "").replace(/\/+$/, "");
    }

    function pcApiViaTermrun(entry, method, path, body) {
      return new Promise((resolve, reject) => {
        const b = window.AgyTools;
        if (!b || typeof b.start !== "function" || typeof b.read !== "function") {
          reject(new Error("AgyTools bridge unavailable"));
          return;
        }
        const reqObj = {
          url: pcBridgeBase(entry) + path,
          method,
          token: entry.token || "",
          body: body !== undefined ? body : null
        };
        const reqB64 = utf8ToB64(JSON.stringify(reqObj));
        const pyScript = [
          "import base64,json,urllib.request,urllib.error",
          "req_d=json.loads(base64.b64decode('" + reqB64 + "').decode('utf-8'))",
          "hdr={'Authorization':'Bearer '+req_d['token'],'X-Leostryx-Token':req_d['token']}",
          "data=None",
          "if req_d['body'] is not None:",
          "    hdr['Content-Type']='application/json'",
          "    data=json.dumps(req_d['body']).encode('utf-8')",
          "r=urllib.request.Request(req_d['url'],data=data,method=req_d['method'],headers=hdr)",
          "try:",
          "    with urllib.request.urlopen(r,timeout=25) as resp:",
          "        out={'http':resp.status,'body':resp.read().decode('utf-8','replace')}",
          "except urllib.error.HTTPError as e:",
          "    out={'http':e.code,'body':e.read().decode('utf-8','replace')}",
          "except Exception as e:",
          "    out={'http':0,'body':str(e)}",
          "print('@@PCBRIDGE ' + base64.b64encode(json.dumps(out).encode('utf-8')).decode('ascii'))"
        ].join("\n");
        const scriptB64 = utf8ToB64(pyScript);
        const cmd = "python3 -c \"import base64;exec(base64.b64decode('" + scriptB64 + "').decode('utf-8'))\"";
        let jobId = "";
        try { jobId = b.start("termrun", utf8ToB64(cmd)); } catch (e) { reject(e); return; }
        if (!jobId || /^ERR/.test(String(jobId))) { reject(new Error(String(jobId || "ERR:start"))); return; }
        let tries = 0;
        const poll = () => {
          let r = {};
          try { r = JSON.parse(b.read(jobId) || "{}"); } catch {}
          if (r.rc !== undefined && r.rc !== "") {
            const log = String(r.log || "");
            const m = /@@PCBRIDGE ([A-Za-z0-9+/=]+)/.exec(log);
            if (!m) { reject(new Error("Bridge call failed (rc=" + r.rc + ")")); return; }
            try {
              const out = JSON.parse(atob(m[1]));
              if (!out.http) { reject(new Error(out.body || "Network error")); return; }
              let data = {};
              try { data = JSON.parse(out.body || "{}"); } catch {}
              if (out.http < 200 || out.http >= 300 || data.ok === false) {
                reject(new Error(data.error || ("HTTP " + out.http)));
                return;
              }
              resolve(data);
            } catch (e) {
              reject(e);
            }
            return;
          }
          if (++tries > 120) { reject(new Error("PC bridge timeout")); return; }
          setTimeout(poll, 250);
        };
        setTimeout(poll, 120);
      });
    }

    async function pcApi(entry, method, path, body) {
      // Use termrun loopback Python bridge when available so WebView CSP / Mixed Content never blocks LAN http://192.168.x.x.
      if (window.AgyTools && typeof window.AgyTools.start === "function" && typeof window.AgyTools.read === "function") {
        return pcApiViaTermrun(entry, method, path, body);
      }
      const headers = {
        "Authorization": "Bearer " + (entry.token || ""),
        "X-Leostryx-Token": entry.token || ""
      };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const resp = await fetch(pcBridgeBase(entry) + path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      let data = {};
      try { data = await resp.json(); } catch {}
      if (!resp.ok || data.ok === false) {
        throw new Error(data.error || ("HTTP " + resp.status));
      }
      return data;
    }

    function openPcBridgeChat(entry, restoreState) {
      activePc = entry;
      pcState.cascadeId = (restoreState && restoreState.cascadeId) || "";
      pcState.cascades = [];
      pcState.models = [];
      pcState.model = (restoreState && restoreState.model) || "";
      pcState.thinking = (restoreState && restoreState.thinking) || "auto";
      pcState.access = (restoreState && restoreState.access) || "ask";
      pcState.messages = [];
      pcState.running = false;
      pcState.statusText = t("Подключение к ПК…", "Connecting to PC…");
      pcState.errText = "";
      pcState.busy = false;
      saveLastPcSession();
      open("pcChat");
    }

    function pcChatView() {
      const entry = activePc;
      if (!entry) { open("chat"); return; }

      const wrap = node("div", undefined, "agy-pc-shell");

      // Compact top bar (single back button — parent screen already provides top-left < Назад)
      const topBar = node("header", undefined, "agy-pc-topbar");
      const titleCol = node("div", undefined, "agy-pc-titlecol");
      const titleRow = node("div", undefined, "agy-pc-titlerow");
      const dot = node("span", undefined, "agy-pc-dot");
      titleRow.append(dot, node("h1", entry.name || t("ПК (Antigravity)", "PC (Antigravity)"), "agy-pc-title"));
      const subRow = node("div", undefined, "agy-pc-subrow");
      const statusLabel = node("span", pcState.statusText || t("Подключение…", "Connecting…"), "agy-pc-status-text");
      const hostTag = node("span", String(entry.url || "").replace(/^https?:\/\//i, "").replace(/\/+$/, ""), "agy-pc-host");
      subRow.append(statusLabel, node("span", "·", "agy-pc-sep"), hostTag);
      titleCol.append(titleRow, subRow);

      const topActions = node("div", undefined, "agy-pc-topactions");
      const refreshBtn = button("↻", () => loadPcHealthAndCascades(), "agy-pc-iconbtn");
      refreshBtn.title = t("Обновить", "Refresh");
      refreshBtn.setAttribute("aria-label", t("Обновить", "Refresh"));
      const listBtn = button(t("Устройства", "Devices"), () => {
        clearInterval(pcPollTimer);
        pcPollTimer = 0;
        page = "chat";
        render();
      }, "agy-pc-pillbtn");
      const endBtn = button(t("✕", "✕"), () => {
        clearInterval(pcPollTimer);
        pcPollTimer = 0;
        activePc = null;
        saveLastPcSession();
        page = "chat";
        render();
      }, "agy-pc-iconbtn");
      endBtn.title = t("Завершить сессию", "End session");
      endBtn.setAttribute("aria-label", t("Завершить сессию", "End session"));
      topActions.append(refreshBtn, listBtn, endBtn);
      topBar.append(titleCol, topActions);

      // Compact SVG icon helper matching the main Leostryx chat's monochrome outline icons
      const SVG_PATHS = {
        plus: '<path d="M12 5v14M5 12h14"/>',
        robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 5v3M9 13h.01M15 13h.01M9.5 16.5h5"/><path d="M3 13h2M19 13h2"/>',
        ring: '<circle cx="12" cy="12" r="8" stroke-opacity=".35"/><path d="M12 4a8 8 0 0 1 6.9 4"/>',
        shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l1.8 1.8 3.4-3.6"/>',
        bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
        mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
        wave: '<path d="M5 10v4M9 6v12M13 8v8M17 5v14M20 10v4"/>',
        send: '<path d="M5 12h14M13 6l6 6-6 6"/>',
        stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
        refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6L20 8M20 3v5h-5"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>',
        trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
        list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
        paperclip: '<path d="M21 11.5l-8.5 8.5a5 5 0 0 1-7-7l9-9a3 3 0 0 1 4.2 4.2l-9 9a1.2 1.2 0 0 1-1.7-1.7l8.2-8.2"/>',
        at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a2.5 2.5 0 0 0 5 0v-1a9 9 0 1 0-3.5 7.1"/>',
        slash: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M14 8l-4 8"/>',
        clip: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 4h6v2H9zM9 11h6M9 15h4"/>'
      };
      const pcIcon = (name, size = 18) => {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", String(size));
        svg.setAttribute("height", String(size));
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.85");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.innerHTML = SVG_PATHS[name] || "";
        return svg;
      };
      const formatRelTime = (iso) => {
        if (!iso) return "";
        const ts = Date.parse(iso);
        if (!Number.isFinite(ts)) return "";
        const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diff < 60) return diff + "s";
        if (diff < 3600) return Math.floor(diff / 60) + "m";
        if (diff < 86400) return Math.floor(diff / 3600) + "h";
        return Math.floor(diff / 86400) + "d";
      };

      // Chat bar (button to open full "Диалоги" list, active chat title, visible Rename/Delete/New buttons)
      const pickerBar = node("div", undefined, "agy-pc-pickerbar");
      const openListBtn = node("button", undefined, "agy-pc-list-toggle");
      openListBtn.type = "button";
      const curTitleSpan = node("span", "", "agy-pc-cur-title");
      openListBtn.append(pcIcon("list", 16), curTitleSpan);

      const chatOp = async (kind, targetId) => {
        const id = targetId || pcState.cascadeId;
        const cur = pcState.cascades.find(c => c.id === id);
        if (!cur) return;
        try {
          if (kind === "rename") {
            const title = window.prompt(t("Новое название чата", "New chat title"), cur.title || "");
            if (!title || !title.trim()) return;
            await pcApi(entry, "POST", "/api/cascades/rename", { cascadeId: cur.id, title: title.trim() });
            cur.title = title.trim();
            syncChatBar();
            drawChatList();
          } else {
            if (!window.confirm(t("Удалить чат «", "Delete chat \u00ab") + (cur.title || cur.id.slice(0, 8)) + t("» на ПК?", "\u00bb on PC?"))) return;
            await pcApi(entry, "POST", "/api/cascades/delete", { cascadeId: cur.id });
            pcState.cascades = pcState.cascades.filter(c => c.id !== cur.id);
            if (pcState.cascadeId === cur.id) {
              pcState.cascadeId = "";
              pcState.messages = [];
              pcState.running = false;
              saveLastPcSession();
              drawMessages();
            }
            syncChatBar();
            drawChatList();
          }
        } catch (e) {
          showError(error, String((e && e.message) || e));
        }
      };

      const renBtn = node("button", undefined, "agy-pc-iconbtn agy-pc-bar-ic");
      renBtn.type = "button";
      renBtn.append(pcIcon("edit", 16));
      renBtn.title = t("Переименовать чат", "Rename chat");
      renBtn.addEventListener("click", () => chatOp("rename"));

      const delBtn = node("button", undefined, "agy-pc-iconbtn agy-pc-bar-ic");
      delBtn.type = "button";
      delBtn.append(pcIcon("trash", 16));
      delBtn.title = t("Удалить чат", "Delete chat");
      delBtn.addEventListener("click", () => chatOp("delete"));

      const newChatBtn = node("button", undefined, "agy-pc-iconbtn agy-pc-bar-ic");
      newChatBtn.type = "button";
      newChatBtn.append(pcIcon("plus", 18));
      newChatBtn.title = t("Новый чат на ПК", "New chat on PC");
      newChatBtn.addEventListener("click", () => {
        pcState.cascadeId = "";
        pcState.messages = [];
        pcState.running = false;
        pcState.showList = false;
        saveLastPcSession();
        syncChatView();
        drawMessages();
        input.focus();
      });

      pickerBar.append(openListBtn, renBtn, delBtn, newChatBtn);

      // Full-height "Диалоги" list matching the main app (replaces the old <select> dropdown)
      const chatListPane = node("section", undefined, "agy-pc-chatlist");
      const chatListHead = node("div", undefined, "agy-pc-chatlist-head");
      chatListHead.append(node("strong", t("Диалоги", "Conversations")));
      const clNewBtn = node("button", undefined, "agy-pc-iconbtn agy-pc-bar-ic");
      clNewBtn.type = "button";
      clNewBtn.append(pcIcon("plus", 18));
      clNewBtn.title = t("Новый чат на ПК", "New chat on PC");
      clNewBtn.addEventListener("click", () => newChatBtn.click());
      chatListHead.append(clNewBtn);
      const chatListItems = node("div", undefined, "agy-pc-chatlist-items");
      chatListPane.append(chatListHead, chatListItems);

      const syncChatBar = () => {
        const cur = pcState.cascades.find(c => c.id === pcState.cascadeId);
        curTitleSpan.textContent = pcState.showList
          ? t("Диалоги", "Conversations")
          : (cur ? (cur.title || cur.id.slice(0, 8)) : (pcState.cascadeId ? pcState.cascadeId.slice(0, 8) : t("Новый чат на ПК", "New chat on PC")));
        const hasCur = Boolean(pcState.cascadeId && cur && !pcState.showList);
        renBtn.hidden = !hasCur;
        delBtn.hidden = !hasCur;
      };

      const drawChatList = () => {
        chatListItems.replaceChildren();
        if (!pcState.cascades.length) {
          chatListItems.append(node("div", t("Чатов на ПК пока нет. Нажмите + или напишите сообщение ниже.", "No chats on PC yet. Tap + or send a message below."), "agy-pc-sheet-empty"));
          return;
        }
        for (const c of pcState.cascades) {
          const isCur = c.id === pcState.cascadeId;
          const isRun = /run|progress|pend/i.test(String(c.status || ""));
          const row = node("div", undefined, "agy-pc-clrow" + (isCur ? " is-active" : ""));
          const main = node("button", undefined, "agy-pc-clrow-main");
          main.type = "button";
          main.append(node("span", c.title || c.id.slice(0, 8), "agy-pc-clrow-title"));
          const meta = node("span", undefined, "agy-pc-clrow-meta");
          if (isRun) meta.append(node("span", undefined, "agy-pc-clrow-dot"));
          else {
            const rt = formatRelTime(c.updatedAt);
            if (rt) meta.append(node("span", rt));
          }
          main.append(meta);
          main.addEventListener("click", () => {
            pcState.cascadeId = c.id;
            pcState.messages = [];
            pcState.running = false;
            pcState.showList = false;
            saveLastPcSession();
            syncChatView();
            drawMessages();
            pollSteps();
          });
          const acts = node("div", undefined, "agy-pc-clrow-acts");
          const rBtn = node("button", undefined, "agy-pc-clrow-ic");
          rBtn.type = "button";
          rBtn.append(pcIcon("edit", 15));
          rBtn.title = t("Переименовать", "Rename");
          rBtn.addEventListener("click", ev => { ev.stopPropagation(); chatOp("rename", c.id); });
          const dBtn = node("button", undefined, "agy-pc-clrow-ic is-del");
          dBtn.type = "button";
          dBtn.append(pcIcon("trash", 15));
          dBtn.title = t("Удалить", "Delete");
          dBtn.addEventListener("click", ev => { ev.stopPropagation(); chatOp("delete", c.id); });
          acts.append(rBtn, dBtn);
          row.append(main, acts);
          chatListItems.append(row);
        }
      };

      const syncChatView = () => {
        const show = Boolean(pcState.showList);
        chatListPane.hidden = !show;
        conversation.hidden = show;
        syncChatBar();
        if (show) drawChatList();
      };
      openListBtn.addEventListener("click", () => {
        pcState.showList = !pcState.showList;
        syncChatView();
      });

      // Scrollable message feed
      const conversation = node("section", undefined, "agy-pc-feed");
      const error = errorBox();
      error.classList.add("agy-pc-banner-error");
      const rescanBtn = button(t("Сканировать новый QR", "Scan new QR"), () => {
        openQrScannerModal((parsed, newEntry) => {
          if (parsed && parsed.kind === "companion" && newEntry && newEntry.token) {
            openPcBridgeChat(newEntry);
          } else {
            render();
          }
        });
      }, "agy-rc-primary");
      rescanBtn.hidden = true;
      rescanBtn.style.cssText = "flex-shrink:0;min-height:38px;border-radius:12px;font-size:.86rem;";
      if (pcState.errText) showError(error, pcState.errText);

      function drawMessages() {
        const atBottom = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 90;
        conversation.replaceChildren();
        if (!pcState.messages.length) {
          const empty = node("div", undefined, "agy-pc-empty");
          empty.append(
            node("div", "🖥", "agy-pc-empty-icon"),
            node("strong", pcState.cascadeId
              ? t("В этом чате пока пусто", "No messages yet")
              : t("Прямая связь с ПК", "Direct PC link")),
            node("p", pcState.cascadeId
              ? t("Напишите сообщение, чтобы продолжить диалог на ПК.", "Send a message to continue on your PC.")
              : t("Опишите задачу — агент выполнит её в Antigravity Desktop на компьютере.", "Describe a task — the agent will run it in Antigravity Desktop on your PC."))
          );
          conversation.append(empty);
          return;
        }
        let lastUserText = "";
        const sendPromptText = async (promptText) => {
          const text = String(promptText || "").trim();
          if (!text || pcState.busy) return;
          pcState.busy = true;
          updateStatus();
          try {
            const res = await pcApi(entry, "POST", "/api/cascades/send", {
              cascadeId: pcState.cascadeId || "",
              text,
              model: pcState.model || undefined,
              thinking: pcState.thinking || undefined,
              access: pcState.access || undefined
            });
            pcState.cascadeId = res.cascadeId || pcState.cascadeId;
            saveLastPcSession();
            pcState.running = true;
            pcState.statusText = t("Выполняется на ПК…", "Running on PC…");
            error.hidden = true;
            await pollSteps();
            loadPcHealthAndCascades();
          } catch (e) {
            showError(error, t("Ошибка отправки на ПК: ", "Send failed: ") + String(e && e.message || e));
          } finally {
            pcState.busy = false;
            updateStatus();
          }
        };
        const makeMsgActions = (textToCopy, retryPrompt) => {
          const bar = node("div", undefined, "agy-pc-msg-actions");
          const cpBtn = button("📋 " + t("Копировать", "Copy"), async () => {
            const ok = await copyText(textToCopy);
            const prev = cpBtn.textContent;
            cpBtn.textContent = ok ? ("✓ " + t("Скопировано", "Copied")) : t("Ошибка", "Error");
            setTimeout(() => { cpBtn.textContent = prev; }, 1400);
          }, "agy-pc-msg-btn");
          bar.append(cpBtn);
          if (retryPrompt) {
            const rtBtn = button("↻ " + t("Повторить", "Retry"), () => sendPromptText(retryPrompt), "agy-pc-msg-btn");
            bar.append(rtBtn);
          }
          return bar;
        };
        for (const m of pcState.messages) {
          if (m.role === "user") {
            lastUserText = String(m.text || "");
            const row = node("div", undefined, "agy-pc-row agy-pc-row-user");
            const bubble = node("div", undefined, "agy-pc-bubble agy-pc-bubble-user");
            bubble.append(node("p", m.text));
            row.append(bubble);
            conversation.append(row);
          } else if (m.role === "error") {
            const row = node("div", undefined, "agy-pc-row agy-pc-row-agent");
            const card = node("div", undefined, "agy-pc-msg-error");
            const head = node("div", undefined, "agy-pc-msg-error-head");
            head.append(node("span", "⚠"), node("strong", t("Ошибка на ПК", "PC error")));
            card.append(head, node("p", m.text));
            const details = [m.errorCode && `Code: ${m.errorCode}`, m.shortError, m.fullError]
              .filter((value, index, values) => value && values.indexOf(value) === index);
            if (details.length) card.append(node("pre", details.join("\n")));
            const fullCopy = [m.text, ...details].filter(Boolean).join("\n");
            card.append(makeMsgActions(fullCopy, lastUserText));
            row.append(card);
            conversation.append(row);
          } else if (m.role === "question") {
            const card = node("div", undefined, "agy-pc-confirm");
            const head = node("div", undefined, "agy-pc-confirm-head");
            head.append(node("span", "❓"), node("strong", t("Вопрос агента", "Agent question")));
            card.append(head);
            const picks = [];
            (m.questions || []).forEach((q, qi) => {
              const box = node("div", undefined, "agy-pc-q");
              box.append(node("p", q.question, "agy-pc-q-text"));
              const st = { ids: new Set(), input: null };
              picks[qi] = st;
              for (const o of q.options || []) {
                const b = node("button", o.text, "agy-pc-q-opt");
                b.type = "button";
                b.addEventListener("click", () => {
                  if (q.multi) {
                    if (st.ids.has(o.id)) st.ids.delete(o.id); else st.ids.add(o.id);
                  } else { st.ids.clear(); st.ids.add(o.id); box.querySelectorAll(".agy-pc-q-opt").forEach(x => x.classList.remove("sel")); }
                  b.classList.toggle("sel", st.ids.has(o.id));
                });
                box.append(b);
              }
              const inp = node("input", undefined, "agy-pc-q-input");
              inp.type = "text";
              inp.placeholder = t("Свой ответ…", "Your answer…");
              st.input = inp;
              box.append(inp);
              card.append(box);
            });
            const actions = node("div", undefined, "agy-pc-confirm-actions");
            const answer = async (ok) => {
              actions.querySelectorAll("button").forEach(b => { b.disabled = true; });
              try {
                const responses = picks.map(p => ({ selectedOptionIds: [...p.ids], writeIn: p.input.value.trim() }));
                await pcApi(entry, "POST", "/api/cascades/interact", { cascadeId: pcState.cascadeId, stepIndex: m.stepIndex, kind: m.kind, allow: ok, responses });
                card.remove();
                pollSteps();
              } catch (e) {
                actions.querySelectorAll("button").forEach(b => { b.disabled = false; });
                showError(error, String((e && e.message) || e));
              }
            };
            const okBtn = node("button", t("Ответить", "Answer"), "agy-pc-confirm-ok");
            okBtn.type = "button";
            okBtn.addEventListener("click", () => answer(true));
            const noBtn = node("button", t("Пропустить", "Skip"), "agy-pc-confirm-no");
            noBtn.type = "button";
            noBtn.addEventListener("click", () => answer(false));
            actions.append(okBtn, noBtn);
            card.append(actions);
            conversation.append(card);
          } else if (m.role === "confirm") {
            const card = node("div", undefined, "agy-pc-confirm");
            const head = node("div", undefined, "agy-pc-confirm-head");
            head.append(node("span", "🔐"), node("strong", t("Требуется подтверждение", "Confirmation required")));
            card.append(head);
            if (m.text) card.append(node("pre", m.text));
            const actions = node("div", undefined, "agy-pc-confirm-actions");
            const answer = async (allow) => {
              actions.querySelectorAll("button").forEach(b => { b.disabled = true; });
              try {
                await pcApi(entry, "POST", "/api/cascades/interact", { cascadeId: pcState.cascadeId, stepIndex: m.stepIndex, kind: m.kind, allow });
                card.remove();
                pollSteps();
              } catch (e) {
                actions.querySelectorAll("button").forEach(b => { b.disabled = false; });
                showError(error, String((e && e.message) || e));
              }
            };
            const okBtn = node("button", t("Разрешить", "Allow"), "agy-pc-confirm-ok");
            okBtn.type = "button";
            okBtn.addEventListener("click", () => answer(true));
            const noBtn = node("button", t("Отклонить", "Deny"), "agy-pc-confirm-no");
            noBtn.type = "button";
            noBtn.addEventListener("click", () => answer(false));
            actions.append(okBtn, noBtn);
            card.append(actions);
            conversation.append(card);
          } else if (m.role === "tool") {
            const chip = node("div", undefined, "agy-pc-tool");
            const stLow = String(m.status || "").toLowerCase();
            const isRun = stLow.includes("run") || stLow.includes("pend") || stLow.includes("progress");
            const isErr = stLow.includes("err") || stLow.includes("fail");
            const tdot = node("span", undefined, "agy-pc-tool-dot" + (isRun ? " run" : (isErr ? " err" : " ok")));
            chip.append(tdot, node("span", m.text, "agy-pc-tool-name"));
            if (m.status) chip.append(node("span", m.status.replace("CORTEX_STEP_STATUS_", "").toLowerCase(), "agy-pc-tool-st"));
            conversation.append(chip);
          } else {
            const row = node("div", undefined, "agy-pc-row agy-pc-row-agent");
            const bubble = node("div", undefined, "agy-pc-bubble agy-pc-bubble-agent");
            const head = node("div", undefined, "agy-pc-agent-head");
            head.append(node("span", "✦", "agy-pc-spark"), node("strong", t("Antigravity · ПК", "Antigravity · PC")));
            const body = node("div", undefined, "agy-pc-md");
            safeMessage(String(m.text || ""), body);
            bubble.append(head, body, makeMsgActions(String(m.text || ""), lastUserText));
            row.append(bubble);
            conversation.append(row);
          }
        }
        if (atBottom) conversation.scrollTop = conversation.scrollHeight;
      }

      // Sleek 2-row composer matching the main Leostryx chat (attachments/autocomplete, input on top, + / model / thinking / access / mic / send on bottom)
      const composer = node("form", undefined, "agy-pc-composer");
      const input = node("textarea", undefined, "agy-pc-input");
      input.rows = 1;
      input.maxLength = 10000;
      input.placeholder = t("Спросите что-нибудь; @ — упомянуть, / — действ…", "Ask anything; @ to mention, / for commands…");
      input.value = pcState.draft || "";
      const autoResize = () => {
        input.style.height = "auto";
        input.style.height = Math.min(140, Math.max(38, input.scrollHeight)) + "px";
      };

      // Autocomplete popup for "/" commands and "@" mentions
      const acPopup = node("div", undefined, "agy-pc-ac");
      acPopup.hidden = true;
      const SLASH_CMDS = [
        ["/goal ", t("Долгая задача до полного выполнения", "Long-running task until complete")],
        ["/browser ", t("Открыть и изучить сайт", "Browse and inspect a website")],
        ["/grill-me ", t("Согласовать план через вопросы", "Align on a plan via questions")],
        ["/schedule ", t("Запланировать задачу или таймер", "Schedule a recurring task or timer")],
        ["/teamwork ", t("Работа командой агентов", "Coordinate a team of agents")],
        ["/learn ", t("Запомнить правило или решение", "Persist a rule or solution")]
      ];
      const MENTION_ITEMS = [
        ["@workspace ", t("Контекст текущего проекта", "Current project workspace")],
        ["@git ", t("Статус и изменения Git", "Git status and diff")],
        ["@files ", t("Список файлов проекта", "Project file tree")],
        ["@terminal ", t("Вывод последнего терминала", "Recent terminal output")]
      ];
      let acMatch = null;
      const hideAc = () => { acPopup.hidden = true; acMatch = null; };
      const applyAc = (insertText) => {
        if (!acMatch) return;
        const val = input.value;
        const before = val.slice(0, acMatch.start);
        const after = val.slice(acMatch.end);
        input.value = before + insertText + after;
        const pos = before.length + insertText.length;
        input.focus();
        try { input.setSelectionRange(pos, pos); } catch {}
        pcState.draft = input.value;
        hideAc();
        autoResize();
        updateStatus();
      };
      const updateAc = () => {
        const pos = typeof input.selectionStart === "number" ? input.selectionStart : input.value.length;
        const before = input.value.slice(0, pos);
        const m = before.match(/(^|\s)([/@][^\s]*)$/);
        if (!m) { hideAc(); return; }
        const token = m[2];
        const trigger = token[0];
        const q = token.slice(1).toLowerCase();
        const list = (trigger === "/" ? SLASH_CMDS : MENTION_ITEMS)
          .filter(([cmd]) => cmd.slice(1).toLowerCase().includes(q));
        if (!list.length) { hideAc(); return; }
        acMatch = { start: pos - token.length, end: pos };
        acPopup.replaceChildren();
        for (const [cmd, desc] of list) {
          const item = node("button", undefined, "agy-pc-ac-item");
          item.type = "button";
          item.append(node("strong", cmd.trim()), node("span", desc));
          item.addEventListener("mousedown", ev => { ev.preventDefault(); applyAc(cmd); });
          acPopup.append(item);
        }
        acPopup.hidden = false;
      };

      // Full-width custom popover sheet shared by all composer controls (zero dependency on __agyThemeSelect width mirroring)
      const sheet = node("div", undefined, "agy-pc-sheet");
      sheet.hidden = true;
      let activeSheetName = "";
      const closeSheet = () => {
        sheet.hidden = true;
        sheet.replaceChildren();
        activeSheetName = "";
        toolbar.querySelectorAll(".agy-pc-active-ctrl").forEach(el => el.classList.remove("agy-pc-active-ctrl"));
      };
      const openSheet = (name, triggerEl, buildFn) => {
        hideAc();
        if (!sheet.hidden && activeSheetName === name) { closeSheet(); return; }
        closeSheet();
        activeSheetName = name;
        if (triggerEl) triggerEl.classList.add("agy-pc-active-ctrl");
        buildFn(sheet);
        sheet.hidden = false;
      };
      const onDocDown = ev => {
        if (!sheet.hidden && !composer.contains(ev.target)) closeSheet();
      };
      document.addEventListener("pointerdown", onDocDown, true);

      const toolbar = node("div", undefined, "agy-pc-toolbar");
      const leftTools = node("div", undefined, "agy-pc-lefttools");
      const rightTools = node("div", undefined, "agy-pc-righttools");

      // Helper: group flat PC model labels like "Gemini Neon (High)" into families with per-row level pills
      const MODEL_LEVEL_ORDER = ["Low", "Medium", "High", "XHigh"];
      const groupPcModels = () => {
        const groups = [];
        const byBase = new Map();
        for (const m of pcState.models || []) {
          const rawLabel = String(m.label || m.id || "").trim();
          const match = rawLabel.match(/^(.+?)\s*\((Low|Medium|High|XHigh|Auto)\)\s*$/i);
          const base = match ? match[1].trim() : rawLabel;
          const level = match ? (match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()).replace("Xhigh", "XHigh") : "";
          let g = byBase.get(base);
          if (!g) {
            g = { base, icon: /claude/i.test(base) ? "✳" : (/orchestrator/i.test(base) ? "◎" : "✦"), isClaude: /claude/i.test(base), isGemini: /gemini/i.test(base), variants: [] };
            byBase.set(base, g);
            groups.push(g);
          }
          g.variants.push({ id: m.id, level: level || "", label: rawLabel });
        }
        for (const g of groups) {
          g.variants.sort((a, b) => {
            const ia = MODEL_LEVEL_ORDER.indexOf(a.level);
            const ib = MODEL_LEVEL_ORDER.indexOf(b.level);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
          });
        }
        return groups;
      };

      const findActiveModelInfo = () => {
        const groups = groupPcModels();
        for (const g of groups) {
          const v = g.variants.find(x => x.id === pcState.model);
          if (v) return { group: g, variant: v };
        }
        return null;
      };

      const modelBtn = node("button", undefined, "agy-pc-model-trigger");
      modelBtn.type = "button";
      modelBtn.setAttribute("aria-label", t("Модель на ПК", "PC model"));
      const modelBtnIcon = node("span", "✦", "agy-pc-spark-ic");
      const modelBtnText = node("span", "", "agy-pc-model-label");
      const modelBtnCaret = node("span", "▾", "agy-pc-caret");
      modelBtn.append(modelBtnIcon, modelBtnText, modelBtnCaret);

      const levelRu = (lv) => ({ Low: t("Низк.", "Low"), Medium: t("Сред.", "Med"), High: t("Высок.", "High"), XHigh: "XHigh" }[lv] || lv);

      const updateModelBtn = () => {
        const info = findActiveModelInfo();
        if (info) {
          modelBtnIcon.textContent = info.group.icon;
          modelBtnIcon.classList.toggle("is-claude", info.group.isClaude);
          modelBtnIcon.classList.toggle("is-gemini", info.group.isGemini);
          const lv = info.variant.level ? " " + levelRu(info.variant.level) : "";
          modelBtnText.textContent = info.group.base + lv;
        } else {
          modelBtnIcon.textContent = "✦";
          modelBtnIcon.classList.remove("is-claude");
          modelBtnIcon.classList.add("is-gemini");
          modelBtnText.textContent = pcState.model ? pcState.model.replace(/^MODEL_/, "") : t("Авто (ПК)", "Auto (PC)");
        }
      };
      const fillModels = () => { updateModelBtn(); };
      updateModelBtn();

      const buildModelSheet = (host) => {
        const head = node("div", undefined, "agy-pc-sheet-head");
        head.append(node("strong", t("Модель", "Model")));
        const refBtn = node("button", undefined, "agy-pc-sheet-icon");
        refBtn.type = "button";
        refBtn.append(pcIcon("refresh", 15));
        refBtn.title = t("Обновить список моделей", "Refresh models");
        refBtn.addEventListener("click", async () => {
          refBtn.disabled = true;
          try {
            const md = await pcApi(entry, "GET", "/api/models");
            if (md && Array.isArray(md.models)) {
              pcState.models = md.models;
              updateModelBtn();
              host.replaceChildren();
              buildModelSheet(host);
            }
          } catch {} finally { refBtn.disabled = false; }
        });
        head.append(refBtn);
        host.append(head);

        const list = node("div", undefined, "agy-pc-sheet-list");
        // Auto (PC) row
        const autoRow = node("button", undefined, "agy-pc-mrow" + (!pcState.model ? " is-active" : ""));
        autoRow.type = "button";
        const autoLeft = node("div", undefined, "agy-pc-mrow-left");
        autoLeft.append(node("span", "✦", "agy-pc-spark-ic is-gemini"), node("span", t("Авто (ПК)", "Auto (PC)"), "agy-pc-mrow-name"));
        autoRow.append(autoLeft);
        if (!pcState.model) autoRow.append(node("span", "✓", "agy-pc-check"));
        autoRow.addEventListener("click", () => {
          pcState.model = "";
          pcState.thinking = "auto";
          saveLastPcSession();
          updateModelBtn();
          closeSheet();
        });
        list.append(autoRow);

        const groups = groupPcModels();
        for (const g of groups) {
          const activeVar = g.variants.find(x => x.id === pcState.model) || null;
          const row = node("div", undefined, "agy-pc-mrow" + (activeVar ? " is-active" : ""));
          const left = node("button", undefined, "agy-pc-mrow-left");
          left.type = "button";
          const ic = node("span", g.icon, "agy-pc-spark-ic" + (g.isClaude ? " is-claude" : (g.isGemini ? " is-gemini" : "")));
          left.append(ic, node("span", g.base, "agy-pc-mrow-name"));
          left.addEventListener("click", () => {
            const pref = g.variants.find(x => x.level === "Medium") || g.variants.find(x => x.level === "High") || g.variants[0];
            if (pref) {
              pcState.model = pref.id;
              pcState.thinking = pref.level ? pref.level.toLowerCase().replace("xhigh", "high") : (pcState.thinking || "auto");
              saveLastPcSession();
              updateModelBtn();
              closeSheet();
            }
          });
          row.append(left);
          if (activeVar) row.append(node("span", "✓", "agy-pc-check"));
          if (g.variants.length > 1 || (g.variants[0] && g.variants[0].level)) {
            const curVar = activeVar || g.variants.find(x => x.level === "Medium") || g.variants[0];
            const lvlBtn = node("button", (curVar.level || "Auto") + " ▾", "agy-pc-level-pill");
            lvlBtn.type = "button";
            lvlBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              const existing = row.querySelector(".agy-pc-level-strip");
              if (existing) { existing.remove(); return; }
              host.querySelectorAll(".agy-pc-level-strip").forEach(el => el.remove());
              const strip = node("div", undefined, "agy-pc-level-strip");
              for (const v of g.variants) {
                const b = node("button", v.level || "Auto", "agy-pc-lv-opt" + (v.id === pcState.model ? " is-active" : ""));
                b.type = "button";
                b.addEventListener("click", (e2) => {
                  e2.stopPropagation();
                  pcState.model = v.id;
                  pcState.thinking = v.level ? v.level.toLowerCase().replace("xhigh", "high") : "auto";
                  saveLastPcSession();
                  updateModelBtn();
                  closeSheet();
                });
                strip.append(b);
              }
              row.append(strip);
            });
            row.append(lvlBtn);
          }
          list.append(row);
        }
        host.append(list);

        if (!groups.length) {
          host.append(node("div", t("Список моделей с ПК пока пуст — нажмите ↻ или выберите «Авто (ПК)».", "No models loaded from PC yet — tap ↻ or keep Auto (PC)."), "agy-pc-sheet-empty"));
        }
      };

      modelBtn.addEventListener("click", () => openSheet("model", modelBtn, buildModelSheet));

      // Subagents button (matching the main chat robot popover)
      const SUBAGENTS = [
        ["self", t("Текущий агент", "Current agent"), t("Копия контекста и инструментов", "Copy of context and tools")],
        ["research", t("Исследователь", "Researcher"), t("Поиск в кодовой базе и сети", "Codebase and web research")],
        ["android-debugger", t("Android отладчик", "Android debugger"), t("Краши, logcat, JNI, jadx-agy", "Crashes, logcat, JNI, jadx-agy")],
        ["code-reviewer", t("Код-ревью", "Code reviewer"), t("Поиск багов и утечек памяти", "Bugs, races, memory leaks")],
        ["docs-architect", t("Архитектор доков", "Docs architect"), "README, CHANGELOG, Mermaid"],
        ["security-auditor", t("Аудитор безопасности", "Security auditor"), t("OWASP Top 10, уязвимости", "OWASP Top 10, vulnerabilities")],
        ["test-engineer", t("Инженер тестов", "Test engineer"), t("Модульные и интеграционные тесты", "Unit and integration tests")],
        ["image-generator", t("Генератор картинок", "Image generator"), t("Создание и редактирование изображений", "Create and edit images")]
      ];
      const agentBtn = node("button", undefined, "agy-pc-tool-btn agy-pc-icon-ctl");
      agentBtn.type = "button";
      agentBtn.append(pcIcon("robot", 18));
      agentBtn.title = t("Субагенты", "Subagents");
      agentBtn.setAttribute("aria-label", t("Субагенты", "Subagents"));
      agentBtn.addEventListener("click", () => openSheet("agents", agentBtn, (host) => {
        const head = node("div", undefined, "agy-pc-sheet-head");
        const hTitle = node("strong", undefined, "agy-pc-sheet-htitle");
        hTitle.append(pcIcon("robot", 17), node("span", t("Субагенты", "Subagents")));
        head.append(hTitle, node("span", t("нажмите для вызова", "tap to invoke"), "agy-pc-sheet-sub"));
        host.append(head);
        const list = node("div", undefined, "agy-pc-sheet-list");
        for (const [id, name, desc] of SUBAGENTS) {
          const item = node("button", undefined, "agy-pc-srow");
          item.type = "button";
          const txt = node("div", undefined, "agy-pc-srow-txt");
          const titleLine = node("div", undefined, "agy-pc-srow-title");
          titleLine.append(node("strong", name), node("code", "@" + id));
          txt.append(titleLine, node("span", desc));
          item.append(txt);
          item.addEventListener("click", () => {
            const prefix = input.value && !/\s$/.test(input.value) ? " " : "";
            input.value += prefix + "@" + id + " ";
            pcState.draft = input.value;
            closeSheet();
            autoResize();
            updateStatus();
            input.focus();
          });
          list.append(item);
        }
        host.append(list);
      }));

      // Context ring / session info button
      const ctxBtn = node("button", undefined, "agy-pc-tool-btn agy-pc-icon-ctl agy-pc-ctx-btn");
      ctxBtn.type = "button";
      ctxBtn.append(pcIcon("ring", 18));
      ctxBtn.title = t("Контекст и статус", "Context & status");
      ctxBtn.setAttribute("aria-label", t("Контекст и статус", "Context & status"));
      ctxBtn.addEventListener("click", () => openSheet("ctx", ctxBtn, (host) => {
        const totalChars = (pcState.messages || []).reduce((acc, m) => acc + String(m.text || "").length, 0);
        const approxTokens = Math.round(totalChars / 3.8);
        const info = findActiveModelInfo();
        const modelName = info ? info.variant.label : (pcState.model || t("Авто (ПК)", "Auto (PC)"));
        const accessLabel = { ask: t("Запрашивать подтверждение", "Request review"), auto: t("С помощью агента", "Agent-assisted"), turbo: t("Турборежим", "Turbo") }[pcState.access || "ask"];
        const head = node("div", undefined, "agy-pc-sheet-head");
        head.append(node("strong", "● " + modelName));
        const x = node("button", "✕", "agy-pc-sheet-icon");
        x.type = "button";
        x.addEventListener("click", closeSheet);
        head.append(x);
        host.append(head);
        const grid = node("div", undefined, "agy-pc-ctx-grid");
        const addKv = (k, v) => {
          const r = node("div", undefined, "agy-pc-ctx-row");
          r.append(node("span", k), node("strong", v));
          grid.append(r);
        };
        addKv(t("Примерный контекст", "Approx. context"), "~" + approxTokens.toLocaleString() + " " + t("токенов", "tokens"));
        addKv(t("В диалоге", "Messages"), String((pcState.messages || []).length));
        addKv(t("Мышление", "Thinking"), pcState.thinking || "auto");
        addKv(t("Профиль доступа", "Access profile"), accessLabel);
        addKv(t("Мост ПК", "PC bridge"), entry.name || entry.url);
        addKv(t("Статус", "Status"), pcState.statusText || "—");
        host.append(grid);
      }));

      // Security / access profile button (matching the main chat shield popover)
      const ACCESS_MODES = [
        ["ask", "🛡", t("Запрашивать подтверждение", "Request review"), t("Спрашивать перед запуском команд и опасными действиями", "Ask before running commands"), t("Спрашивать", "Ask"), "OFF"],
        ["auto", "🛡", t("С помощью агента", "Agent-assisted"), t("Баланс: автовыполнение безопасных шагов", "Balanced auto execution"), t("Авто", "Auto"), "AUTO"],
        ["turbo", "⚡", t("Турборежим", "Turbo mode"), t("Выполнять команды терминала без подтверждения", "Run commands without asking"), t("Не спрашивать", "Always proceed"), "EAGER"]
      ];
      const accessBtn = node("button", undefined, "agy-pc-tool-btn agy-pc-icon-ctl");
      accessBtn.type = "button";
      accessBtn.title = t("Профиль безопасности", "Security profile");
      accessBtn.setAttribute("aria-label", t("Профиль безопасности", "Security profile"));
      const updateAccessBtn = () => {
        accessBtn.replaceChildren(pcIcon(pcState.access === "turbo" ? "bolt" : "shield", 18));
        accessBtn.classList.toggle("is-turbo", pcState.access === "turbo");
      };
      updateAccessBtn();
      accessBtn.addEventListener("click", () => openSheet("access", accessBtn, (host) => {
        const head = node("div", undefined, "agy-pc-sheet-head");
        head.append(node("strong", t("Профиль безопасности", "Security profile")));
        host.append(head);
        const list = node("div", undefined, "agy-pc-sheet-list");
        for (const [val, ic, title, desc, cmdLbl] of ACCESS_MODES) {
          const active = (pcState.access || "ask") === val;
          const item = node("button", undefined, "agy-pc-srow" + (active ? " is-active" : ""));
          item.type = "button";
          const txt = node("div", undefined, "agy-pc-srow-txt");
          const titleLine = node("div", undefined, "agy-pc-srow-title");
          titleLine.append(node("span", ic), node("strong", title));
          txt.append(titleLine, node("span", desc));
          item.append(txt);
          if (active) item.append(node("span", "✓", "agy-pc-check"));
          item.addEventListener("click", () => {
            pcState.access = val;
            saveLastPcSession();
            updateAccessBtn();
            closeSheet();
          });
          list.append(item);
        }
        host.append(list);
        const cur = ACCESS_MODES.find(m => m[0] === (pcState.access || "ask")) || ACCESS_MODES[0];
        const detail = node("div", undefined, "agy-pc-ctx-grid agy-pc-sec-detail");
        const addKv = (k, v) => {
          const r = node("div", undefined, "agy-pc-ctx-row");
          r.append(node("span", k), node("strong", v));
          detail.append(r);
        };
        addKv(t("Автовыполнение команд", "Auto-run commands"), cur[4]);
        addKv(t("Передача на ПК", "Forwarded to PC"), "autoExecutionPolicy: " + cur[5]);
        host.append(detail);
      }));

      const sendBtn = node("button", undefined, "agy-pc-send");
      sendBtn.type = "submit";
      sendBtn.append(pcIcon("send", 18));
      sendBtn.title = t("Отправить", "Send");
      sendBtn.setAttribute("aria-label", t("Отправить", "Send"));
      const stopBtn = button("", async () => {
        if (!pcState.cascadeId) return;
        try {
          await pcApi(entry, "POST", "/api/cascades/cancel", { cascadeId: pcState.cascadeId });
          pcState.running = false;
          updateStatus();
        } catch (e) {
          showError(error, String(e && e.message || e));
        }
      }, "agy-pc-stop");
      stopBtn.append(pcIcon("stop", 16));
      stopBtn.title = t("Остановить", "Stop");
      stopBtn.setAttribute("aria-label", t("Остановить", "Stop"));
      stopBtn.hidden = !pcState.running;

      // + attach, mic dictation (parity with the main chat composer)
      const attachRow = node("div", undefined, "agy-pc-attach-row");
      const dictStatus = node("div", undefined, "agy-pc-dict-status");
      dictStatus.hidden = true;
      const drawAttach = () => {
        attachRow.replaceChildren();
        attachRow.hidden = !pcState.attachments.length;
        pcState.attachments.forEach((a, i) => {
          const chip = node("span", undefined, "agy-pc-attach-chip" + (a.image ? " is-img" : ""));
          if (a.image && a.b64) {
            const thumb = document.createElement("img");
            thumb.src = "data:" + (a.mime || "image/png") + ";base64," + a.b64;
            thumb.alt = a.name || "image";
            thumb.className = "agy-pc-attach-thumb";
            chip.append(thumb);
          }
          chip.append(node("span", (a.image ? "" : "📄 ") + (a.name || "image")));
          const x = node("button", "✕");
          x.type = "button";
          x.addEventListener("click", () => { pcState.attachments.splice(i, 1); drawAttach(); updateStatus(); });
          chip.append(x);
          attachRow.append(chip);
        });
      };
      drawAttach();
      const addFiles = async (files) => {
        for (const f of Array.from(files || [])) {
          if (f.size > 8 * 1024 * 1024) { showError(error, t("Файл больше 8 МБ: ", "File over 8 MB: ") + f.name); continue; }
          if ((f.type || "").startsWith("image/")) {
            const b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(f); });
            pcState.attachments.push({ image: true, name: f.name || "image.png", mime: f.type || "image/png", b64 });
          } else {
            const txt = await f.text();
            const cur = input.value ? input.value + "\n\n" : "";
            input.value = cur + "`" + f.name + "`:\n```\n" + txt.slice(0, 60000) + "\n```\n";
            pcState.draft = input.value;
            pcState.attachments.push({ image: false, name: f.name });
            autoResize();
          }
        }
        drawAttach();
        updateStatus();
      };
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.multiple = true;
      fileInput.accept = "image/*,text/*,.md,.json,.py,.js,.ts,.java,.kt,.xml,.yml,.yaml,.csv,.log,.sh,.html,.css";
      fileInput.hidden = true;
      fileInput.addEventListener("change", async () => {
        await addFiles(fileInput.files);
        fileInput.value = "";
      });
      input.addEventListener("paste", async ev => {
        const items = ev.clipboardData && ev.clipboardData.items;
        if (!items) return;
        const pasted = [];
        for (const it of Array.from(items)) {
          if (it.kind === "file" && it.type.startsWith("image/")) {
            const file = it.getAsFile();
            if (file) pasted.push(file);
          }
        }
        if (pasted.length) {
          ev.preventDefault();
          await addFiles(pasted);
        }
      });
      const plusBtn = node("button", undefined, "agy-pc-tool-btn");
      plusBtn.type = "button";
      plusBtn.append(pcIcon("plus", 19));
      plusBtn.title = t("Добавить контекст", "Add context");
      plusBtn.setAttribute("aria-label", t("Добавить контекст", "Add context"));
      plusBtn.addEventListener("click", () => openSheet("plus", plusBtn, (host) => {
        const head = node("div", undefined, "agy-pc-sheet-head");
        head.append(node("strong", t("Добавить контекст", "Add context")));
        host.append(head);
        const list = node("div", undefined, "agy-pc-sheet-list");
        const addItem = (icName, title, fn) => {
          const b = node("button", undefined, "agy-pc-ctx-menu-item");
          b.type = "button";
          const icWrap = node("span", undefined, "agy-pc-cm-ic");
          icWrap.append(pcIcon(icName, 17));
          b.append(icWrap, node("span", title));
          b.addEventListener("click", () => { closeSheet(); fn(); });
          list.append(b);
        };
        addItem("paperclip", t("Файлы и фото", "Files and photos"), () => fileInput.click());
        addItem("at", t("Упоминания", "Mentions"), () => {
          const prefix = input.value && !/\s$/.test(input.value) ? " " : "";
          input.value += prefix + "@";
          input.focus();
          updateAc();
        });
        addItem("slash", t("Действия", "Actions"), () => {
          const prefix = input.value && !/\s$/.test(input.value) ? " " : "";
          input.value += prefix + "/";
          input.focus();
          updateAc();
        });
        addItem("clip", t("Вставить из буфера", "Paste from clipboard"), async () => {
          try {
            const txt = await navigator.clipboard.readText();
            if (txt) {
              input.value = (input.value ? input.value + "\n" : "") + txt;
              pcState.draft = input.value;
              autoResize();
              updateStatus();
            }
          } catch {
            showError(error, t("Не удалось прочитать буфер обмена", "Cannot read clipboard"));
          }
        });
        host.append(list);
      }));
      const micBtn = node("button", undefined, "agy-pc-tool-btn");
      micBtn.type = "button";
      micBtn.append(pcIcon("mic", 18));
      micBtn.title = t("Голосовой ввод", "Voice input");
      let dictating = false;
      let dictSessionId = null;
      const stopDict = () => {
        dictating = false;
        micBtn.classList.remove("rec");
        micBtn.replaceChildren(pcIcon("mic", 18));
        dictStatus.hidden = true;
        dictStatus.textContent = "";
        try {
          if (window.__agyPcDict && window.__agyPcDict.stopDictation) {
            window.__agyPcDict.stopDictation(dictSessionId || undefined);
          }
        } catch {}
        dictSessionId = null;
      };
      micBtn.addEventListener("click", () => {
        const D = window.AgyDictation;
        if (!D) { showError(error, t("Диктовка недоступна", "Dictation unavailable")); return; }
        try {
          if (dictating) { stopDict(); return; }
          const mgr = typeof D === "function" ? new D() : D;
          window.__agyPcDict = mgr;
          const append = (txt) => {
            const v = typeof txt === "string" ? txt : (txt && (txt.text || txt.transcript)) || "";
            if (!v) return;
            input.value = (input.value ? input.value.replace(/\s*$/, " ") : "") + v;
            pcState.draft = input.value;
            dictStatus.textContent = "";
            dictStatus.hidden = true;
            autoResize();
            updateStatus();
          };
          dictating = true;
          micBtn.classList.add("rec");
          micBtn.replaceChildren(pcIcon("wave", 18));
          dictStatus.textContent = t("🎙 Слушаю…", "🎙 Listening…");
          dictStatus.hidden = false;
          dictSessionId = mgr.startDictation({
            chatId: "pc-bridge", continuous: false,
            onPartial: (p) => {
              const v = typeof p === "string" ? p : (p && (p.text || p.transcript)) || "";
              if (v) { dictStatus.textContent = "🎙 " + v; dictStatus.hidden = false; }
            },
            onFinal: append,
            onError: (e) => { stopDict(); showError(error, String((e && e.message) || e)); },
            onStateChange: (st) => { if (st === "idle") stopDict(); }
          });
        } catch (e) { stopDict(); showError(error, String((e && e.message) || e)); }
      });
      leftTools.append(plusBtn, modelBtn);
      rightTools.append(agentBtn, ctxBtn, accessBtn, micBtn, sendBtn, stopBtn);
      toolbar.append(leftTools, rightTools);
      composer.append(sheet, acPopup, attachRow, dictStatus, input, toolbar, fileInput);

      function updateStatus() {
        const txt = pcState.statusText || t("Мост ПК", "PC Bridge");
        statusLabel.textContent = txt;
        const low = txt.toLowerCase();
        dot.classList.remove("ok", "run", "err");
        if (pcState.running || low.includes("выполняет") || low.includes("running")) dot.classList.add("run");
        else if (low.includes("нет связи") || low.includes("unreachable") || low.includes("не запущен") || low.includes("not running") || low.includes("устарел") || low.includes("expired")) dot.classList.add("err");
        else if (low.includes("онлайн") || low.includes("online") || low.includes("подключ") || low.includes("connected") || low.includes("найден") || low.includes("ready")) dot.classList.add("ok");
        stopBtn.hidden = !pcState.running;
        sendBtn.hidden = pcState.running;
        const hasImgs = pcState.attachments.some(a => a.image && a.b64);
        sendBtn.disabled = pcState.busy || (!input.value.trim() && !hasImgs);
      }

      async function pollSteps() {
        if (!activePc || activePc !== entry || !pcState.cascadeId || !root.isConnected) return;
        try {
          const data = await pcApi(entry, "POST", "/api/cascades/steps", { cascadeId: pcState.cascadeId });
          if (activePc !== entry || !root.isConnected) return;
          pcState.messages = Array.isArray(data.messages) ? data.messages : [];
          pcState.running = !!data.running;
          pcState.statusText = pcState.running
            ? t("Выполняется на ПК…", "Running on PC…")
            : t("Онлайн · ПК", "Online · PC");
          error.hidden = true;
          drawMessages();
          updateStatus();
        } catch (e) {
          pcState.statusText = t("Нет связи с ПК", "PC unreachable");
          showError(error, t("Нет связи с мостом на ПК: ", "Cannot reach PC bridge: ") + String(e && e.message || e));
          updateStatus();
        }
      }

      async function loadPcHealthAndCascades() {
        try {
          const h = await pcApi(entry, "GET", "/api/health");
          pcState.statusText = h.desktopFound
            ? t("Онлайн · ПК", "Online · PC")
            : t("Desktop не запущен", "Desktop not running");
          const c = await pcApi(entry, "GET", "/api/cascades");
          pcState.cascades = Array.isArray(c.cascades) ? c.cascades : [];
          // Load live models list from PC (best-effort, does not fail health if older bridge)
          try {
            const md = await pcApi(entry, "GET", "/api/models");
            if (md && Array.isArray(md.models)) {
              pcState.models = md.models;
              fillModels();
            }
          } catch {}
          error.hidden = true;
          pcState.errText = "";
          if (!root.isConnected || activePc !== entry) return;
          drawChatList();
          syncChatBar();
          updateStatus();
          if (pcState.cascadeId) await pollSteps();
        } catch (e) {
          const msg = String(e && e.message || e);
          if (/unauthorized|401/i.test(msg)) {
            pcState.statusText = t("Токен устарел", "Token expired");
            pcState.errText = t(
              "Мост на ПК отклонил токен (Unauthorized). Закройте лишние окна start_windows.bat на ПК, оставьте одно и отсканируйте QR-код из него.",
              "PC bridge rejected the token (Unauthorized). Close extra start_windows.bat windows on PC, keep one running, and scan its QR code."
            );
            rescanBtn.hidden = false;
          } else {
            pcState.statusText = t("Нет связи с ПК", "PC unreachable");
            pcState.errText = t(
              "Не удалось подключиться к мосту на ПК. Проверьте: 1) один Wi-Fi, 2) запущен start_windows.bat, 3) открыт порт в Брандмауэре Windows. Детали: ",
              "Cannot reach PC bridge. Check: 1) same Wi-Fi, 2) start_windows.bat is running, 3) port allowed in Windows Firewall. Details: "
            ) + msg;
            rescanBtn.hidden = true;
          }
          showError(error, pcState.errText);
          updateStatus();
        }
      }

      input.addEventListener("input", () => {
        pcState.draft = input.value;
        autoResize();
        updateAc();
        updateStatus();
      });
      input.addEventListener("click", updateAc);
      input.addEventListener("blur", () => { setTimeout(hideAc, 120); });
      input.addEventListener("keydown", ev => {
        if (ev.key === "Escape" && !acPopup.hidden) {
          ev.preventDefault();
          hideAc();
          return;
        }
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          hideAc();
          composer.requestSubmit ? composer.requestSubmit() : composer.dispatchEvent(new Event("submit", { cancelable: true }));
        }
      });
      composer.addEventListener("submit", async ev => {
        ev.preventDefault();
        hideAc();
        const text = input.value.trim();
        const images = pcImagesPayload();
        if ((!text && !images) || pcState.busy) return;
        pcState.busy = true;
        updateStatus();
        try {
          const res = await pcApi(entry, "POST", "/api/cascades/send", {
            cascadeId: pcState.cascadeId || "",
            text,
            model: pcState.model || undefined,
            thinking: pcState.thinking || undefined,
            access: pcState.access || undefined,
            images
          });
          pcState.cascadeId = res.cascadeId || pcState.cascadeId;
          pcState.draft = "";
          pcState.attachments = [];
          drawAttach();
          input.value = "";
          autoResize();
          pcState.running = true;
          pcState.showList = false;
          syncChatView();
          pcState.statusText = t("Выполняется на ПК…", "Running on PC…");
          error.hidden = true;
          await pollSteps();
          loadPcHealthAndCascades();
        } catch (e) {
          showError(error, t("Ошибка отправки на ПК: ", "Send failed: ") + String(e && e.message || e));
        } finally {
          pcState.busy = false;
          updateStatus();
        }
      });

      wrap.append(topBar, pickerBar, chatListPane, conversation, error, rescanBtn, composer);
      root.append(wrap);
      root.classList.add("agy-rc-demo", "agy-pc-active");
      syncChatView();
      drawMessages();
      autoResize();
      updateStatus();
      loadPcHealthAndCascades();

      // Smoothly lift/lower the composer with the soft keyboard via visualViewport.
      const vv = window.visualViewport;
      const syncKeyboard = () => {
        if (!wrap.isConnected || !vv) return;
        const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        const activeKb = inset > 80 ? inset : 0;
        wrap.style.paddingBottom = activeKb ? (activeKb + "px") : "0px";
        if (activeKb) {
          requestAnimationFrame(() => { conversation.scrollTop = conversation.scrollHeight; });
        }
      };
      if (vv) {
        vv.addEventListener("resize", syncKeyboard);
        vv.addEventListener("scroll", syncKeyboard);
      }

      clearInterval(pcPollTimer);
      pcPollTimer = setInterval(() => {
        if (!root.isConnected || page !== "pcChat") {
          clearInterval(pcPollTimer);
          pcPollTimer = 0;
          if (vv) {
            vv.removeEventListener("resize", syncKeyboard);
            vv.removeEventListener("scroll", syncKeyboard);
          }
          document.removeEventListener("pointerdown", onDocDown, true);
          return;
        }
        if (pcState.cascadeId) pollSteps();
      }, 1500);
    }

    function companion() {
      const compSection = node("section", undefined, "agy-rc-section");
      const panel = node("div", undefined, "agy-rc-card");
      panel.dataset.testid = "leostryx-companion-pc";
      const saved = loadCompanionList();
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "url";
      input.autocomplete = "off";
      input.autocapitalize = "off";
      input.spellcheck = false;
      input.placeholder = t("https://…/r/… · http://192.168.x.x:port · leostryx://pair?…", "https://…/r/… · http://192.168.x.x:port · leostryx://pair?…");
      input.className = "agy-rc-companion-input";
      const statusMsg = node("p", undefined, "agy-rc-muted agy-rc-status-line");
      statusMsg.hidden = true;
      const error = errorBox();
      const showStatus = msg => { statusMsg.hidden = !msg; statusMsg.textContent = msg || ""; };
      const openLink = async (raw, entry) => {
        if (entry && entry.revoked) {
          showError(error, t("Это устройство отозвано — отсканируйте новый QR-код на ПК.", "This device was revoked — scan a new QR code on PC."));
          return;
        }
        const parsed = parseRemoteQrPayload(raw);
        if (!parsed) {
          showError(error, t("Не удалось распознать ссылку. Поддерживаются http/https, leostryx://pair?…, ssh://user@host:port и JSON.", "Could not recognize link. Supported: http/https, leostryx://pair?…, ssh://user@host:port, and JSON."));
          return;
        }
        error.hidden = true;
        if (parsed.kind === "ssh") {
          addSshProfileFromQr(parsed);
          showStatus(t("Профиль SSH добавлен: ", "SSH profile added: ") + parsed.name);
          window.__agyOpenSsh?.("ssh");
          return;
        }
        const gate = await ensureUnlocked(t("Подключение к компьютеру", "Connect to computer"));
        if (!gate.ok) {
          showError(error, gate.message || t("Подключение отменено: требуется подтверждение.", "Connection cancelled: verification required."));
          return;
        }
        const ident = readIdentity();
        const freshList = loadCompanionList();
        const nextItem = {
          id: (entry && entry.id) || ("pc_" + Date.now().toString(36)),
          name: (entry && entry.name) || parsed.name || t("Компьютер", "Computer"),
          url: parsed.url,
          token: (parsed.token !== undefined ? parsed.token : "") || (entry && entry.token) || "",
          pairedAt: Date.now(),
          deviceFingerprint: (ident && ident.fingerprint) || "",
          revoked: false
        };
        saveCompanionList([nextItem, ...freshList.filter(x => String(x.url || "").replace(/\/+$/, "") !== String(parsed.url || "").replace(/\/+$/, ""))]);
        if (nextItem.token) {
          openPcBridgeChat(nextItem);
          return;
        }
        const inApp = openInLeostryxBrowser(parsed.url);
        const opened = inApp || openExternalUrl(parsed.url);
        render();
        if (!opened) {
          showError(error, t("Не удалось открыть ссылку автоматически — скопируйте её и откройте в браузере.", "Could not open the link automatically — copy and open it in a browser."));
        }
      };
      input.addEventListener("keydown", ev => {
        if (ev.key === "Enter") { ev.preventDefault(); openLink(input.value, null); }
      });
      const actions = node("div", undefined, "agy-rc-actions agy-rc-actions-wrap");
      actions.append(
        button(t("Подключить по QR-коду", "Pair via QR code"), () => openQrScannerModal((parsed, entry) => {
          if (parsed && parsed.kind === "companion") openLink(parsed.url, entry);
          else if (parsed && parsed.kind === "ssh") { render(); window.__agyOpenSsh?.("ssh"); }
          else render();
        }), "agy-rc-primary"),
        button(t("Подключиться по ссылке", "Connect by link"), () => openLink(input.value, null)),
        button(t("Вставить из буфера", "Paste"), async () => {
          const txt = await readClipboardText();
          if (!txt) {
            showError(error, t("Буфер обмена пуст или недоступен.", "Clipboard is empty or unavailable."));
            return;
          }
          input.value = txt;
          error.hidden = true;
          showStatus(t("Ссылка вставлена — нажмите «Подключиться по ссылке».", "Link pasted — tap Connect by link."));
        })
      );
      compSection.append(heading(t("Antigravity на ПК", "Antigravity on PC")), panel);
      panel.append(
        node("p", t("На ПК откройте Remote Control и отсканируйте QR-код или вставьте ссылку (https, http в локальной сети, leostryx://pair?… или ssh://).", "On your PC, open Remote Control and scan the QR code or paste the link (https, LAN http, leostryx://pair?…, or ssh://)."), "agy-rc-muted"),
        input, statusMsg, error, actions);
      if (!saved.length) {
        panel.append(node("p", t("Статус: подключение к ПК не активно, сохранённых устройств нет.",
          "Status: no PC connection active, no paired devices."), "agy-rc-muted agy-rc-status-line"));
      }
      saved.forEach(item => {
        const box = node("div", undefined, "agy-rc-dev-item" + (item.revoked ? " revoked" : ""));
        const top = node("div", undefined, "agy-rc-sec-row");
        const isHttp = /^http:\/\//i.test(item.url || "");
        const isBridge = !!item.token;
        const badgeText = item.revoked
          ? t("Отозвано", "Revoked")
          : (isBridge ? t("Мост ПК (чат)", "PC Bridge (chat)") : (isHttp ? t("HTTP (без TLS)", "HTTP (no TLS)") : t("Готово к подключению", "Ready")));
        const badgeCls = item.revoked ? "revoked" : (isBridge ? "ok" : (isHttp ? "warn" : "ok"));
        top.append(
          node("strong", item.name || t("Компьютер", "Computer")),
          node("span", badgeText, "agy-rc-badge " + badgeCls)
        );
        const sub = node("small", item.url, "agy-rc-muted");
        sub.style.wordBreak = "break-all";
        const row = node("div", undefined, "agy-rc-actions agy-rc-actions-wrap");
        const connectBtn = button(t("Подключиться", "Connect"), () => openLink(item.url, item), "agy-rc-primary");
        const extEl = document.createElement("a");
        extEl.className = "agy-rc-button";
        extEl.href = item.url;
        extEl.target = "_blank";
        extEl.rel = "noopener noreferrer";
        extEl.textContent = t("В браузере", "In browser");
        extEl.style.textDecoration = "none";
        extEl.style.display = "inline-flex";
        extEl.style.alignItems = "center";
        extEl.style.justifyContent = "center";
        extEl.addEventListener("click", ev => {
          if (item.revoked) {
            ev.preventDefault();
            showError(error, t("Это устройство отозвано — отсканируйте новый QR-код на ПК.", "This device was revoked — scan a new QR code on PC."));
            return;
          }
          showStatus(t("Открываю ссылку во внешнем браузере…", "Opening link in external browser…"));
        });
        row.append(
          connectBtn,
          ...(isBridge ? [] : [extEl]),
          button(t("Копировать", "Copy"), async () => {
            const ok = await copyText(item.url);
            showStatus(ok ? t("Ссылка скопирована.", "Link copied.") : t("Не удалось скопировать.", "Copy failed."));
          }),
          button(t("Переименовать", "Rename"), () => {
            const nm = window.prompt(t("Новое имя компьютера:", "New computer name:"), item.name || "");
            if (nm && nm.trim()) {
              saveCompanionList(loadCompanionList().map(x => x.id === item.id ? { ...x, name: nm.trim().slice(0, 48) } : x));
              render();
            }
          }),
          button(item.revoked ? t("Удалить", "Remove") : t("Отозвать", "Revoke"), () => {
            const cur = loadCompanionList();
            if (item.revoked) saveCompanionList(cur.filter(x => x.id !== item.id));
            else saveCompanionList(cur.map(x => x.id === item.id ? { ...x, revoked: true } : x));
            render();
          }, "agy-rc-danger")
        );
        box.append(top, sub, row);
        panel.append(box);
      });
      root.append(compSection);
    }

    function render() {
      clearInterval(demo.timer);
      root.classList.remove("agy-rc-demo");
      root.replaceChildren();
      if (page === "form") form();
      else if (page === "servers") servers();
      else if (page === "delete") deleteProfile();
      else if (page === "pcChat") pcChatView();
      else { chat(); companion(); securityCard(); }
      root.querySelector(`[data-rc-focus="${focusAfterRender || "none"}"]`)?.focus();
      focusAfterRender = undefined;
    }

    // Auto-restore last active PC Bridge chat when re-entering Remote Control.
    const lastPc = loadLastPcSession();
    if (lastPc && lastPc.url) {
      const match = loadCompanionList().find(x => x && !x.revoked && x.token && String(x.url || "").replace(/\/+$/, "") === String(lastPc.url || "").replace(/\/+$/, ""));
      if (match) {
        openPcBridgeChat(match, lastPc);
        return;
      }
    }
    render();
  }

  window.__agyRemoteControlMount = mount;
  window.__agyLoadPcList = loadCompanionList;
  window.__agyOpenPcBridgeDirect = (host, entry) => {
    if (!host) return;
    host.replaceChildren();
    mount(host);
    // If entry has a bridge token, click its saved PC button or trigger via companion event
    if (entry && entry.url && entry.token) {
      const list = loadCompanionList().filter(x => x.url !== entry.url);
      list.unshift({ ...entry, pairedAt: Date.now(), revoked: false });
      saveCompanionList(list);
      const cards = host.querySelectorAll('[data-testid="leostryx-companion-pc"] .agy-rc-dev-item');
      for (const c of cards) {
        const sub = c.querySelector("small");
        if (sub && sub.textContent === entry.url) {
          const btn = c.querySelector(".agy-rc-primary");
          if (btn) btn.click();
          break;
        }
      }
    }
  };
  window.__agyRemoteControlBack = () => activeMount?.root.isConnected && activeMount.goBack();
  window.__agyRemoteControlTitle = () => t("Удалённое управление", "Remote Control");
})();
