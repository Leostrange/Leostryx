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
      page = (page === "form" || page === "delete") && state.profiles.length ? "servers" : "chat";
      focusAfterRender = page === "servers" ? "add" : "manage";
      render();
      return true;
    }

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

    function safeMessage(text, target) {
      // Agent output is rendered as text. Only a small Markdown subset gets styling.
      const lines = text.split("\n");
      let code = null;
      let list = null;
      for (const line of lines) {
        if (line.startsWith("```")) {
          if (code !== null) { target.append(node("pre", code.join("\n"))); code = null; }
          else { code = []; list = null; }
          continue;
        }
        if (code !== null) { code.push(line); continue; }
        if (!line.trim()) { list = null; continue; }
        const bullet = /^(?:- |\* )(.+)$/.exec(line);
        const title = /^#{1,4} (.+)$/.exec(line);
        if (bullet && !list) { list = node("ul"); target.append(list); }
        if (!bullet) list = null;
        const row = node(bullet ? "li" : title ? "h3" : "p");
        for (const part of (bullet?.[1] || title?.[1] || line).split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
          if (part.startsWith("**") && part.endsWith("**") && part.length > 4) row.append(node("strong", part.slice(2,-2)));
          else if (part.startsWith("`") && part.endsWith("`") && part.length > 2) row.append(node("code", part.slice(1,-1)));
          else if (part) row.append(node("span", part));
        }
        (list || target).append(row);
      }
      if (code !== null) target.append(node("pre", code.join("\n")));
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

  function parseRemoteQrPayload(raw) {
    const s = String(raw || "").trim();
    if (!s) return null;
    // 1. JSON SSH config
    if (s.startsWith("{")) {
      try {
        const obj = JSON.parse(s);
        if (obj && obj.host && obj.user) {
          const port = Number(obj.port || 22);
          if (Number.isInteger(port) && port >= 1 && port <= 65535) {
            return { kind: "ssh", name: String(obj.name || obj.host).slice(0, 60), host: String(obj.host).trim(), port, user: String(obj.user).trim() };
          }
        }
      } catch {}
      return null;
    }
    // 2. leostryx://pair?...
    if (/^leostryx:\/\/pair\?/i.test(s)) {
      try {
        const u = new URL(s);
        const urlParam = u.searchParams.get("url");
        if (urlParam && /^https:\/\/.+\/(?:r|remote)\//i.test(urlParam)) {
          return { kind: "companion", url: urlParam, name: String(u.searchParams.get("name") || "").slice(0, 60) };
        }
        const host = u.searchParams.get("host");
        const user = u.searchParams.get("user");
        if (host && user) {
          const port = Number(u.searchParams.get("port") || 22);
          if (Number.isInteger(port) && port >= 1 && port <= 65535) {
            return { kind: "ssh", name: String(u.searchParams.get("name") || host).slice(0, 60), host, port, user };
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
    // 4. Companion HTTPS link (/r/... or /remote/...)
    try {
      const u = new URL(s);
      if (u.protocol === "https:" && /^\/(?:r|remote)\//.test(u.pathname)) {
        return { kind: "companion", url: u.href, name: "" };
      }
    } catch {}
    return null;
  }
  window.__agyParseRemoteQr = parseRemoteQrPayload;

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
    const title = node("strong", t("Подключение по QR-коду", "Pair via QR code"));
    const info = node("p", t("Наведите камеру на QR-код с экрана ПК/VPS, выберите фото с QR или вставьте ссылку вручную.", "Point the camera at the QR code on your PC/VPS, pick a QR photo, or paste the link manually."), "agy-rc-muted");
    const video = document.createElement("video");
    video.className = "agy-qr-video";
    video.playsInline = true;
    video.muted = true;
    video.autoplay = true;
    const status = node("p", "", "agy-rc-muted");
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.style.display = "none";
    const pickPhoto = button(t("Выбрать фото с QR", "Pick QR image"), () => fileInput.click());
    const manual = document.createElement("input");
    manual.type = "text";
    manual.className = "agy-qr-input";
    manual.placeholder = "https://…/r/… · ssh://user@host:22 · leostryx://pair?…";
    const err = errorBox();

    let stream = null;
    let scanTimer = 0;
    let closed = false;
    function cleanup() {
      closed = true;
      if (scanTimer) { clearInterval(scanTimer); scanTimer = 0; }
      if (stream) { try { stream.getTracks().forEach(tr => tr.stop()); } catch {} stream = null; }
      bg.remove();
    }

    function acceptPayload(raw) {
      const parsed = parseRemoteQrPayload(raw);
      if (!parsed) {
        showError(err, t("Не удалось распознать QR-код или ссылку сопряжения.", "Could not recognize QR code or pairing link."));
        return false;
      }
      if (parsed.kind === "companion") {
        const idObj = readIdentity();
        const list = loadCompanionList().filter(x => x.url !== parsed.url);
        const entry = {
          id: "pc_" + Date.now().toString(36),
          name: parsed.name || t("Компьютер", "Computer"),
          url: parsed.url,
          pairedAt: Date.now(),
          deviceFingerprint: (idObj && idObj.fingerprint) || "",
          revoked: false
        };
        list.unshift(entry);
        saveCompanionList(list);
      } else if (parsed.kind === "ssh") {
        addSshProfileFromQr(parsed);
      }
      cleanup();
      if (typeof onPaired === "function") onPaired(parsed);
      return true;
    }

    const applyManual = button(t("Подключить", "Pair"), () => acceptPayload(manual.value), "agy-rc-primary");
    const closeBtn = button(t("Закрыть", "Close"), cleanup);
    const actions = node("div", undefined, "agy-rc-actions");
    actions.append(applyManual, pickPhoto, closeBtn);
    modal.append(title, info, video, status, manual, err, fileInput, actions);
    bg.append(modal);
    bg.addEventListener("click", ev => { if (ev.target === bg) cleanup(); });
    document.body.append(bg);

    fileInput.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      if (typeof BarcodeDetector !== "function") {
        showError(err, t("BarcodeDetector недоступен в этом WebView — вставьте ссылку вручную.", "BarcodeDetector is unavailable in this WebView — paste the link manually."));
        return;
      }
      try {
        const bmp = await createImageBitmap(f);
        const det = new BarcodeDetector({ formats: ["qr_code"] });
        const codes = await det.detect(bmp);
        if (codes && codes[0] && codes[0].rawValue) acceptPayload(codes[0].rawValue);
        else showError(err, t("На выбранном изображении QR-код не найден.", "No QR code found in the selected image."));
      } catch {
        showError(err, t("Ошибка чтения изображения.", "Failed to scan image."));
      }
    });

    (async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        video.style.display = "none";
        status.textContent = t("Камера недоступна — выберите фото с QR или вставьте ссылку вручную.", "Camera unavailable — pick a QR image or paste the link manually.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
        if (closed) { stream.getTracks().forEach(tr => tr.stop()); return; }
        video.srcObject = stream;
        if (typeof BarcodeDetector !== "function") {
          status.textContent = t("Автосканирование QR не поддерживается этим WebView — выберите фото или вставьте ссылку.", "Live QR detection is unsupported in this WebView — pick a photo or paste the link.");
          return;
        }
        const det = new BarcodeDetector({ formats: ["qr_code"] });
        status.textContent = t("Сканирую QR-код…", "Scanning QR code…");
        scanTimer = setInterval(async () => {
          if (closed || video.readyState < 2) return;
          try {
            const codes = await det.detect(video);
            if (codes && codes[0] && codes[0].rawValue) acceptPayload(codes[0].rawValue);
          } catch {}
        }, 200);
      } catch {
        video.style.display = "none";
        status.textContent = t("Нет доступа к камере — выберите фото с QR или вставьте ссылку вручную.", "Camera permission denied — pick a QR image or paste the link manually.");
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
      navigation.append(button(t("Открыть настройки серверов", "Open server settings"), () => window.__agyOpenSsh?.("ssh")), button(t("Подключить по QR-коду", "Pair via QR code"), () => openQrScannerModal(() => { render(); })));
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

    function companion() {
      const compSection = node("section", undefined, "agy-rc-section");
      const panel = node("div", undefined, "agy-rc-card");
      panel.dataset.testid = "leostryx-companion-pc";
      const saved = loadCompanionList();
      const input = document.createElement("input");
      input.type = "url";
      input.placeholder = t("Ссылка с ПК: https://…/r/…", "Link from PC: https://…/r/…");
      input.className = "agy-rc-companion-input";
      const error = errorBox();
      const openLink = async (url, entry) => {
        if (entry && entry.revoked) {
          showError(error, t("Это устройство отозвано — отсканируйте новый QR-код на ПК.", "This device was revoked — scan a new QR code on PC."));
          return;
        }
        let u;
        try { u = new URL(url.trim()); } catch { showError(error, t("Некорректная ссылка.", "Invalid link.")); return; }
        if (u.protocol !== "https:" || !/^\/(?:r|remote)\//.test(u.pathname)) {
          showError(error, t("Нужна companion-ссылка вида https://…/r/{instanceId} с ПК.", "A companion link like https://…/r/{instanceId} from the PC is required."));
          return;
        }
        const gate = await ensureUnlocked(t("Подключение к компьютеру", "Connect to computer"));
        if (!gate.ok) {
          showError(error, gate.message || t("Подключение отменено: требуется подтверждение.", "Connection cancelled: verification required."));
          return;
        }
        const ident = readIdentity();
        const nextItem = {
          id: (entry && entry.id) || ("pc_" + Date.now().toString(36)),
          name: (entry && entry.name) || t("Компьютер", "Computer"),
          url: u.href,
          pairedAt: Date.now(),
          deviceFingerprint: (ident && ident.fingerprint) || "",
          revoked: false
        };
        saveCompanionList([nextItem, ...saved.filter(x => x.url !== u.href)]);
        if (window.AgyTools && typeof window.AgyTools.openPath === "function") {
          try { window.AgyTools.openPath(u.href); render(); return; } catch {}
        }
        window.open(u.href, "_blank");
        render();
      };
      const actions = node("div", undefined, "agy-rc-actions");
      actions.append(
        button(t("Подключить по QR-коду", "Pair via QR code"), () => openQrScannerModal(() => render()), "agy-rc-primary"),
        button(t("Подключиться по ссылке", "Connect by link"), () => openLink(input.value, null))
      );
      compSection.append(heading(t("Antigravity на ПК", "Antigravity on PC")), panel);
      panel.append(
        node("p", t("На ПК откройте Remote Control и отсканируйте QR-код или вставьте ссылку. После отзыва устройства потребуется повторный QR-пейринг.", "On your PC, open Remote Control and scan the QR code or paste the link. After revoking, re-pairing via QR is required."), "agy-rc-muted"),
        input, error, actions);
      if (!saved.length) {
        panel.append(node("p", t("Статус: подключение к ПК не активно, сохранённых устройств нет.",
          "Status: no PC connection active, no paired devices."), "agy-rc-muted agy-rc-status-line"));
      }
      saved.forEach(item => {
        const box = node("div", undefined, "agy-rc-dev-item" + (item.revoked ? " revoked" : ""));
        const top = node("div", undefined, "agy-rc-sec-row");
        top.append(
          node("strong", item.name || t("Компьютер", "Computer")),
          node("span", item.revoked ? t("Отозвано", "Revoked") : t("Готово к подключению", "Ready"), "agy-rc-badge " + (item.revoked ? "revoked" : "ok"))
        );
        const sub = node("small", item.url, "agy-rc-muted");
        sub.style.wordBreak = "break-all";
        const row = node("div", undefined, "agy-rc-actions");
        row.append(
          button(t("Подключиться", "Connect"), () => openLink(item.url, item), "agy-rc-primary"),
          button(t("Переименовать", "Rename"), () => {
            const nm = window.prompt(t("Новое имя компьютера:", "New computer name:"), item.name || "");
            if (nm && nm.trim()) {
              saveCompanionList(saved.map(x => x.id === item.id ? { ...x, name: nm.trim().slice(0, 48) } : x));
              render();
            }
          }),
          button(item.revoked ? t("Удалить", "Remove") : t("Отозвать", "Revoke"), () => {
            if (item.revoked) saveCompanionList(saved.filter(x => x.id !== item.id));
            else saveCompanionList(saved.map(x => x.id === item.id ? { ...x, revoked: true } : x));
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
      else { chat(); companion(); securityCard(); }
      root.querySelector(`[data-rc-focus="${focusAfterRender || "none"}"]`)?.focus();
      focusAfterRender = undefined;
    }

    render();
  }

  window.__agyRemoteControlMount = mount;
  window.__agyRemoteControlBack = () => activeMount?.root.isConnected && activeMount.goBack();
  window.__agyRemoteControlTitle = () => t("Удалённое управление", "Remote Control");
})();
