/* Antigravity RU — Settings › Providers.
 * Lets the user add third-party model connections (Claude-, OpenAI- or
 * Gemini-compatible), paste a base URL + API key, and load the provider's
 * model list. Configs are stored by the native AgyProviders bridge (the core's
 * LLM-gateway launcher reads them). Model listing is done natively so provider
 * CORS never blocks it. Wiring selected models into the core runs as the next
 * step; this page configures and validates connections. */
(function () {
  "use strict";
  var window = typeof globalThis !== "undefined" && globalThis.window ? globalThis.window : (typeof globalThis !== "undefined" ? globalThis : this);
  if (window.__agyProvidersReady) return;
  window.__agyProvidersReady = true;

  function ru() { try { return window.__agyI18n ? window.__agyI18n.getLanguage() === "ru" : true; } catch (e) { return true; } }
  function T(r, e) { return ru() ? r : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // A capability toggle chip for a selected model (images / tools / reasoning).
  function capChip(kind, m, on, label, title, readOnly) {
    return '<label class="agy-pv-cap' + (on ? " on" : "") + '" title="' + esc(title) + '">' +
      '<input type="checkbox" data-cap="' + kind + '" data-capm="' + esc(m) + '"' + (on ? " checked" : "") + (readOnly ? " disabled" : "") + "> " + esc(label) + "</label>";
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var TYPES = [
    { id: "openai", ru: "OpenAI-совместимый", en: "OpenAI-compatible", base: "https://api.openai.com/v1", hint: T("OpenAI, DeepSeek, Groq, xAI, Mistral, OpenRouter, локальные серверы.", "OpenAI, DeepSeek, Groq, xAI, Mistral, OpenRouter, local servers.") },
    { id: "responses", ru: "OpenAI Responses API", en: "OpenAI Responses API", base: "https://api.xingchiapi.com/v1", hint: T("Провайдеры с POST /v1/responses.", "Providers exposing POST /v1/responses.") },
    { id: "anthropic", ru: "Claude-совместимый (Anthropic)", en: "Claude-compatible (Anthropic)", base: "https://api.anthropic.com", hint: T("Anthropic и прокси с форматом Messages API.", "Anthropic and proxies speaking the Messages API.") },
    { id: "gemini", ru: "Gemini-совместимый", en: "Gemini-compatible", base: "https://generativelanguage.googleapis.com/v1beta", hint: T("Google AI Studio и прокси с generateContent.", "Google AI Studio and generateContent proxies.") }
  ];
  // Types that are no longer offered in the picker but must still resolve for
  // connections saved by older builds (their requests are plain OpenAI-format).
  var LEGACY_TYPES = [
    { id: "mimo", ru: "Xiaomi MiMo (OpenAI-совместимый)", en: "Xiaomi MiMo (OpenAI-compatible)", base: "https://token-plan-sgp.xiaomimimo.com/v1", hint: T("Наследуемый тип. Добавьте Xiaomi MiMo как OpenAI-совместимый провайдер.", "Legacy type. Add Xiaomi MiMo as an OpenAI-compatible provider.") }
  ];
  function typeOf(id) { return TYPES.concat(LEGACY_TYPES).filter(function (t) { return t.id === id; })[0] || TYPES[0]; }

  var bridge = window.AgyProviders && typeof window.AgyProviders.save === "function" ? window.AgyProviders : null;

  var state = { connections: [] };
  function load() {
    var raw = "";
    try { raw = bridge ? bridge.load() : (localStorage.getItem("agyProviders") || ""); } catch (e) {}
    if (raw) { try { state = JSON.parse(raw); } catch (e) { state = { connections: [] }; } }
    if (!state.connections) state.connections = [];
    state.connections = state.connections.filter(function (c) { return c && c.id !== "leostryx-local-gguf" && !c.localRuntime; });
    if (typeof state.compactHistory !== "boolean") state.compactHistory = true;
    if (!state.compactThreshold) state.compactThreshold = 16;
    if (!state.compactKeepRecent) state.compactKeepRecent = 8;
  }
  function save() { /*agy-save-dyn*/
    __agySelectorCache = null;
    var json = JSON.stringify(state);
    var b = (window.AgyProviders && typeof window.AgyProviders.save === "function") ? window.AgyProviders : bridge;
    try { if (b) b.save(json); } catch (e) {}
    try { localStorage.setItem("agyProviders", json); } catch (e) {}
  }

  /* Restart the core so it re-reads the provider env (switch standard<->providers
     mode, or pick up a changed connection) — no manual Force Stop needed. */
  var restarting = false, restartTimer = 0;
  function applyRestart(targetLabel) {
    if (restarting) return;
    var label = targetLabel || (readPersisted()?.useProviders
      ? T("ваши модели", "your models")
      : T("встроенные модели Google Gemini", "built-in Google Gemini models"));
    var restartPath = location.pathname + location.search + location.hash;
    var restartTs = Date.now();
    // Отметка для следующей загрузки страницы: этот reload вызван рестартом
    // ядра, поэтому startup_ready.js разрешено агрессивнее лечить пустой экран
    // (сначала авто-перезагрузки, и только потом фатальный экран), а
    // agy_loading.js показывает экран возврата в чат.
    try {
      localStorage.setItem("__agyCoreRestart", JSON.stringify({
        ts: restartTs,
        path: restartPath,
        label: label
      }));
    } catch (e) {}
    // Маршрут чата сохраняем здесь, а не только в быстром переключателе из
    // шапки чата: переключение из настроек (чекбокс, сохранение/удаление
    // провайдера) раньше не писало __agyNavRestore, и после рестарта ядра
    // пользователь попадал на корень/проекты, а не обратно в чат.
    try {
      if (restartPath && restartPath !== "/") {
        localStorage.setItem("__agyNavRestore", JSON.stringify({ path: restartPath, ts: restartTs }));
      }
    } catch (e) {}
    // Вместо тоста — полноэкранный экран перезапуска ядра. Даём браузеру
    // отрисовать его (два кадра), и только потом останавливаем ядро.
    try { if (window.__agyLoading) window.__agyLoading.show({ target: label, mode: "switch", guardMs: 95000 }); } catch (e) {}
    restarting = true;
    clearTimeout(restartTimer);
    setTimeout(function () {
      try { if (bridge && typeof bridge.restartCore === "function") bridge.restartCore(); } catch (e) {}
    }, 360);

    // Страницу после рестарта ядра перезагружает натив (watchCore → loadApp):
    // новая страница по флагу __agyCoreRestart показывает вторую фазу экрана
    // (60% → 100%) и уходит по сигналу готовности UI. Здесь специально не
    // показываем 100% и «Готово» — иначе полоса откатывалась бы назад после
    // перезагрузки. Два успешных ответа подряд — чтобы не поймать ещё живой
    // старый процесс в момент остановки.
    // Страховка: если ядро уже отвечает, а натив страницу за 12 с так и не
    // перезагрузил (мы всё ещё на старой странице с тем же флагом),
    // перезагружаемся сами на сохранённый маршрут чата — иначе экран
    // загрузки висел бы до guard-таймера и уходил в пустой/старый чат с
    // мёртвым ядром. При обычном переходе натив успевает раньше, и этот
    // таймер умирает вместе со страницей.
    (function waitForCore() {
      var startedAt = Date.now(), okCount = 0;
      var timer = setInterval(function () {
        if (Date.now() - startedAt > 90000) { clearInterval(timer); return; }
        if (Date.now() - startedAt < 1200) return;
        fetch("/?agy_ping=" + Date.now(), { method: "HEAD", cache: "no-store" })
          .then(function (r) {
            if (!r || !r.ok) { okCount = 0; return; }
            if (++okCount < 2) return;
            clearInterval(timer);
            setTimeout(function () {
              try {
                var rec = JSON.parse(localStorage.getItem("__agyCoreRestart") || "null");
                if (!rec || rec.ts !== restartTs) return; // уже новая страница/новый рестарт
                var marker = "__agySwitchReload_" + restartTs;
                if (sessionStorage.getItem(marker)) return;
                sessionStorage.setItem(marker, "1");
              } catch (e) { return; }
              // Перед перезагрузкой ещё раз убеждаемся, что ядро живо:
              // reload в мёртвое ядро даёт страницу ошибки без нашего JS.
              fetch("/?agy_ping=" + Date.now(), { method: "HEAD", cache: "no-store" })
                .then(function (r2) {
                  if (r2 && r2.ok) {
                    try { location.replace(restartPath || "/"); } catch (e) {}
                  }
                })
                .catch(function () {});
            }, 12000);
          })
          .catch(function () { okCount = 0; });
      }, 500);
    })();
    restartTimer = setTimeout(function () { restarting = false; if (root && root.isConnected) render(); }, 15000);
  }

  /* ---- global reader used by the model selector (main.js / cCb) ----
     Builds the provider-model map straight from storage, so it works no matter
     whether this settings page has been mounted yet. Each selected model turns
     into a BYOM custom-model entry {modelId, modelName}; cKa in main.js maps
     that into a selectable option, and the request resolves "gemini-api:/models/<id>"
     through the local gateway. Cached; the page calls __agyRefreshProviderModels
     on any change to invalidate the cache and re-render the selector. */
  function readPersisted(strict) {
    try {
      var raw = bridge ? bridge.load() : (localStorage.getItem("agyProviders") || "");
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      if (strict) throw e;
      return null;
    }
  }
  // Specs for the selector: one per selected model, carrying the per-connection
  // capabilities and token budget set on the Providers page. main.js turns each
  // into a full BYOM ModelInfo. Capabilities live here, NOT in the selector.
  var __agySelectorCache = null;
  var accountModelsKey = "leostryx.chatgpt.hidden-models.v1";
  var providerModelListeners = new Set();
  var providerModelRevision = 0;
  window.__agySubscribeProviderModels = function (listener) {
    providerModelListeners.add(listener);
    return function () { providerModelListeners.delete(listener); };
  };
  window.__agyProviderModelsRevision = function () { return providerModelRevision; };

  function hiddenAccountModels() {
    var binding = window.__agyLocalProviderAccount?.binding;
    if (!binding) return new Set();
    try {
      var saved = JSON.parse(localStorage.getItem(accountModelsKey) || "{}");
      return new Set(saved.binding === binding && Array.isArray(saved.ids) ? saved.ids : []);
    } catch (_) { return new Set(); }
  }

  function localModels() { return window.__agyLocalProviderModels || []; }

  function selectedLocalModels() {
    var hidden = hiddenAccountModels();
    return localModels().filter(function (model) { return !hidden.has(model.id); });
  }

  var localEffortLevels = ["low", "medium", "high", "xhigh"];
  var editingAccount = false;
  var localCatalogOpen = false;
  var localRefreshing = false;
  var localRefreshMsg = "";
  var localRefreshErr = false;

  var apiEffortLevels = [...localEffortLevels, "max"];
  var openAccountEffort = null;
  // These are the budgets configured by Leostryx for browser-account models.
  var localContextLimit = 200000, localOutputLimit = 16384;

  function effortDropdown(m, effCur, levels, open, account) {
    var toggle = account ? "data-account-effort-toggle" : "data-effort-toggle";
    var pick = account ? "data-account-effort-pick" : "data-effort-pick";
    return '<div class="agy-pv-dd agy-pv-eff-dd' + (open ? " open" : "") + '" style="position:relative;display:inline-block;">' +
                '<button type="button" class="agy-pv-eff-sel agy-pv-ddbtn" aria-expanded="' + open + '" ' + toggle + '="' + esc(m) + '" style="min-width:74px;display:inline-flex;align-items:center;justify-content:space-between;gap:6px;cursor:pointer;">' +
                  '<span>' + esc(effCur || T("авто", "auto")) + '</span>' +
                  '<span style="opacity:0.65;font-size:10px;">▾</span>' +
                '</button>' +
                (open
                  ? '<div class="agy-pv-ddlist agy-pv-eff-ddlist" style="position:absolute;left:0;top:calc(100% + 4px);min-width:0;width:100%;box-sizing:border-box;z-index:1200;background:var(--agy-dropdown-surface, var(--leostryx-select-surface)) !important;border:1px solid var(--agy-glass-border);box-shadow:var(--agy-glass-shadow);border-radius:10px;padding:4px;">' +
                    ["", ...levels].map(function (lv) {
                      var lbl = lv || T("авто", "auto");
                      var active = effCur === lv;
                      return '<button type="button" class="agy-pv-ddopt' + (active ? " on" : "") + '" ' + pick + '="' + esc(m) + '" data-effort-val="' + esc(lv) + '" style="display:block;width:100%;text-align:left;padding:6px 10px;border-radius:7px;font-size:12px;background:' + (active ? "var(--agy-glass-item-active)" : "transparent") + ';color:var(--foreground);border:none;cursor:pointer;">' + esc(lbl) + '</button>';
                    }).join("") +
                  '</div>'
                  : "") +
              '</div>';
  }

  function accountEffortKey(id) {
    return "leostryx.chatgpt.effort." + window.__agyLocalProviderAccount?.binding + "/" + id;
  }

  function accountEffort(id) {
    try {
      var effort = localStorage.getItem(accountEffortKey(id));
      return localEffortLevels.includes(effort) ? effort : null;
    } catch (_) { return null; }
  }

  function saveAccountEffort(id, effort) {
    if (effort && !localEffortLevels.includes(effort)) return;
    try {
      if (effort) localStorage.setItem(accountEffortKey(id), effort);
      else localStorage.removeItem(accountEffortKey(id));
    } catch (_) { return; }
    window.__agyRefreshProviderModels();
  }

  function refreshLocalModels() {
    if (localRefreshing) return;
    if (typeof window.__agyRefreshLocalModels !== "function") {
      localRefreshErr = true;
      localRefreshMsg = T("Канал обновления моделей недоступен.", "Model refresh channel is unavailable.");
      render();
      return;
    }
    localRefreshing = true;
    localRefreshMsg = "";
    localRefreshErr = false;
    render();
    Promise.resolve(window.__agyRefreshLocalModels()).then(function (res) {
      localRefreshing = false;
      if (res && res.ok) {
        localRefreshErr = false;
        localRefreshMsg = T("Модели обновлены: ", "Models refreshed: ") + (typeof res.count === "number" ? res.count : localModels().length);
      } else if (!res || !res.stale) {
        localRefreshErr = true;
        localRefreshMsg = (res && res.message) || T("Не удалось обновить список моделей.", "Failed to refresh models.");
      }
      render();
    }).catch(function () {
      localRefreshing = false;
      localRefreshErr = true;
      localRefreshMsg = T("Не удалось обновить список моделей.", "Failed to refresh models.");
      render();
    });
  }

  function accountCard() {
    var account = window.__agyLocalProviderAccount;
    if (!account?.binding) return "";
    var models = localModels();
    var hidden = hiddenAccountModels();
    var bodyContent = models.length
      ? '<div class="agy-pv-meta">' + esc(T("Лимиты Leostryx для этого подключения", "Leostryx limits for this connection")) +
          ' · ' + esc(T("контекст ", "context ") + localContextLimit.toLocaleString()) +
          ' · ' + esc(T("вывод ", "output ") + localOutputLimit.toLocaleString()) + '</div>' +
        '<div class="agy-pv-meta">' + esc(T("Каталог аккаунта не сообщает характеристики моделей.", "The account catalog does not report model specifications.")) + '</div>' +
        '<div class="agy-pv-models">' + models.map(function (model) {
          var id = esc(model.id), checked = !hidden.has(model.id);
          return '<div class="agy-pv-model-card">' +
            '<div class="agy-pv-model"><label class="agy-pv-sel"><input type="checkbox" data-agy-local-model="' +
            id + '"' + (checked ? " checked" : "") + '><span>' + esc(model.name || model.id) +
            '</span></label></div>' +
            '<div class="agy-pv-caps-wrap" style="display:flex">' + modelCapabilityTags(true, true, true) +
            '<div class="agy-pv-eff-row"><span class="agy-pv-eff-lbl">' + esc(T("Мышление:", "Effort:")) + '</span>' +
              (editingAccount ? effortDropdown(model.id, accountEffort(model.id) || "", localEffortLevels,
                openAccountEffort === model.id, true) : esc(accountEffort(model.id) || T("авто", "auto"))) +
              (editingAccount ? '<span class="agy-pv-eff-lbl">' + localEffortLevels.join(", ") + '</span>' : '') +
            '</div></div></div>';
        }).join("") + '</div>'
      : '<div class="agy-pv-meta">' + esc(T("Модели пока не загружены. Нажмите «Обновить модели».", "No models loaded yet. Tap Refresh models.")) + '</div>';
    return '<div class="agy-pv-card" data-agy-local-account tabindex="-1">' +
      '<div class="agy-pv-main"><div class="agy-pv-name">ChatGPT <span class="agy-pv-tag">' +
      esc(T("Вход через браузер", "Browser sign-in")) + '</span></div>' +
      '<div class="agy-pv-meta">' + esc(account.name || T("Аккаунт подключён", "Account connected")) + '</div>' +
      '<div class="agy-pv-meta" data-agy-local-model-count>' + esc(accountModelCount(models, hidden)) + '</div></div>' +
      '<div class="agy-pv-btns"><button type="button" class="agy-pv-btn sec" data-agy-local-edit>' +
      esc(T(editingAccount ? "Готово" : "Изменить", editingAccount ? "Done" : "Edit")) + '</button></div></div>' +
      '<section class="agy-pv-model-info agy-pv-local-catalog" data-agy-local-catalog>' +
        '<div class="agy-pv-model-info-head">' +
          '<button type="button" class="agy-pv-summary-btn" data-agy-local-toggle aria-expanded="' + String(localCatalogOpen) + '" aria-controls="agy-local-models-body">' +
            '<span class="agy-pv-summary-caret" aria-hidden="true">' + (localCatalogOpen ? "▾" : "▸") + '</span>' +
            '<span>' + esc(T("Добавленные модели", "Added models")) + ' (' + models.length + ')</span>' +
          '</button>' +
          '<button type="button" class="agy-pv-btn sec agy-pv-refresh-btn" data-agy-local-refresh' + (localRefreshing ? ' disabled' : '') + '>' +
            esc(localRefreshing ? T("Обновление…", "Refreshing…") : T("Обновить модели", "Refresh models")) +
          '</button>' +
        '</div>' +
        (localRefreshMsg ? '<div class="' + (localRefreshErr ? 'agy-pv-warn' : 'agy-pv-meta') + ' agy-pv-refresh-msg">' + esc(localRefreshMsg) + '</div>' : '') +
        '<div id="agy-local-models-body" class="agy-pv-local-body"' + (localCatalogOpen ? '' : ' hidden') + '>' +
          bodyContent +
        '</div>' +
      '</section>';
  }

  function accountModelCount(models, hidden) {
    return T("моделей: ", "models: ") + models.filter(function (model) { return !hidden.has(model.id); }).length + "/" + models.length;
  }

  function changeAccountModel(event) {
    var input = event.target;
    var id = input.getAttribute?.("data-agy-local-model");
    var binding = window.__agyLocalProviderAccount?.binding;
    if (!id || !binding || !localModels().some(function (model) { return model.id === id; })) return;
    var hidden = hiddenAccountModels();
    if (input.checked) hidden.delete(id); else hidden.add(id);
    try {
      localStorage.setItem(accountModelsKey, JSON.stringify({binding: binding, ids: Array.from(hidden)}));
    } catch (_) { input.checked = !input.checked; return; }
    root.querySelector("[data-agy-local-model-count]").textContent = accountModelCount(localModels(), hidden);
    var mode = root.querySelector("[data-master]");
    if (mode) mode.disabled = !state.useProviders && !selectedLocalModels().length &&
      !state.connections.some(function (connection) { return (connection.selected || []).length; });
    syncModels();
  }

  window.__agyShowLocalProvider = function () {
    var card = root?.querySelector("[data-agy-local-account]");
    if (!card) return false;
    if (!localCatalogOpen) {
      localCatalogOpen = true;
      render();
      card = root?.querySelector("[data-agy-local-account]");
      if (!card) return false;
    }
    card.focus({preventScroll: true});
    card.scrollIntoView({block: "nearest"});
    return true;
  };

  function buildSpecs(force, cfgArg) {
    var cfg = arguments.length >= 2 ? cfgArg : readPersisted(), out = [], seen = new Set(), labels = new Set();
    /* fix12 п.10: force = effort lookup only. In Gemini mode
       (useProviders=false) provider rows still show in the selector
       as core group options, but specs were empty, so the reasoning
       submenu vanished and the setter was a no-op. Core-mode model
       registration still uses the gated buildSpecs(). */
    if (!cfg || (!cfg.useProviders && !force)) return out;
    selectedLocalModels().forEach(function (model) {
      var effort = accountEffort(model.id);
      out.push({
        label: model.label, modelName: model.route + (effort ? "~" + effort : ""), rawModelId: model.id, connectionId: "leostryx-chatgpt-account",
        provider: "ChatGPT", providerName: "ChatGPT", providerType: "openai", maxTokens: localContextLimit,
        images: true, tools: true, thinking: true, efforts: localEffortLevels.slice(), effort: effort, maxOutputTokens: localOutputLimit
      });
      seen.add(model.route);
      labels.add(model.label);
    });
    (Array.isArray(cfg.connections) ? cfg.connections : []).forEach(function (c) {
      if (!c || typeof c !== "object") return;
      var meta = c.modelMeta || {};
      var pType = c.type || "openai";
      var pName = c.name || (pType === "openai" ? "OpenAI-compatible" : pType === "responses" ? "OpenAI Responses API" : pType === "anthropic" ? "Claude (Anthropic)" : pType === "mimo" ? "Xiaomi MiMo" : "Gemini-compatible");
      var selected = new Set(Array.isArray(c.selected) ? c.selected : []);
      selected.forEach(function (m) {
        if (typeof m !== "string" || !m) return;
        // Existing chat selections keep their original ID. Additional
        // connections with the same model ID use a gateway-scoped route.
        var duplicate = seen.has(m);
        var modelName = duplicate ? "leostryx-provider-" + c.id + "/" + m : m;
        var label = duplicate ? m + " (" + pName + ")" : m;
        if (labels.has(label)) label += " [" + c.id + "]";
        seen.add(m);
        labels.add(label);
        var md = effectiveInfo(c, m, Object.hasOwn(meta, m) ? meta[m] : null);
        out.push({
          label: label, modelName: modelName, rawModelId: m, connectionId: c.id,
          provider: pName,
          providerName: pName,
          providerType: pType,
          maxTokens: md.ctx,
          images: md.images !== false, tools: md.tools !== false, thinking: md.thinking !== false,
          efforts: Array.isArray(md.efforts) && md.efforts.length ? md.efforts.slice() : null,
          effort: typeof md.effort === "string" && md.effort ? md.effort : null,
          maxOutputTokens: md.maxOutput
        });
      });
    });
    return out;
  }
  function providerDisplayName(c) {
    var t = (c && c.type) || "openai";
    return (c && c.name) || (t === "openai" ? "OpenAI-compatible" : t === "responses" ? "OpenAI Responses API" : t === "anthropic" ? "Claude (Anthropic)" : t === "mimo" ? "Xiaomi MiMo" : "Gemini-compatible");
  }
  function providerSelectorData() {
    if (__agySelectorCache !== null) return __agySelectorCache;
    var cfg, specs = [], effortSpecs = [], names = new Map();
    try {
      cfg = readPersisted(true);
      specs = buildSpecs(false, cfg);
      effortSpecs = cfg && cfg.useProviders ? specs : buildSpecs(true, cfg);
    } catch (e) {
      // Transient bridge/parse failure must not lock the selector empty.
      try { console.warn("[AGY providers] selector snapshot failed", e); } catch (_) {}
      return { specs: [], effortSpecs: [], names: names };
    }
    for (var i = 0; i < specs.length; i++) {
      var sp = specs[i];
      if (sp.label && !names.has(sp.label)) names.set(sp.label, sp.provider || sp.providerName || "");
    }
    for (var j = 0; j < effortSpecs.length; j++) {
      var esp = effortSpecs[j];
      if (esp.label && !names.has(esp.label)) names.set(esp.label, esp.provider || esp.providerName || "");
    }
    (Array.isArray(cfg && cfg.connections) ? cfg.connections : []).forEach(function (conn) {
      if (!conn || !Array.isArray(conn.selected)) return;
      var pn = providerDisplayName(conn);
      for (var k = 0; k < conn.selected.length; k++) {
        var lbl = conn.selected[k];
        if (typeof lbl === "string" && lbl && !names.has(lbl)) names.set(lbl, pn);
      }
    });
    // Cache even a valid empty config; saves and refreshes invalidate it.
    __agySelectorCache = { specs: specs, effortSpecs: effortSpecs, names: names };
    return __agySelectorCache;
  }
  window.__agyProviderSpecs = function () {
    return providerSelectorData().specs;
  };
  window.__agyProviderSpecsForEffort = function () {
    return providerSelectorData().effortSpecs;
  };
  window.__agyGetProviderName = function (label, fallback) {
    if (!label) return "";
    var fb = arguments.length >= 2 ? fallback : "Custom";
    var found = providerSelectorData().names.get(label);
    return found !== undefined ? found : fb;
  };
  // The core's gateway discovery returns the same provider models as native
  // options. Suppress exact duplicates only in this selector; keep all other
  // server-provided models and the original model/usage UI untouched.
  window.__agyFilterProviderDuplicates = function (status) {
    if (!status || !status.cascadeModelConfigData) return status;
    var specs = window.__agyProviderSpecs ? window.__agyProviderSpecs() : [];
    if (!specs.length) return status;
    var ids = new Set();
    specs.forEach(function (it) { ids.add(it.label); ids.add(it.modelName); });
    var data = status.cascadeModelConfigData;
    return Object.assign({}, status, { cascadeModelConfigData: Object.assign({}, data, {
      clientModelConfigs: (data.clientModelConfigs || []).filter(function (m) { return !ids.has(m.label) && !ids.has(m.modelId); })
    }) });
  };
  window.__agySetCustomEffort = function (modelId, effort) {
    var cfg = readPersisted();
    if (!cfg || !cfg.connections) return;
    var spec = buildSpecs(true, cfg).find(function (it) { return it.label === modelId || it.modelName === modelId || it.rawModelId === modelId; });
    if (!spec) return;
    if (spec.connectionId === "leostryx-chatgpt-account") {
      saveAccountEffort(spec.rawModelId, effort);
      return;
    }
    var conn = cfg.connections.find(function (c) { return c.id === spec.connectionId; });
    if (!conn) return;
    modelId = spec.rawModelId;
    conn.modelMeta = Object.assign(Object.create(null), conn.modelMeta);
    conn.modelMeta[modelId] = conn.modelMeta[modelId] || {};
    if (effort) {
      conn.modelMeta[modelId].effort = effort;
      if (effort === "none") {
        conn.modelMeta[modelId].thinking = false;
      } else {
        conn.modelMeta[modelId].thinking = true;
        conn.modelMeta[modelId].overrides = Object.assign({}, conn.modelMeta[modelId].overrides, { thinking: true });
      }
    } else {
      delete conn.modelMeta[modelId].effort;
    }
    try { if (bridge) bridge.save(JSON.stringify(cfg)); else localStorage.setItem("agyProviders", JSON.stringify(cfg)); } catch (e) {}
    window.__agyRefreshProviderModels();
  };
  window.__agyRefreshProviderModels = function () {
    __agySelectorCache = null;
    providerModelRevision++;
    providerModelListeners.forEach(function (listener) { listener(); });
  };

  var root = null, editing = null, fetchTimer = 0, fetchJob = null, fetchMsg = "", typeOpen = false;
  var threshOpen = false, recentOpen = false, effortOpenModel = null;
  var fetchListType = null, fetchFallbackTried = false;

  /* ---- sync selected provider models into the model selector (BYOM) ---- */
  function syncModels() {
    if (window.__agyRefreshProviderModels) window.__agyRefreshProviderModels();
  }

  /* ---------------------------------------------------------- model listing
   * Returns {ids, meta}. meta[id] = {ctx, images, tools, thinking} inferred from
   * whatever the provider's /models endpoint reports (context window, modalities,
   * supported parameters). The user never types any of this; unknown fields fall
   * back to generous defaults so the model still works. */
  function arrHas(a, k) { return Array.isArray(a) && a.indexOf(k) >= 0; }
  function verifiedContextOverride(base, id) {
    var host = String(base || "").toLowerCase();
    var model = String(id || "").toLowerCase();
    var pure = model.indexOf("/") >= 0 ? model.split("/").pop() : model;
    function hostHas(parts) {
      return parts.some(function (part) { return host.indexOf(part) >= 0; });
    }
    if (hostHas(["dashscope", "aliyuncs.com", "alibabacloud"]) &&
        (pure === "deepseek-v4.1" || pure === "deepseek-v4.1-flash" || pure === "deepseek-v4.1-flash-1017")) {
      return { ctx: 1000000, maxOutput: 393216, source: "alibaba-model-studio", verified: "2026-11-28" };
    }
    if (hostHas(["api.z.ai", "open.bigmodel.cn", "bigmodel.cn"]) && pure === "glm-5.3") {
      return { ctx: 1048576, maxOutput: 131072, source: "z.ai-docs", verified: "2026-11-28" };
    }
    if (hostHas(["moonshot.cn", "moonshot.ai", "kimi.ai"]) &&
        (pure === "kimi-k3" || pure.indexOf("kimi-k3.") === 0 || pure.indexOf("kimi-k3-") === 0)) {
      return { ctx: 1000000, maxOutput: 8192, source: "kimi-docs-context", verified: "2026-11-28" };
    }
    return null;
  }

  // Documented capability snapshot: applies to all major model families
  // (Claude, Kimi, Gemini, GPT/o-series, DeepSeek, Qwen/QwQ, GLM, Llama, Mistral, Grok, MiniMax, MiMo)
  // as well as explicit tokens in model names (-128k, -vision, -thinking, etc.).
  function officialModelInfo(base, id) {
    id = String(id || "").trim();
    if (!id) return null;
    var lid = id.toLowerCase();
    var pureId = lid.indexOf("/") >= 0 ? lid.split("/").pop() : lid;

    // Extract explicit context size and modalities from model name if present
    var explicitCtx = 0;
    var kmatch = lid.match(/(?:^|[-_.])(\d+)[kK](?:[-_.]|$)/);
    if (kmatch) explicitCtx = parseInt(kmatch[1], 10) * 1024;
    var mmatch = lid.match(/(?:^|[-_.])(\d+)[mM](?:[-_.]|$)/);
    if (mmatch) explicitCtx = parseInt(mmatch[1], 10) * 1048576;

    var hasVision = /(?:^|[-_.])(vision|vl|4v|multimodal)(?:[-_.]|$)/.test(lid) || lid.indexOf("-v-") >= 0 || lid.endsWith("-v");
    var hasAudio = lid.indexOf("audio") >= 0;
    var hasVideo = lid.indexOf("video") >= 0;
    var hasThinking = /(?:^|[-_.])(thinking|reasoner|reasoning|thought|qwq|r1|zero)(?:[-_.]|$)/.test(lid);

    function has(term) { return pureId.indexOf(term) >= 0 || lid.indexOf(term) >= 0; }
    function hasId(term) { return new RegExp("(?:^|[-_.])" + term + "(?:[-_.]|$)").test(pureId); }

    var res = null;

    // 1. Xiaomi MiMo official endpoints or model IDs
    if (has("mimo")) {
      res = {
        ctx: 1048576, maxOutput: 131072,
        inputModes: ["text", "image", "audio", "video"],
        reasoning: true, tools: true,
        source: "xiaomi-docs", verified: "2026-10-29",
        effort: "medium", efforts: ["low", "medium", "high"]
      };
    }
    // 2. Anthropic Claude models (claude-sonnet-5-5, claude-3-5-sonnet, claude-3-7-sonnet, claude-3-opus, claude-3-haiku, etc.)
    else if (has("claude") || has("sonnet") || has("haiku") || has("opus")) {
      var is1m = has("1m");
      var ctx = is1m ? 1000000 : (has("claude-2.0") || has("instant")) ? 100000 : 200000;
      var is37 = has("3-7") || has("3.7");
      var hasThink = is37 || hasThinking || has("sonnet-5") || has("sonnet-4");
      res = {
        ctx: ctx, maxOutput: (has("sonnet-5") || has("sonnet-4") || has("opus-4")) ? 64000 : ((is37 || has("3-5") || has("3.5")) ? 8192 : 4096),
        inputModes: (has("claude-2") || has("instant")) ? ["text"] : ["text", "image"],
        reasoning: hasThink, tools: true,
        source: "anthropic-spec", verified: "2026",
        effort: hasThink ? "medium" : null,
        efforts: hasThink ? ["low", "medium", "high"] : null
      };
    }
    // 3. Moonshot Kimi models (kimi-k3.1-pro, kimi-k2.5, moonshot-v1-128k, etc.)
    else if (has("kimi") || has("moonshot")) {
      var kctx = 256000;
      if (has("128k")) kctx = 128000;
      else if (has("32k")) kctx = 32768;
      else if (has("8k")) kctx = 8192;
      res = {
        ctx: kctx, maxOutput: 8192,
        inputModes: ["text", "image"],
        reasoning: true, tools: true,
        source: "moonshot-spec", verified: "2026",
        effort: "medium", efforts: ["low", "medium", "high"]
      };
    }
    // 4. Google Gemini models (gemini-4-hydrogen, gemini-2.5-pro, gemini-2.0-flash, gemini-1.5-pro, etc.)
    else if (has("gemini") || has("hydrogen")) {
      var is2m = has("1.5-pro");
      res = {
        ctx: is2m ? 2097152 : 1048576, maxOutput: 65536,
        inputModes: ["text", "image", "audio", "video"],
        reasoning: true, tools: true,
        source: "google-spec", verified: "2026",
        effort: "medium", efforts: ["low", "medium", "high"]
      };
    }
    // 5. OpenAI models (gpt-4o, gpt-4o-mini, gpt-4.5, o1, o3-mini, o4, o5)
    else if (has("openai") || has("gpt") || has("chatgpt") || hasId("o1") || hasId("o3") || hasId("o4") || hasId("o5")) {
      var isOseries = hasId("o1") || hasId("o3") || hasId("o4") || hasId("o5");
      var octx = 128000;
      if (has("gpt-5") || has("gpt-4.1")) octx = 1048576;
      else if (isOseries) octx = 200000;
      else if (has("32k")) octx = 32768;
      else if (has("16k")) octx = 16384;
      else if (pureId === "gpt-4") octx = 8192;
      var omodes = isOseries ? ["text", "image"] : (has("4o") ? ["text", "image", "audio"] : (has("vision") || has("4-turbo") || has("4.5")) ? ["text", "image"] : ["text"]);
      res = {
        ctx: octx, maxOutput: isOseries ? 100000 : 16384,
        inputModes: omodes,
        reasoning: isOseries, tools: true,
        source: "openai-spec", verified: "2026",
        effort: isOseries ? "medium" : null,
        efforts: isOseries ? ["low", "medium", "high"] : null
      };
    }
    // 6. DeepSeek models (deepseek-chat, deepseek-reasoner, deepseek-v3, deepseek-r1)
    else if (has("deepseek") || has("r1")) {
      var isR1 = has("reasoner") || has("r1") || has("r-1");
      var dctx = 131072;
      if (has("32k")) dctx = 32768;
      else if (has("64k")) dctx = 65536;
      res = {
        ctx: dctx, maxOutput: 8192,
        inputModes: (hasVision || has("vl") || has("janus")) ? ["text", "image"] : ["text"],
        reasoning: isR1, tools: true,
        source: "deepseek-spec", verified: "2026",
        effort: isR1 ? "medium" : null,
        efforts: isR1 ? ["low", "medium", "high"] : null
      };
    }
    // 7. Alibaba Qwen & QwQ models (qwen-2.5, qwen-max, qwq-32b, qwen-vl)
    else if (has("qwen") || has("qwq")) {
      var isVl = hasVision || has("vl");
      var isQwQ = hasThinking || has("qwq");
      res = {
        ctx: has("qwen-long") ? 10000000 : (has("turbo") ? 1000000 : 131072), maxOutput: 8192,
        inputModes: isVl ? ["text", "image", "video"] : ["text"],
        reasoning: isQwQ, tools: true,
        source: "qwen-spec", verified: "2026",
        effort: isQwQ ? "medium" : null,
        efforts: isQwQ ? ["low", "medium", "high"] : null
      };
    }
    // 8. Zhipu GLM models (glm-4, glm-4v, glm-zero-preview)
    else if (has("glm")) {
      var isGlmV = hasVision || has("4v");
      var isGlmZ = hasThinking || has("zero");
      res = {
        ctx: 131072, maxOutput: 8192,
        inputModes: isGlmV ? ["text", "image", "video"] : ["text"],
        reasoning: isGlmZ, tools: true,
        source: "glm-spec", verified: "2026",
        effort: isGlmZ ? "medium" : null,
        efforts: isGlmZ ? ["low", "medium", "high"] : null
      };
    }
    // 9. Meta Llama models (llama-3.3-70b, llama-3.1-405b, llama-3.2-11b-vision)
    else if (has("llama")) {
      var isLlamaVis = hasVision || has("vision") || (has("3.2") && (has("11b") || has("90b") || has("vis")));
      var lctx = (has("llama-4") || has("scout") || has("maverick") || has("3.1") || has("3.2") || has("3.3")) ? 131072 : (has("llama-3") ? 8192 : 4096);
      res = {
        ctx: lctx, maxOutput: 8192,
        inputModes: isLlamaVis ? ["text", "image"] : ["text"],
        reasoning: hasThinking, tools: true,
        source: "meta-spec", verified: "2026",
        effort: hasThinking ? "medium" : null,
        efforts: hasThinking ? ["low", "medium", "high"] : null
      };
    }
    // 10. Mistral models (codestral, pixtral, mistral-large, mixtral)
    else if (has("mistral") || has("codestral") || has("pixtral") || has("mixtral")) {
      var isPix = hasVision || has("pixtral");
      var mctx = has("codestral") ? 256000 : ((has("large") || has("small") || has("ministral") || isPix) ? 131072 : (has("8x22b") ? 65536 : 32768));
      res = {
        ctx: mctx, maxOutput: 8192,
        inputModes: isPix ? ["text", "image"] : ["text"],
        reasoning: hasThinking, tools: true,
        source: "mistral-spec", verified: "2026",
        effort: hasThinking ? "medium" : null,
        efforts: hasThinking ? ["low", "medium", "high"] : null
      };
    }
    // 11. xAI Grok (grok-2, grok-2-vision, grok-beta, grok-3)
    else if (has("grok")) {
      var isGrokVis = hasVision || has("vision");
      res = {
        ctx: (has("grok-4") || has("grok-3")) ? 262144 : 131072, maxOutput: 8192,
        inputModes: isGrokVis ? ["text", "image"] : ["text"],
        reasoning: hasThinking, tools: true,
        source: "xai-spec", verified: "2026",
        effort: hasThinking ? "medium" : null,
        efforts: hasThinking ? ["low", "medium", "high"] : null
      };
    }
    // 12. MiniMax / Hailuo
    else if (has("minimax") || has("abab") || has("hailuo")) {
      res = {
        ctx: (has("abab") && !has("minimax") && !has("hailuo")) ? 131072 : 1048576, maxOutput: 8192,
        inputModes: ["text", "image"],
        reasoning: hasThinking, tools: true,
        source: "minimax-spec", verified: "2026",
        effort: "medium", efforts: ["low", "medium", "high"]
      };
    }
    // 13. Generic model fallback
    else {
      var modesArr = ["text"];
      if (hasVision) modesArr.push("image");
      if (hasAudio) modesArr.push("audio");
      if (hasVideo) modesArr.push("video");
      if (modesArr.length === 1) modesArr.push("image");

      res = {
        ctx: explicitCtx || 131072,
        maxOutput: 8192,
        inputModes: modesArr,
        reasoning: hasThinking,
        tools: true,
        source: "auto-detected",
        verified: null,
        effort: hasThinking ? "medium" : null,
        efforts: hasThinking ? ["low", "medium", "high"] : null
      };
    }

    // A size in the model id is a hint. It can lower a family guess, but a
    // verified host and id above replaces it again.
    if (explicitCtx > 0) res.ctx = explicitCtx;
    if (hasVision && res.inputModes.indexOf("image") < 0) res.inputModes.push("image");
    if (hasAudio && res.inputModes.indexOf("audio") < 0) res.inputModes.push("audio");
    if (hasVideo && res.inputModes.indexOf("video") < 0) res.inputModes.push("video");

    // Verified host+id only. A similar name on another host keeps the conservative guess above.
    var verified = verifiedContextOverride(base, id);
    if (verified) {
      res.ctx = verified.ctx;
      res.maxOutput = verified.maxOutput;
      res.source = verified.source;
      res.verified = verified.verified;
    }

    if (res.maxOutput >= res.ctx) {
      res.maxOutput = Math.max(256, Math.min(8192, Math.floor(res.ctx / 8)));
    }

    return res;
  }
  window.AgyModelCatalog = officialModelInfo;

  function positiveTokenLimit(value) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 1 && n <= 2147483647 ? Math.floor(n) : 0;
  }

  function catalogLimit(value) {
    return positiveTokenLimit(value) ? Number(value).toLocaleString() :
      T("API не указал", "Not reported by API");
  }

  function catalogCapabilities(facts) {
    if (!facts) return T("API не указал", "Not reported by API");
    var status = function (value) {
      return value === true ? T("да", "yes") : value === false ? T("нет", "no") : T("нет данных", "unknown");
    };
    return T("Изображения: ", "Images: ") + status(facts.images) + " · " +
      T("Инструменты: ", "Tools: ") + status(facts.tools) + " · " +
      T("Мышление: ", "Reasoning: ") + status(facts.reasoning);
  }

  function modelFactsLine(connection, id, facts) {
    var rows = [];
    var reference = officialModelInfo((connection && connection.baseUrl) || typeOf(connection && connection.type).base, id);
    if (facts?.context || facts?.output || facts?.inputModes?.length ||
        [facts?.images, facts?.tools, facts?.reasoning].some(value => typeof value === "boolean")) {
      var supplied = [];
      if (facts.context) supplied.push(T("контекст ", "context ") + catalogLimit(facts.context));
      if (facts.output) supplied.push(T("вывод ", "output ") + catalogLimit(facts.output));
      if (facts.inputModes?.length) supplied.push(facts.inputModes.join(", "));
      if ([facts.images, facts.tools, facts.reasoning].some(value => typeof value === "boolean")) {
        supplied.push(catalogCapabilities(facts));
      }
      rows.push(T("API: ", "API: ") + supplied.join(" · "));
    } else {
      rows.push(T("API не указал характеристики.", "The API did not report specifications."));
    }
    if (reference?.source && reference.source !== "auto-detected" && (!facts?.context || !facts?.output)) {
      var fallback = [];
      if (!facts?.context && reference.ctx) fallback.push(T("контекст ", "context ") + catalogLimit(reference.ctx));
      if (!facts?.output && reference.maxOutput) fallback.push(T("вывод ", "output ") + catalogLimit(reference.maxOutput));
      if (fallback.length) rows.push(T("Справочник Leostryx: ", "Leostryx reference: ") + fallback.join(" · "));
    }
    return rows.map(function (row) { return '<div class="agy-pv-meta">' + esc(row) + '</div>'; }).join("");
  }

  function modelCapabilityTags(images, tools, reasoning) {
    return '<div class="agy-pv-caps agy-account-caps" aria-label="' + esc(T("Настройки Leostryx", "Leostryx settings")) + '">' +
      [[T("Картинки", "Images"), images], [T("Инструменты", "Tools"), tools], ["Reasoning", reasoning]]
        .map(function (item) {
          return '<span class="agy-pv-cap' + (item[1] ? ' on' : '') + '">' +
            esc(item[0] + (item[1] ? '' : T(" выкл", " off"))) + '</span>';
        }).join("") + '</div>';
  }

  function effectiveInfo(connection, id, stored) {
    var md = Object.assign({}, stored || {});
    var official = officialModelInfo((connection && connection.baseUrl) || typeOf(connection && connection.type).base, id);
    if (!official) {
      official = {
        ctx: 131072, maxOutput: 8192, inputModes: ["text", "image"],
        reasoning: false, tools: true, source: "user-configured"
      };
    }

    // Upgrade old or incomplete saved entries in memory with rich detected capabilities.
    if (!Array.isArray(md.inputModes) || !md.inputModes.length) {
      md.inputModes = official.inputModes ? official.inputModes.slice() : ["text", "image"];
    }
    if (!(Number(md.reportedCtx) > 0)) md.reportedCtx = official.ctx || 131072;
    if (md.reasoningReported == null) md.reasoningReported = official.reasoning || false;
    if (md.toolsReported == null) md.toolsReported = official.tools !== false;
    var manualCtx = positiveTokenLimit(md.configuredContext) || (md.manual ? positiveTokenLimit(md.ctx) : 0);
    md.ctx = Math.max(2, manualCtx || positiveTokenLimit(md.reportedCtx) || 131072);
    if (!md.factsSource) {
      md.factsSource = (official && official.source && official.source !== "auto-detected") ? official.source : "user-configured";
      md.factsVerified = official ? official.verified : null;
    }
    if (!Array.isArray(md.efforts) && Array.isArray(official.efforts)) md.efforts = official.efforts.slice();
    if (typeof md.effort !== "string" && official.effort) md.effort = official.effort;
    if (!(Number(md.reportedMaxOutput) > 0) && Number(official.maxOutput) > 0) md.reportedMaxOutput = official.maxOutput;
    var requestedOutput = positiveTokenLimit(md.configuredMaxOutput) || positiveTokenLimit(md.reportedMaxOutput) || positiveTokenLimit(md.maxOutput) || official.maxOutput || 8192;
    // The planner needs room for instructions, conversation history and tools.
    // Preserve the configured limit in metadata and cap the runtime budget.
    md.maxOutput = Math.min(requestedOutput, 40000, Math.floor(md.ctx / 2));

    // Synchronize switches with detected model capability unless user explicitly toggled them
    var overrides = md.overrides && typeof md.overrides === "object" ? md.overrides : {};
    if (md.images === undefined && overrides.images === undefined) {
      if (typeof official.images === "boolean") md.images = official.images;
      else if (Array.isArray(md.inputModes)) md.images = md.inputModes.indexOf("image") >= 0;
    }
    if (md.tools === undefined && overrides.tools === undefined && typeof official.tools === "boolean") {
      md.tools = official.tools;
    }
    if (md.thinking === undefined && overrides.thinking === undefined && typeof official.reasoning === "boolean") {
      md.thinking = official.reasoning;
    }
    return md;
  }
  function parseModels(type, body, baseUrl) {
    try {
      var o = JSON.parse(body), ids = [], meta = Object.create(null);
      if (!o || typeof o !== "object") return null;
      var entries = Array.isArray(o) ? o : [o.data, o.models].filter(Array.isArray).flat();
      function put(id, ctx, images, tools, thinking, inputModes, knownReasoning, knownTools, maxOutput, knownImages) {
        id = typeof id === "string" ? id.trim() : "";
        if (!id || Object.hasOwn(meta, id)) return;
        var official = officialModelInfo(baseUrl, id);
        var modes = Array.isArray(inputModes) && inputModes.length ? inputModes.slice() : null;
        var apiCtx = positiveTokenLimit(ctx);
        var apiMaxOut = positiveTokenLimit(maxOutput);
        if (!modes && official) modes = official.inputModes.slice();
        var reportedCtx = apiCtx || (official ? official.ctx : 0);
        var reportedMaxOut = apiMaxOut || (official ? official.maxOutput : null);
        var reason = typeof knownReasoning === "boolean" ? knownReasoning : (official ? official.reasoning : null);
        var functions = typeof knownTools === "boolean" ? knownTools : (official ? official.tools : null);
        ids.push(id);
        var isImg = typeof knownImages === "boolean" ? knownImages : modes ? modes.indexOf("image") >= 0 : (images !== false);
        meta[id] = {
          ctx: reportedCtx,
          images: isImg,
          tools: functions === null ? (tools !== false) : functions,
          thinking: reason === null ? (thinking !== false) : reason,
          inputModes: modes || (official ? official.inputModes.slice() : ["text"]),
          reportedCtx: reportedCtx || null,
          reasoningReported: reason !== null ? reason : (official ? official.reasoning : null),
          toolsReported: functions !== null ? functions : (official ? official.tools : true),
          reportedMaxOutput: reportedMaxOut,
          apiFacts: {
            context: apiCtx || null,
            output: apiMaxOut || null,
            inputModes: inputModes || null,
            images: typeof knownImages === "boolean" ? knownImages :
              Array.isArray(inputModes) && inputModes.length ? inputModes.includes("image") : null,
            tools: typeof knownTools === "boolean" ? knownTools : null,
            reasoning: typeof knownReasoning === "boolean" ? knownReasoning : null
          },
          factsSource: (apiCtx || apiMaxOut || (inputModes && inputModes.length)) ? "provider-api" : (official ? official.source : "auto-detected"),
          factsVerified: official ? official.verified : null,
          effort: official ? official.effort : null,
          efforts: official ? official.efforts : null
        };
      }
      if (type === "gemini") {
        entries.forEach(function (m) {
          if (typeof m === "string") m = { name: m };
          if (!m || typeof m !== "object") return;
          var name = m.name || m.id || m.model;
          var id = typeof name === "string" ? name.replace(/^models\//, "") : "";
          var outLimit = m.outputTokenLimit || m.maxOutputTokens || 0;
          put(id, m.inputTokenLimit || 0, true, true, true, null, m.thinking, null, outLimit);
        });
      } else if (type === "anthropic") {
        entries.forEach(function (m) {
          if (typeof m === "string") { put(m, 0, true, true, true); return; }
          if (!m || typeof m !== "object") return;
          var outLimit = m.max_tokens || m.max_output_tokens || 0;
          var caps = m.capabilities || {};
          put(m.id || m.model || m.name, m.max_input_tokens || m.context_window || 0, true, true, true, null,
            caps.thinking?.supported, caps.tool_use?.supported, outLimit, caps.image_input?.supported);
        });
      } else {
        entries.forEach(function (m) {
          if (typeof m === "string") { put(m, 0, true, true, true); return; }
          if (!m || typeof m !== "object") return;
          var arch = m.architecture || {};
          var inMod = arch.input_modalities || arch.modality || m.input_modalities || m.modalities || [];
          var images = Array.isArray(inMod) ? inMod.indexOf("image") >= 0 : /image/.test(String(inMod));
          var sp = m.supported_parameters;
          var tools = Array.isArray(sp) ? (arrHas(sp, "tools") || arrHas(sp, "function_calling")) : (m.capabilities ? m.capabilities.tools !== false : true);
          var thinking = Array.isArray(sp) ? (arrHas(sp, "reasoning") || arrHas(sp, "include_reasoning") || arrHas(sp, "thinking")) : (m.capabilities ? m.capabilities.thinking === true : true);
          var ctx = m.context_length || m.context_window || m.max_context_length || m.max_context_tokens || m.input_token_limit || (m.top_provider && m.top_provider.context_length) || (m.limits && (m.limits.max_context_tokens || m.limits.max_prompt_tokens)) || 0;
          var maxOut = m.max_output_tokens || m.max_completion_tokens || m.output_tokens || m.output_token_limit || (m.top_provider && m.top_provider.max_completion_tokens) || (m.limits && m.limits.max_output_tokens) || 0;
          // When the provider gives no modality/param hints, default permissive.
          put(m.id || m.model || m.name, ctx, Array.isArray(inMod) && inMod.length ? images : true, tools, thinking, Array.isArray(inMod) ? inMod : null, Array.isArray(sp) ? thinking : null, Array.isArray(sp) ? tools : null, maxOut);
        });
      }
      return { ids: ids, meta: meta };
    } catch (e) { return null; }
  }
  window.__agyParseModels = parseModels;
  function normBase(base, type) {
    base = String(base || "").trim().replace(/\/+$/, "");
    // Anthropic-style bases are the API root (native/direct code appends /v1/…),
    // so a pasted trailing "/v1" would double up — strip it.
    if (type === "anthropic") base = base.replace(/\/v1$/, "");
    return base;
  }
  function cleanBody(b) {
    return String(b || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  }
  // Fallback for providers that implement the chat API but no model list
  // (e.g. MiMo's Anthropic-compatible endpoint returns 404 for /v1/models).
  // Try the OpenAI-style catalog on the same host (/v1/models), which such
  // providers usually do expose; manual model entry covers the rest.
  function tryFallback(conn) {
    if (fetchFallbackTried) return false;
    fetchFallbackTried = true;
    var base = normBase(conn.baseUrl || "", conn.type), fb;
    try {
      var u = new URL(base);
      if (!u.pathname || u.pathname === "/") return false;
      fb = u.origin + "/v1";
    } catch (e) { return false; }
    if (fb === base) return false;
    fetchMsg = T("Список моделей для этого API недоступен — пробую каталог того же сервера…",
                 "No model list for this API — trying the same server's catalog…");
    render();
    startFetch(conn, "openai", fb);
    return true;
  }
  function loadModels(conn) {
    fetchMsg = T("Загрузка списка моделей…", "Loading models…");
    render();
    fetchFallbackTried = false;
    startFetch(conn, conn.type, normBase(conn.baseUrl || typeOf(conn.type).base, conn.type));
  }
  function startFetch(conn, listType, base) {
    fetchListType = listType;
    if (bridge && typeof bridge.fetchModels === "function") {
      var id;
      try { id = bridge.fetchModels(listType, base, conn.apiKey || "", JSON.stringify(conn.headers || {})); } catch (e) { fetchMsg = "ERR:" + e; render(); return; }
      fetchJob = id;
      pollFetch(conn);
    } else {
      // No native bridge: try a direct fetch (may be blocked by provider CORS).
      directFetch(conn, listType, base);
    }
  }
  function pollFetch(conn) {
    clearTimeout(fetchTimer);
    if (!fetchJob) return;
    var r = {};
    try { r = JSON.parse(bridge.readFetch(fetchJob) || "{}"); } catch (e) {}
    if (!r.done) { fetchTimer = setTimeout(function () { pollFetch(conn); }, 500); return; }
    fetchJob = null;
    applyModels(conn, parseInt(r.status, 10) || 0, r.body || "");
  }
  function directFetch(conn, listType, base) {
    var url, headers = { "Accept": "application/json" };
    if (listType === "gemini") url = base + "/models?key=" + encodeURIComponent(conn.apiKey || "");
    else if (listType === "anthropic") { url = base + "/v1/models"; headers["x-api-key"] = conn.apiKey || ""; headers["anthropic-version"] = "2023-06-01"; headers["anthropic-dangerous-direct-browser-access"] = "true"; }
    else { url = base + "/models"; headers["Authorization"] = "Bearer " + (conn.apiKey || ""); }
    Object.keys(conn.headers || {}).forEach(function (k) { headers[k] = conn.headers[k]; });
    fetch(url, { headers: headers }).then(function (res) {
      return res.text().then(function (b) { applyModels(conn, res.status, b); });
    }).catch(function (e) {
      if (tryFallback(conn)) return;
      applyModels(conn, 0, "ERR:" + e + T(" (возможно, провайдер блокирует запрос из приложения — нужен нативный мост)", " (the provider may block in-app requests — native bridge needed)"));
    });
  }
  function applyModels(conn, status, body) {
    if (status < 200 || status >= 400) {
      if (tryFallback(conn)) return;
      fetchMsg = T("Ошибка ", "Error ") + (status || "") + ": " + cleanBody(body) +
        T(". Если список моделей недоступен — добавьте модели вручную в поле ниже.",
          ". If the model list is unavailable, add models manually below.");
      render(); return;
    }
    var parsed = parseModels(fetchListType || conn.type, body, conn.baseUrl || typeOf(conn.type).base);
    if (!parsed || !parsed.ids.length) {
      if (tryFallback(conn)) return;
      fetchMsg = T("Список моделей пуст или не распознан.", "No models returned or response not recognized."); render(); return;
    }
    var oldMeta = conn.modelMeta || {};
    var retained = (conn.models || []).filter(function (id) {
      return !Object.hasOwn(parsed.meta, id) && ((conn.selected || []).includes(id) || oldMeta[id]?.manual === true);
    });
    retained.forEach(function (id) { parsed.meta[id] = oldMeta[id] || {}; });
    conn.models = parsed.ids.concat(retained);
    // Keep explicit user overrides when the provider catalog is refreshed.
    Object.keys(parsed.meta).forEach(function (id) {
      var old = conn.modelMeta && conn.modelMeta[id];
      if (!old) return;
      // Older versions did not distinguish defaults from manual edits. Preserve
      // their existing toggles as-is instead of silently changing user settings.
      var overrides = old.overrides || {};
      ["images", "tools", "thinking"].forEach(function (k) {
        if (typeof overrides[k] === "boolean") parsed.meta[id][k] = overrides[k];
        else if (!old.overrides && typeof old[k] === "boolean") parsed.meta[id][k] = old[k];
      });
      if (old.overrides) parsed.meta[id].overrides = overrides;
      var configuredContext = positiveTokenLimit(old.configuredContext) ||
        (old.manual ? positiveTokenLimit(old.ctx) : 0);
      if (configuredContext) {
        parsed.meta[id].configuredContext = configuredContext;
        parsed.meta[id].ctx = configuredContext;
      }
      if (positiveTokenLimit(old.configuredMaxOutput)) parsed.meta[id].configuredMaxOutput = old.configuredMaxOutput;
      if (old.manual) parsed.meta[id].manual = true;
      if (typeof old.effort === "string" && old.effort) parsed.meta[id].effort = old.effort;
      if (Array.isArray(old.efforts) && old.efforts.length) parsed.meta[id].efforts = old.efforts.slice();
    });
    conn.modelMeta = parsed.meta;
    if (!conn.selected) conn.selected = [];
    save();
    fetchMsg = T("Загружено моделей: ", "Loaded models: ") + parsed.ids.length +
      (fetchListType && fetchListType !== conn.type ?
        T(" (через OpenAI-совместимый каталог того же сервера)", " (via the same server's OpenAI-compatible catalog)") : "");
    render();
  }

  /* ---------------------------------------------------------- render */
  function saveScroll() {
    var scrollers = [];
    var curr = root;
    while (curr) {
      if (curr.scrollTop > 0) scrollers.push({ el: curr, top: curr.scrollTop });
      curr = curr.parentElement;
    }
    var winY = window.scrollY || window.pageYOffset || (document.documentElement && document.documentElement.scrollTop) || 0;
    return { scrollers: scrollers, winY: winY };
  }
  function restoreScroll(saved) {
    if (!saved) return;
    (saved.scrollers || []).forEach(function (s) {
      if (s.el && s.el.scrollTop !== s.top) s.el.scrollTop = s.top;
    });
    if (saved.winY > 0) window.scrollTo(0, saved.winY);
  }

  function render() {
    if (!root || !root.isConnected) return;
    var savedScroll = saveScroll();
    var h = '<div class="agy-pv-head"><div class="agy-pv-title">' + esc(T("Провайдеры", "Providers")) + "</div>" +
      '<div class="agy-pv-sub">' + esc(T("Подключение сторонних моделей по API: Claude-, OpenAI- и Gemini-совместимые. Работает как режим: включите — работают ваши провайдеры, выключите — стандартные модели Google (ограничение ядра: одновременно нельзя).", "Connect third-party models by API: Claude-, OpenAI- and Gemini-compatible. Works as a mode: on = your providers, off = the standard Google models (the core can't do both at once).")) + "</div></div>";
    h += '<section class="agy-pv-card agy-pv-browser-card"><div class="agy-pv-main"><div class="agy-pv-name">' + esc(T("Вход через браузер", "Browser sign-in")) + '</div>' +
      '<div class="agy-pv-meta">' + esc(T("Аккаунты моделей и вход через браузер", "Model accounts and browser sign-in")) + '</div></div>' +
      '<div class="agy-pv-btns"><button type="button" class="agy-pv-btn sec" data-agy-ssh>' + esc(T("Открыть", "Open")) + '</button></div></section>';
    if (!bridge) h += '<div class="agy-pv-warn">' + esc(T("Нативный мост недоступен — ключи хранятся только в этой сессии, загрузка моделей может блокироваться провайдером.", "Native bridge unavailable — keys are kept only in this session and model loading may be blocked by the provider.")) + "</div>";

    if (restarting) h += '<div class="agy-pv-status">' + esc(T("Ядро перезапускается, чтобы применить изменения… (несколько секунд)", "Restarting the core to apply changes… (a few seconds)")) + "</div>";

    if (editing) {
      h += form(editing);
      root.innerHTML = h;
      restoreScroll(savedScroll);
      requestAnimationFrame(function () { restoreScroll(savedScroll); });
      return;
    }

    var anySelected = selectedLocalModels().length > 0 || state.connections.some(function (c) { return (c.selected || []).length; });
    h += '<label class="agy-pv-switch"><span>' + esc(T("Режим провайдеров", "Providers mode")) +
      '<small>' + esc(T("Вкл — работают ваши провайдеры (стандартные модели Google при этом скрываются). Выкл — стандартные модели. При переключении ядро перезапускается само.", "On — your providers work (standard Google models are hidden). Off — the standard models. The core restarts automatically on switch.")) + "</small></span>" +
      '<input type="checkbox" data-master="1"' + (state.useProviders ? " checked" : "") + (anySelected || state.useProviders ? "" : " disabled") + "></label>";

    if (state.useProviders && anySelected) {
      h += '<div class="agy-pv-note">' + esc(T("Выбранные модели — в селекторе чата, раздел «Пользовательский» (вместе с режимом рассуждения). Если изменили провайдера или модели — нажмите «Применить», чтобы ядро перечитало настройки.", "The selected models are in the chat model selector, \"Custom\" section (with the reasoning mode). If you changed a provider or models, tap \"Apply\" so the core re-reads the settings.")) + "</div>";
      h += '<div class="agy-pv-row"><button type="button" class="agy-pv-btn sec" data-act="restart">' + esc(T("Применить (перезапустить ядро)", "Apply (restart core)")) + "</button></div>";
    }

    var compOn = state.compactHistory !== false;
    var THRESH_OPTIONS = [
      { val: 12, ru: "12 сообщений", en: "12 messages" },
      { val: 16, ru: "16 сообщений", en: "16 messages", subRu: "рекомендуется", subEn: "recommended" },
      { val: 24, ru: "24 сообщения", en: "24 messages" },
      { val: 32, ru: "32 сообщения", en: "32 messages" }
    ];
    var RECENT_OPTIONS = [
      { val: 4, ru: "4 сообщения", en: "4 messages" },
      { val: 6, ru: "6 сообщений", en: "6 messages" },
      { val: 8, ru: "8 сообщений", en: "8 messages", subRu: "рекомендуется", subEn: "recommended" },
      { val: 10, ru: "10 сообщений", en: "10 messages" },
      { val: 12, ru: "12 сообщений", en: "12 messages" }
    ];

    var threshList = '<div class="agy-compact-ddlist-title">' + esc(T("Порог сжатия", "Threshold")) + '</div>' +
      THRESH_OPTIONS.map(function (opt) {
        var isSel = state.compactThreshold === opt.val;
        return '<div class="agy-pv-opt' + (isSel ? " sel" : "") + '" data-thresh-pick="' + opt.val + '">' +
          '<div class="agy-pv-opt-txt">' +
            '<span>' + esc(T(opt.ru, opt.en)) + '</span>' +
            (opt.subRu ? '<small class="agy-pv-opt-sub">' + esc(T(opt.subRu, opt.subEn)) + '</small>' : '') +
          '</div>' +
          (isSel ? '<span class="agy-pv-ok">✓</span>' : "") +
          '</div>';
      }).join("");

    var recentList = '<div class="agy-compact-ddlist-title">' + esc(T("Окно свежих", "Recent window")) + '</div>' +
      RECENT_OPTIONS.map(function (opt) {
        var isSel = state.compactKeepRecent === opt.val;
        return '<div class="agy-pv-opt' + (isSel ? " sel" : "") + '" data-recent-pick="' + opt.val + '">' +
          '<div class="agy-pv-opt-txt">' +
            '<span>' + esc(T(opt.ru, opt.en)) + '</span>' +
            (opt.subRu ? '<small class="agy-pv-opt-sub">' + esc(T(opt.subRu, opt.subEn)) + '</small>' : '') +
          '</div>' +
          (isSel ? '<span class="agy-pv-ok">✓</span>' : "") +
          '</div>';
      }).join("");

    h += '<div class="agy-pv-card agy-pv-compactor-card">' +
      '<div class="agy-pv-compactor-header">' +
        '<div class="agy-pv-name">' + esc(T("Оптимизация контекста чата", "Chat Context Optimization")) + '</div>' +
        '<label class="agy-pv-compactor-toggle">' +
          '<span class="agy-pv-compactor-toggle-lbl">' + esc(compOn ? T("Вкл", "On") : T("Выкл", "Off")) + '</span>' +
          '<input type="checkbox" data-compact="1"' + (compOn ? " checked" : "") + '>' +
        '</label>' +
      '</div>' +
      '<div class="agy-pv-compactor-body">' +
        '<div class="agy-pv-meta agy-pv-compactor-text">' +
          esc(T("Сжимает старые сообщения и сохраняет свежие.", "Summarizes older messages and keeps recent ones.")) +
        '</div>' +
        (compOn ? (
          '<div class="agy-compact-btns">' +
            '<div class="agy-compact-dd' + (threshOpen ? " open" : "") + '">' +
              '<button type="button" class="agy-pv-btn sec agy-compact-btn" data-toggle-thresh="1" aria-expanded="' + threshOpen + '" title="' + esc(T("Порог сжатия истории", "Compaction threshold")) + '">' +
                '<span>' + esc(T("Порог: ", "Threshold: ")) + '<b>' + state.compactThreshold + '</b></span>' +
                '<span class="agy-pv-ddcar">▾</span>' +
              '</button>' +
              (threshOpen ? '<div class="agy-pv-ddlist agy-compact-ddlist agy-pv-dense-menu" style="background:var(--agy-context-menu-bg) !important;background-color:var(--agy-context-menu-bg) !important;opacity:1 !important">' + threshList + '</div>' : "") +
            '</div>' +
            '<div class="agy-compact-dd' + (recentOpen ? " open" : "") + '">' +
              '<button type="button" class="agy-pv-btn sec agy-compact-btn" data-toggle-recent="1" aria-expanded="' + recentOpen + '" title="' + esc(T("Окно свежих реплик", "Recent messages window")) + '">' +
                '<span>' + esc(T("Окно: ", "Window: ")) + '<b>' + state.compactKeepRecent + '</b></span>' +
                '<span class="agy-pv-ddcar">▾</span>' +
              '</button>' +
              (recentOpen ? '<div class="agy-pv-ddlist agy-compact-ddlist agy-pv-dense-menu" style="background:var(--agy-context-menu-bg) !important;background-color:var(--agy-context-menu-bg) !important;opacity:1 !important">' + recentList + '</div>' : "") +
            '</div>' +
          '</div>'
        ) : "") +
      '</div>' +
    '</div>';

    h += accountCard();
    if (!state.connections.length && !window.__agyLocalProviderAccount?.binding) h += '<div class="agy-pv-empty">' + esc(T("Подключений пока нет.", "No connections yet.")) + "</div>";
    state.connections.forEach(function (c) {
      var ty = typeOf(c.type);
      var sel = (c.selected || []).length, tot = (c.models || []).length;
      h += '<div class="agy-pv-card"><div class="agy-pv-main">' +
        '<div class="agy-pv-name">' + esc(c.name || ty.ru) + ' <span class="agy-pv-tag">' + esc(T(ty.ru, ty.en)) + "</span></div>" +
        '<div class="agy-pv-meta">' + esc(c.baseUrl || ty.base) + "</div>" +
        '<div class="agy-pv-meta">' + esc(c.apiKey ? T("Ключ: ••••", "Key: ••••") + String(c.apiKey).slice(-4) : T("Ключ не задан", "No key")) +
        (tot ? " · " + esc(T("моделей: ", "models: ") + sel + "/" + tot) : "") + "</div></div>" +
        '<div class="agy-pv-btns"><button type="button" class="agy-pv-btn sec" data-edit="' + c.id + '">' + esc(T("Изменить", "Edit")) + "</button></div></div>";
      if (sel) {
        h += '<details class="agy-pv-model-info"><summary>' + esc(T("Добавленные модели", "Added models")) + ' (' + sel + ')</summary>';
        (c.selected || []).forEach(function (id) {
          var md = effectiveInfo(c, id, c.modelMeta && c.modelMeta[id]);
          var effort = md.effort || T("авто", "auto");
          h += '<div class="agy-pv-model-card agy-pv-readonly"><div class="agy-pv-model"><strong>' + esc(id) +
            '</strong></div><div class="agy-pv-caps-wrap" style="display:flex">' +
            modelCapabilityTags(md.images !== false, md.tools !== false, md.thinking !== false) +
            '<div class="agy-pv-eff-row"><span class="agy-pv-eff-lbl">' + esc(T("Мышление: ", "Effort: ")) +
            '</span>' + esc(effort) + '</div><div class="agy-pv-meta">' +
            esc(T("Лимиты Leostryx: контекст ", "Leostryx limits: context ") + catalogLimit(md.ctx) +
              T(" · вывод ", " · output ") + catalogLimit(md.maxOutput)) + '</div>' +
            modelFactsLine(c, id, md.apiFacts) + '</div></div>';
        });
        h += '</details>';
      }

    });
    h += '<div class="agy-pv-bar"><button type="button" class="agy-pv-btn" data-add="1">' + esc(T("Добавить подключение", "Add connection")) + "</button></div>";
    root.innerHTML = h;
    restoreScroll(savedScroll);
    requestAnimationFrame(function () { restoreScroll(savedScroll); });
  }

  function form(c) {
    var ty = typeOf(c.type);
    // Custom styled dropdown for the API type (the native <select> popup renders
    // as an unstyled black system menu on this WebView).
    var opts = TYPES.map(function (t) {
      return '<div class="agy-pv-opt' + (c.type === t.id ? " sel" : "") + '" data-typepick="' + t.id + '">' +
        esc(T(t.ru, t.en)) + (c.type === t.id ? '<span class="agy-pv-ok">✓</span>' : "") + "</div>";
    }).join("");
    var h = '<div class="agy-pv-form">' +
      '<label class="agy-pv-field"><span>' + esc(T("Тип API", "API type")) + "</span>" +
      '<div class="agy-pv-dd' + (typeOpen ? " open" : "") + '">' +
        '<button type="button" class="agy-pv-ddbtn" data-typetoggle="1">' +
          '<span>' + esc(T(ty.ru, ty.en)) + '</span><span class="agy-pv-ddcar">▾</span></button>' +
        (typeOpen ? '<div class="agy-pv-ddlist agy-pv-dense-menu">' + opts + "</div>" : "") +
      "</div></label>" +
      '<div class="agy-pv-hint">' + esc(ty.hint) + "</div>" +
      '<label class="agy-pv-field"><span>' + esc(T("Название", "Name")) + '</span><input data-f="name" value="' + esc(c.name || "") + '" placeholder="' + esc(T("Например, Мой Claude", "e.g. My Claude")) + '"></label>' +
      '<label class="agy-pv-field"><span>Base URL</span><input data-f="baseUrl" value="' + esc(c.baseUrl || "") + '" placeholder="' + esc(ty.base) + '" autocapitalize="off" autocorrect="off" spellcheck="false"></label>' +
      '<label class="agy-pv-field"><span>' + esc(T("API-ключ", "API key")) + '</span><input data-f="apiKey" type="password" value="' + esc(c.apiKey || "") + '" placeholder="sk-…" autocapitalize="off" autocorrect="off" spellcheck="false"></label>' +
      '<div class="agy-pv-row"><button type="button" class="agy-pv-btn" data-act="loadmodels">' + esc(T("Загрузить модели", "Load models")) + "</button>" +
      '<button type="button" class="agy-pv-btn sec" data-act="save">' + esc(T("Сохранить", "Save")) + "</button>" +
      '<button type="button" class="agy-pv-btn sec" data-act="cancel">' + esc(T("Отмена", "Cancel")) + "</button></div>";
    if (fetchMsg) h += '<div class="agy-pv-status" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;"><span>' + esc(fetchMsg) + '</span>' + (/пуст|No models|Ошибка|Error/i.test(fetchMsg) ? '<button type="button" class="agy-pv-btn sec" data-act="loadmodels" style="padding:4px 10px;font-size:12px;">' + esc(T("Повторить запрос", "Retry request")) + "</button>" : "") + "</div>";
    if ((c.models || []).length) {
      h += '<div class="agy-pv-models">';
      c.models.forEach(function (m) {
        var on = (c.selected || []).indexOf(m) >= 0;
        var md = effectiveInfo(c, m, (c.modelMeta && c.modelMeta[m]) || {});
        var imgOn = md.images !== false, toolsOn = md.tools !== false, thinkOn = md.thinking !== false;
        var ctx = md.ctx && md.ctx > 0 ? md.ctx : (md.reportedCtx || 0);
        var ctxLbl = md.apiFacts?.context ? catalogLimit(md.apiFacts.context) : "";
        var effCur = typeof md.effort === "string" ? md.effort : "";
        var effList = Array.isArray(md.efforts) ? md.efforts.join(", ") : "";

        h += '<div class="agy-pv-model-card" data-card-model="' + esc(m) + '">' +
          '<div class="agy-pv-model">' +
            '<label class="agy-pv-sel"><input type="checkbox" data-model="' + esc(m) + '"' + (on ? " checked" : "") + "> <span>" + esc(m) + "</span></label>" +
            '<div class="agy-pv-model-right">' +
              (ctxLbl ? '<span class="agy-pv-badge" title="' + esc(T("Контекст модели", "Model context window")) + '">' + esc(ctxLbl) + "</span>" : "") +
              '<button type="button" class="agy-pv-btn-del" data-delmodel="' + esc(m) + '" title="' + esc(T("Убрать модель", "Remove model")) + '">✕</button>' +
            '</div>' +
          '</div>' +
          '<div class="agy-pv-caps-wrap" style="display:' + (on ? "flex" : "none") + ';">' +
            '<div class="agy-pv-caps">' +
              capChip("img", m, imgOn, T("картинки", "images"), T("Модель видит изображения", "Model sees images")) +
              capChip("tools", m, toolsOn, T("инструменты", "tools"), T("Вызовы инструментов / функций", "Tool / function calls")) +
              capChip("think", m, thinkOn, "reasoning", T("Режим рассуждений", "Reasoning mode")) +
            '</div>' +
            '<div class="agy-pv-eff-row">' +
              '<span class="agy-pv-eff-lbl">' + esc(T("Мышление:", "Effort:")) + '</span>' +
              effortDropdown(m, effCur, apiEffortLevels, effortOpenModel === m, false) +
              '<input class="agy-pv-eff-inp" data-efforts="' + esc(m) + '" value="' + esc(effList) + '" placeholder="' + esc(T("уровни: low, medium, high", "levels: low, medium, high")) + '" autocapitalize="off" autocorrect="off" spellcheck="false" title="' + esc(T("Уровни рассуждения провайдера через запятую", "Provider reasoning levels comma-separated")) + '">' +
            '</div>' +
            '<div class="agy-provider-budget">' +
              '<label><span class="agy-pv-eff-lbl">' + esc(T("Контекст:", "Context:")) + '</span>' +
              '<input class="agy-pv-eff-inp" type="number" data-limit-ctx="' + esc(m) + '" value="' + esc(md.ctx || md.reportedCtx || 131072) + '" placeholder="131072" title="' + esc(T("Контекстное окно модели в токенах", "Model context window in tokens")) + '"></label>' +
              '<label><span class="agy-pv-eff-lbl">' + esc(T("Вывод:", "Output:")) + '</span>' +
              '<input class="agy-pv-eff-inp" type="number" data-limit-out="' + esc(m) + '" value="' + esc(md.configuredMaxOutput || md.reportedMaxOutput || 8192) + '" placeholder="8192" title="' + esc(T("Максимальный вывод модели в токенах", "Max output tokens")) + '"></label>' +
            '</div>' + modelFactsLine(c, m, md.apiFacts) +
          '</div>' +
        '</div>';
      });
      h += '</div>' +
        '<div class="agy-pv-hint" style="margin-top:4px;">' + esc(T("Уровни рассуждения подставляются шлюзом для моделей с включенным reasoning. Если провайдер их не заявил, оставьте поле пустым.", "Reasoning effort levels are forwarded by the gateway when reasoning is enabled. Leave empty if unstated by provider.")) + '</div>';
    }
    h += '<div class="agy-pv-hint">' + esc(T("Если провайдер не отдаёт список моделей — добавьте ID вручную (например, mimo-v2.6-pro).", "If the provider has no model list, add model IDs manually (e.g. mimo-v2.6-pro).")) + "</div>" +
      '<div class="agy-pv-row" style="display:flex;align-items:center;gap:6px;">' +
      '<input data-manual="1" placeholder="' + esc(T("ID модели", "Model ID")) + '" autocapitalize="off" autocorrect="off" spellcheck="false" style="flex:2;min-width:110px;">' +
      '<input data-manual-ctx="1" type="number" placeholder="' + esc(T("Контекст", "Context")) + '" title="' + esc(T("Контекст (по умолчанию 131 072)", "Context window (default 131,072)")) + '" style="flex:1;min-width:65px;max-width:90px;">' +
      '<input data-manual-out="1" type="number" placeholder="' + esc(T("Вывод", "Output")) + '" title="' + esc(T("Макс. вывод (по умолчанию 8 192)", "Max output (default 8,192)")) + '" style="flex:1;min-width:55px;max-width:80px;">' +
      '<button type="button" class="agy-pv-btn sec" data-act="addmodel">' + esc(T("Добавить", "Add")) + "</button></div>";
    if (!c.__new) h += '<div class="agy-pv-row"><button type="button" class="agy-pv-btn danger" data-act="delete">' + esc(T("Удалить подключение", "Delete connection")) + "</button></div>";
    return h + "</div>";
  }

  function readForm() {
    if (!editing) return;
    root.querySelectorAll("[data-f]").forEach(function (el) {
      var k = el.getAttribute("data-f");
      editing[k] = el.value;
    });
    root.querySelectorAll("input[data-limit-ctx]").forEach(function (inp) {
      var m = inp.getAttribute("data-limit-ctx");
      var val = parseInt(inp.value, 10);
      if (m && val > 0 && editing.modelMeta && String(val) !== inp.defaultValue) {
        editing.modelMeta[m] = editing.modelMeta[m] || {};
        editing.modelMeta[m].ctx = val;
        editing.modelMeta[m].configuredContext = val;
      }
    });
    root.querySelectorAll("input[data-limit-out]").forEach(function (inp) {
      var m = inp.getAttribute("data-limit-out");
      var val = parseInt(inp.value, 10);
      if (m && val > 0 && editing.modelMeta && String(val) !== inp.defaultValue) {
        editing.modelMeta[m] = editing.modelMeta[m] || {};
        editing.modelMeta[m].configuredMaxOutput = val;
      }
    });
  }

  function onInput(e) {
    var el = e.target;
    if (el.matches && el.matches("select[data-f='type']")) { readForm(); render(); return; }
    if (editing && el.matches && el.matches("[data-f]")) { var __fk = el.getAttribute("data-f"); if (__fk) editing[__fk] = el.value; return; } /*agy-live-input*/
    if (el.matches && (el.matches("input[data-limit-ctx]") || el.matches("input[data-limit-out]"))) {
      if (!editing) return;
      var cm = el.getAttribute("data-limit-ctx");
      var om = el.getAttribute("data-limit-out");
      editing.modelMeta = editing.modelMeta || {};
      if (cm) {
        editing.modelMeta[cm] = editing.modelMeta[cm] || {};
        var cv = parseInt(el.value, 10);
        if (cv > 0) {
          editing.modelMeta[cm].ctx = cv;
          editing.modelMeta[cm].configuredContext = cv;
        }
      }
      if (om) {
        editing.modelMeta[om] = editing.modelMeta[om] || {};
        var ov = parseInt(el.value, 10);
        if (ov > 0) { editing.modelMeta[om].configuredMaxOutput = ov; }
      }
      var j = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (j >= 0) state.connections[j] = JSON.parse(JSON.stringify(editing));
      save(); syncModels();
      return;
    }
  }
  function onChange(e) {
    var el = e.target;
    if (el.matches && el.matches("input[data-master]")) {
      state.useProviders = el.checked;
      save(); syncModels(); applyRestart(); render(); return;
    }
    if (el.matches && el.matches("input[data-compact]")) {
      state.compactHistory = el.checked;
      threshOpen = false;
      recentOpen = false;
      save(); render(); return;
    }
    if (el.matches && el.matches("input[data-model]")) {
      if (!editing) return;
      var m = el.getAttribute("data-model");
      editing.selected = editing.selected || [];
      var i = editing.selected.indexOf(m);
      if (el.checked && i < 0) editing.selected.push(m);
      else if (!el.checked && i >= 0) editing.selected.splice(i, 1);
      // Mirror the live edit into the stored connection so the selector picks it
      // up immediately (the Save button also persists it for new connections).
      var j = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (j >= 0) state.connections[j] = JSON.parse(JSON.stringify(editing));
      save(); syncModels();
      var card = el.closest ? el.closest(".agy-pv-model-card") : null;
      if (card) {
        var wrap = card.querySelector(".agy-pv-caps-wrap");
        if (wrap) wrap.style.display = el.checked ? "flex" : "none";
      }
      return;
    }
    if (el.matches && el.matches("select[data-effort]")) {
      if (!editing) return;
      var em = el.getAttribute("data-effort");
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[em] = editing.modelMeta[em] || {};
      if (el.value) editing.modelMeta[em].effort = el.value; else delete editing.modelMeta[em].effort;
      var ej = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (ej >= 0) state.connections[ej] = JSON.parse(JSON.stringify(editing));
      save(); syncModels(); return;
    }
    if (el.matches && el.matches("input[data-efforts]")) {
      if (!editing) return;
      var fm = el.getAttribute("data-efforts");
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[fm] = editing.modelMeta[fm] || {};
      var list = el.value.split(",").map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
      if (list.length) editing.modelMeta[fm].efforts = list; else delete editing.modelMeta[fm].efforts;
      var fj = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (fj >= 0) state.connections[fj] = JSON.parse(JSON.stringify(editing));
      save(); syncModels(); return;
    }
    if (el.matches && el.matches("input[data-cap]")) {
      if (!editing) return;
      var im = el.getAttribute("data-capm");
      var kind = el.getAttribute("data-cap");             // img | tools | think
      var field = kind === "img" ? "images" : kind === "tools" ? "tools" : "thinking";
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[im] = editing.modelMeta[im] || {};
      editing.modelMeta[im][field] = el.checked;
      editing.modelMeta[im].overrides = editing.modelMeta[im].overrides || {};
      editing.modelMeta[im].overrides[field] = el.checked;
      var jj = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (jj >= 0) state.connections[jj] = JSON.parse(JSON.stringify(editing));
      save(); syncModels();
      var capLbl = el.closest ? el.closest(".agy-pv-cap") : null;
      if (capLbl) {
        if (el.checked) capLbl.classList.add("on");
        else capLbl.classList.remove("on");
      }
      return;
    }
    if (el.matches && el.matches("input[data-limit-ctx]")) {
      if (!editing) return;
      var cm = el.getAttribute("data-limit-ctx");
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[cm] = editing.modelMeta[cm] || {};
      var val = parseInt(el.value, 10);
      if (val > 0) {
        editing.modelMeta[cm].ctx = val;
        editing.modelMeta[cm].configuredContext = val;
      }
      var cj = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (cj >= 0) state.connections[cj] = JSON.parse(JSON.stringify(editing));
      save(); syncModels(); return;
    }
    if (el.matches && el.matches("input[data-limit-out]")) {
      if (!editing) return;
      var om = el.getAttribute("data-limit-out");
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[om] = editing.modelMeta[om] || {};
      var val = parseInt(el.value, 10);
      if (val > 0) {
        editing.modelMeta[om].configuredMaxOutput = val;
      }
      var oj = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (oj >= 0) state.connections[oj] = JSON.parse(JSON.stringify(editing));
      save(); syncModels(); return;
    }
  }
  function addConnection(type) {
    if (!root?.isConnected) return;
    editing = {id: uid(), type: typeOf(type).id, __new: true, selected: []};
    fetchMsg = "";
    typeOpen = false;
    render();
  }
  window.__agyAddProviderType = addConnection;

  function onClick(e) {
    var picker = e.target.closest("[data-account-effort-pick]");
    var trigger = e.target.closest("[data-account-effort-toggle]");
    if (picker || trigger || openAccountEffort !== null) {
      var wasOpen = openAccountEffort;
      openAccountEffort = null;
      if (picker) saveAccountEffort(picker.getAttribute("data-account-effort-pick"), picker.getAttribute("data-effort-val"));
      if (trigger && trigger.getAttribute("data-account-effort-toggle") !== wasOpen) {
        openAccountEffort = trigger.getAttribute("data-account-effort-toggle");
      }
      if (picker || trigger) { render(); return; }
      root.querySelector("[data-account-effort-toggle][aria-expanded=true]")?.setAttribute("aria-expanded", "false");
      if (wasOpen !== null) root.querySelector("[data-account-effort-pick]")?.closest(".agy-pv-eff-ddlist")?.remove();
    }
    // Custom compactor dropdown picks
    var tpick = e.target.closest ? e.target.closest("[data-thresh-pick]") : null;
    if (tpick) {
      state.compactThreshold = parseInt(tpick.getAttribute("data-thresh-pick"), 10) || 16;
      threshOpen = false;
      save();
      render();
      return;
    }
    var rpick = e.target.closest ? e.target.closest("[data-recent-pick]") : null;
    if (rpick) {
      state.compactKeepRecent = parseInt(rpick.getAttribute("data-recent-pick"), 10) || 8;
      recentOpen = false;
      save();
      render();
      return;
    }

    // Custom API-type dropdown (option rows are <div>, not buttons).
    var tp = e.target.closest ? e.target.closest("[data-typepick]") : null;
    if (tp && editing) { readForm(); editing.type = tp.getAttribute("data-typepick"); typeOpen = false; render(); return; }

    var b = e.target.closest("button");
    if (!b) {
      if (threshOpen || recentOpen) {
        threshOpen = false;
        recentOpen = false;
        render();
      }
      return;
    }
    if (b.getAttribute("data-toggle-thresh")) {
      threshOpen = !threshOpen;
      recentOpen = false;
      render();
      return;
    }
    if (b.getAttribute("data-toggle-recent")) {
      recentOpen = !recentOpen;
      threshOpen = false;
      render();
      return;
    }
    if (threshOpen || recentOpen) {
      threshOpen = false;
      recentOpen = false;
    }
    if (b.getAttribute("data-typetoggle")) { readForm(); typeOpen = !typeOpen; effortOpenModel = null; render(); return; }
    var effToggle = b.getAttribute("data-effort-toggle");
    if (effToggle !== null) {
      e.preventDefault();
      e.stopPropagation();
      readForm();
      effortOpenModel = (effortOpenModel === effToggle) ? null : effToggle;
      typeOpen = false; threshOpen = false; recentOpen = false;
      render();
      return;
    }
    var effPick = b.getAttribute("data-effort-pick");
    if (effPick !== null && editing) {
      e.preventDefault();
      e.stopPropagation();
      readForm();
      var effVal = b.getAttribute("data-effort-val") || "";
      editing.modelMeta = editing.modelMeta || {};
      editing.modelMeta[effPick] = editing.modelMeta[effPick] || {};
      if (effVal) editing.modelMeta[effPick].effort = effVal;
      else delete editing.modelMeta[effPick].effort;
      var ej2 = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (ej2 >= 0) state.connections[ej2] = JSON.parse(JSON.stringify(editing));
      effortOpenModel = null;
      save(); syncModels(); render();
      return;
    }
    if (b.getAttribute("data-add")) { addConnection("openai"); return; }
    var dm = b.getAttribute("data-delmodel");
    if (dm && editing) {
      editing.models = (editing.models || []).filter(function (x) { return x !== dm; });
      editing.selected = (editing.selected || []).filter(function (x) { return x !== dm; });
      if (editing.modelMeta) delete editing.modelMeta[dm];
      var j = state.connections.map(function (cc) { return cc.id; }).indexOf(editing.id);
      if (j >= 0) state.connections[j] = JSON.parse(JSON.stringify(editing));
      save(); syncModels();
      var card = b.closest ? b.closest(".agy-pv-model-card") : null;
      if (card && card.parentNode) {
        card.parentNode.removeChild(card);
      } else {
        render();
      }
      return;
    }
    var ed = b.getAttribute("data-edit");
    if (ed) { editing = JSON.parse(JSON.stringify(state.connections.filter(function (c) { return c.id === ed; })[0])); fetchMsg = ""; render(); return; }
    var act = b.getAttribute("data-act");
    if (!act) return;
    readForm();
    if (act === "cancel") { editing = null; fetchMsg = ""; render(); }
    else if (act === "loadmodels") { loadModels(editing); }
    else if (act === "addmodel") {
      var inp = root.querySelector("[data-manual]");
      var inpCtx = root.querySelector("[data-manual-ctx]");
      var inpOut = root.querySelector("[data-manual-out]");
      var mid = ((inp && inp.value) || "").trim();
      if (mid && editing) {
        editing.models = editing.models || [];
        if (editing.models.indexOf(mid) < 0) {
          editing.models.push(mid);
          editing.modelMeta = editing.modelMeta || {};
          var customCtx = inpCtx && parseInt(inpCtx.value, 10);
          var customOut = inpOut && parseInt(inpOut.value, 10);
          var initMeta = {
            reportedCtx: customCtx > 0 ? customCtx : 131072,
            reportedMaxOutput: customOut > 0 ? customOut : 8192,
            factsSource: "user-configured",
            manual: true
          };
          var detected = effectiveInfo(editing, mid, initMeta);
          if (customCtx > 0) { detected.reportedCtx = customCtx; detected.ctx = customCtx; }
          if (customOut > 0) { detected.reportedMaxOutput = customOut; detected.maxOutput = customOut; }
          detected.factsSource = "user-configured";
          editing.modelMeta[mid] = detected;
          fetchMsg = T("Добавлена модель: ", "Model added: ") + mid;
        }
        editing.selected = editing.selected || [];
        if (!editing.selected.includes(mid)) editing.selected.push(mid);
        if (inp) inp.value = "";
        if (inpCtx) inpCtx.value = "";
        if (inpOut) inpOut.value = "";
      }
      render();
    }
    else if (act === "save") {
      editing.baseUrl = normBase(editing.baseUrl, editing.type);
      delete editing.__new;
      editing.models = editing.models || [];
      editing.modelMeta = editing.modelMeta || {};
      editing.models.forEach(function (m) {
        editing.modelMeta[m] = effectiveInfo(editing, m, editing.modelMeta[m]);
      });
      var i = state.connections.map(function (c) { return c.id; }).indexOf(editing.id);
      if (i >= 0) state.connections[i] = editing; else state.connections.push(editing);
      save(); editing = null; fetchMsg = "";
      try { syncModels(); } catch (_e) {}
      try { if (state.useProviders) applyRestart(T("ваши модели", "your models")); } catch (_e) {}
      render(); /*agy-save-guard*/
    } else if (act === "delete") {
      state.connections = state.connections.filter(function (c) { return c.id !== editing.id; });
      save(); syncModels(); editing = null; fetchMsg = "";
      if (state.useProviders) applyRestart(T("ваши модели", "your models"));
      render();
    } else if (act === "restart") {
      applyRestart(T("ваши модели", "your models")); render();
    }
  }

  /* ---- Quick toggle from chat header (...) -------------------------------- */
  function showToast(msg, isWarn) {
    try {
      var old = document.getElementById("agy-toast-msg");
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var t = document.createElement("div");
      t.id = "agy-toast-msg";
      t.style.cssText = "position:fixed;bottom:28px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
        "background:" + (isWarn ? "rgba(220,53,69,0.92)" : "rgba(30,30,30,0.95)") + ";" +
        "color:#fff;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:500;" +
        "box-shadow:0 8px 32px rgba(0,0,0,0.45);border:1px solid rgba(255,255,255,0.15);" +
        "display:flex;align-items:center;gap:8px;pointer-events:none;transition:opacity .3s ease;white-space:nowrap";
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(function () {
        t.style.opacity = "0";
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 350);
      }, 3500);
    } catch (_) {}
  }

  window.__agyIsProvidersMode = function () {
    return !!readPersisted()?.useProviders;
  };

  window.__agyProviderIcon = function () {
    load();
    /* "tune" (ползунки настроек) входит в бандленный набор Material Symbols
       и идеально подходит под стилистику меню, заменяя пятилистник "hub". */
    return state.useProviders ? "tune" : "smart_toy";
  };

  window.__agyProviderTooltip = function () {
    load();
    // Баг 2: короткие метки — длинные делали dropdown слишком широким
    if (state.useProviders) {
      return T("Пользовательские", "Custom");
    }
    return T("Google Gemini", "Google Gemini");
  };

  window.__agyToggleProviders = function () {
    load();
    var anySelected = selectedLocalModels().length > 0 || state.connections.some(function (c) { return (c.selected || []).length; });
    if (!state.useProviders && !anySelected) {
      showToast(T("Сначала настройте провайдера и выберите модель в Настройки › Провайдеры",
                  "Configure a provider and select a model in Settings › Providers first"), true);
      return;
    }

    // Баг 1 + 3 + 6: сохраняем маршрут, черновик текста и файлы ДО перезапуска
    // WebView после restartCore() делает полный reload — localStorage переживает его
    try {
      var path = window.location.pathname + window.location.search + window.location.hash;
      if (path && path !== "/") {
        localStorage.setItem("__agyNavRestore", JSON.stringify({ path: path, ts: Date.now() }));
      }
    } catch (_) {}
    try {
      var draftEl = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true']");
      if (draftEl) {
        var draftText = ((draftEl.innerText !== undefined ? draftEl.innerText : draftEl.textContent) || "").trim();
        /* innerText текстифицирует чипы в мусорные литералы — вырезаем их. */
        draftText = draftText.replace(/@(?:contextScopeItemMention|scopeItemMention)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])(?:contextScopeItemMention|scopeItemMention)(?![A-Za-z0-9_])/g, "").trim();
        if (draftText) {
          localStorage.setItem("__agyDraftRestore", JSON.stringify({ text: draftText, ts: Date.now() }));
        }
      }
    } catch (_) {}
    try {
      var allInputs = Array.prototype.slice.call(document.querySelectorAll("input[type='file']"));
      var compInput = allInputs.filter(function (el) {
        return !el.getAttribute("data-testid") && !el.closest("[role='dialog'],[aria-modal='true']");
      }).pop();
      if (compInput && compInput.files && compInput.files.length && typeof window.__agyAppendFiles === "function") {
        window.__agyAppendFiles(Array.prototype.slice.call(compInput.files));
      }
    } catch (_) {}

    state.useProviders = !state.useProviders;
    save();
    syncModels();
    applyRestart(state.useProviders
      ? T("ваши модели", "your models")
      : T("встроенные модели Google Gemini", "built-in Google Gemini models"));
    if (root && root.isConnected) render();
  };

  window.__agyRenderProviders = render;
  window.__agyProvidersMount = function (el) {
    if (!el) return;
    if (root && root.parentElement === el && el.children.length === 1) { return; } /*agy-mount-keep*/
    el.innerHTML = "";
    root = document.createElement("div");
    root.className = "agy-providers";
    root.setAttribute("data-agy-no-translate", "");
    root.addEventListener("click", function (event) {
      if (event.target.closest?.("[data-agy-local-toggle]")) {
        localCatalogOpen = !localCatalogOpen;
        render();
        return;
      }
      if (event.target.closest?.("[data-agy-local-refresh]")) {
        refreshLocalModels();
        return;
      }
      if (event.target.closest?.("[data-agy-local-edit]")) {
        editingAccount = !editingAccount;
        openAccountEffort = null;
        if (editingAccount) localCatalogOpen = true;
        render();
        return;
      }
      var connection = event.target.closest?.("[data-agy-ssh]");
      if (connection) window.__agyOpenSsh?.(connection.getAttribute("data-agy-ssh") || "local");
    });
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", changeAccountModel);
    root.addEventListener("change", onChange);
    el.appendChild(root);
    load();
    editing = null; fetchMsg = "";
    if (!window.__agyProvidersDocClickBound) {
      window.__agyProvidersDocClickBound = true;
      document.addEventListener("click", function (e) {
        if (!root || !root.isConnected) return;
        if (!threshOpen && !recentOpen && !typeOpen && !effortOpenModel) return;
        if (e.target && e.target.closest && e.target.closest(".agy-compact-dd, .agy-pv-dd")) return;
        threshOpen = false;
        recentOpen = false;
        typeOpen = false;
        effortOpenModel = null;
        render();
      });
    }
    setTimeout(function () { syncModels(); }, 0);
    render();
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      officialModelInfo: officialModelInfo,
      effectiveInfo: effectiveInfo,
      buildSpecs: buildSpecs,
      parseModels: parseModels
    };
  }
})();

