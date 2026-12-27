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
      const media = pcState.attachments
        .filter(a => a.b64 && (a.image || a.kind === "media"))
        .map(a => ({ mimeType: a.mime || "application/octet-stream", inlineData: a.b64, base64Data: a.b64 }));
      return media.length ? media : undefined;
    }
    function pcTextAttachmentsSuffix() {
      const parts = pcState.attachments
        .filter(a => a.kind === "text" && a.text)
        .map(a => "`" + (a.name || "file") + "`:\n```\n" + a.text + "\n```");
      return parts.length ? parts.join("\n\n") : "";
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
    const pcLocalMedia = new Map();
    const pcMediaFetching = new Set();
    const pcOpenThinking = new Set();
    const pcLastRev = new Map();
    const pcInteractDrafts = new Map();
    const pcDismissedInteracts = new Map(); // dKey -> expiresAtMs
    const pcState = { cascadeId: "", cascades: [], models: [], defaultModel: "", model: "", thinking: "auto", access: "ask", showList: false, attachments: [], messages: [], running: false, statusText: "", errText: "", busy: false, draft: "" };
    function openPcImageLightbox(src, alt) {
      const ov = document.createElement("div");
      ov.className = "agy-pc-lightbox";
      const im = document.createElement("img");
      im.src = src;
      im.alt = alt || "image";
      const x = document.createElement("button");
      x.type = "button";
      x.className = "agy-pc-lightbox-close";
      x.textContent = "✕";
      x.addEventListener("click", () => ov.remove());
      ov.addEventListener("click", ev => { if (ev.target === ov) ov.remove(); });
      ov.append(im, x);
      document.body.append(ov);
    }
    function b64ToUtf8(b64) {
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      } catch {
        return "";
      }
    }
    function openPcFileViewer(title, mime, content, isBinary, sizeBytes) {
      const ov = document.createElement("div");
      ov.className = "agy-pc-lightbox agy-pc-fileview";
      const box = document.createElement("div");
      box.className = "agy-pc-fv-box";
      const head = document.createElement("div");
      head.className = "agy-pc-fv-head";
      const ttl = document.createElement("strong");
      ttl.textContent = title || "file";
      const acts = document.createElement("div");
      acts.className = "agy-pc-fv-acts";
      if (!isBinary && content) {
        const cp = document.createElement("button");
        cp.type = "button";
        cp.className = "agy-pc-fv-btn";
        cp.textContent = t("Копировать", "Copy");
        cp.addEventListener("click", () => {
          try { navigator.clipboard.writeText(content); cp.textContent = t("Скопировано", "Copied"); setTimeout(() => { cp.textContent = t("Копировать", "Copy"); }, 1200); } catch {}
        });
        acts.append(cp);
      }
      const x = document.createElement("button");
      x.type = "button";
      x.className = "agy-pc-fv-btn";
      x.textContent = "✕";
      x.addEventListener("click", () => ov.remove());
      acts.append(x);
      head.append(ttl, acts);
      const body = document.createElement("div");
      body.className = "agy-pc-fv-body";
      if (isBinary) {
        const p = document.createElement("p");
        const kb = sizeBytes ? " · " + Math.max(1, Math.round(sizeBytes / 1024)) + " KB" : "";
        p.textContent = t("Бинарный файл (", "Binary file (") + (mime || "application/octet-stream") + kb + t(") — текстовый предпросмотр недоступен.", ") — text preview unavailable.");
        body.append(p);
      } else {
        const pre = document.createElement("pre");
        pre.textContent = content || t("(пустой файл)", "(empty file)");
        body.append(pre);
      }
      box.append(head, body);
      ov.addEventListener("click", ev => { if (ev.target === ov) ov.remove(); });
      ov.append(box);
      document.body.append(ov);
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

    function rcIcon(name, size = 16) {
      const PATHS = {
        qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
        copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>',
        trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/>',
        ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
        shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l1.8 1.8 3.4-3.6"/>',
        chev: '<path d="M6 9l6 6 6-6"/>',
        ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>'
      };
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
      svg.innerHTML = PATHS[name] || "";
      return svg;
    }

    function chat() {
      if (demo.open) { demoChat(); return; }
      const navSection = node("section", undefined, "agy-rc-section");
      const navigation = node("div", undefined, "agy-rc-card agy-rc-remote-navigation agy-rc-ssh-compact");
      const chosenProfile = state.profiles.find(item => item.id === state.selected);
      const meta = node("div", undefined, "agy-rc-ssh-meta");
      meta.append(
        node("strong", t("Серверы SSH / VPS", "SSH / VPS Servers")),
        node("small", state.profiles.length
          ? t(`Серверов: ${state.profiles.length}` + (chosenProfile ? ` · ${chosenProfile.name}` : ""),
              `Servers: ${state.profiles.length}` + (chosenProfile ? ` · ${chosenProfile.name}` : ""))
          : t("Серверы не добавлены", "No servers added"))
      );
      const settingsBtn = button(t("Настройки", "Settings"), () => window.__agyOpenSsh?.("ssh"), "agy-rc-btn-sm");
      navigation.append(meta, settingsBtn);
      navSection.append(navigation);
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
      const details = document.createElement("details");
      details.className = "agy-rc-card agy-rc-sec-details";
      const summary = document.createElement("summary");
      summary.className = "agy-rc-sec-summary";
      const ident = readIdentity();
      const sumLeft = node("span", undefined, "agy-rc-sec-summary-left");
      sumLeft.append(rcIcon("shield", 16), node("span", t("Безопасность устройства", "Device security")));
      const sumSub = node("span", (ident && ident.lockRequired)
        ? t("PIN / биометрия", "PIN / biometric")
        : "Keystore", "agy-rc-sec-summary-sub");
      const chev = node("span", undefined, "agy-rc-sec-chev");
      chev.append(rcIcon("chev", 15));
      summary.append(sumLeft, sumSub, chev);

      const body = node("div", undefined, "agy-rc-sec-body");
      const error = errorBox();
      const lockRow = node("div", undefined, "agy-rc-sec-row");
      const lockLabel = node("span", t("Запрашивать биометрию / PIN перед подключением", "Require biometric / PIN before connecting"));
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = !!(ident && ident.lockRequired);
      const secSettingsBtn = button(t("Открыть настройки безопасности", "Open security settings"), () => {
        try { window.AgyRemoteAuth?.openSecuritySettings?.(); } catch {}
      }, "agy-rc-btn-sm");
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
            sumSub.textContent = toggle.checked ? t("PIN / биометрия", "PIN / biometric") : "Keystore";
          }
        } catch { toggle.checked = false; }
      });
      lockRow.append(lockLabel, toggle);
      body.append(
        node("p", t("Ключ устройства хранится в Android Keystore (EC P-256).", "Device key is stored in Android Keystore (EC P-256)."), "agy-rc-muted"),
        node("div", ident && ident.ok ? `ID: ${ident.deviceId}\nSHA-256: ${ident.fingerprint}` : t("Android Keystore недоступен в этом окружении.", "Android Keystore unavailable in this environment."), "agy-rc-fp"),
        lockRow, secSettingsBtn, error,
        button(t("Сбросить ключ и отозвать устройство", "Reset key & revoke device"), () => {
          if (!window.confirm(t("Сбросить ключ устройства? Все сопряжения будут помечены как отозванные и потребуют повторного QR-пейринга.", "Reset device key? All pairings will be marked revoked and require re-pairing via QR."))) return;
          try { window.AgyRemoteAuth?.revokeDeviceIdentity?.(); } catch {}
          const revoked = loadCompanionList().map(x => ({ ...x, revoked: true }));
          saveCompanionList(revoked);
          lastAuthOkAt = 0;
          render();
        }, "agy-rc-danger agy-rc-btn-sm")
      );
      details.append(summary, body);
      sec.append(details);
      root.append(sec);
    }

    function pcBridgeBase(entry) {
      return String((entry && entry.url) || "").replace(/\/+$/, "");
    }

    // Compress camera/large photos on-device so base64 upload over termrun chunks takes seconds, not minutes.
    function compressImageFile(file) {
      return new Promise((resolve) => {
        const mime = String(file.type || "image/jpeg").toLowerCase();
        // Keep tiny images (< 120 KB) and GIF/SVG untouched.
        if (file.size < 120 * 1024 || mime.includes("gif") || mime.includes("svg")) {
          const r = new FileReader();
          r.onload = () => resolve({ b64: String(r.result || "").split(",")[1] || "", mime: mime || "image/png" });
          r.onerror = () => resolve({ b64: "", mime: mime || "image/png" });
          r.readAsDataURL(file);
          return;
        }
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          try {
            const MAX_DIM = 1280;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > MAX_DIM || h > MAX_DIM) {
              const s = MAX_DIM / Math.max(w, h);
              w = Math.max(1, Math.round(w * s));
              h = Math.max(1, Math.round(h * s));
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
            resolve({ b64: dataUrl.split(",")[1] || "", mime: "image/jpeg" });
          } catch {
            const r = new FileReader();
            r.onload = () => resolve({ b64: String(r.result || "").split(",")[1] || "", mime });
            r.readAsDataURL(file);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          const r = new FileReader();
          r.onload = () => resolve({ b64: String(r.result || "").split(",")[1] || "", mime });
          r.readAsDataURL(file);
        };
        img.src = url;
      });
    }

    // Global FIFO queue + in-flight counter so two termrun jobs never overlap
    // (avoiding agy-tools.sh rewrite races) and background polling never builds a backlog.
    let pcTermQueue = Promise.resolve();
    let pcTermInFlight = 0;
    function pcApiViaTermrun(entry, method, path, body, onProgress) {
      pcTermInFlight++;
      const task = () => new Promise((resolve, reject) => {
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
        const runTerm = (cmdStr, maxTries = 80) => new Promise((res, rej) => {
          let jobId = "";
          try { jobId = b.start("termrun", utf8ToB64(cmdStr)); } catch (e) { rej(e); return; }
          if (!jobId || /^ERR/.test(String(jobId))) { rej(new Error(String(jobId || "ERR:start"))); return; }
          let tries = 0;
          const poll = () => {
            let r = {};
            try { r = JSON.parse(b.read(jobId) || "{}"); } catch {}
            if (r.rc !== undefined && r.rc !== "") { res(r); return; }
            if (++tries > maxTries) { rej(new Error("PC bridge timeout")); return; }
            setTimeout(poll, 150);
          };
          setTimeout(poll, 70);
        });
        const finishWithB64 = (b64Str) => {
          try {
            const out = JSON.parse(atob(b64Str));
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
        };
        const finishFromLog = async (r) => {
          const log = String((r && r.log) || "");
          const mf = /@@PCFILE (\d+) (\S+)/.exec(log);
          if (mf) {
            const total = parseInt(mf[1], 10) || 0;
            const respPath = mf[2];
            const RCHUNK = 12000;
            let acc = "";
            try {
              for (let off = 0; off < total; off += RCHUNK) {
                const rr = await runTerm("python3 -c \"import sys;f=open(sys.argv[1],'r');f.seek(" + off + ");print('@@PCPART '+f.read(" + RCHUNK + "))\" \"" + respPath + "\"");
                const pm = /@@PCPART ([A-Za-z0-9+/=]+)/.exec(String((rr && rr.log) || ""));
                if (!pm) throw new Error("Response chunk read failed (off=" + off + ")");
                acc += pm[1];
              }
            } finally {
              runTerm("rm -f \"" + respPath + "\"").catch(() => {});
            }
            finishWithB64(acc);
            return;
          }
          const m = /@@PCBRIDGE ([A-Za-z0-9+/=]+)/.exec(log);
          if (!m) {
            const detail = log.replace(/\(exit\s+\d+\)\s*$/i, "").trim().slice(-160);
            reject(new Error("Bridge call failed (rc=" + (r ? r.rc : "?") + ")" + (detail ? ": " + detail : "")));
            return;
          }
          finishWithB64(m[1]);
        };

        // Fast path for small requests (op_termrun enforces len(cmd) <= 4000, so keep reqB64 <= 1800)
        if (reqB64.length <= 1400) {
          const pyScript = [
            "import base64,json,os,time,urllib.request,urllib.error",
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
            "b=base64.b64encode(json.dumps(out).encode('utf-8')).decode('ascii')",
            "if len(b)<=12000:",
            "    print('@@PCBRIDGE '+b)",
            "else:",
            "    d=os.path.expanduser('~/.cache');os.makedirs(d,exist_ok=True)",
            "    p=f'{d}/pcbridge_resp_{int(time.time()*1000)}_{os.getpid()}.b64'",
            "    open(p,'w',encoding='ascii').write(b)",
            "    print(f'@@PCFILE {len(b)} {p}')"
          ].join("\n");
          const scriptB64 = utf8ToB64(pyScript);
          const cmd = "python3 -c \"import base64;exec(base64.b64decode('" + scriptB64 + "').decode('utf-8'))\"";
          runTerm(cmd).then(r => finishFromLog(r).catch(reject), reject);
          return;
        }

        // Chunked temp-file path for large payloads (images / files); each command stays strictly < 4000 chars
        (async () => {
          const tmp = "$HOME/.cache/pcbridge_req_" + Date.now() + "_" + Math.floor(Math.random() * 1e6) + ".b64";
          const CHUNK = 3200;
          const totalChunks = Math.ceil(reqB64.length / CHUNK);
          const initR = await runTerm('mkdir -p "$HOME/.cache" && : > "' + tmp + '"');
          if (String(initR.rc) !== "0") throw new Error("Temp init failed (rc=" + initR.rc + "): " + String(initR.log || "").trim().slice(-120));
          for (let i = 0, idx = 1; i < reqB64.length; i += CHUNK, idx++) {
            const part = reqB64.slice(i, i + CHUNK);
            if (typeof onProgress === "function") onProgress(idx, totalChunks);
            const r = await runTerm("printf '%s' '" + part + "' >> \"" + tmp + "\"");
            if (String(r.rc) !== "0") throw new Error("Chunk write failed (rc=" + r.rc + "): " + String(r.log || "").trim().slice(-120));
          }
          const pyFile = [
            "import base64,json,os,sys,urllib.request,urllib.error",
            "p=sys.argv[1]",
            "try:",
            "    with open(p,'r',encoding='ascii') as f: raw=f.read()",
            "    req_d=json.loads(base64.b64decode(raw).decode('utf-8'))",
            "    hdr={'Authorization':'Bearer '+req_d['token'],'X-Leostryx-Token':req_d['token']}",
            "    data=None",
            "    if req_d['body'] is not None:",
            "        hdr['Content-Type']='application/json'",
            "        data=json.dumps(req_d['body']).encode('utf-8')",
            "    r=urllib.request.Request(req_d['url'],data=data,method=req_d['method'],headers=hdr)",
            "    try:",
            "        with urllib.request.urlopen(r,timeout=60) as resp:",
            "            out={'http':resp.status,'body':resp.read().decode('utf-8','replace')}",
            "    except urllib.error.HTTPError as e:",
            "        out={'http':e.code,'body':e.read().decode('utf-8','replace')}",
            "    except Exception as e:",
            "        out={'http':0,'body':str(e)}",
            "    print('@@PCBRIDGE ' + base64.b64encode(json.dumps(out).encode('utf-8')).decode('ascii'))",
            "finally:",
            "    try: os.remove(p)",
            "    except Exception: pass"
          ].join("\n");
          const scriptB64 = utf8ToB64(pyFile);
          const r = await runTerm("python3 -c \"import base64;exec(base64.b64decode('" + scriptB64 + "').decode('utf-8'))\" \"" + tmp + "\"", 180);
          await finishFromLog(r);
        })().catch(reject);
      });
      const next = pcTermQueue.then(task, task).finally(() => { pcTermInFlight = Math.max(0, pcTermInFlight - 1); });
      pcTermQueue = next.then(() => undefined, () => undefined);
      return next;
    }

    // Cache whether direct LAN fetch() works (bypasses termrun entirely for 10-50x faster P2P LAN file uploads).
    let pcDirectFetchState = "unknown"; // "unknown" | "ok" | "blocked"
    async function pcApiDirectFetch(entry, method, path, body, timeoutMs = 45000) {
      const headers = {
        "Authorization": "Bearer " + (entry.token || ""),
        "X-Leostryx-Token": entry.token || ""
      };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
      try {
        const resp = await fetch(pcBridgeBase(entry) + path, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: ctrl ? ctrl.signal : undefined
        });
        let data = {};
        try { data = await resp.json(); } catch {}
        if (!resp.ok || data.ok === false) {
          const err = new Error(data.error || ("HTTP " + resp.status));
          err.pcHttp = true;
          throw err;
        }
        return data;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async function pcApi(entry, method, path, body, onProgress) {
      // Fast direct LAN/HTTPS path when WebView allows it (bypasses termrun on clicks and uploads).
      const hasTermrun = window.AgyTools && typeof window.AgyTools.start === "function" && typeof window.AgyTools.read === "function";
      const isHttps = /^https:\/\//i.test(pcBridgeBase(entry));
      const isLargeSend = path === "/api/cascades/send" && body && Array.isArray(body.media) && body.media.length > 0;
      const tryDirect = pcDirectFetchState !== "blocked" && (
        pcDirectFetchState === "ok" || isHttps || isLargeSend || path === "/api/cascades/steps" || !hasTermrun
      );
      if (tryDirect) {
        try {
          const res = await pcApiDirectFetch(entry, method, path, body, isLargeSend ? 60000 : 15000);
          pcDirectFetchState = "ok";
          return res;
        } catch (e) {
          // Real server error (401/400/502) should surface directly; network/CSP/mixed-content falls back to termrun.
          if (e && e.pcHttp) throw e;
          if (!hasTermrun) throw e;
          pcDirectFetchState = "blocked";
        }
      }
      // Fallback: serialized termrun Python bridge (never blocked by WebView CSP / Mixed Content).
      if (hasTermrun) {
        return pcApiViaTermrun(entry, method, path, body, onProgress);
      }
      return pcApiDirectFetch(entry, method, path, body);
    }

    function openPcBridgeChat(entry, restoreState) {
      activePc = entry;
      pcDirectFetchState = "unknown";
      pcState.cascadeId = (restoreState && restoreState.cascadeId) || "";
      pcState.cascades = [];
      pcState.models = [];
      pcState.defaultModel = "";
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
        clip: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M9 4h6v2H9zM9 11h6M9 15h4"/>',
        copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        check: '<path d="M5 13l4 4L19 7"/>'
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
              drawInteractDock();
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
        drawInteractDock();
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
            drawInteractDock();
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

      // Dedicated interactive dock right above the composer (never wiped by polling, never scrolls away)
      const interactDock = node("div", undefined, "agy-pc-idock");
      interactDock.hidden = true;
      let lastDockSig = null;
      function drawInteractDock() {
        const now = Date.now();
        for (const [k, exp] of pcDismissedInteracts.entries()) {
          if (exp <= now) pcDismissedInteracts.delete(k);
        }
        const pending = (pcState.messages || []).filter(m => {
          if (!m || (m.role !== "question" && m.role !== "confirm")) return false;
          const k = String(pcState.cascadeId || "") + ":" + m.stepIndex + ":" + m.role;
          return !pcDismissedInteracts.has(k);
        });
        const sig = pending.map(m => String(pcState.cascadeId || "") + ":" + m.id + ":" + m.role + ":" + m.stepIndex).join("|");
        if (sig === lastDockSig) return;
        lastDockSig = sig;
        interactDock.replaceChildren();
        interactDock.hidden = !pending.length;
        if (!pending.length) return;
        const m = pending[pending.length - 1];
        const dKey = String(pcState.cascadeId || "") + ":" + m.stepIndex + ":" + m.role;
        if (m.role === "question") {
          const qs = Array.isArray(m.questions) && m.questions.length ? m.questions : [{ question: "?", options: [], multi: false }];
          let draft = pcInteractDrafts.get(dKey);
          if (!draft) {
            draft = { activeIdx: 0, picks: qs.map(() => ({ ids: new Set(), writeIn: "" })) };
            pcInteractDrafts.set(dKey, draft);
          }
          const card = node("div", undefined, "agy-pc-confirm agy-pc-idock-card");
          const renderQ = () => {
            card.replaceChildren();
            const qIdx = Math.min(Math.max(0, draft.activeIdx), qs.length - 1);
            draft.activeIdx = qIdx;
            const q = qs[qIdx];
            const st = draft.picks[qIdx] || (draft.picks[qIdx] = { ids: new Set(), writeIn: "" });
            const head = node("div", undefined, "agy-pc-confirm-head agy-pc-idock-head");
            head.append(node("strong", t("Вопрос агента", "Agent question")));
            if (qs.length > 1) {
              const pager = node("div", undefined, "agy-pc-qpager");
              const prevB = node("button", "‹", "agy-pc-qpager-btn");
              prevB.type = "button";
              prevB.disabled = qIdx === 0;
              prevB.addEventListener("click", () => { draft.activeIdx--; renderQ(); });
              const nextB = node("button", "›", "agy-pc-qpager-btn");
              nextB.type = "button";
              nextB.disabled = qIdx === qs.length - 1;
              nextB.addEventListener("click", () => { draft.activeIdx++; renderQ(); });
              pager.append(prevB, node("span", (qIdx + 1) + " / " + qs.length), nextB);
              head.append(pager);
            }
            card.append(head);
            card.append(node("p", q.question, "agy-pc-q-text"));
            const optsWrap = node("div", undefined, "agy-pc-q-opts");
            (q.options || []).forEach((o, oi) => {
              const b = node("button", undefined, "agy-pc-q-opt" + (st.ids.has(o.id) ? " sel" : ""));
              b.type = "button";
              b.append(node("span", String(oi + 1), "agy-pc-q-num"), node("span", o.text, "agy-pc-q-lbl"));
              b.addEventListener("click", () => {
                if (q.multi) {
                  if (st.ids.has(o.id)) st.ids.delete(o.id); else st.ids.add(o.id);
                } else {
                  st.ids.clear();
                  st.ids.add(o.id);
                  optsWrap.querySelectorAll(".agy-pc-q-opt").forEach(x => x.classList.remove("sel"));
                }
                b.classList.toggle("sel", st.ids.has(o.id));
              });
              optsWrap.append(b);
            });
            card.append(optsWrap);
            const inp = node("input", undefined, "agy-pc-q-input no-focus-ring");
            inp.type = "text";
            inp.value = st.writeIn || "";
            inp.placeholder = t("Свой ответ…", "Your answer…");
            inp.addEventListener("input", () => { st.writeIn = inp.value; });
            card.append(inp);
            const actions = node("div", undefined, "agy-pc-confirm-actions");
            let submitting = false;
            const answer = async (ok) => {
              if (submitting) return;
              submitting = true;
              const cidSnap = pcState.cascadeId;
              const responses = draft.picks.map(p => {
                const w = String(p.writeIn || "").trim();
                const ids = [...p.ids];
                return {
                  selectedOptionIds: ids,
                  writeInResponse: w,
                  writeIn: w,
                  skipped: !ok || (ids.length === 0 && !w)
                };
              });
              pcDismissedInteracts.set(dKey, Date.now() + 30000);
              pcInteractDrafts.delete(dKey);
              pcState.messages = (pcState.messages || []).filter(x => x.id !== m.id);
              lastDockSig = null;
              drawInteractDock();
              error.hidden = true;
              try {
                await pcApi(entry, "POST", "/api/cascades/interact", { cascadeId: cidSnap, stepIndex: m.stepIndex, kind: m.kind, allow: ok, responses });
                pcLastRev.delete(cidSnap);
                pollSteps(true);
              } catch (e) {
                submitting = false;
                pcDismissedInteracts.delete(dKey);
                pcInteractDrafts.set(dKey, draft);
                if (pcState.cascadeId === cidSnap) {
                  pcState.messages = [...(pcState.messages || []), m];
                  lastDockSig = null;
                  drawInteractDock();
                }
                const msg = String((e && e.message) || e);
                showError(error, /502/.test(msg)
                  ? t("ПК-мост вернул HTTP 502 на ответ агенту. Обновите LeostryxBridge.exe на ПК (исправлен формат ответа askQuestion).", "PC Bridge returned HTTP 502 on agent reply. Update LeostryxBridge.exe on PC (askQuestion response format fixed).")
                  : msg);
              }
            };
            const isLast = qIdx === qs.length - 1;
            const okBtn = node("button", isLast ? t("Ответить", "Submit") : t("Далее →", "Next →"), "agy-pc-confirm-ok");
            okBtn.type = "button";
            okBtn.addEventListener("click", () => {
              if (!isLast) { draft.activeIdx++; renderQ(); }
              else answer(true);
            });
            const noBtn = node("button", t("Пропустить", "Skip"), "agy-pc-confirm-no");
            noBtn.type = "button";
            noBtn.addEventListener("click", () => answer(false));
            actions.append(noBtn, okBtn);
            card.append(actions);
          };
          renderQ();
          interactDock.append(card);
        } else {
          const card = node("div", undefined, "agy-pc-confirm agy-pc-idock-card");
          const head = node("div", undefined, "agy-pc-confirm-head agy-pc-idock-head");
          head.append(node("strong", t("Требуется подтверждение", "Confirmation required")));
          if (m.kind) head.append(node("span", String(m.kind), "agy-pc-confirm-kind"));
          card.append(head);
          if (m.description) card.append(node("p", m.description, "agy-pc-confirm-desc"));
          if (m.text) card.append(node("pre", m.text));
          const actions = node("div", undefined, "agy-pc-confirm-actions agy-pc-confirm-grid");
          const answer = async (allow, scope = "once") => {
            const cidSnap = pcState.cascadeId;
            pcDismissedInteracts.set(dKey, Date.now() + 8000);
            pcState.messages = (pcState.messages || []).filter(x => x.id !== m.id);
            lastDockSig = null;
            drawInteractDock();
            try {
              await pcApi(entry, "POST", "/api/cascades/interact", { cascadeId: cidSnap, stepIndex: m.stepIndex, kind: m.kind, allow, scope });
              pcLastRev.delete(cidSnap);
              pollSteps(true);
            } catch (e) {
              pcDismissedInteracts.delete(dKey);
              if (pcState.cascadeId === cidSnap) {
                pcState.messages = [...(pcState.messages || []), m];
                lastDockSig = null;
                drawInteractDock();
              }
              showError(error, String((e && e.message) || e));
            }
          };
          const denyBtn = node("button", t("Отклонить", "Deny"), "agy-pc-confirm-no");
          denyBtn.type = "button";
          denyBtn.addEventListener("click", () => answer(false, "once"));
          const onceBtn = node("button", t("Разрешить 1 раз", "Allow once"), "agy-pc-confirm-ok");
          onceBtn.type = "button";
          onceBtn.addEventListener("click", () => answer(true, "once"));
          const convBtn = node("button", t("Для чата", "This chat"), "agy-pc-confirm-scope");
          convBtn.type = "button";
          convBtn.addEventListener("click", () => answer(true, "conversation"));
          const alwaysBtn = node("button", t("Всегда", "Always"), "agy-pc-confirm-scope");
          alwaysBtn.type = "button";
          alwaysBtn.addEventListener("click", () => answer(true, "always"));
          actions.append(denyBtn, onceBtn, convBtn, alwaysBtn);
          card.append(actions);
          interactDock.append(card);
        }
      }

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

      let feedCacheCid = null;
      const feedNodeCache = new Map(); // id -> { sig, el }
      let feedShowingEmpty = false;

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
          await pollSteps(true);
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
        const cpBtn = node("button", undefined, "agy-pc-msg-icbtn");
        cpBtn.type = "button";
        cpBtn.title = t("Копировать", "Copy");
        cpBtn.setAttribute("aria-label", cpBtn.title);
        cpBtn.append(pcIcon("copy", 15));
        cpBtn.addEventListener("click", async () => {
          const ok = await copyText(textToCopy);
          cpBtn.replaceChildren(pcIcon(ok ? "check" : "copy", 15));
          if (ok) cpBtn.classList.add("is-ok");
          setTimeout(() => { cpBtn.replaceChildren(pcIcon("copy", 15)); cpBtn.classList.remove("is-ok"); }, 1400);
        });
        bar.append(cpBtn);
        if (retryPrompt) {
          const rtBtn = node("button", undefined, "agy-pc-msg-icbtn");
          rtBtn.type = "button";
          rtBtn.title = t("Повторить", "Retry");
          rtBtn.setAttribute("aria-label", rtBtn.title);
          rtBtn.append(pcIcon("refresh", 15));
          rtBtn.addEventListener("click", () => sendPromptText(retryPrompt));
          bar.append(rtBtn);
        }
        return bar;
      };

      function feedItemSig(m, lastUserText) {
        const txt = String(m.text || "");
        const th = String(m.thinking || "");
        let mSig = "";
        if (Array.isArray(m.media) && m.media.length) {
          mSig = m.media.map(mm => {
            const mKey = (mm.stepIndex !== undefined) ? (String(pcState.cascadeId || "") + ":s" + mm.stepIndex + ":m" + (mm.mediaIndex || 0)) : "";
            const cachedSingle = mKey ? pcLocalMedia.get(mKey) : null;
            const hasB64 = (mm.inlineData || mm.b64 || (cachedSingle && cachedSingle.inlineData)) ? 1 : 0;
            return (mm.mimeType || mm.mime || "") + ":" + (mm.name || "") + ":" + hasB64 + ":" + (mm.size || 0);
          }).join(",");
        }
        const retrySig = (m.role === "assistant" || m.role === "error") ? String(lastUserText || "").length + ":" + String(lastUserText || "").slice(0, 24) : "";
        return [
          m.role || "",
          m.status || "",
          txt.length,
          txt.slice(0, 32),
          txt.slice(-32),
          th.length,
          m.thinkingDuration || "",
          m.errorCode || "",
          mSig,
          retrySig
        ].join("|");
      }

      function buildFeedItem(m, lastUserText) {
        if (m.role === "user") {
          const row = node("div", undefined, "agy-pc-row agy-pc-row-user");
          const bubble = node("div", undefined, "agy-pc-bubble agy-pc-bubble-user");
          if (Array.isArray(m.media) && m.media.length) {
            const mGrid = node("div", undefined, "agy-pc-msg-media");
            for (const mm of m.media) {
              const mime = String(mm.mimeType || mm.mime || "").toLowerCase();
              const mKey = (mm.stepIndex !== undefined) ? (String(pcState.cascadeId || "") + ":s" + mm.stepIndex + ":m" + (mm.mediaIndex || 0)) : "";
              const cachedSingle = mKey ? pcLocalMedia.get(mKey) : null;
              const b64 = mm.inlineData || mm.b64 || (cachedSingle && cachedSingle.inlineData) || "";
              const mName = mm.name || (cachedSingle && cachedSingle.name) || "";
              if (mime.startsWith("image/")) {
                if (b64) {
                  const src = "data:" + mime + ";base64," + b64;
                  const im = document.createElement("img");
                  im.src = src;
                  im.alt = mName || "image";
                  im.className = "agy-pc-msg-img";
                  im.addEventListener("click", () => openPcImageLightbox(src, mName || "image"));
                  mGrid.append(im);
                } else if (mm.stepIndex !== undefined && (mm.hasUri || mm.omitted)) {
                  const ph = node("div", t("Загрузка фото…", "Loading photo…"), "agy-pc-msg-img-ph");
                  mGrid.append(ph);
                  if (mKey && !pcMediaFetching.has(mKey)) {
                    pcMediaFetching.add(mKey);
                    const cidSnap = pcState.cascadeId;
                    pcApi(entry, "POST", "/api/cascades/media", {
                      cascadeId: cidSnap,
                      stepIndex: mm.stepIndex,
                      mediaIndex: mm.mediaIndex || 0
                    }).then(res => {
                      if (res && res.inlineData) {
                        pcLocalMedia.set(mKey, { mimeType: res.mimeType || mime, inlineData: res.inlineData, name: res.name || mName });
                        if (pcState.cascadeId === cidSnap && root.isConnected) drawMessages();
                      } else {
                        ph.textContent = mName || t("Фото недоступно", "Photo unavailable");
                      }
                    }).catch(() => {
                      ph.textContent = mName || t("Фото недоступно", "Photo unavailable");
                    }).finally(() => { pcMediaFetching.delete(mKey); });
                  }
                } else {
                  const card = node("div", undefined, "agy-pc-msg-file");
                  card.append(node("span", "IMG", "agy-pc-attach-ext"), node("span", mName || mime || "image", "agy-pc-msg-fname"));
                  mGrid.append(card);
                }
              } else {
                const card = node("button", undefined, "agy-pc-msg-file agy-pc-msg-file-btn");
                card.type = "button";
                const extM = /\.([a-z0-9]{1,5})$/i.exec(mName);
                const extLbl = extM ? extM[1].toUpperCase() : (mime.split("/")[1] || "FILE").slice(0, 5).toUpperCase();
                card.append(node("span", extLbl, "agy-pc-attach-ext"), node("span", mName || mime || "file", "agy-pc-msg-fname"));
                card.addEventListener("click", async () => {
                  const localText = mm.text || (cachedSingle && cachedSingle.text) || "";
                  if (localText) {
                    openPcFileViewer(mName || "file", mime, localText, false, localText.length);
                    return;
                  }
                  let rawB64 = b64;
                  if (!rawB64 && mm.stepIndex !== undefined && (mm.hasUri || mm.omitted)) {
                    const cidSnap = pcState.cascadeId;
                    const fnameEl = card.querySelector(".agy-pc-msg-fname");
                    const prevLbl = fnameEl ? fnameEl.textContent : "";
                    if (fnameEl) fnameEl.textContent = t("Загрузка…", "Loading…");
                    try {
                      const res = await pcApi(entry, "POST", "/api/cascades/media", {
                        cascadeId: cidSnap,
                        stepIndex: mm.stepIndex,
                        mediaIndex: mm.mediaIndex || 0
                      });
                      if (res && res.inlineData) {
                        rawB64 = res.inlineData;
                        pcLocalMedia.set(mKey, { mimeType: res.mimeType || mime, inlineData: rawB64, name: res.name || mName });
                      }
                    } catch (err) {
                      showError(error, String((err && err.message) || err));
                      return;
                    } finally {
                      if (fnameEl) fnameEl.textContent = prevLbl;
                    }
                  }
                  if (!rawB64) {
                    openPcFileViewer(mName || "file", mime, "", true, mm.size || 0);
                    return;
                  }
                  const txt = b64ToUtf8(rawB64);
                  const looksBinary = txt.slice(0, 2000).indexOf("\u0000") !== -1;
                  openPcFileViewer(mName || "file", mime, txt, looksBinary, Math.round(rawB64.length * 0.75));
                });
                mGrid.append(card);
              }
            }
            bubble.append(mGrid);
          }
          if (m.text) bubble.append(node("p", m.text));
          row.append(bubble);
          return row;
        }
        if (m.role === "error") {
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
          return row;
        }
        if (m.role === "tool") {
          const chip = node("div", undefined, "agy-pc-tool");
          const stLow = String(m.status || "").toLowerCase();
          const isRun = stLow.includes("run") || stLow.includes("pend") || stLow.includes("progress");
          const isErr = stLow.includes("err") || stLow.includes("fail");
          const tdot = node("span", undefined, "agy-pc-tool-dot" + (isRun ? " run" : (isErr ? " err" : " ok")));
          chip.append(tdot, node("span", m.text, "agy-pc-tool-name"));
          if (m.status) chip.append(node("span", m.status.replace("CORTEX_STEP_STATUS_", "").toLowerCase(), "agy-pc-tool-st"));
          return chip;
        }
        const row = node("div", undefined, "agy-pc-row agy-pc-row-agent");
        const bubble = node("div", undefined, "agy-pc-bubble agy-pc-bubble-agent");
        const head = node("div", undefined, "agy-pc-agent-head");
        head.append(node("span", "✦", "agy-pc-spark"), node("strong", t("Antigravity · ПК", "Antigravity · PC")));
        bubble.append(head);
        if (m.thinking) {
          const det = document.createElement("details");
          det.className = "agy-pc-think";
          const tKey = String(pcState.cascadeId || "") + ":" + String(m.id || "");
          if (pcOpenThinking.has(tKey)) det.open = true;
          const sum = document.createElement("summary");
          const durRaw = String(m.thinkingDuration || "").replace(/s$/i, "");
          const durNum = parseFloat(durRaw);
          const durLbl = Number.isFinite(durNum) && durNum > 0 ? " · " + (durNum >= 10 ? Math.round(durNum) : durNum.toFixed(1)) + t(" с", " s") : "";
          const isStillThinking = !m.text && /run|progress|pend/i.test(String(m.status || ""));
          sum.textContent = (isStillThinking ? t("Думает…", "Thinking…") : t("Размышления", "Thoughts")) + durLbl;
          const tBody = node("div", undefined, "agy-pc-think-body");
          tBody.textContent = String(m.thinking);
          det.append(sum, tBody);
          det.addEventListener("toggle", () => {
            if (det.open) pcOpenThinking.add(tKey);
            else pcOpenThinking.delete(tKey);
          });
          bubble.append(det);
        }
        if (m.text) {
          const body = node("div", undefined, "agy-pc-md");
          safeMessage(String(m.text || ""), body);
          bubble.append(body, makeMsgActions(String(m.text || ""), lastUserText));
        }
        row.append(bubble);
        return row;
      }

      function drawMessages() {
        const atBottom = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 90;
        const cid = String(pcState.cascadeId || "");
        if (feedCacheCid !== cid) {
          feedCacheCid = cid;
          feedNodeCache.clear();
          feedShowingEmpty = false;
          conversation.replaceChildren();
        }
        const renderable = (pcState.messages || []).filter(m => m && m.role !== "question" && m.role !== "confirm");
        if (!renderable.length) {
          if (!feedShowingEmpty) {
            feedNodeCache.clear();
            conversation.replaceChildren();
            const empty = node("div", undefined, "agy-pc-empty");
            empty.append(
              node("div", "🖥", "agy-pc-empty-icon"),
              node("strong", cid
                ? t("В этом чате пока пусто", "No messages yet")
                : t("Прямая связь с ПК", "Direct PC link")),
              node("p", cid
                ? t("Напишите сообщение, чтобы продолжить диалог на ПК.", "Send a message to continue on your PC.")
                : t("Опишите задачу — агент выполнит её в Antigravity Desktop на компьютере.", "Describe a task — the agent will run it in Antigravity Desktop on your PC."))
            );
            conversation.append(empty);
            feedShowingEmpty = true;
          }
          return;
        }
        if (feedShowingEmpty) {
          conversation.replaceChildren();
          feedShowingEmpty = false;
        }
        let lastUserText = "";
        let changed = false;
        const desiredNodes = [];
        const activeIds = new Set();
        for (const m of renderable) {
          if (m.role === "user") lastUserText = String(m.text || "");
          const mid = String(m.id || "");
          activeIds.add(mid);
          const sig = feedItemSig(m, lastUserText);
          let entryNode = feedNodeCache.get(mid);
          if (!entryNode || entryNode.sig !== sig) {
            const el = buildFeedItem(m, lastUserText);
            entryNode = { sig, el };
            feedNodeCache.set(mid, entryNode);
            changed = true;
          }
          desiredNodes.push(entryNode.el);
        }
        for (const k of feedNodeCache.keys()) {
          if (!activeIds.has(k)) {
            feedNodeCache.delete(k);
            changed = true;
          }
        }
        for (let i = 0; i < desiredNodes.length; i++) {
          const want = desiredNodes[i];
          const cur = conversation.children[i];
          if (cur !== want) {
            conversation.insertBefore(want, cur || null);
            changed = true;
          }
        }
        while (conversation.children.length > desiredNodes.length) {
          conversation.removeChild(conversation.lastElementChild);
          changed = true;
        }
        if (changed && atBottom) {
          conversation.scrollTop = conversation.scrollHeight;
        }
      }

      // Sleek 2-row composer matching the main Leostryx chat (attachments/autocomplete, input on top, + / model / thinking / access / mic / send on bottom)
      const composer = node("form", undefined, "agy-pc-composer");
      const input = node("textarea", undefined, "agy-pc-input no-focus-ring");
      input.rows = 1;
      input.maxLength = 10000;
      input.placeholder = t("Спросите что-нибудь; @ — упомянуть, / — действ…", "Ask anything; @ to mention, / for commands…");
      input.value = pcState.draft || "";
      let lastInputH = 38;
      let resizeTimer = 0;
      let prevLen = (input.value || "").length;
      let lastTypedAt = 0;
      const autoResize = (mayShrink = true) => {
        if (!input.value) {
          if (lastInputH !== 38) { lastInputH = 38; input.style.height = "38px"; }
          return;
        }
        if (!mayShrink) {
          // Grow without resetting height="auto" — zero layout reflow while still on the same line
          const sh = input.scrollHeight;
          if (sh > lastInputH + 2) {
            const nextH = Math.min(140, Math.max(38, sh));
            if (nextH !== lastInputH) { lastInputH = nextH; input.style.height = nextH + "px"; }
          }
          return;
        }
        input.style.height = "auto";
        const nextH = Math.min(140, Math.max(38, input.scrollHeight));
        if (nextH !== lastInputH) { lastInputH = nextH; input.style.height = nextH + "px"; }
      };
      const scheduleAutoResize = (mayShrink) => {
        if (!mayShrink && input.value.length < 30 && !input.value.includes("\n")) return;
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { resizeTimer = 0; autoResize(mayShrink); }, mayShrink ? 120 : 60);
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
      const hideAc = () => {
        if (!acPopup.hidden) acPopup.hidden = true;
        acMatch = null;
      };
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

      const levelRu = (lv) => ({ Low: t("Низк.", "Low"), Medium: t("Сред.", "Med"), High: t("Высок.", "High"), XHigh: "XHigh", auto: t("Авто", "Auto"), low: t("Низк.", "Low"), medium: t("Сред.", "Med"), high: t("Высок.", "High"), xhigh: "XHigh" }[lv] || lv);
      const findModelById = (id) => {
        if (!id) return null;
        return (pcState.models || []).find(m => m && m.id === id) || null;
      };
      const shortModelLabel = (raw) => {
        const s = String(raw || "").trim();
        const match = s.match(/^(.+?)\s*\((Low|Medium|High|XHigh|Auto)\)\s*$/i);
        if (!match) return s;
        const lv = (match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()).replace("Xhigh", "XHigh");
        return match[1].trim() + " " + levelRu(lv);
      };

      const updateModelBtn = () => {
        const info = findActiveModelInfo();
        if (info) {
          modelBtnIcon.textContent = info.group.icon;
          modelBtnIcon.classList.toggle("is-claude", info.group.isClaude);
          modelBtnIcon.classList.toggle("is-gemini", info.group.isGemini);
          let lv = info.variant.level ? " " + levelRu(info.variant.level) : "";
          if (!lv && pcState.thinking && pcState.thinking !== "auto") {
            lv = " " + levelRu(pcState.thinking);
          }
          modelBtnText.textContent = info.group.base + lv;
        } else {
          modelBtnIcon.textContent = "✦";
          modelBtnIcon.classList.remove("is-claude");
          modelBtnIcon.classList.add("is-gemini");
          if (pcState.model) {
            const extra = (pcState.thinking && pcState.thinking !== "auto") ? (" " + levelRu(pcState.thinking)) : "";
            modelBtnText.textContent = pcState.model.replace(/^MODEL_/, "") + extra;
          } else {
            const defItem = findModelById(pcState.defaultModel);
            const defTxt = defItem ? shortModelLabel(defItem.label || defItem.id) : "";
            const thTxt = (pcState.thinking && pcState.thinking !== "auto") ? (" · " + levelRu(pcState.thinking)) : "";
            modelBtnText.textContent = defTxt ? (t("Авто · ", "Auto · ") + defTxt + thTxt) : (t("Авто (ПК)", "Auto (PC)") + thTxt);
          }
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
              if (typeof md.defaultModel === "string") pcState.defaultModel = md.defaultModel;
              updateModelBtn();
              host.replaceChildren();
              buildModelSheet(host);
            }
          } catch {} finally { refBtn.disabled = false; }
        });
        head.append(refBtn);
        host.append(head);

        const list = node("div", undefined, "agy-pc-sheet-list");
        // Auto (PC) row with defaultModel hint
        const defItem = findModelById(pcState.defaultModel);
        const autoLabel = defItem
          ? (t("Авто (ПК) · ", "Auto (PC) · ") + shortModelLabel(defItem.label || defItem.id))
          : t("Авто (ПК)", "Auto (PC)");
        const autoRow = node("button", undefined, "agy-pc-mrow" + (!pcState.model ? " is-active" : ""));
        autoRow.type = "button";
        const autoLeft = node("div", undefined, "agy-pc-mrow-left");
        autoLeft.append(node("span", "✦", "agy-pc-spark-ic is-gemini"), node("span", autoLabel, "agy-pc-mrow-name"));
        autoRow.append(autoLeft);
        if (!pcState.model) autoRow.append(node("span", "✓", "agy-pc-check"));
        autoRow.addEventListener("click", () => {
          pcState.model = "";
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
              if (pref.level) {
                const lvLow = pref.level.toLowerCase();
                pcState.thinking = (lvLow === "xhigh") ? "xhigh" : lvLow;
              }
              saveLastPcSession();
              updateModelBtn();
              closeSheet();
            }
          });
          row.append(left);
          if (activeVar) row.append(node("span", "✓", "agy-pc-check"));
          if (g.variants.length > 1) {
            const inlineLevels = node("div", undefined, "agy-pc-inline-levels");
            for (const v of g.variants) {
              const shortLv = v.level === "Medium" ? "Med" : (v.level === "XHigh" ? "XH" : (v.level || "Auto"));
              const b = node("button", shortLv, "agy-pc-lv-opt" + (v.id === pcState.model ? " is-active" : ""));
              b.type = "button";
              b.title = v.label || v.level || v.id;
              b.addEventListener("click", (e2) => {
                e2.stopPropagation();
                pcState.model = v.id;
                if (v.level) {
                  const lvLow = v.level.toLowerCase();
                  pcState.thinking = (lvLow === "xhigh") ? "xhigh" : lvLow;
                }
                saveLastPcSession();
                updateModelBtn();
                closeSheet();
              });
              inlineLevels.append(b);
            }
            row.append(inlineLevels);
          } else if (g.variants[0] && g.variants[0].level) {
            row.append(node("span", g.variants[0].level, "agy-pc-level-pill"));
          }
          list.append(row);
        }
        host.append(list);

        if (!groups.length) {
          host.append(node("div", t("Список моделей с ПК пока пуст — нажмите ↻ или выберите «Авто (ПК)».", "No models loaded from PC yet — tap ↻ or keep Auto (PC)."), "agy-pc-sheet-empty"));
        }

        // Explicit thinking selector strip (for Auto (PC) and models without level suffix like Orchestrator)
        const thinkBar = node("div", undefined, "agy-pc-thinkbar");
        thinkBar.append(node("span", t("Мышление", "Thinking"), "agy-pc-thinkbar-lbl"));
        const thinkOpts = node("div", undefined, "agy-pc-thinkbar-opts");
        for (const [val, lbl] of [
          ["auto", t("Авто", "Auto")],
          ["low", "Low"],
          ["medium", "Medium"],
          ["high", "High"]
        ]) {
          const isCur = (pcState.thinking || "auto") === val || (val === "high" && pcState.thinking === "xhigh");
          const b = node("button", lbl, "agy-pc-lv-opt" + (isCur ? " is-active" : ""));
          b.type = "button";
          b.addEventListener("click", () => {
            pcState.thinking = val;
            saveLastPcSession();
            updateModelBtn();
            thinkOpts.querySelectorAll("button").forEach(el => el.classList.remove("is-active"));
            b.classList.add("is-active");
          });
          thinkOpts.append(b);
        }
        thinkBar.append(thinkOpts);
        host.append(thinkBar);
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
      const accessBtn = node("button", undefined, "agy-pc-tool-btn agy-pc-icon-ctl agy-pc-access-btn");
      accessBtn.type = "button";
      const updateAccessBtn = () => {
        const mode = pcState.access || "ask";
        accessBtn.replaceChildren(pcIcon(mode === "turbo" ? "bolt" : "shield", 17));
        accessBtn.classList.toggle("is-turbo", mode === "turbo");
        accessBtn.classList.toggle("is-auto", mode === "auto");
        accessBtn.classList.toggle("is-ask", mode === "ask");
        const modeLbl = mode === "turbo" ? t("Турбо", "Turbo") : (mode === "auto" ? t("Авто", "Auto") : t("Спрашивать", "Ask"));
        accessBtn.title = t("Профиль безопасности: ", "Security profile: ") + modeLbl;
        accessBtn.setAttribute("aria-label", accessBtn.title);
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
      sendBtn.type = "button";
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
          const tile = node("div", undefined, "agy-pc-attach-tile" + (a.image ? " is-img" : " is-file"));
          tile.title = a.name || "file";
          if (a.image && a.b64) {
            const thumb = document.createElement("img");
            thumb.src = "data:" + (a.mime || "image/png") + ";base64," + a.b64;
            thumb.alt = a.name || "image";
            thumb.className = "agy-pc-attach-thumb";
            tile.append(thumb);
          } else {
            const extMatch = /\.([a-z0-9]{1,5})$/i.exec(a.name || "");
            const badge = node("span", extMatch ? extMatch[1].toUpperCase() : "FILE", "agy-pc-attach-ext");
            const fname = node("span", a.name || "file", "agy-pc-attach-name");
            tile.append(badge, fname);
          }
          const x = node("button", "✕", "agy-pc-attach-rm");
          x.type = "button";
          x.title = t("Убрать вложение", "Remove attachment");
          x.setAttribute("aria-label", t("Убрать вложение", "Remove attachment"));
          x.addEventListener("click", () => { pcState.attachments.splice(i, 1); drawAttach(); updateStatus(); });
          tile.append(x);
          attachRow.append(tile);
        });
      };
      drawAttach();
      const addFiles = async (files) => {
        const TEXT_EXT = /\.(txt|md|json|py|js|mjs|cjs|ts|tsx|jsx|java|kt|kts|xml|yml|yaml|csv|log|sh|bash|html|htm|css|scss|c|cc|cpp|h|hpp|go|rs|sql|ini|conf|cfg|toml|gradle|properties|env|diff|patch|svg)$/i;
        for (const f of Array.from(files || [])) {
          if (f.size > 10 * 1024 * 1024) { showError(error, t("Файл больше 10 МБ: ", "File over 10 MB: ") + f.name); continue; }
          const mime = String(f.type || "").toLowerCase();
          const name = f.name || "file";
          if (mime.startsWith("image/")) {
            const compressed = await compressImageFile(f);
            if (compressed.b64) {
              pcState.attachments.push({ kind: "media", image: true, name, mime: compressed.mime, b64: compressed.b64 });
            }
          } else if (mime.startsWith("text/") || mime === "application/json" || mime === "application/xml" || TEXT_EXT.test(name)) {
            const txt = await f.text();
            pcState.attachments.push({ kind: "text", image: false, name, mime: mime || "text/plain", text: txt.slice(0, 120000) });
          } else {
            const b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.readAsDataURL(f); });
            pcState.attachments.push({ kind: "media", image: false, name, mime: mime || "application/octet-stream", b64 });
          }
        }
        drawAttach();
        updateStatus();
      };
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.multiple = true;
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

      let lastStatusText = null;
      let lastDotCls = null;
      let lastRunning = null;
      let lastSendDisabled = null;

      function updateSendReady() {
        const hasAttach = pcState.attachments.length > 0;
        const shouldDisable = pcState.busy || (!input.value.trim() && !hasAttach);
        if (shouldDisable === lastSendDisabled) return;
        lastSendDisabled = shouldDisable;
        sendBtn.disabled = shouldDisable;
        if (shouldDisable) sendBtn.setAttribute("disabled", "");
        else sendBtn.removeAttribute("disabled");
        sendBtn.classList.toggle("is-ready", !shouldDisable);
      }

      function updateStatus() {
        const txt = pcState.statusText || t("Мост ПК", "PC Bridge");
        if (txt !== lastStatusText) {
          lastStatusText = txt;
          statusLabel.textContent = txt;
        }
        const low = txt.toLowerCase();
        let nextDot = "";
        if (pcState.running || low.includes("выполняет") || low.includes("running")) nextDot = "run";
        else if (low.includes("нет связи") || low.includes("unreachable") || low.includes("не запущен") || low.includes("not running") || low.includes("устарел") || low.includes("expired")) nextDot = "err";
        else if (low.includes("онлайн") || low.includes("online") || low.includes("подключ") || low.includes("connected") || low.includes("найден") || low.includes("ready")) nextDot = "ok";
        if (nextDot !== lastDotCls) {
          lastDotCls = nextDot;
          dot.classList.remove("ok", "run", "err");
          if (nextDot) dot.classList.add(nextDot);
        }
        if (pcState.running !== lastRunning) {
          lastRunning = pcState.running;
          stopBtn.hidden = !pcState.running;
          sendBtn.hidden = pcState.running;
        }
        updateSendReady();
      }

      async function pollSteps(force) {
        if (!activePc || activePc !== entry || !pcState.cascadeId || !root.isConnected) return;
        if (!force && (pcState.busy || pcTermInFlight > 0)) return;
        try {
          const cidSnap = pcState.cascadeId;
          const prevRev = force ? "" : (pcLastRev.get(cidSnap) || "");
          const data = await pcApi(entry, "POST", "/api/cascades/steps", prevRev ? { cascadeId: cidSnap, rev: prevRev } : { cascadeId: cidSnap });
          if (activePc !== entry || !root.isConnected || pcState.cascadeId !== cidSnap) return;
          if (data && data.unchanged) {
            pcState.running = !!data.running;
            pcState.statusText = pcState.running
              ? t("Выполняется на ПК…", "Running on PC…")
              : t("Онлайн · ПК", "Online · PC");
            error.hidden = true;
            updateStatus();
            return;
          }
          if (data && data.rev) pcLastRev.set(cidSnap, String(data.rev));
          const fresh = Array.isArray(data.messages) ? data.messages : [];
          // Re-attach locally cached previews for media whose inlineData was omitted by the bridge to keep steps compact.
          for (const msg of fresh) {
            if (msg && msg.role === "user" && Array.isArray(msg.media) && msg.media.some(x => x && !x.inlineData)) {
              const key = String(pcState.cascadeId || "") + "\n" + String(msg.text || "").trim().slice(0, 120);
              const cached = pcLocalMedia.get(key);
              if (cached && cached.length) {
                msg.media = msg.media.map((x, idx) => (x && !x.inlineData && cached[idx]) ? { ...x, inlineData: cached[idx].inlineData || "", name: x.name || cached[idx].name || "" } : x);
              }
            }
          }
          pcState.messages = fresh;
          pcState.running = !!data.running;
          pcState.statusText = pcState.running
            ? t("Выполняется на ПК…", "Running on PC…")
            : t("Онлайн · ПК", "Online · PC");
          error.hidden = true;
          drawInteractDock();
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
              if (typeof md.defaultModel === "string") pcState.defaultModel = md.defaultModel;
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

      input.addEventListener("input", (ev) => {
        lastTypedAt = Date.now();
        const val = input.value;
        const shrank = val.length < prevLen;
        prevLen = val.length;
        pcState.draft = val;
        updateSendReady();
        if (ev && ev.isComposing) return;
        scheduleAutoResize(shrank);
        if (val.includes("/") || val.includes("@")) updateAc();
        else if (!acPopup.hidden) hideAc();
      });
      input.addEventListener("click", updateAc);
      input.addEventListener("blur", () => { setTimeout(hideAc, 120); });
      const doSend = async () => {
        hideAc();
        const rawText = input.value.trim();
        const attachText = pcTextAttachmentsSuffix();
        const text = [rawText, attachText].filter(Boolean).join("\n\n");
        const media = pcImagesPayload();
        if ((!text && !media) || pcState.busy) return;
        const prevAttachments = pcState.attachments.slice();
        const optMedia = prevAttachments.map(a => ({
          mimeType: a.mime || (a.image ? "image/png" : "application/octet-stream"),
          inlineData: a.b64 || "",
          text: a.text || "",
          name: a.name || ""
        }));
        const optMsg = { id: "opt_" + Date.now(), role: "user", text: rawText, media: optMedia.length ? optMedia : undefined, status: "SENDING" };
        if (optMedia.length) {
          const cacheKey = String(pcState.cascadeId || "") + "\n" + rawText.slice(0, 120);
          pcLocalMedia.set(cacheKey, optMedia);
        }
        pcState.messages = [...(pcState.messages || []), optMsg];
        pcState.draft = "";
        pcState.attachments = [];
        drawAttach();
        input.value = "";
        autoResize();
        try { drawMessages(); } catch {}
        pcState.busy = true;
        pcState.running = true;
        pcState.statusText = t("Отправка на ПК…", "Sending to PC…");
        updateStatus();
        try {
          const res = await pcApi(entry, "POST", "/api/cascades/send", {
            cascadeId: pcState.cascadeId || "",
            text,
            model: pcState.model || undefined,
            thinking: pcState.thinking || undefined,
            access: pcState.access || undefined,
            media
          }, (idx, total) => {
            pcState.statusText = t("Отправка ", "Sending ") + idx + "/" + total + "…";
            updateStatus();
          });
          pcState.cascadeId = res.cascadeId || pcState.cascadeId;
          if (optMedia.length && pcState.cascadeId) {
            pcLocalMedia.set(String(pcState.cascadeId) + "\n" + rawText.slice(0, 120), optMedia);
          }
          pcState.showList = false;
          syncChatView();
          pcState.statusText = t("Выполняется на ПК…", "Running on PC…");
          error.hidden = true;
          await pollSteps(true);
          loadPcHealthAndCascades();
        } catch (e) {
          pcState.messages = (pcState.messages || []).filter(m => m.id !== optMsg.id);
          pcState.attachments = prevAttachments;
          input.value = rawText;
          pcState.draft = rawText;
          pcState.running = false;
          drawAttach();
          autoResize();
          try { drawMessages(); } catch {}
          showError(error, t("Ошибка отправки на ПК: ", "Send failed: ") + String(e && e.message || e));
        } finally {
          pcState.busy = false;
          updateStatus();
        }
      };
      sendBtn.addEventListener("click", (ev) => { ev.preventDefault(); doSend(); });
      input.addEventListener("keydown", ev => {
        if (ev.key === "Escape" && !acPopup.hidden) {
          ev.preventDefault();
          hideAc();
          return;
        }
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          doSend();
        }
      });
      composer.addEventListener("submit", ev => {
        ev.preventDefault();
        doSend();
      });

      wrap.append(topBar, pickerBar, chatListPane, conversation, error, rescanBtn, interactDock, composer);
      root.append(wrap);
      root.classList.add("agy-rc-demo", "agy-pc-active");
      syncChatView();
      drawInteractDock();
      drawMessages();
      autoResize();
      updateStatus();
      loadPcHealthAndCascades();

      // Smoothly lift/lower the composer with the soft keyboard via visualViewport.
      const vv = window.visualViewport;
      let lastKbInset = -1;
      const syncKeyboard = () => {
        if (!wrap.isConnected || !vv) return;
        const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        const activeKb = inset > 80 ? inset : 0;
        if (activeKb === lastKbInset) return;
        lastKbInset = activeKb;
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
      let idleTick = 0;
      pcPollTimer = setInterval(() => {
        if (!root.isConnected || page !== "pcChat") {
          clearInterval(pcPollTimer);
          pcPollTimer = 0;
          if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = 0; }
          if (vv) {
            vv.removeEventListener("resize", syncKeyboard);
            vv.removeEventListener("scroll", syncKeyboard);
          }
          document.removeEventListener("pointerdown", onDocDown, true);
          return;
        }
        if (!pcState.cascadeId) return;
        // Skip polling while the user is actively typing so WebView/Gboard stays smooth.
        if (Date.now() - lastTypedAt < 1200) return;
        if (!pcState.running) {
          idleTick = (idleTick + 1) % 3;
          if (idleTick !== 0) return; // Poll every ~4.5s when idle instead of 1.5s
        } else {
          idleTick = 0;
        }
        pollSteps();
      }, 1500);
    }

    function companion() {
      const compSection = node("section", undefined, "agy-rc-section");
      const secHead = node("div", undefined, "agy-rc-sec-head");
      secHead.append(heading(t("Antigravity на ПК", "Antigravity on PC")));
      if (activePc && !activePc.revoked) {
        secHead.append(button(t("← В чат", "← Back to chat"), () => {
          page = "pcChat";
          render();
        }, "agy-rc-back-pill"));
      }
      const panel = node("div", undefined, "agy-rc-card");
      panel.dataset.testid = "leostryx-companion-pc";
      const saved = loadCompanionList();
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "url";
      input.autocomplete = "off";
      input.autocapitalize = "off";
      input.spellcheck = false;
      input.placeholder = t("https://… · leostryx://pair?… · ssh://…", "https://… · leostryx://pair?… · ssh://…");
      input.className = "agy-rc-companion-input no-focus-ring";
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

      // Saved devices come FIRST so 1-tap connect is always immediately visible at the top.
      if (saved.length) {
        const devList = node("div", undefined, "agy-rc-dev-list");
        saved.forEach(item => {
          const box = node("div", undefined, "agy-rc-dev-item" + (item.revoked ? " revoked" : ""));
          const top = node("div", undefined, "agy-rc-dev-head");
          const isHttp = /^http:\/\//i.test(item.url || "");
          const isBridge = !!item.token;
          const badgeText = item.revoked
            ? t("Отозвано", "Revoked")
            : (isBridge ? t("Мост ПК", "PC Bridge") : (isHttp ? t("HTTP", "HTTP") : t("Готово", "Ready")));
          const badgeCls = item.revoked ? "revoked" : (isBridge ? "ok" : (isHttp ? "warn" : "ok"));
          top.append(
            node("strong", item.name || t("Компьютер", "Computer")),
            node("span", badgeText, "agy-rc-badge " + badgeCls)
          );
          const sub = node("small", item.url, "agy-rc-muted agy-rc-dev-url");
          sub.title = item.url || "";
          const row = node("div", undefined, "agy-rc-dev-actions");
          const connectBtn = button(
            item.revoked ? t("Отозвано", "Revoked") : t("Подключиться", "Connect"),
            () => openLink(item.url, item),
            "agy-rc-primary agy-rc-btn-sm agy-rc-dev-connect"
          );
          row.append(connectBtn);
          if (!isBridge) {
            const extEl = document.createElement("a");
            extEl.className = "agy-rc-button agy-rc-icbtn";
            extEl.href = item.url;
            extEl.target = "_blank";
            extEl.rel = "noopener noreferrer";
            extEl.title = t("Открыть в браузере", "Open in browser");
            extEl.setAttribute("aria-label", extEl.title);
            extEl.append(rcIcon("ext", 15));
            extEl.addEventListener("click", ev => {
              if (item.revoked) {
                ev.preventDefault();
                showError(error, t("Это устройство отозвано — отсканируйте новый QR-код на ПК.", "This device was revoked — scan a new QR code on PC."));
                return;
              }
              showStatus(t("Открываю ссылку во внешнем браузере…", "Opening link in external browser…"));
            });
            row.append(extEl);
          }
          const copyBtn = node("button", undefined, "agy-rc-button agy-rc-icbtn");
          copyBtn.type = "button";
          copyBtn.title = t("Копировать ссылку", "Copy link");
          copyBtn.setAttribute("aria-label", copyBtn.title);
          copyBtn.append(rcIcon("copy", 15));
          copyBtn.addEventListener("click", async () => {
            const ok = await copyText(item.url);
            showStatus(ok ? t("Ссылка скопирована.", "Link copied.") : t("Не удалось скопировать.", "Copy failed."));
          });
          const renBtn = node("button", undefined, "agy-rc-button agy-rc-icbtn");
          renBtn.type = "button";
          renBtn.title = t("Переименовать", "Rename");
          renBtn.setAttribute("aria-label", renBtn.title);
          renBtn.append(rcIcon("edit", 15));
          renBtn.addEventListener("click", () => {
            const nm = window.prompt(t("Новое имя компьютера:", "New computer name:"), item.name || "");
            if (nm && nm.trim()) {
              saveCompanionList(loadCompanionList().map(x => x.id === item.id ? { ...x, name: nm.trim().slice(0, 48) } : x));
              render();
            }
          });
          const rmBtn = node("button", undefined, "agy-rc-button agy-rc-icbtn agy-rc-danger");
          rmBtn.type = "button";
          rmBtn.title = item.revoked ? t("Удалить", "Remove") : t("Отозвать", "Revoke");
          rmBtn.setAttribute("aria-label", rmBtn.title);
          rmBtn.append(rcIcon(item.revoked ? "trash" : "ban", 15));
          rmBtn.addEventListener("click", () => {
            const cur = loadCompanionList();
            if (item.revoked) saveCompanionList(cur.filter(x => x.id !== item.id));
            else saveCompanionList(cur.map(x => x.id === item.id ? { ...x, revoked: true } : x));
            render();
          });
          row.append(copyBtn, renBtn, rmBtn);
          box.append(top, sub, row);
          devList.append(box);
        });
        panel.append(devList, node("div", undefined, "agy-rc-divider"));
      }

      // Compact add/pair block: single input + inline paste icon, and 2-column QR / Connect buttons
      const inputRow = node("div", undefined, "agy-rc-pair-input-row");
      const pasteBtn = node("button", undefined, "agy-rc-button agy-rc-icbtn");
      pasteBtn.type = "button";
      pasteBtn.title = t("Вставить из буфера", "Paste from clipboard");
      pasteBtn.setAttribute("aria-label", pasteBtn.title);
      pasteBtn.append(rcIcon("clip", 15));
      pasteBtn.addEventListener("click", async () => {
        const txt = await readClipboardText();
        if (!txt) {
          showError(error, t("Буфер обмена пуст или недоступен.", "Clipboard is empty or unavailable."));
          return;
        }
        input.value = txt;
        error.hidden = true;
        showStatus(t("Ссылка вставлена — нажмите «По ссылке».", "Link pasted — tap By link."));
      });
      inputRow.append(input, pasteBtn);

      const pairBtns = node("div", undefined, "agy-rc-pair-btns");
      const qrBtn = node("button", undefined, "agy-rc-button agy-rc-primary agy-rc-btn-sm");
      qrBtn.type = "button";
      qrBtn.append(rcIcon("qr", 15), node("span", t("QR-код", "QR code")));
      qrBtn.addEventListener("click", () => openQrScannerModal((parsed, entry) => {
        if (parsed && parsed.kind === "companion") openLink(parsed.url, entry);
        else if (parsed && parsed.kind === "ssh") { render(); window.__agyOpenSsh?.("ssh"); }
        else render();
      }));
      const linkBtn = node("button", undefined, "agy-rc-button agy-rc-btn-sm");
      linkBtn.type = "button";
      linkBtn.append(rcIcon("link", 15), node("span", t("По ссылке", "By link")));
      linkBtn.addEventListener("click", () => openLink(input.value, null));
      pairBtns.append(qrBtn, linkBtn);

      panel.append(inputRow, pairBtns, statusMsg, error);
      if (!saved.length) {
        panel.append(node("p", t("Откройте Remote Control на ПК и отсканируйте QR-код или вставьте ссылку.", "Open Remote Control on your PC and scan the QR code or paste the link."), "agy-rc-muted agy-rc-pair-hint"));
      }
      compSection.append(secHead, panel);
      root.append(compSection);
    }

    function render() {
      clearInterval(demo.timer);
      if (page !== "pcChat" && pcPollTimer) {
        clearInterval(pcPollTimer);
        pcPollTimer = 0;
      }
      root.classList.remove("agy-rc-demo", "agy-pc-active");
      root.replaceChildren();
      if (page === "form") form();
      else if (page === "servers") servers();
      else if (page === "delete") deleteProfile();
      else if (page === "pcChat") pcChatView();
      else { companion(); chat(); securityCard(); }
      if (page !== "pcChat" && root.parentElement) {
        root.parentElement.scrollTop = 0;
      }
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
