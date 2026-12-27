(() => {
  "use strict";

  const storageKey = "leostryx.ssh.v1";
  const t = (ru, en) => (window.__agyI18n?.getLanguage?.() || navigator.language).toLowerCase().startsWith("ru") ? ru : en;
  const id = () => window.__agyRemoteSession.identifier();
  const el = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  };
  const button = (label, action) => {
    const element = el("button", label, "agy-rc-button");
    element.type = "button";
    element.onclick = action;
    return element;
  };
  const agents = [["codex", "Codex"], ["claude", "Claude Code"], ["opencode", "OpenCode"]];
  const pendingSessionCreates = new Map();
  const pending = new Map();
  const catalogRequests = new Map();
  const accountPrefix = "account:";
  const modelId = /^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,199}$/;
  let port;
  window.addEventListener("message", event => {
    if (event.source !== null || event.data !== "leostryx-ssh-v1" || event.ports.length !== 1) return;
    if (port) port.close();
    for (const operation of pending.values()) {
      clearTimeout(operation.timer);
      operation.reject(new Error("CHANNEL_RESET"));
    }
    pending.clear();
    port = event.ports[0];
    port.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); }
      catch { return; }
      const operation = pending.get(message.id);
      if (!operation) return;
      clearTimeout(operation.timer);
      pending.delete(message.id);
      if (message.error) operation.reject(new Error(message.error));
      else operation.resolve(message);
    };
    syncLocalAccount();
    window.__agyCheckNetStatus?.();
  });

  function request(operation, data = {}) {
    return new Promise((resolve, reject) => {
      if (!port) { reject(new Error("NO_CHANNEL")); return; }
      const requestId = id();
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error("SSH_TIMEOUT"));
      }, 27000);
      pending.set(requestId, {resolve, reject, timer});
      try { port.postMessage(JSON.stringify({...data, operation, id: requestId})); }
      catch (error) { clearTimeout(timer); pending.delete(requestId); reject(error); }
    });
  }

  function load() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || "{}");
      return {profiles: Array.isArray(value.profiles) ? value.profiles : [],
        threads: Array.isArray(value.threads) ? value.threads : [], selected: value.selected || "",
        catalogs: value.catalogs && typeof value.catalogs === "object" ? value.catalogs : {}};
    } catch {
      return {profiles: [], threads: [], selected: "", catalogs: {}};
    }
  }

  let state = load();
  const credentials = new Map();
  const drafts = new Map();
  let modal;
  let homeHost;
  let tab;
  let activeThread;
  let agent = "codex";
  let localAgent = "codex";
  let vpsAgent = "codex";
  const accountTabs = [["codex", "ChatGPT"], ["claude", "Claude Code"], ["grok", "Grok"]];
  let chosenProvider = "";
  let selectedEdit;
  let timer;
  let login;
  let busy = false;
  let status;
  let localAccount = {};
  let localBusy = false;
  let localTimer = 0;
  let localSequence = 0;

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && port) {
      syncLocalAccount();
      window.__agyCheckNetStatus?.();
    }
  });
  window.addEventListener("agy:host-resume", () => {
    if (port) window.__agyCheckNetStatus?.();
  });

  function store(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    state = next;
  }

  function current() {
    return state.profiles.find(profile => profile.id === state.selected);
  }

  function sshData(profile) {
    if (!profile) throw new Error("NO_PROFILE");
    const auth = credentials.get(profile.id);
    return {...profile, user: auth?.gatewayUser || profile.user,
      identity: auth?.identity || "", password: auth?.password || ""};
  }

  function explain(error) {
    switch (error.message) {
      case "SSH_AUTH_FAILED": return t("SSH не принял данные входа. Проверь профиль и ключ или новый код InstaBox.", "SSH rejected authentication. Check your profile and key or renew the InstaBox code.");
      case "HOST_KEY_REJECTED": return t("Отпечаток SSH-сервера не совпал.", "The SSH host fingerprint did not match.");
      case "SSH_UNAVAILABLE": case "SSH_TIMEOUT": return t("Сервер SSH не ответил. Проверь адрес и доступность VPS.", "SSH did not respond. Check the address and VPS availability.");
      case "NO_CHANNEL": return t("Модуль SSH недоступен в этой сборке Android.", "The Android SSH module is unavailable.");
      case "CODEX_UNAVAILABLE": return t("На VPS не найден CLI выбранного агента.", "The selected agent CLI was not found on the VPS.");
      case "NO_PROFILE": return t("Сначала добавь SSH-сервер.", "Add an SSH server first.");
      case "INVALID_CONNECTION": return t("Проверь адрес, порт, имя и отпечаток SHA256 сервера.", "Check the address, port, username and SHA256 fingerprint.");
      case "ACCOUNT_REQUIRED": return t("Сначала подключи аккаунт выбранного агента через браузер.", "Sign in to the selected agent first.");
      case "CATALOG_UNAVAILABLE": return t("Агент не вернул каталог. Проверь CLI на VPS. Для каталога Claude нужен Claude Agent SDK.", "The agent did not return a catalog. Check the CLI on the VPS. Claude model discovery requires the Claude Agent SDK.");
      case "MODEL_REQUIRED": return t("Выбери модель из каталога аккаунта.", "Select a model from the account catalog.");
      case "PROVIDER_MISSING": return t("Эта модель больше не доступна в «Провайдерах».", "This model is no longer available in Providers.");
      default: return t("Запрос не выполнен. Проверь SSH и настройки агента на VPS.", "The request failed. Check SSH and agent settings on the VPS.");
    }
  }

  function report(text) { if (status) status.textContent = text; }

  function field(form, label, name, value = "", type = "text") {
    const wrapper = el("label", label, "agy-rc-label");
    const input = el(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.name = name;
    input.value = value;
    input.autocomplete = "off";
    input.spellcheck = false;
    wrapper.append(input);
    form.append(wrapper);
    return input;
  }

  function select(form, label, values, initial) {
    const wrapper = el("label", label, "agy-rc-label");
    const input = el("select");
    for (const [value, label] of values) {
      const option = el("option", label);
      option.value = value;
      input.append(option);
    }
    input.value = initial;
    wrapper.append(input); form.append(wrapper);
    window.__agyThemeSelect(input, label);
    return input;
  }

  function providers(selectedAgent) {
    const formats = {
      codex: ["openai", "mimo"],
      claude: ["anthropic"],
      opencode: ["openai", "mimo", "anthropic", "gemini"]
    };
    try {
      const config = JSON.parse(window.AgyProviders?.load?.() || localStorage.getItem("agyProviders") || "{}");
      return (config.connections || []).flatMap(connection => {
        const type = connection.type || "openai";
        if (!formats[selectedAgent]?.includes(type) || !connection.apiKey ||
            Object.keys(connection.headers || {}).length) return [];
        try {
          const endpoint = new URL(connection.baseUrl);
          if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return [];
          return (connection.selected || []).filter(model => modelId.test(model)).map(model => ({
            id: JSON.stringify([connection.id, model]), label: (connection.name || type) + " · " + model,
            endpoint: endpoint.href.replace(/\/$/, ""), key: connection.apiKey, model, type
          }));
        } catch { return []; }
      });
    } catch { return []; }
  }

  function publishLocal(account) {
    const previous = JSON.stringify([window.__agyLocalProviderAccount, window.__agyLocalProviderModels || []]);
    const {account: name, state, reason, detail, binding, models: items} = account;
    localAccount = {account: name, state, reason, detail, binding, models: items};
    window.__agyLocalProviderAccount = binding ? {name, binding} : null;
    const models = Array.isArray(account.models) ? account.models : [];
    window.__agyLocalProviderModels = account.binding ? models.filter(model => modelId.test(model.id)).map(model => ({
      id: model.id,
      name: model.name || model.id,
      label: (model.name || model.id) + " · ChatGPT",
      route: "leostryx-chatgpt-" + account.binding + "/" + model.id
    })) : [];
    if (previous !== JSON.stringify([window.__agyLocalProviderAccount, window.__agyLocalProviderModels])) {
      window.__agyRefreshProviderModels?.();
      window.__agyRenderProviders?.();
    }
  }

  function localMessage(code) {
    if (typeof code === "string" && code.startsWith("LOCAL_HTTP_")) {
      const status = code.slice("LOCAL_HTTP_".length);
      return t("OpenAI вернул ошибку HTTP " + status + ". Проверь VPN/регион и попробуй снова.", "OpenAI returned HTTP " + status + ". Check VPN/region and try again.");
    }
    switch (code) {
      case "LOCAL_AUTH_DENIED": return t("Вход отменён или доступ отклонён.", "Sign-in was cancelled or access was declined.");
      case "LOCAL_PLAN_SCOPE_REQUIRED": return t("Аккаунт не выдал доступ к подписке ChatGPT (нужна активная подписка Plus/Pro и подтверждение в браузере).", "This account did not grant ChatGPT plan access (requires an active Plus/Pro subscription and consent in browser).");
      case "LOCAL_AUTH_TIMEOUT": return t("Время входа истекло. Запусти его снова.", "Sign-in timed out. Start again.");
      case "LOCAL_CATALOG_FAILED": return t("Вход выполнен, но каталог моделей не загрузился. Нажми «Обновить модели» в строке «Добавленные модели».", "Signed in, but the model catalog failed to load. Tap Refresh models in the Added models row.");
      case "LOCAL_AUTH_REQUIRED": return t("Сессия истекла — войди в ChatGPT заново.", "Session expired — sign in to ChatGPT again.");
      case "LOCAL_AUTH_CODE_REJECTED": return t("OpenAI отклонил код авторизации. Войди в ChatGPT заново.", "OpenAI rejected the authorization code. Sign in to ChatGPT again.");
      case "LOCAL_BROWSER_UNAVAILABLE": return t("Не удалось открыть браузер на устройстве. Установи или выбери браузер по умолчанию.", "Could not open a browser on this device. Install or set a default browser.");
      case "LOCAL_NETWORK_ERROR": return t("Ошибка сети при обмене токена с OpenAI. Проверь интернет/VPN и попробуй снова.", "Network error exchanging token with OpenAI. Check internet/VPN and try again.");
      case "LOCAL_AUTH_INVALID": return t("Ответ авторизации OpenAI не прошёл проверку. Попробуй войти снова.", "OpenAI authorization response failed validation. Please try signing in again.");
      case "LOCAL_STORAGE_FAILED": return t("Не удалось сохранить токен в защищённом хранилище устройства.", "Failed to save token in secure device storage.");
      case "NO_CHANNEL": return t("Нативный канал авторизации недоступен в этой сборке.", "Native sign-in channel is unavailable in this build.");
      default: return t("Не удалось завершить вход (" + (code || "ошибка") + "). Проверь сообщение в браузере.", "Could not complete sign-in (" + (code || "error") + "). Check the browser message.");
    }
  }

  function renderAccountTabs(body, selected, change) {
    const nav = el("nav", "", "agy-ssh-tabs agy-ssh-account-tabs");
    nav.setAttribute("aria-label", t("Сервисы", "Services"));
    for (const [key, name] of accountTabs) {
      const tab = button(name, () => change(key));
      tab.setAttribute("aria-pressed", String(key === selected));
      nav.append(tab);
    }
    body.append(nav);
  }

  function renderLocal(body) {
    const selectorRow = el("div", "", "agy-browser-selector");
    const service = select(selectorRow, t("Сервис", "Service"), accountTabs, localAgent);
    service.onchange = () => { localAgent = service.value; render(); };
    body.append(selectorRow);
    if (localAgent !== "codex") {
      const claude = localAgent === "claude";
      body.append(el("p", claude
        ? t("Вход в Claude для обычного чата через браузер пока не поддерживается. Доступно подключение по API.",
            "Claude browser sign-in for ordinary chat is not yet supported. An API connection is available.")
        : t("Вход в Grok для обычного чата через браузер пока не поддерживается.", "Grok browser sign-in for ordinary chat is not yet supported."), "agy-rc-muted"));
      const actions = el("div", "", "agy-rc-actions");
      if (claude && window.__agyAddProviderType) actions.append(button(t("Подключить по API", "Connect via API"), () => {
        close();
        window.__agyAddProviderType("anthropic");
      }));
      body.append(actions);
      return;
    }
    const account = localAccount;
    if (account.account) body.append(el("p", account.account, "agy-browser-account"));
    const actions = el("div", "", "agy-rc-actions");
    body.append(actions);
    showLocalStatus();
    async function operate(method) {
      if (localBusy) return;
      localBusy = true;
      clearTimeout(localTimer);
      const version = ++localSequence;
      try {
        const account = await request(method);
        if (version !== localSequence) return;
        publishLocal(account);
      }
      catch (problem) {
        if (body.isConnected) report(localMessage(problem.message));
        return;
      } finally { localBusy = false; }
      if (localAccount.state === "waiting") localTimer = setTimeout(syncLocalAccount, 1000);
      if (body.isConnected) render();
    }
    selectorRow.append(button(account.state === "waiting" ? t("Отмена", "Cancel") : account.account ? t("Отключить", "Disconnect") : t("Войти", "Sign in"),
      () => operate(account.state === "waiting" ? "local.cancel" : account.account ? "local.logout" : "local.start")));
  }

  function showLocalStatus() {
    if (localAccount.reason) {
      const base = localMessage(localAccount.reason);
      report(localAccount.detail ? base + " · " + localAccount.detail : base);
    }
    else if (localAccount.state === "waiting") report(t("Заверши вход в браузере и вернись в приложение.", "Complete sign-in in the browser and return to the app."));

  }

  async function syncLocalAccount() {
    if (localBusy) return;
    clearTimeout(localTimer);
    const version = ++localSequence;
    try {
      const account = await request("local.status");
      if (version !== localSequence) return;
      const previous = JSON.stringify(localAccount);
      publishLocal(account);
      if (modal?.open && tab === "local" && previous !== JSON.stringify(localAccount)) render();
      if (localAccount.state === "waiting") localTimer = setTimeout(syncLocalAccount, 1000);
    } catch (problem) {
      if (version === localSequence && modal?.open && tab === "local") report(explain(problem));
    }
  }

  window.__agyRefreshLocalModels = async function () {
    if (localBusy) return { ok: false, busy: true };
    localBusy = true;
    clearTimeout(localTimer);
    const version = ++localSequence;
    try {
      const account = await request("local.models");
      if (version !== localSequence) return { ok: false, stale: true };
      publishLocal(account);
      window.__agyRenderProviders?.();
      if (modal?.open && tab === "local") render();
      const count = (window.__agyLocalProviderModels || []).length;
      if (account.reason) return { ok: false, count, message: localMessage(account.reason) };
      return { ok: true, count };
    } catch (problem) {
      return { ok: false, message: localMessage(problem?.message || "") };
    } finally {
      localBusy = false;
      if (localAccount.state === "waiting") localTimer = setTimeout(syncLocalAccount, 1000);
    }
  };

  window.__agyCheckNetStatus = async function () {
    if (!port) return null;
    try {
      const res = await request("net.status");
      if (typeof res?.online === "boolean") {
        window.__agyNativeOnline = res.online;
        try { window.dispatchEvent(new CustomEvent("agy:net-state", { detail: { online: res.online } })); } catch {}
        return res.online;
      }
    } catch {}
    return null;
  };

  window.__agyPostNotice = async function (opts) {
    if (!port || !opts) return false;
    try {
      const res = await request("notice.post", {
        title: String(opts.title || "Leostryx"),
        body: String(opts.body || ""),
        tag: String(opts.tag || "agy_dev_notice"),
        url: String(opts.url || ""),
        level: String(opts.level || "info"),
      });
      return !!(res && res.posted);
    } catch {
      return false;
    }
  };

  window.__agyOpenFile = async function (path, projectHint) {
    if (!port || !path) return { ok: false, error: port ? "INVALID_REQUEST" : "NO_CHANNEL" };
    try {
      return await request("file.open", {
        path: String(path),
        projectHint: String(projectHint || ""),
      });
    } catch (error) {
      return { ok: false, error: (error && error.message) || "OPEN_FAILED" };
    }
  };

  window.__agyReadFile = async function (path, projectHint, maxBytes) {
    if (!port || !path) return { ok: false, error: port ? "INVALID_REQUEST" : "NO_CHANNEL" };
    try {
      const payload = { path: String(path), projectHint: String(projectHint || "") };
      if (maxBytes) payload.maxBytes = Number(maxBytes);
      return await request("file.read", payload);
    } catch (error) {
      return { ok: false, error: (error && error.message) || "READ_FAILED" };
    }
  };

  window.__agyReadFileBase64 = async function (path, projectHint, maxBytes) {
    if (!port || !path) return { ok: false, error: port ? "INVALID_REQUEST" : "NO_CHANNEL" };
    try {
      const payload = { path: String(path), projectHint: String(projectHint || "") };
      if (maxBytes) payload.maxBytes = Number(maxBytes);
      return await request("file.readBase64", payload);
    } catch (error) {
      return { ok: false, error: (error && error.message) || "READ_FAILED" };
    }
  };

  function catalogKey(profile, agent) {
    return profile.id + ":" + agent;
  }

  function catalogFor(profile, agent) {
    return state.catalogs[catalogKey(profile, agent)] || {models: [], disabled: []};
  }

  function saveCatalog(profile, agent, catalog) {
    const catalogs = {...state.catalogs};
    const key = catalogKey(profile, agent);
    if (catalog) catalogs[key] = catalog;
    else delete catalogs[key];
    store({...state, catalogs});
  }

  async function syncCatalog(profile, selectedAgent, clearPrevious = false) {
    const key = catalogKey(profile, selectedAgent);
    const requestId = id();
    catalogRequests.set(key, requestId);
    if (clearPrevious) saveCatalog(profile, selectedAgent, null);
    report(t("Загружаю модели аккаунта…", "Loading account models…"));
    const view = tab;
    const allowUpdate = () => (modal?.open || homeHost?.isConnected) && tab === view && current()?.id === profile.id;
    try {
      const response = await request("models", {...sshData(profile), agent: selectedAgent});
      if (catalogRequests.get(key) !== requestId) return;
      if (!Array.isArray(response.models)) throw new Error("CATALOG_UNAVAILABLE");
      const models = response.models.filter(model => model && modelId.test(model.id) &&
         typeof model.name === "string" && (selectedAgent !== "opencode" || model.id.startsWith("github-copilot/")));
      const available = new Set(models.map(model => model.id));
      const disabled = catalogFor(profile, selectedAgent).disabled.filter(id => available.has(id));
      saveCatalog(profile, selectedAgent, {models, disabled});
      if (allowUpdate()) {
        render();
        report(models.length
          ? t("Каталог обновлён. Выбранные модели доступны в SSH-чате.", "Catalog refreshed. Selected models are available in SSH chat.")
          : t("Этот аккаунт пока не вернул модели.", "This account did not return any models."));
      }
    } catch (error) {
      if (catalogRequests.get(key) !== requestId) return;
      if (error.message === "ACCOUNT_REQUIRED") saveCatalog(profile, selectedAgent, null);
      if (allowUpdate()) { render(); report(explain(error)); }
    } finally {
      if (catalogRequests.get(key) === requestId) catalogRequests.delete(key);
    }
  }

  function modelCatalogPanel(body, profile, selectedAgent) {
    const catalog = catalogFor(profile, selectedAgent);
    const panel = el("section", "", "agy-rc-form");
    panel.append(el("strong", t("Модели аккаунта", "Account models")),
      button(t("Обновить список моделей", "Refresh model list"), () => syncCatalog(profile, selectedAgent)));
    for (const model of catalog.models) {
      const label = el("label", "", "agy-ssh-consent");
      const enabled = el("input");
      enabled.type = "checkbox";
      enabled.checked = !catalog.disabled.includes(model.id);
      enabled.onchange = () => {
        const latest = catalogFor(profile, selectedAgent);
        if (!latest.models.some(entry => entry.id === model.id)) return;
        const disabled = new Set(latest.disabled);
        if (enabled.checked) disabled.delete(model.id); else disabled.add(model.id);
        saveCatalog(profile, selectedAgent, {...latest, disabled: [...disabled]});
      };
      label.append(enabled, document.createTextNode(model.name));
      panel.append(label);
    }
    body.append(panel);
  }

  function changeTab(next) {
    if (login && next !== "browser") cancelLogin();
    tab = next;
    render();
  }

  function render() {
    clearTimeout(timer);
    if (!modal?.open) {
      if (tab === "chat" && homeHost?.isConnected) renderHome();
      return;
    }
    const panel = modal.firstElementChild;
    panel.classList.toggle("agy-browser-page", tab === "local");
    const header = el("header", "", "agy-rc-header");
    const title = el("h1", tab === "local" ? t("Вход через браузер", "Browser sign-in") : tab === "chat" ? t("SSH-чаты", "SSH chats") : t("Удалённое управление", "Remote control"), "agy-rc-title");
    title.id = "agy-ssh-title";
    const back = button(t("Назад", "Back"), close);
    back.classList.add("agy-page-back");
    header.append(back, title);
    const tabs = el("nav", "", "agy-ssh-tabs");
    tabs.setAttribute("aria-label", t("Подключения", "Connections"));
    const entries = tab === "local" ? [] : [["ssh", t("Серверы SSH", "SSH servers")], ["browser", t("Аккаунты VPS", "VPS accounts")], ["pc", t("ПК · Antigravity", "PC · Antigravity")]];
    for (const [key, label] of entries) {
      const item = button(label, () => changeTab(key));
      item.setAttribute("aria-pressed", String(tab === key));
      tabs.append(item);
    }
    const body = el("div", "", "agy-ssh-body");
    status = el("p", "", "agy-rc-muted");
    status.setAttribute("role", "status");
    status.classList.add("agy-ssh-status");
    panel.replaceChildren(header, tabs, body, status);
    if (tab === "ssh") renderSsh(body);
    else if (tab === "browser") renderLogin(body);
    else if (tab === "local") renderLocal(body);
    else if (tab === "pc") {
      if (typeof window.__agyRemoteControlMount === "function") window.__agyRemoteControlMount(body);
      else body.append(el("p", t("Модуль подключения к ПК загружается…", "PC connection module is loading…"), "agy-rc-muted"));
    }
    else renderChat(body);
  }

  function sessionConversation(panel, profile, session) {
    const form = el("form", "", "agy-rc-form");
    const reply = el("p", "", "agy-rc-message-body");
    const status = el("p", "", "agy-rc-muted");
    const input = field(form, t("Сообщение агенту", "Message to agent"), "controller-prompt", "", "textarea");
    input.maxLength = 10000;
    const send = el("button", t("Отправить", "Send"), "agy-rc-button agy-rc-primary");
    send.type = "submit";
    let operation, submitting = false, runningTurn, stopRequested = false;
    const stop = button(t("Остановить", "Stop"), async () => {
      if (!runningTurn || stopRequested) return;
      stopRequested = true;
      stop.disabled = true;
      try {
        await request("turns.interrupt", {...channel(), turnId: runningTurn});
      } catch (error) {
        stopRequested = false;
        if (form.isConnected) status.textContent = explain(error);
      }
      if (form.isConnected) stop.disabled = stopRequested;
    });
    stop.hidden = true;
    form.append(send, stop, status, reply);
    panel.append(form);
    const channel = () => ({...sshData(profile), sessionId: session.id});
    async function refresh() {
      if (!form.isConnected || submitting) return;
      try {
        const result = await request("turns.latest", channel());
        if (!form.isConnected || submitting) return;
        const turn = result.turn;
        reply.textContent = turn?.reply || "";
        runningTurn = turn?.status === "running" ? turn.id : undefined;
        send.disabled = !!runningTurn;
        stop.hidden = !runningTurn;
        if (!runningTurn) stopRequested = false;
        stop.disabled = stopRequested;
        status.textContent = ({running: stopRequested ? t("Останавливаю задачу…", "Stopping the turn…") :
          t("Агент работает…", "Agent is working…"),
          failed:t("Задача завершилась ошибкой.","The turn failed."),
          interrupted:t("Задача прервана.","The turn was interrupted.")})[turn?.status] || "";
        if (send.disabled) setTimeout(refresh, 2800);
      } catch (error) {
        if (!form.isConnected || submitting) return;
        status.textContent = explain(error);
        if (send.disabled) setTimeout(refresh, 2800);
      }
    }
    form.onsubmit = async event => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text || send.disabled || submitting) return;
      submitting = true;
      send.disabled = true;
      if (operation?.text !== text) operation = {text, id: id()};
      if (window.__agyRequireRemoteAuth && !(await window.__agyRequireRemoteAuth(t("Отправка команды на VPS", "Send command to VPS")))) { if (form.isConnected) status.textContent = t("Отменено: требуется подтверждение.", "Cancelled: verification required."); send.disabled = false; submitting = false; return; }
      try {
        await request("turns.start", {...channel(), text, operationId: operation.id});
        operation = undefined;
        input.value = "";
      } catch (error) {
        if (form.isConnected) status.textContent = explain(error);
        send.disabled = false;
        return;
      } finally {
        submitting = false;
      }
      await refresh();
    };
    refresh();
  }

  function projectSessions(container, profile, project, agents) {
    const panel = el("div", "", "agy-rc-form");
    const entries = el("ul");
    const status = el("p", "", "agy-rc-muted");
    const channel = () => sshData(profile);
    const conversation = el("div");
    let cursor = "", busy = false, openSequence = 0;
    const more = button(t("Ещё сессии", "More sessions"), () => list(false));
    more.hidden = true;
    function addSession(session) {
      const item = el("li");
      item.append(button(session.agentId + " · " + session.createdAt, async () => {
        const sequence = ++openSequence;
        try {
          const row = await request("sessions.get", {...channel(), sessionId: session.id});
          if (!panel.isConnected || sequence !== openSequence) return;
          conversation.replaceChildren();
          status.textContent = t("Открыта запись сессии ", "Session record opened ") + row.id;
          if (row.canSend) sessionConversation(conversation, profile, row);
        } catch (error) { if (panel.isConnected) status.textContent = explain(error); }
      }));
      entries.append(item);
    }
    async function list(reset) {
      if (busy) return;
      busy = true;
      try {
        const page = await request("sessions.list", {...channel(), projectId: project.id, cursor: reset ? "" : cursor});
        if (!panel.isConnected) return;
        if (!Array.isArray(page.sessions)) throw new Error("REMOTE_REGISTRY_INVALID");
        if (reset) entries.replaceChildren();
        page.sessions.forEach(addSession);
        cursor = typeof page.nextCursor === "string" ? page.nextCursor : "";
        more.hidden = !cursor;
        status.textContent = entries.firstChild ? "" : t("Сессий пока нет.", "No sessions yet.");
      } catch (error) { if (panel.isConnected) status.textContent = explain(error); }
      finally { busy = false; }
    }
    panel.append(button(t("Обновить сессии", "Refresh sessions"), () => list(true)));
    for (const agent of agents) {
      panel.append(button(t("Новая сессия ", "New session ") + agent, async () => {
        if (busy) return;
        busy = true;
        const key = JSON.stringify([profile.id, project.id, agent]);
        const operationId = pendingSessionCreates.get(key) || id();
        pendingSessionCreates.set(key, operationId);
        let created = false;
        if (window.__agyRequireRemoteAuth && !(await window.__agyRequireRemoteAuth(t("Подключение к VPS", "Connect to VPS")))) { busy = false; if (panel.isConnected) status.textContent = t("Отменено: требуется подтверждение.", "Cancelled: verification required."); return; }
        try {
          await request("sessions.create", {...channel(), projectId: project.id, agent, operationId});
          pendingSessionCreates.delete(key);
          created = true;
        } catch (error) {
          if (["OPERATION_CONFLICT", "PROJECT_NOT_FOUND", "INVALID_PARAMS", "CAPABILITY_UNSUPPORTED"].includes(error.message)) {
            pendingSessionCreates.delete(key);
          }
          if (panel.isConnected) status.textContent = explain(error);
        } finally {
          busy = false;
        }
        if (created && panel.isConnected) await list(true);
      }));
    }
    panel.append(entries, more, status, conversation);
    container.append(panel);
    list(true);
  }

  function parseInstaBoxCommand(value) {
    const parts = /^ssh\s+(?:-p\s+([0-9]+)\s+)?(ibssh_[a-zA-Z0-9_.~-]+)@([a-zA-Z0-9.-]+)(?:\s+-p\s+([0-9]+))?$/.exec(value.trim());
    if (!parts || (parts[1] && parts[4])) return null;
    const port = Number(parts[1] || parts[4] || 22);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return {user: parts[2], host: parts[3], port};
  }

  function renderSsh(body) {
    const profile = current();
    const chooser = select(body, t("Сервер", "Server"), [["", t("Добавить сервер", "Add server")],
      ...state.profiles.map(profile => [profile.id, profile.name])], profile?.id || "");
    chooser.onchange = () => {
      if (!chooser.value) { selectedEdit = ""; render(); return; }
      store({...state, selected: chooser.value});
      selectedEdit = undefined;
      activeThread = undefined;
      render();
    };
    const form = el("form", "", "agy-rc-form");
    body.append(form);
    const edit = selectedEdit === "" ? null : profile;
    const name = field(form, t("Название", "Name"), "name", edit?.name);
    const host = field(form, t("Адрес SSH", "SSH host"), "host", edit?.host);
    const portField = field(form, t("Порт SSH", "SSH port"), "port", edit?.port || "22");
    portField.inputMode = "numeric";
    const user = field(form, t("Пользователь SSH", "SSH username"), "user", edit?.user || "user");
    const fingerprint = field(form, t("Отпечаток ключа сервера (SHA256)", "Server host-key fingerprint (SHA256)"), "fingerprint", edit?.fingerprint);
    fingerprint.placeholder = "SHA256:…";
    const workspace = field(form, t("Папка проекта на VPS", "Project directory on the VPS"), "workspace", edit?.workspace);
    workspace.placeholder = "/data/workspace";
    const secret = field(form, t("Пароль SSH или пароль ключа", "SSH password or key passphrase"), "password", "", "password");
    const identity = field(form, t("Приватный ключ SSH", "SSH private key"), "identity", "", "textarea");
    identity.classList.add("agy-ssh-key");
    const instabox = field(form, t("Команда подключения к SSH-серверу", "SSH server connection command"), "instabox", "", "password");
    instabox.placeholder = "ssh ibssh_…@…";
    const note = el("p", t("Данные входа SSH действуют в открытом приложении. Профиль сохраняет адрес, папку и отпечаток сервера.",
      "SSH credentials last for the current app session. The profile saves the host, directory and fingerprint."), "agy-rc-muted");
    form.append(note);
    const save = el("button", t("Сохранить и проверить SSH", "Save and check SSH"), "agy-rc-button agy-rc-primary");
    save.type = "submit";
    form.append(save);
    if (edit) {
      const results = el("div", "", "agy-rc-form");
      const list = el("ul");
      let cursor = 0;
      const load = button(t("Загрузить проекты контроллера", "Load controller projects"), async () => {
        load.disabled = true;
        try {
          const page = await request("projects", {...sshData(edit), cursor});
          if (!form.isConnected) return;
          if (!Array.isArray(page.projects)) throw new Error("REMOTE_REGISTRY_INVALID");
          const next = page.nextCursor;
          if (next != null && (!Number.isInteger(next) || next <= cursor)) throw new Error("REMOTE_REGISTRY_INVALID");
          if (!cursor) list.replaceChildren();
          for (const project of page.projects) {
            if (typeof project?.name !== "string") continue;
            const agents = Array.isArray(project.availableAgents) ?
              project.availableAgents.filter(id => id === "codex" || id === "claude") : [];
            const item = el("li", project.name + (agents.length ? " · " + agents.join(", ") : ""));
            if (agents.length && typeof project.id === "string") {
              item.append(button(t("Сессии", "Sessions"), event => {
                event.currentTarget.remove();
                projectSessions(item, edit, project, agents);
              }));
            }
            list.append(item);
          }
          if (!list.firstChild) list.append(el("li", t("Нет доступных проектов.", "No available projects.")));
          if (next == null) {
            load.textContent = t("Обновить проекты контроллера", "Refresh controller projects");
            cursor = 0;
          } else {
            load.textContent = t("Ещё проекты", "More projects");
            cursor = next;
          }
          report("");
        } catch (error) {
          if (form.isConnected) report(t("Не удалось получить проекты контроллера. ", "Could not load controller projects. ") + explain(error));
        } finally {
          if (form.isConnected) load.disabled = false;
        }
      });
      results.append(load, list);
      body.append(results);
    }
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      const parsed = parseInstaBoxCommand(instabox.value);
      const sshHost = (parsed?.host || host.value).trim().replace(/^\[|\]$/g, "");
      const portValue = parsed?.port ?? Number(portField.value);
      const loginName = user.value.trim();
      if (instabox.value.trim() && !parsed || !/^[a-zA-Z0-9:.%-]{1,253}$/.test(sshHost) ||
          !Number.isInteger(portValue) || portValue < 1 || portValue > 65535 ||
          !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}$/.test(loginName) || loginName.startsWith("ibssh_") ||
          !/^SHA256:[a-zA-Z0-9+/]{43}$/.test(fingerprint.value.trim()) ||
          !/^\/[^\x00-\x1f]*$/.test(workspace.value.trim()) || !name.value.trim()) {
        report(explain(new Error("INVALID_CONNECTION"))); return;
      }
      const next = {id: edit?.id || id(), name: name.value.trim().slice(0, 60), host: sshHost, port: portValue,
        user: loginName, fingerprint: fingerprint.value.trim(), workspace: workspace.value.trim(), gateway: !!parsed || !!edit?.gateway};
      const changedTarget = edit && ["host", "port", "user", "fingerprint", "workspace", "gateway"].some(key => edit[key] !== next[key]);
      if (changedTarget && state.threads.some(thread => thread.profile === edit.id)) {
        report(t("У профиля есть чаты. Для другой машины или папки добавь новый профиль.", "This profile has chats. Add a new profile for a different server or project."));
        return;
      }
      const replacement = secret.value || identity.value || parsed;
      if (replacement || changedTarget) credentials.set(next.id, {password: secret.value, identity: identity.value.trim(),
        gatewayUser: parsed?.user || ""});
      try {
        const profiles = edit ? state.profiles.map(item => item.id === next.id ? next : item) : [...state.profiles, next];
        store({...state, profiles, selected: next.id});
      } catch { report(t("Не удалось сохранить профиль.", "Could not save the profile.")); return; }
      selectedEdit = undefined;
      secret.value = identity.value = instabox.value = "";
      busy = true; save.disabled = true;
      report(t("Подключаюсь по SSH…", "Connecting over SSH…"));
      try {
        await request("check", {...sshData(next), agent});
        if (tab === "ssh") { render(); report(t("SSH подключён. Агент найден.", "SSH connected. Agent CLI is available.")); }
      } catch (error) {
        if (tab === "ssh") { render(); report(explain(error)); }
      } finally { busy = false; save.disabled = false; }
    };
  }

  function cancelLogin() {
    if (!login) return;
    const previous = login;
    login = undefined;
    request("login.cancel", {login: previous.id}).catch(() => {});
  }

  function renderLogin(body) {
    const heading = el("strong", t("Добавленные серверы VPS", "Saved VPS servers"));
    body.append(heading);
    if (!state.profiles.length) { const emp = el("div", "", "agy-rc-actions"); emp.append(el("p", t("Нет добавленных серверов.", "No servers added."), "agy-rc-muted"), button(t("Сканировать QR", "Scan QR"), () => window.__agyOpenQrScanner?.(() => render())), button(t("Добавить сервер", "Add server"), () => { selectedEdit = undefined; changeTab("ssh"); })); body.append(emp); }
    for (const profile of state.profiles) {
      const row = el("div", "", "agy-vps-profile");
      const info = el("div", "", "agy-vps-info");
      info.append(el("strong", profile.name), el("span", (profile.user || "") + "@" + (profile.host || ""), "agy-rc-muted"));
      const edit = button(t("Изменить", "Edit"), () => { store({...state, selected: profile.id}); selectedEdit = undefined; changeTab("ssh"); });
      const remove = button(t("Удалить", "Remove"), () => {
        if (!window.confirm(t("Удалить этот сервер? SSH-чаты сохранятся.", "Remove this server? SSH chats will be preserved."))) return;
        const profiles = state.profiles.filter(item => item.id !== profile.id);
        const catalogs = Object.fromEntries(Object.entries(state.catalogs || {}).filter(([key]) => !key.startsWith(profile.id + ":")));
        store({...state, profiles, catalogs,
          selected: state.selected === profile.id ? (profiles[0]?.id || "") : state.selected});
        credentials.delete(profile.id);
        activeThread = undefined;
        render();
      });
      row.append(info, edit, remove);
      body.append(row);
    }
    return;

    const profile = current();
    if (!profile) { body.append(button(t("Добавить SSH-сервер", "Add SSH server"), () => changeTab("ssh"))); return; }
    const server = select(body, t("SSH-сервер", "SSH server"),
      state.profiles.map(item => [item.id, item.name]), profile.id);
    server.onchange = () => { cancelLogin(); store({...state, selected: server.value}); activeThread = undefined; render(); };
    const area = el("div", "", "agy-rc-form");
    body.append(area);
    if (!login) {
      modelCatalogPanel(body, profile, vpsAgent);
      area.append(button(t("Начать вход", "Start sign-in"), async () => {
        const session = {id: id(), agent: vpsAgent};
        login = session;
        report(t("Запускаю вход на VPS…", "Starting sign-in on the VPS…"));
        try {
          await request("login.start", {...sshData(profile), login: session.id, agent: session.agent});
          if (login !== session) { request("login.cancel", {login: session.id}).catch(() => {}); return; }
          render();
        } catch (error) { if (login === session) { login = undefined; render(); report(explain(error)); } }
      }));
      return;
    }
    const flow = login;
    const link = el("a", t("Открыть вход в браузере", "Open sign-in in browser"), "agy-rc-button");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const code = el("code");
    const codeInput = field(area, t("Код из браузера для Claude", "Claude code from browser"), "code", "", "password");
    const submit = button(t("Подтвердить код", "Submit code"), async () => {
      try {
        await request("login.submit", {login: flow.id, code: codeInput.value.trim()});
        codeInput.value = "";
        report(t("Проверяю вход…", "Checking sign-in…"));
      } catch (error) { report(explain(error)); }
    });
    const github = button(t("Продолжить через GitHub.com", "Continue with GitHub.com"), async () => {
      github.disabled = true;
      try { await request("login.github", {login: flow.id}); }
      catch (error) { github.disabled = false; report(explain(error)); }
    });
    codeInput.parentElement.hidden = submit.hidden = github.hidden = true;
    link.hidden = true;
    area.append(link, code, submit, github, button(t("Отмена", "Cancel"), () => { cancelLogin(); render(); }));
    report(t("Ожидаю ссылку от агента…", "Waiting for the agent’s sign-in link…"));
    async function poll() {
      if (login !== flow || !modal?.open || tab !== "browser") return;
      try {
        const result = await request("login.read", {login: flow.id});
        if (login !== flow || !link.isConnected) return;
        if (result.state !== "waiting") {
          login = undefined; render();
          if (result.state === "ready") {
            await syncCatalog(profile, flow.agent, true);
          } else {
            report(t("Вход не завершился. Запусти его заново или проверь настройки учётной записи.", "Sign-in did not complete. Restart it or check the account settings."));
          }
          return;
        }
        github.hidden = !result.needsGitHubChoice;
        if (result.url) {
          link.href = result.url; link.hidden = false;
          code.textContent = result.code || "";
          codeInput.parentElement.hidden = submit.hidden = !result.needsCode;
          report(t("Заверши вход в браузере.", "Complete sign-in in the browser."));
        }
      } catch (error) { if (login === flow) report(explain(error)); }
      if (login === flow && link.isConnected) timer = setTimeout(poll, 1500);
    }
    poll();
  }

  function renderChat(body) {
    const profile = current();
    if (!profile) { const emp = el("div", "", "agy-rc-actions"); emp.append(el("p", t("Нет подключённого сервера. Добавьте VPS или отсканируйте QR-код.", "No server configured. Add a VPS or scan a QR code."), "agy-rc-muted"), button(t("Сканировать QR", "Scan QR"), () => window.__agyOpenQrScanner?.(() => render())), button(t("Добавить сервер", "Add server"), () => changeTab("ssh")), button(t("Проверить сеть", "Retry network"), () => window.__agyCheckNetStatus?.())); body.append(emp); return; }
    const picker = select(body, t("Сервер и проект", "Server and project"),
      state.profiles.map(profile => [profile.id, profile.name + " · " + profile.workspace]), profile.id);
    picker.onchange = () => { store({...state, selected: picker.value}); activeThread = undefined; render(); };
    const threads = state.threads.filter(thread => thread.profile === profile.id);
    const thread = threads.find(item => item.id === activeThread);
    const chats = select(body, t("SSH-чат", "SSH chat"), [["", t("Новый чат", "New chat")],
      ...threads.map(item => [item.id, item.title])], thread?.id || "");
    chats.onchange = () => { activeThread = chats.value; render(); };
    const agentPicker = select(body, t("Агент", "Agent"), agents, thread?.agent || agent);
    agentPicker.disabled = !!thread;
    agentPicker.onchange = () => { agent = agentPicker.value; chosenProvider = ""; render(); };
    const selectedAgent = thread?.agent || agent;
    const savedProviders = providers(selectedAgent);
    const catalog = catalogFor(profile, selectedAgent);
    const modelOptions = catalog.models.filter(model => !catalog.disabled.includes(model.id))
      .map(model => [accountPrefix + model.id, model.name + " · " + t("аккаунт", "account")]);
    const currentModel = thread?.provider || "";
    if (currentModel.startsWith(accountPrefix) && !modelOptions.some(([id]) => id === currentModel)) {
      modelOptions.push([currentModel, currentModel.slice(accountPrefix.length) + " · " + t("аккаунт", "account")]);
    }
    const options = [["", selectedAgent === "opencode" ? t("Выбрать модель", "Choose a model")
      : t("Настройки агента на VPS", "Agent defaults on VPS")], ...modelOptions, ...savedProviders.map(item => [item.id, item.label])];
    const model = select(body, t("Модель", "Model"), options, thread ? currentModel : chosenProvider);
    model.disabled = !!thread;
    model.onchange = () => { chosenProvider = model.value; };
    if (!thread) body.append(button(t("Обновить список моделей", "Refresh model list"),
      () => syncCatalog(profile, selectedAgent)));
    const consent = el("label", "", "agy-ssh-consent");
    const authorize = el("input");
    authorize.type = "checkbox"; authorize.checked = false;
    consent.append(authorize, document.createTextNode(t("⚠ Передать ключ выбранного провайдера агенту на этом VPS на время задачи. По умолчанию выключено: ключ покидает телефон.",
      "Pass the selected provider key to the agent on this VPS for this task.")));
    const log = el("section", "", "agy-ssh-log");
    log.setAttribute("aria-label", t("История SSH-чата", "SSH chat history"));
    function timeline(current) {
      const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      log.replaceChildren();
      for (const turn of current?.turns || []) {
        log.append(el("p", turn.prompt, "agy-rc-entry agy-rc-message-user"));
        if (turn.reply) log.append(el("p", turn.reply, "agy-rc-entry agy-rc-message-agent"));
        if (turn.note) log.append(el("small", turn.note, "agy-rc-muted"));
      }
      if (atBottom || !log.scrollTop) log.scrollTop = log.scrollHeight;
    }
    body.append(log);
    timeline(thread);
    const form = el("form", "", "agy-rc-form");
    body.append(form);
    const draftKey = thread?.id || "new:" + profile.id;
    const prompt = field(form, t("Сообщение агенту", "Message agent"), "prompt", drafts.get(draftKey), "textarea");
    prompt.maxLength = 10000;
    prompt.oninput = () => drafts.set(draftKey, prompt.value);
    const send = el("button", t("Отправить", "Send"), "agy-rc-button agy-rc-primary");
    send.type = "submit";
    const stop = button(t("Остановить", "Stop"), async () => {
      const current = state.threads.find(item => item.id === thread?.id);
      const turn = current?.turns.at(-1);
      if (!turn?.running || stop.disabled) return;
      stop.disabled = true;
      try {
        const result = await request("stop", {...sshData(profile), agent: current.agent, job: turn.id});
        if (!form.isConnected) return;
        if (result.output.trim() === "requested") {
          report(t("Запрос на остановку передан.", "Stop requested."));
          return;
        }
        if (result.output.trim() === "unsupported") {
          report(t("Эта задача запущена в старой сборке и не поддерживает остановку.", "This task was started by an older build and does not support stopping."));
        }
      } catch (error) {
        if (form.isConnected) report(explain(error));
      }
      if (form.isConnected) stop.disabled = false;
    });
    stop.hidden = !thread?.turns.at(-1)?.running;
    form.append(consent, send, stop);
    const flagModel = () => {
      const selected = thread ? thread.provider : model.value;
      consent.hidden = !selected || selected.startsWith(accountPrefix);
    };
    model.addEventListener("change", flagModel);
    flagModel();

    async function poll() {
      if (!form.isConnected || tab !== "chat" || (!modal?.open && !homeHost?.isConnected)) return;
      const current = state.threads.find(item => item.id === thread?.id);
      const turn = current?.turns.at(-1);
      if (!turn?.running) { send.disabled = false; return; }
      send.disabled = true;
      if (profile.gateway && !credentials.get(profile.id)?.gatewayUser) {
        report(t("Для восстановления соединения введи команду InstaBox во вкладке SSH.", "Enter the InstaBox command under SSH to reconnect."));
        return;
      }
      try {
        const data = await request("read", {...sshData(profile), agent: current.agent, job: turn.id});
        if (!form.isConnected) return;
        const lines = data.output.split("\n");
        const remoteState = lines.shift();
        const messages = new Map();
        let threadId = current.remoteId;
        for (const line of lines) {
          let event;
          try { event = JSON.parse(line); } catch { continue; }
          if (event.type === "thread.started") threadId = event.thread_id;
          if (event.type === "system" && event.subtype === "init") threadId = event.session_id;
          if (typeof event.sessionID === "string" && event.sessionID.startsWith("ses_")) threadId = event.sessionID;
          if (event.type === "text" && typeof event.part?.text === "string") messages.set(event.part.id, event.part.text);
          if (event.item?.type === "agent_message") messages.set(event.item.id, event.item.text);
          if (event.type === "result" && !event.is_error && typeof event.result === "string") messages.set("result", event.result);
        }
        const reply = [...messages.values()].filter(value => typeof value === "string").join("\n\n");
        turn.reply = reply || turn.reply;
        if (threadId) current.remoteId = threadId;
        if (remoteState !== "running") {
          turn.running = false;
          turn.note = remoteState === "exit stopped" ? t("Задача остановлена.", "Task stopped.") :
            remoteState === "exit 0" ? "" : t("Агент завершился с ошибкой или задача не была принята на VPS.",
            "The agent returned an error or the VPS did not accept the task.");
        }
        store({...state});
        timeline(current);
        send.disabled = turn.running;
        stop.hidden = !turn.running;
        report(turn.running ? t("Агент работает на VPS", "Agent is running on the VPS") + " · " + (() => { const sec = Math.max(0, Math.floor((Date.now() - (turn.startedAt || Date.now())) / 1000)); return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0"); })() : "");
        if (!turn.running) return;
      } catch (error) {
        report(explain(error));
        if (["SSH_AUTH_FAILED", "HOST_KEY_REJECTED", "NO_CHANNEL"].includes(error.message)) return;
      }
      if (form.isConnected) timer = setTimeout(poll, 3200);
    }

    form.onsubmit = async event => {
      event.preventDefault();
      if (!prompt.value.trim() || send.disabled || busy) return;
      const providerId = thread ? thread.provider : model.value;
      const accountModel = providerId?.startsWith(accountPrefix) ? providerId.slice(accountPrefix.length) : "";
      const provider = providerId && !accountModel && savedProviders.find(item => item.id === providerId);
      if (providerId && !accountModel && !provider) { report(explain(new Error("PROVIDER_MISSING"))); return; }
      if (selectedAgent === "opencode" && !accountModel && !provider) { report(explain(new Error("MODEL_REQUIRED"))); return; }
      if (provider && !authorize.checked) {
        report(t("Подтверди передачу ключа этому серверу.", "Confirm sending the provider key to this server.")); return;
      }
      if (profile.gateway && !credentials.get(profile.id)?.gatewayUser) {
        report(t("Введи команду InstaBox во вкладке SSH.", "Enter the InstaBox connection command under SSH."));
        return;
      }
      const text = prompt.value.trim();
      const current = thread || {id: id(), profile: profile.id, agent, provider: providerId, title: text.slice(0, 60), turns: []};
      const turn = {id: id(), prompt: text, reply: "", running: true, startedAt: Date.now()};
      const updated = {...current, turns: [...current.turns, turn]};
      try {
        store({...state, threads: thread ? state.threads.map(item => item.id === thread.id ? updated : item) : [...state.threads, updated]});
      } catch { report(t("Не удалось сохранить SSH-чат.", "Could not save the SSH chat.")); return; }
      activeThread = current.id;
      drafts.delete(draftKey);
      prompt.value = "";
      busy = true; send.disabled = true;
      report(t("Отправляю задачу на VPS…", "Sending the task to the VPS…"));
      if (window.__agyRequireRemoteAuth && !(await window.__agyRequireRemoteAuth(t("Запуск задачи на VPS", "Start task on VPS")))) { busy = false; send.disabled = false; report(t("Отменено: требуется подтверждение.", "Cancelled: verification required.")); return; }
      try {
        await request("start", {...sshData(profile), agent: current.agent, job: turn.id, thread: current.remoteId || "",
          prompt: text, ...(accountModel && {model: accountModel}), ...(provider && {provider: {endpoint: provider.endpoint, model: provider.model, key: provider.key, type: provider.type}})});
      } catch (error) {
        if (!["SSH_TIMEOUT", "CHANNEL_RESET"].includes(error.message)) {
          turn.running = false;
          turn.note = explain(error);
          try { store({...state}); } catch {}
        }
      } finally {
        busy = false;
        if ((modal?.open || homeHost?.isConnected) && tab === "chat" && state.selected === profile.id && activeThread === current.id) render();
      }
    };
    poll();
  }

  function close() {
    if (!modal?.open) return false;
    cancelLogin();
    clearTimeout(timer);
    modal.close();
    if (homeHost?.isConnected) { tab = "chat"; render(); }
    if (tab === "ssh" || tab === "browser" || tab === "chat") window.__agyRenderProviders?.();
    return true;
  }

  function renderHome() {
    if (!homeHost?.isConnected) return;
    clearTimeout(timer);

    // If a PC Bridge session is already active, switching to Remote Control shows that connected chat directly!
    if (!window.__agyPcHomeShowDevices) {
      try {
        const lastRaw = localStorage.getItem("leostryx.pcBridge.last.v1");
        const last = lastRaw ? JSON.parse(lastRaw) : null;
        if (last && last.url) {
          const list = (typeof window.__agyLoadPcList === "function") ? window.__agyLoadPcList() : JSON.parse(localStorage.getItem("leostryx.companion.v1") || "[]");
          const match = Array.isArray(list) ? list.find(x => x && !x.revoked && x.token && String(x.url || "").replace(/\/+$/, "") === String(last.url || "").replace(/\/+$/, "")) : null;
          if (match && typeof window.__agyRemoteControlMount === "function") {
            homeHost.replaceChildren();
            window.__agyRemoteControlMount(homeHost);
            return;
          }
          if (match && typeof window.__agyRemoteControlMount !== "function") {
            if (!document.querySelector('link[href*="agy_remote_control.css"]')) {
              const lk = document.createElement("link");
              lk.rel = "stylesheet";
              lk.href = "/agy_remote_control.css";
              document.head.appendChild(lk);
            }
            const sc = document.createElement("script");
            sc.src = "/agy_remote_control.js";
            sc.onload = () => renderHome();
            document.head.appendChild(sc);
            return;
          }
        }
      } catch {}
    }

    homeHost.replaceChildren();
    const container = el("section", "", "agy-rc agy-ssh-home");
    const list = el("section", "", "agy-ssh-home-list");
    const title = el("strong", t("Удалённое управление", "Remote Control"));
    const add = button(t("Новый чат", "New chat"), () => { activeThread = undefined; render(); });
    list.append(title, add);

    // Quick-connect PC Antigravity directly from chat (compact card, no need to go into Settings!)
    const pcCard = el("div", "", "agy-rc-card");
    pcCard.style.cssText = "display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--foreground,#fff) 5%,transparent);border:1px solid color-mix(in srgb,var(--foreground,#fff) 10%,transparent);box-sizing:border-box;";
    const pcTop = el("div", "", "");
    pcTop.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;";
    const pcTitle = el("strong", t("Antigravity на ПК", "Antigravity on PC"));
    pcTitle.style.cssText = "font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
    pcTop.append(
      pcTitle,
      (() => {
        const qr = button(t("QR / Ссылка", "QR / Link"), () => {
          const openScan = () => {
            if (typeof window.__agyOpenQrScanner !== "function") {
              window.__agyOpenSsh?.("pc");
              return;
            }
            window.__agyOpenQrScanner((parsed, entry) => {
              if (parsed && parsed.kind === "companion" && entry && entry.token && typeof window.__agyOpenPcBridgeDirect === "function") {
                window.__agyOpenPcBridgeDirect(homeHost, entry);
              } else if (parsed && parsed.kind === "companion") {
                if (typeof window.__agyOpenInLeostryx === "function") window.__agyOpenInLeostryx(parsed.url);
                else if (typeof window.__agyOpenRemoteUrl === "function") window.__agyOpenRemoteUrl(parsed.url);
                renderHome();
              } else if (parsed && parsed.kind === "ssh") {
                window.__agyOpenSsh?.("ssh");
              } else {
                renderHome();
              }
            });
          };
          if (typeof window.__agyOpenQrScanner === "function") {
            openScan();
            return;
          }
          // Lazy-load agy_remote_control.js/css when invoked straight from the chat home screen
          if (!document.querySelector('link[href*="agy_remote_control.css"]')) {
            const lk = document.createElement("link");
            lk.rel = "stylesheet";
            lk.href = "/agy_remote_control.css";
            document.head.appendChild(lk);
          }
          const sc = document.createElement("script");
          sc.src = "/agy_remote_control.js";
          sc.onload = openScan;
          sc.onerror = () => window.__agyOpenSsh?.("pc");
          document.head.appendChild(sc);
        });
        qr.classList.add("agy-rc-primary");
        qr.style.cssText = "flex:0 0 auto;min-height:34px;padding:0 12px;border-radius:10px;font-size:0.82rem;white-space:nowrap;";
        return qr;
      })()
    );
    pcCard.append(pcTop);
    const pcList = (typeof window.__agyLoadPcList === "function")
      ? window.__agyLoadPcList().filter(x => x && !x.revoked)
      : [];
    if (pcList.length) {
      const pcRow = el("div", "", "agy-rc-actions agy-rc-actions-wrap");
      for (const dev of pcList.slice(0, 4)) {
        const label = (dev.token ? "🖥 " : "🌐 ") + (dev.name || t("Компьютер", "PC"));
        const devBtn = button(label, () => {
          if (dev.token && typeof window.__agyOpenPcBridgeDirect === "function") {
            window.__agyOpenPcBridgeDirect(homeHost, dev);
          } else if (typeof window.__agyOpenInLeostryx === "function") {
            window.__agyOpenInLeostryx(dev.url);
          } else {
            window.__agyOpenRemoteUrl?.(dev.url);
          }
        });
        devBtn.style.cssText = "min-height:32px;padding:0 10px;font-size:0.8rem;border-radius:9px;";
        pcRow.append(devBtn);
      }
      pcCard.append(pcRow);
    } else {
      const hint = el("small", t("start_windows.bat → QR или leostryx://pair?…", "start_windows.bat → QR or leostryx://pair?…"), "agy-rc-muted");
      hint.style.cssText = "font-size:0.75rem;line-height:1.25;";
      pcCard.append(hint);
    }
    list.append(pcCard);

    const profile = current();
    const head = el("div", "", "agy-ssh-server-head");
    head.style.cssText = "display:flex;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--agy-glass-border,rgba(255,255,255,.14));border-radius:14px;background:var(--agy-glass-surface,transparent);";
    const dot = el("span", "●", "");
    dot.style.cssText = profile ? "color:#3ddc84;" : "color:#888;";
    head.append(dot, el("strong", profile ? profile.name : t("SSH-сервер не выбран", "No SSH server selected")),
      el("span", profile ? t("Online · агент работает на VPS", "Online · agent runs on the VPS") : t("Добавьте VPS или подключитесь к ПК выше", "Add a VPS or connect to PC above")));
    list.append(head);
    for (const thread of state.threads.filter(item => item.profile === profile?.id)) {
      const item = button(thread.title || t("Чат", "Chat"), () => { activeThread = thread.id; render(); });
      item.setAttribute("aria-pressed", String(thread.id === activeThread));
      list.append(item);
    }
    const body = el("div", "", "agy-ssh-body");
    status = el("p", "", "agy-rc-muted");
    status.setAttribute("role", "status");
    container.append(list, body, status);
    homeHost.append(container);
    renderChat(body);
  }
  window.__agyMountSshHome = host => { homeHost = host; tab = "chat"; renderHome(); };
  window.__agySshClose = close;
  window.__agySshProfileName = () => current()?.name || "";
  window.__agyOpenSsh = initial => {
    if (!modal) {
      modal = el("div", "", "agy-ssh-dialog agy-ssh-page");
      modal.open = false;
      modal.showModal = () => { modal.hidden = false; modal.open = true; };
      modal.close = () => { modal.hidden = true; modal.open = false; };
      modal.dataset.agyNoTranslate = "";
      modal.setAttribute("role", "region");
      modal.hidden = true;
      modal.setAttribute("aria-labelledby", "agy-ssh-title");
      modal.append(el("section", "", "agy-rc agy-ssh-panel"));
      modal.addEventListener("cancel", event => { event.preventDefault(); close(); });
      document.body.append(modal);
    }
    if (!modal.open) modal.showModal();
    selectedEdit = undefined;
    if (initial !== "chat" && initial !== "ssh" && initial !== "pc") localAgent = "codex";
    changeTab(initial === "chat" ? "chat" : initial === "ssh" ? "ssh" : initial === "browser" ? "browser" : initial === "pc" ? "pc" : "local");
    if (tab === "local" && port) syncLocalAccount();
  };
})();
