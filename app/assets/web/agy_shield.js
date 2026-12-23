/* Antigravity RU — security shield in the chat toolbar (ТЗ §7, B-16, B-17).
 * Reads and writes the real 2.4.1 settings store (exported from the bundle as
 * window.__agySettings), so every change shows up in Settings and back.
 * The popover is one fixed element of its own: no full-screen layer, nothing
 * is styled outside it, and it is removed on close. */
(function () {
  "use strict";
  if (window.__agyShield) return;
  window.__agyShield = true;

  var BOX = "[data-testid='agent-input-box']";
  var SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';

  function ru() {
    try { if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") return window.__agyI18n.getLanguage() === "ru"; var ov = localStorage.getItem("agy_locale_override"); if (ov === "en") return false; if (ov === "ru") return true; var loc = (window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || "ru"; return String(loc).toLowerCase().indexOf("ru") === 0; }
    catch (e) { return true; }
  }
  function T(r, e) { return ru() ? r : e; }
  function tr(s) { try { return window.__agyI18n ? window.__agyI18n.translate(s) : s; } catch (e) { return s; } }

  function api() {
    var x = window.__agySettings;
    if (!x || !x.store || !x.store.getState) return null;
    var st = x.store.getState();
    if (!st || typeof st.getPrefValue !== "function" || typeof st.setPrefValue !== "function") return null;
    return x;
  }
  function get(key) { var x = api(); return x ? x.store.getState().getPrefValue(x.Ui[key]) : undefined; }
  function set(key, v) { var x = api(); return x ? x.store.getState().setPrefValue(x.Ui[key], v) : Promise.reject(new Error("Settings unavailable")); }

  function osGroup(x) { var os = x.qq(); return os === "macos" || os === "linux" ? "macos_linux" : "windows"; }

  /* --- reliable persistence for policy fields -----------------------------
   * In 2.4.1 the JS settings store cannot round-trip userSettings policy
   * fields (its proto schema predates internetAccessPolicy), so a pick used
   * to write nothing and the row snapped back ("Доступ в интернет" always
   * returned to "Всегда спрашивать"; the agent kept asking for approvals
   * although the shield showed the right values). Every pick now:
   *   1. normalises enum values (numbers AND config strings like
   *      "AGENT_SETTING_POLICY_ALLOW" match the option list);
   *   2. mirrors the pick into localStorage (instant, sticky UI);
   *   3. persists it to config.json via the AgyTools bridge (agy-tools.sh
   *      policy) — the Go core watches the file and applies the value. */
  function normEnum(v, E) {
    if (typeof v !== "string") return v;
    var u = v.toUpperCase(), best, bl = -1;
    for (var k in E) {
      if (typeof E[k] !== "number") continue;
      if (u.length >= k.length && u.lastIndexOf(k) === u.length - k.length && k.length > bl) { best = E[k]; bl = k.length; }
    }
    return best !== undefined ? best : E.UNSPECIFIED;
  }
  var OVK = "agyShieldOv";
  function ovAll() { try { return JSON.parse(window.localStorage.getItem(OVK) || "{}"); } catch (e) { return {}; } }
  function ovGet(id) { var o = ovAll(); return o[id]; }
  function ovSet(id, v) { try { var o = ovAll(); o[id] = v; window.localStorage.setItem(OVK, JSON.stringify(o)); } catch (e) {} }
  function ovDelete(id) { try { var o = ovAll(); delete o[id]; window.localStorage.setItem(OVK, JSON.stringify(o)); } catch (e) {} }
  var pickAt = {};   // section id -> ms timestamp of the last user pick
  var SECTIONS_CFG = {
    file: { field: "nonWorkspaceFileAccessPolicy", prefix: "AGENT_SETTING_POLICY" },
    net:  { field: "internetAccessPolicy", prefix: "AGENT_SETTING_POLICY" },
    term: { field: "autoExecutionPolicy", prefix: "CASCADE_COMMANDS_AUTO_EXECUTION" },
    sbx:  { field: "enableTerminalSandbox", bool: true },
    js:   { field: "browserJsExecutionPolicy", prefix: "BROWSER_JS_EXECUTION_POLICY" }
  };
  function cfgStr(cfg, v) {
    if (cfg.bool) return v ? "true" : "false";
    return cfg.prefix + "_" + cfg.E[v];
  }
  function cfgValueFromStr(cfg, s) {
    if (cfg.bool) return String(s).toLowerCase() === "true";
    return normEnum(s, cfg.E);
  }
  var policyWrites = Promise.resolve();
  var policyError = "";
  function bridgePolicy(arg, done) {
    // Each job replaces the whole config.json. Serialize writes from presets.
    policyWrites = policyWrites.catch(function () {}).then(function () {
      return new Promise(function (resolve) { runPolicy(arg, function (result) {
        try { if (done) done(result); } finally { resolve(); }
      }); });
    });
  }
  function runPolicy(arg, done) {
    var b = window.AgyTools;
    if (!b || typeof b.start !== "function") { if (done) done(null); return; }
    var id;
    try { id = b.start("policy", arg); } catch (e) { if (done) done(null); return; }
    if (!id || /^ERR/.test(String(id))) { if (done) done(null); return; }
    var t0 = Date.now();
    (function poll() {
      var r = null;
      try { r = JSON.parse(b.read(id) || "{}"); } catch (e) {}
      if (r && r.rc !== undefined && r.rc !== "") { if (done) done(r); return; }
      if (Date.now() - t0 > 15000) { if (done) done(null); return; }
      setTimeout(poll, 300);
    })();
  }
  /* Pull the authoritative values from config.json and refresh the overlays —
     but never fight a pick the user made in the last seconds. */
  function syncFromBridge() {
    var x = api(); if (!x) return;
    var defaults = {file: "NON_WORKSPACE_FILE_ACCESS_POLICY", net: "INTERNET_ACCESS_POLICY", term: "CASCADE_AUTO_EXECUTION_POLICY", js: "BROWSER_JS_EXECUTION_POLICY", sbx: "ENABLE_TERMINAL_SANDBOX"};
    var fields = [];
    for (var id in defaults) {
      var cfg = SECTIONS_CFG[id], value = get(defaults[id]);
      if (cfg.bool) value = value === true;
      else {
        value = normEnum(value, cfg.E);
        if (value === undefined || value === cfg.E.UNSPECIFIED || cfg.E[value] === undefined)
          value = id === "term" ? cfg.E.OFF : id === "js" ? cfg.E.ALWAYS_ASK : cfg.E.ASK;
      }
      fields.push(cfg.field + "=" + cfgStr(cfg, value));
    }
    policyLoading = true;
    bridgePolicy("init," + fields.join(","), function (r) {
      policyLoading = false;
      if (!r || !r.log || String(r.rc) !== "0") {
        policyError = T("Не удалось прочитать настройки ядра. Показанные значения могут быть устаревшими.", "Could not read core settings. Displayed values may be stale.");
        if (pop) render(); return;
      }
      policyError = "";
      var changed = false;
      (String(r.log).match(/@@kv \S+ \S*/g) || []).forEach(function (line) {
        var m = /^@@kv (\S+) (\S*)$/.exec(line); if (!m) return;
        for (var id in SECTIONS_CFG) {
          var cfg = SECTIONS_CFG[id];
          if (cfg.field !== m[1]) continue;
          if (pickAt[id] && Date.now() - pickAt[id] < 3000) continue;
          ovSet(id, cfgValueFromStr(cfg, m[2])); changed = true;
        }
      });
      if (changed && pop) render();
    });
  }
  function mirrorPick(id, v) {
    var cfg = SECTIONS_CFG[id]; if (!cfg) return;
    pickAt[id] = Date.now();
    ovSet(id, v);
    bridgePolicy(cfg.field + "=" + cfgStr(cfg, v), function (r) {
      if (!r || String(r.rc) !== "0") {
        ovDelete(id);
        policyError = T("Не удалось сохранить настройку. Проверьте состояние ядра.", "Could not save the setting. Check the core state.");
        if (pop) render();
        console.warn("Shield setting was not saved:", cfg.field);
      } else {
        policyError = "";
        if (pop) render();
      }
    });
  }

  function sections() {
    var x = api(); if (!x) return null;
    var I = x.I, CAE = I.CascadeCommandsAutoExecution, ASP = I.AgentSettingPolicy, JS = I.BrowserJsExecutionPolicy;
    SECTIONS_CFG.file.E = ASP; SECTIONS_CFG.net.E = ASP;
    SECTIONS_CFG.term.E = CAE; SECTIONS_CFG.js.E = JS;
    var sandbox = get("ENABLE_TERMINAL_SANDBOX");
    var term = normEnum(get("CASCADE_AUTO_EXECUTION_POLICY"), CAE);
    var file = normEnum(get("NON_WORKSPACE_FILE_ACCESS_POLICY"), ASP);
    if (file === undefined || file === ASP.UNSPECIFIED) file = ASP.ASK;
    var js = normEnum(get("BROWSER_JS_EXECUTION_POLICY"), JS);
    var net = normEnum(get("INTERNET_ACCESS_POLICY"), ASP);
    if (net === undefined || net === ASP.UNSPECIFIED) net = ASP.ASK;
    if (js === undefined || js === JS.UNSPECIFIED) js = JS.ALWAYS_ASK;
    if (ovGet("sbx") !== undefined) sandbox = ovGet("sbx");
    if (ovGet("term") !== undefined) term = ovGet("term");
    if (ovGet("file") !== undefined) file = ovGet("file");
    if (ovGet("net") !== undefined) net = ovGet("net");
    if (ovGet("js") !== undefined) js = ovGet("js");
    // Ignore unset / obsolete cached enums rather than showing a dash.
    if (file === undefined || file === ASP.UNSPECIFIED || ASP[file] === undefined) file = ASP.ASK;
    if (net === undefined || net === ASP.UNSPECIFIED || ASP[net] === undefined) net = ASP.ASK;
    if (term === undefined || term === CAE.UNSPECIFIED || CAE[term] === undefined) term = CAE.OFF;
    if (js === undefined || js === JS.UNSPECIFIED || JS[js] === undefined) js = JS.ALWAYS_ASK;
    var presets = x.hEa[x.qq()].presets;
    var cur = x.iEa(sandbox === undefined ? false : sandbox, term, file, presets);
    var labels = x.Mt[osGroup(x)];
    var presetOpts = presets.map(function (p) {
      return { v: p, label: tr(labels[p].displayName), desc: tr(labels[p].shortDescription) };
    });
    presetOpts.push({ v: "custom", label: T("Пользовательский", "Custom"), desc: T("Настройте отдельные параметры вручную.", "Manually customize individual settings."), passive: true });
    return [
      { id: "preset", title: T("Профиль безопасности", "Security preset"), value: cur, opts: presetOpts,
        pick: async function (v) {
          var p = x.gEa[v]; if (!p) return;
          await set("ENABLE_TERMINAL_SANDBOX", p.sandboxMode);
          await set("CASCADE_AUTO_EXECUTION_POLICY", p.terminal);
          await set("NON_WORKSPACE_FILE_ACCESS_POLICY", p.fileAccess);
        } },
      { id: "file", title: T("Доступ к файлам вне папок", "Non-workspace file access"), value: file, opts: [
          { v: ASP.ASK, label: T("Всегда спрашивать", "Always ask") },
          { v: ASP.ALLOW, label: T("Разрешить", "Allow") },
          { v: ASP.DENY, label: T("Запретить", "Deny") }],
        pick: function (v) { return set("NON_WORKSPACE_FILE_ACCESS_POLICY", v); } },
      { id: "net", title: T("Доступ в интернет", "Internet access"), value: net, opts: [
          { v: ASP.ASK, label: T("Всегда спрашивать", "Always ask") },
          { v: ASP.ALLOW, label: T("Разрешить", "Allow") },
          { v: ASP.DENY, label: T("Запретить", "Deny") }],
        pick: function (v) { return set("INTERNET_ACCESS_POLICY", v); } },
      { id: "term", title: T("Автовыполнение команд терминала", "Terminal auto execution"), value: term, opts: [
          { v: CAE.OFF, label: T("Требовать подтверждение", "Request review") },
          { v: CAE.PROCEED_IN_SANDBOX, label: T("Выполнять в песочнице", "Proceed in sandbox") },
          { v: CAE.EAGER, label: T("Не спрашивать", "Always proceed") }],
        pick: async function (v) {
          await set("CASCADE_AUTO_EXECUTION_POLICY", v);
          // Android has no bwrap: a sandboxed command fails and falls back to
          // "run outside sandbox", which always asks. "Always proceed" therefore
          // also turns the sandbox off; "Proceed in sandbox" turns it on.
          if (v === CAE.EAGER) {
            await set("ENABLE_TERMINAL_SANDBOX", false);
            mirrorPick("sbx", false);
          }
          if (v === CAE.PROCEED_IN_SANDBOX) {
            await set("ENABLE_TERMINAL_SANDBOX", true);
            mirrorPick("sbx", true);
          }
        } },
      { id: "sbx", title: T("Песочница", "Sandbox"), value: sandbox === true, opts: [
          { v: false, label: T("Выключена", "Off"), desc: T("Команды выполняются напрямую. Нужно для работы без подтверждений на Android.", "Commands run directly. Required for no-approval mode on Android.") },
          { v: true, label: T("Включена", "On"), desc: T("На Android не работает (нет bwrap): каждая команда будет запрашивать запуск вне песочницы.", "Does not work on Android (no bwrap): every command will ask to run outside the sandbox.") }],
        pick: function (v) { return set("ENABLE_TERMINAL_SANDBOX", v); } },
      { id: "js", title: T("JavaScript в браузере", "Browser JavaScript"), value: js, opts: [
          { v: JS.DISABLED, label: T("Отключено", "Disabled") },
          { v: JS.ALWAYS_ASK, label: T("Запрашивать подтверждение", "Ask first") },
          { v: JS.TURBO, label: T("Не спрашивать", "Always run") }],
        pick: function (v) { return set("BROWSER_JS_EXECUTION_POLICY", v); } }
    ];
  }

  var pop = null, openId = null, unsub = null, policyLoading = false;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function render() {
    if (!pop) return;
    var secs = sections();
    if (!secs) {
      pop.innerHTML = '<div class="agy-sh-empty">' + esc(T("Настройки ещё загружаются…", "Settings are still loading…")) + "</div>";
      return;
    }
    var h = "";
    secs.forEach(function (s) {
      var cur = s.opts.filter(function (o) { return o.v === s.value; })[0];
      var open = openId === s.id;
      h += '<div class="agy-sh-sec' + (open ? " open" : "") + '">' +
        '<button type="button" class="agy-sh-head" data-sec="' + s.id + '"><span class="agy-sh-title">' + esc(s.title) + '</span>' +
        '<span class="agy-sh-cur">' + esc(cur ? cur.label : "—") + '</span>' +
        '<svg class="agy-sh-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></button>';
      if (open) {
        h += '<div class="agy-sh-opts" role="listbox">';
        s.opts.forEach(function (o, i) {
          var sel = o.v === s.value;
          h += '<button type="button" role="option" aria-selected="' + sel + '" class="agy-sh-opt' + (sel ? " sel" : "") + (o.passive ? " passive" : "") +
            '" data-sec="' + s.id + '" data-i="' + i + '"><span class="agy-sh-ol"><span>' + esc(o.label) + "</span>" +
            (o.desc ? '<span class="agy-sh-od">' + esc(o.desc) + "</span>" : "") + "</span>" +
            (sel ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12l5 5 9-10"/></svg>' : "") + "</button>";
        });
        h += "</div>";
      }
      h += "</div>";
    });
    if (policyError) h += '<p class="agy-sh-error" role="status">' + esc(policyError) + '</p>';
    pop.innerHTML = h;
    place();
  }

  const panels = window.__agyComposerPopovers;
  let shieldAnchor = null;
  let stopWatchingShield = null;

  function place() {
    if (pop && !panels.place(pop,shieldAnchor)) close();
  }

  function toggleShield(btn) {
    if (pop) { close(); return; }
    if (ctxPop) closeCtx();
    panels.request(btn,".agy-shield-btn",open);
  }

  function open(btn,box) {
    shieldAnchor = box;
    pop = document.createElement("div");
    pop.id = "agy-shield";
    pop.setAttribute("data-agy-no-translate", "");
    pop.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    pop.addEventListener("click", async function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var id = b.getAttribute("data-sec");
      if (b.classList.contains("agy-sh-head")) { openId = openId === id ? null : id; render(); return; }
      var secs = sections(); if (!secs) return;
      var s = secs.filter(function (q) { return q.id === id; })[0];
      var o = s && s.opts[+b.getAttribute("data-i")];
      if (!o || o.passive || policyLoading) return;
      openId = null; // Close before writing: the settings store may re-render synchronously.
      policyLoading = true;
      try { await s.pick(o.v); }
      catch (err) { console.warn("Shield setting failed:", err); policyError = T("Не удалось сохранить настройку ядра.", "Could not save the core setting."); render(); return; }
      finally { policyLoading = false; }
      if (s.id === "preset") {
        // preset pick writes three fields at once — mirror all of them
        var xx = api(), pp = xx && xx.gEa && xx.gEa[o.v];
        if (pp) {
          mirrorPick("sbx", pp.sandboxMode === true);
          mirrorPick("term", pp.terminal);
          mirrorPick("file", pp.fileAccess);
          if (pp.internetAccess !== undefined) mirrorPick("net", pp.internetAccess);
          if (pp.browserJs !== undefined)      mirrorPick("js",  pp.browserJs);
        }
      } else {
        mirrorPick(s.id, o.v);
      }
      setTimeout(render, 30);
    });
    if (!panels.place(pop,box)) { close(); return; }
    document.body.appendChild(pop);
    stopWatchingShield = panels.watch(box,place);
    btn.setAttribute("aria-expanded", "true");
    var x = api();
    if (x && x.store.onDidChange) { var d = x.store.onDidChange(function () { render(); }); unsub = function () { try { d.dispose(); } catch (e) {} }; }
    render();
    syncFromBridge();
  }

  var ctxPop = null;
  var ctxAnchor = null;
  var stopWatchingContext = null;

  function close() {
    stopWatchingShield?.();
    stopWatchingShield = null;
    if (unsub) { unsub(); unsub = null; }
    if (pop) { pop.remove(); pop = null; }
    openId = null;
    shieldAnchor?.querySelector(".agy-shield-btn")?.setAttribute("aria-expanded","false");
    shieldAnchor = null;
  }
  window.__agyShieldClose = function () { if (!pop) return false; close(); return true; };

  function closeCtx() {
    stopWatchingContext?.();
    stopWatchingContext = null;
    if (ctxPop) { ctxPop.remove(); ctxPop = null; }
    if (ctxAnchor) {
      var btn = ctxAnchor.querySelector(".agy-ctx-circle-btn");
      if (btn) btn.setAttribute("aria-expanded", "false");
      ctxAnchor = null;
    }
  }
  window.__agyContextClose = function () {
    if (!ctxPop) return false;
    closeCtx();
    return true;
  };

  function getActiveModel() {
    var trigger = document.querySelector(BOX + " [data-testid='model-selector-trigger'] > span:first-child");
    if (trigger && trigger.textContent && trigger.textContent.trim()) {
      return trigger.textContent.trim();
    }
    try {
      var last = localStorage.getItem("agyLastCustomModel");
      if (last) return last;
    } catch (e) {}
    return "gemini-2.5-flash";
  }

  function getModelProvider(id) {
    try {
      var raw = localStorage.getItem("agyProviders");
      if (raw) {
        var st = JSON.parse(raw);
        for (var i = 0; i < (st.connections || []).length; i++) {
          var c = st.connections[i];
          if ((c.selected || []).indexOf(id) >= 0 || (c.models || []).indexOf(id) >= 0) {
            var meta = (c.modelMeta && c.modelMeta[id]) ? c.modelMeta[id] : {};
            return {
              name: c.name || (c.type === "openai" ? "OpenAI-совместимый" : c.type === "anthropic" ? "Claude (Anthropic)" : c.type === "mimo" ? "Xiaomi MiMo" : "Gemini"),
              baseUrl: c.baseUrl || "",
              meta: meta,
              ctx: Number(meta.reportedCtx) || Number(meta.ctx) || 0,
              maxOutput: Number(meta.reportedMaxOutput) || Number(meta.maxOutput) || 0
            };
          }
        }
      }
    } catch (e) {}
    return null;
  }

  var tokenCacheByChat = {};
  var TOKEN_CACHE_PREFIX = "agy_token_usage_v2_";
  function positiveToken(n) { n = Number(n); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function readTokenCache(chatId) {
    if (tokenCacheByChat[chatId]) return tokenCacheByChat[chatId];
    var entry = {used:0, inputTokens:0, outputTokens:0, lifetimeTokens:0, stepCount:0, isExact:false};
    try {
      var saved = JSON.parse(localStorage.getItem(TOKEN_CACHE_PREFIX + chatId) || "null");
      if (saved && saved.version === 3) {
        entry.used = positiveToken(saved.used);
        entry.inputTokens = positiveToken(saved.inputTokens);
        entry.outputTokens = positiveToken(saved.outputTokens);
        entry.lifetimeTokens = positiveToken(saved.lifetimeTokens);
        entry.stepCount = positiveToken(saved.stepCount);
        entry.isExact = !!saved.isExact;
      }
    } catch (e) {}
    return tokenCacheByChat[chatId] = entry;
  }
  function saveTokenCache(chatId, entry) {
    try {
      localStorage.setItem(TOKEN_CACHE_PREFIX + chatId, JSON.stringify({
        version:3, used:entry.used, inputTokens:entry.inputTokens,
        outputTokens:entry.outputTokens,
        stepCount:entry.stepCount, isExact:entry.isExact, savedAt: Date.now()
      }));
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(TOKEN_CACHE_PREFIX) === 0) keys.push(k);
      }
      if (keys.length > 48) {
        keys.sort(function (a, b) {
          var aa = 0, bb = 0;
          try { aa = JSON.parse(localStorage.getItem(a) || "null").savedAt || 0; } catch (e) {}
          try { bb = JSON.parse(localStorage.getItem(b) || "null").savedAt || 0; } catch (e) {}
          return aa - bb;
        });
        while (keys.length > 48) {
          var drop = keys.shift();
          localStorage.removeItem(drop);
          delete tokenCacheByChat[drop.slice(TOKEN_CACHE_PREFIX.length)];
        }
      }
    } catch (e) {}
  }
  function aggregateUsage(steps) {
    if (!Array.isArray(steps)) return null;
    var latest = null;
    for (var i = 0; i < steps.length; i++) {
      var step = steps[i], mu = step && (step.metadata?.modelUsage || step.modelUsage);
      if (!mu) continue;
      var inp = positiveToken(mu.inputTokens), out = positiveToken(mu.outputTokens);
      if (inp || out) latest = inp && out ? {input: inp, lastOutput: out, current: inp + out} : null;
    }
    return latest;
  }

  function declRu(n, one, two, five) {
    n = Math.abs(Number(n) || 0) % 100;
    var n1 = n % 10;
    if (n > 10 && n < 20) return five;
    if (n1 > 1 && n1 < 5) return two;
    if (n1 === 1) return one;
    return five;
  }

  function getActiveChatId() {
    try {
      var store = window.__agyReduxStore || (window.__agySettings && window.__agySettings.store);
      if (store && typeof store.getState === "function") {
        var st = store.getState();
        if (st && st.conversation && st.conversation.convoState) {
          var cs = st.conversation.convoState;
          if (cs.type === "active" && cs.cascadeId) return cs.cascadeId;
          if (cs.type === "subagent") return cs.childConversationId || cs.parentConversationId || "";
          if (cs.type === "idle") return "idle";
        }
      }
    } catch (e) {}
    try {
      var domCv = document.querySelector("[data-testid='conversation-view'][data-cascade-id]");
      if (domCv) {
        var cid = domCv.getAttribute("data-cascade-id");
        if (cid && cid !== "conversation") return cid;
      }
    } catch (e) {}
    var hashMatch = (window.location.hash || "").match(/\/c\/([a-zA-Z0-9_-]+)/);
    if (hashMatch) return hashMatch[1];
    var pathMatch = (window.location.pathname || "").match(/\/c\/([a-zA-Z0-9_-]+)/);
    if (pathMatch) return pathMatch[1];
    return "idle";
  }

  function getCompactorStats(chatId) {
    var enabled = true, threshold = 16, keepRecent = 8;
    try {
      var raw = localStorage.getItem("agyProviders");
      if (raw) {
        var g = JSON.parse(raw);
        if (g.compactHistory === false) enabled = false;
        if (Number(g.compactThreshold) > 0) threshold = Number(g.compactThreshold);
        if (Number(g.compactKeepRecent) > 0) keepRecent = Number(g.compactKeepRecent);
      }
    } catch (e) {}

    var compState = null;
    try {
      if (window.AgyCompactor && typeof window.AgyCompactor.getCompactionState === "function") {
        compState = chatId && chatId !== "idle" ? window.AgyCompactor.getCompactionState(chatId) : null;
      }
    } catch (e) {}

    if (compState && typeof compState.summary === "string" && compState.summary.indexOf("Контекст оптимизирован пользователем вручную.") === 0) compState = null;
    var usage = getContextUsage(resolveActiveModelInfo().maxCtx);
    return {
      enabled: enabled,
      threshold: threshold,
      keepRecent: keepRecent,
      count: usage.messages,
      compacted: false,
      keptId: compState ? compState.firstKeptEntryId : null,
      savedTokens: compState ? compState.estimatedTokensSaved : 0,
      compactedAt: compState ? Number(compState.compactedAt) || 0 : 0,
      summary: compState ? compState.summary : ""
    };
  }

  /* Calculate context tokens spent in the active chat with per-chat monotonicity */
  function getContextUsage(maxCtx) {
    var max = Number(maxCtx) > 0 ? Number(maxCtx) : 0;
    var chatId = getActiveChatId();

    // 0. Check DOM for message turns and character content
    var stepCount = 0;
    var charCount = 0;
    var renderedCount = 0;
    try {
      var vList = document.querySelector("[data-testid='virtuoso-item-list'], [data-testid='virtuoso-scroller']");
      if (vList) {
        var items = vList.querySelectorAll("[data-item-index], [data-index]");
        renderedCount = items.length;
        for (var vi = 0; vi < items.length; vi++) {
          var idx = parseInt(items[vi].getAttribute("data-item-index") || items[vi].getAttribute("data-index"), 10);
          if (!isNaN(idx)) stepCount = Math.max(stepCount, idx + 1);
          var txt = items[vi].textContent || "";
          charCount += txt.length;
        }
      }
      if (stepCount === 0) {
        var turns = document.querySelectorAll("[data-testid='chat-message'], [class*='message-turn'], [data-turn-content]");
        stepCount = turns.length;
        renderedCount = turns.length;
        for (var ti = 0; ti < turns.length; ti++) {
          var ttxt = turns[ti].textContent || "";
          charCount += ttxt.length;
        }
      }
    } catch (e) {}

    /* Virtuoso only renders the visible rows, so charCount undercounts a long
       chat. Extrapolate the per-turn average across the real turn count so the
       estimate tracks the whole conversation, not just what is on screen. */
    var estChars = charCount;
    if (renderedCount > 0 && stepCount > renderedCount) {
      estChars = Math.round((charCount / renderedCount) * stepCount);
    }

    if (!chatId || chatId === "idle") {
      return {used:0,inputTokens:0,outputTokens:0,lifetimeTokens:0,max:max,
        percent:0,isExact:true,messages:0,chatId:"idle"};
    }

    var inputTokens = 0;
    var outputTokens = 0;
    var totalTokens = 0;
    var isExact = false;
    var domStepCount = stepCount;

    // Read the full trajectory where available. A virtualized DOM is only a fallback.
    var aggregated = null;
    try {
      var trajCtx = window.__agyTrajContext;
      var prov = trajCtx?.peek?.(chatId) || trajCtx?.peek?.("conversation");
      if (!prov && trajCtx?.getAgentStates) {
        var states = trajCtx.getAgentStates();
        prov = states?.get?.(chatId)?.provider || states?.get?.("conversation")?.provider;
      }
      var agState = prov?.getState?.();
      var slice = agState?.trajectorySlice || agState?.agentState?.trajectorySlice;
      aggregated = aggregateUsage(slice?.stepsInSlice);
    } catch (e) {}
    try {
      var store = window.__agyReduxStore || window.__agySettings?.store;
      var state = store?.getState?.();
      if (!aggregated && state?.conversation) {
        var convo = state.conversation, cascades = convo.cascades || convo.activeCascades;
        var cData = cascades && (cascades[chatId] || (convo.convoState?.cascadeId === chatId ? cascades : null));
        aggregated = aggregateUsage(cData?.steps);
      }
      if (!aggregated && chatId !== "active_session") {
        var tu = state?.trajectorySummaries?.summaries?.[chatId]?.tokenUsage;
        if (tu && (positiveToken(tu.inputTokens) || positiveToken(tu.outputTokens))) {
          var inp = positiveToken(tu.inputTokens), out = positiveToken(tu.outputTokens);
          aggregated = {input:inp,lastOutput:out,outputSum:out,current:inp+out,lifetime:inp+out};
        }
      }
    } catch (e) {}
    if (aggregated) {
      inputTokens = aggregated.input;
      outputTokens = aggregated.lastOutput;
      totalTokens = aggregated.current;
      isExact = true;
    }

    var entry = readTokenCache(chatId);
    entry.stepCount = Math.max(entry.stepCount, domStepCount);
    if (aggregated && totalTokens > 0) {
      // Current window may decrease after core compaction. Lifetime only increases.
      entry.used = totalTokens;
      entry.inputTokens = inputTokens;
      entry.outputTokens = outputTokens;
      entry.lifetimeTokens = 0;
      entry.isExact = true;
    } else if (!entry.isExact && domStepCount > 0) {
      var rawEst = estChars > 0 ? Math.round(estChars / 3.2) : Math.round(Math.min(domStepCount, 60) * 480);
      entry.used = rawEst;
      entry.inputTokens = 0;
      entry.outputTokens = 0;
      entry.lifetimeTokens = 0;
    }
    saveTokenCache(chatId, entry);

    var used = entry.used;
    var pct = max > 0 ? Math.min(100, Math.round((used / max) * 1000) / 10) : 0;

    return {
      used: used,
      inputTokens: entry.inputTokens,
      outputTokens: entry.outputTokens,
      lifetimeTokens: entry.lifetimeTokens,
      max: max,
      percent: pct,
      isExact: entry.isExact,
      messages: stepCount,
      chatId: chatId
    };
  }
  window.__agyShield = true;
  window.__agyGetContextUsage = getContextUsage;
  window.__agyGetActiveChatId = getActiveChatId;
  window.__agyResetContextCache = function (chatId) {
    if (chatId) { delete tokenCacheByChat[chatId]; try { localStorage.removeItem(TOKEN_CACHE_PREFIX + chatId); } catch (e) {} }
    else tokenCacheByChat = {};
  };

  function resolveActiveModelInfo() {
    var modelName = getActiveModel();
    var prov = getModelProvider(modelName);
    var catalogFn = window.AgyModelCatalog;
    var info = catalogFn ? catalogFn(prov ? prov.baseUrl : "", modelName) : null;
    info = info ? Object.assign({}, info) : {};
    if (prov && prov.meta) {
      if (prov.meta.reportedCtx) info.ctx = Number(prov.meta.reportedCtx);
      if (prov.meta.reportedMaxOutput) info.maxOutput = Number(prov.meta.reportedMaxOutput);
      if (prov.meta.inputModes) info.inputModes = prov.meta.inputModes;
      if (prov.meta.reasoningReported !== undefined) info.reasoning = prov.meta.reasoningReported;
      if (prov.meta.thinking !== undefined) info.reasoning = prov.meta.thinking;
      if (prov.meta.effort) info.effort = prov.meta.effort;
      if (prov.meta.efforts) info.efforts = prov.meta.efforts;
      if (prov.meta.factsSource) info.source = prov.meta.factsSource;
      if (prov.meta.source) info.source = prov.meta.source;
    }
    if (!info.ctx && prov && prov.ctx) info.ctx = prov.ctx;
    if (!info.maxOutput && prov && prov.maxOutput) info.maxOutput = prov.maxOutput;
    var specs = window.__agyProviderSpecs ? window.__agyProviderSpecs() : [];
    var selectedSpec = specs.find(function (spec) {
      return spec.label === modelName || spec.modelName === modelName || spec.rawModelId === modelName;
    });
    if (selectedSpec) {
      var ctx = Number(selectedSpec.maxTokens), out = Number(selectedSpec.maxOutputTokens);
      if (ctx > 0) {
        info.ctx = ctx - out > 32000 && out > 0
          ? Math.min(Math.floor(ctx * .75), ctx - out - 4096) : ctx;
        info.source = "Leostryx configured budget";
      }
      if (out > 0) info.maxOutput = out;
    }
    if (!info.ctx || info.ctx <= 0) {
      info.ctx = 0;
      info.source = "Unknown";
    }
    return { modelName: modelName, prov: prov, info: info, maxCtx: info.ctx, selectedSpec: selectedSpec };
  }
  window.__agyResolveActiveModelInfo = resolveActiveModelInfo;

  function updateCircleBtn(ctxBtn) {
    if (!ctxBtn) return;
    var res = resolveActiveModelInfo();
    var usage = getContextUsage(res.maxCtx);
    var pct = usage.percent;
    var color = "var(--primary, currentColor)";
    var trackColor = "color-mix(in srgb, var(--primary, currentColor) 22%, transparent)";
    var circ = 50.26; // 2 * PI * 8
    var offset = Math.max(0, circ * (1 - Math.min(100, Math.max(pct > 0 ? 4 : 0, pct)) / 100));

    var svg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" style="display:block;transform:rotate(-90deg);pointer-events:none;">' +
      '<circle cx="12" cy="12" r="8" stroke="' + trackColor + '" stroke-width="2.4"/>' +
      (pct > 0 ? '<circle cx="12" cy="12" r="8" stroke="' + color + '" stroke-width="2.4" stroke-dasharray="' + circ + '" stroke-dashoffset="' + offset.toFixed(2) + '" stroke-linecap="round"/>' : '') +
      '</svg>';

    ctxBtn.innerHTML = svg;
    ctxBtn.setAttribute("title", T("Оценка контекста: ", "Estimated context: ") + Number(usage.used).toLocaleString() + (usage.max > 0 ? " / " + Number(usage.max).toLocaleString() + " (" + pct + "% " + T("потрачено", "spent") + ")" : " · " + T("лимит неизвестен", "limit unknown")));
  }

  function placeCtx() {
    /* fix6: no 340px cap — full composer width, same as subagents popover. */
    if (ctxPop && !panels.place(ctxPop,ctxAnchor)) closeCtx();
  }

  function renderCtx() {
    if (!ctxPop) return;
    var res = resolveActiveModelInfo();
    var modelName = res.modelName || T("Модель", "Model");
    var prov = res.prov || null;
    var info = res.info;
    var maxCtx = res.maxCtx;
    var usage = getContextUsage(maxCtx);
    var cmp = getCompactorStats(usage.chatId);

    function esc(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
    var modes = info && Array.isArray(info.inputModes) ? info.inputModes : ["text", "image"];
    function hasMode(m) { return modes.indexOf(m) >= 0; }

    var ctxFormatted = maxCtx > 0 ? Number(maxCtx).toLocaleString() + " " + T("токенов", "tokens") : T("Лимит неизвестен", "Limit unknown");
    var maxOutputStr = (info && Number(info.maxOutput) > 0) ? Number(info.maxOutput).toLocaleString() + " " + T("токенов", "tokens") : T("Неизвестно", "Unknown");
    var srcMap = {
      "xiaomi-docs": T("официальная документация Xiaomi", "official Xiaomi documentation"),
      "anthropic-spec": T("спецификация Anthropic Claude", "Anthropic Claude specification"),
      "google-spec": T("спецификация Google Gemini", "Google Gemini specification"),
      "moonshot-spec": T("спецификация Moonshot Kimi", "Moonshot Kimi specification"),
      "openai-spec": T("спецификация OpenAI", "OpenAI specification"),
      "deepseek-spec": T("спецификация DeepSeek", "DeepSeek specification"),
      "qwen-spec": T("спецификация Alibaba Qwen", "Alibaba Qwen specification"),
      "glm-spec": T("спецификация Zhipu GLM", "Zhipu GLM specification"),
      "meta-spec": T("спецификация Meta Llama", "Meta Llama specification"),
      "mistral-spec": T("спецификация Mistral AI", "Mistral AI specification"),
      "xai-spec": T("спецификация xAI Grok", "xAI Grok specification"),
      "minimax-spec": T("спецификация MiniMax", "MiniMax specification"),
      "provider-api": T("ответ API провайдера", "provider API response"),
      "user-configured": T("пользовательская конфигурация", "user-configured"),
      "provider-configured": T("конфигурация провайдера", "provider-configured"),
      "auto-detected": T("каталог характеристик моделей", "model capability catalog")
    };
    var isAccount = !!(res.selectedSpec && res.selectedSpec.connectionId === "leostryx-chatgpt-account");
    var src = (info && srcMap[info.source]) || (info && info.source) || T("каталог характеристик моделей", "model capability catalog");
    var compactionNote = cmp.keptId && cmp.compactedAt
      ? T("Граница сжатия: ", "Compaction boundary: ") + String(cmp.keptId).replace(/^turn_/, "#") +
        " · " + T("Последний срез: ", "Last slice: ") + new Date(cmp.compactedAt).toLocaleString()
      : "";
    var color = usage.percent > 80 ? "#ef4444" : usage.percent > 50 ? "#f59e0b" : "#22c55e";

    var h = '<div class="agy-ctx-head">' +
      '<div class="agy-ctx-title-wrap">' +
        '<span class="agy-ctx-dot" style="color:' + color + ';">●</span>' +
        '<span class="agy-ctx-title" title="' + esc(modelName) + '">' + esc(modelName) + '</span>' +
      '</div>' +
      '<button type="button" class="agy-ctx-close" data-act="close" title="' + esc(T("Закрыть", "Close")) + '">✕</button>' +
    '</div>' +
    '<div class="agy-ctx-tags">' +
      '<span class="agy-ctx-tag">' + esc(prov ? prov.name : T("Модель", "Model")) + '</span>' +
      '<span class="agy-ctx-tag green">' + esc(ctxFormatted) + '</span>' +
    '</div>' +
    '<div class="agy-ctx-usage-card">' +
      '<div class="agy-ctx-usage-head">' +
        '<span class="agy-ctx-usage-title">' + esc((usage.isExact ? T("Последний ответ провайдера", "Last provider response") : T("Примерный контекст", "Estimated context"))) + '</span>' +
        '<span class="agy-ctx-usage-val" style="color:' + color + ';">' + esc(Number(usage.used).toLocaleString() + (usage.max > 0 ? " / " + Number(usage.max).toLocaleString() + " (" + usage.percent + "%)" : " / —")) + '</span>' +
      '</div>' +
      '<div class="agy-ctx-prog-track">' +
        '<div class="agy-ctx-prog-fill" style="width:' + (usage.max > 0 ? Math.min(100, Math.max(1, usage.percent)) : 0) + '%; background-color:' + color + ';"></div>' +
      '</div>' +
      '<div class="agy-ctx-metrics-grid">' +
        '<div class="agy-ctx-metric-item">' +
          '<span class="agy-ctx-metric-lbl">' + esc(T("Промпт (вход):", "Prompt (in):")) + '</span>' +
          '<span class="agy-ctx-metric-val">' + esc(usage.isExact ? Number(usage.inputTokens).toLocaleString() : "—") + '</span>' +
        '</div>' +
        '<div class="agy-ctx-metric-item">' +
          '<span class="agy-ctx-metric-lbl">' + esc(T("Ответы (вывод):", "Output:")) + '</span>' +
          '<span class="agy-ctx-metric-val">' + esc(usage.isExact ? Number(usage.outputTokens).toLocaleString() : "—") + '</span>' +
        '</div>' +
        '<div class="agy-ctx-metric-item">' +
          '<span class="agy-ctx-metric-lbl">' + esc(T("Свободно:", "Free:")) + '</span>' +
          '<span class="agy-ctx-metric-val">' + esc(usage.max > 0 ? Number(Math.max(0, usage.max - usage.used)).toLocaleString() : "—") + '</span>' +
        '</div>' +
        '<div class="agy-ctx-metric-item">' +
          '<span class="agy-ctx-metric-lbl">' + esc(T("В диалоге:", "In chat:")) + '</span>' +
          '<span class="agy-ctx-metric-val">' + esc(usage.messages > 0 ? (usage.messages + " " + T(declRu(usage.messages, "реплика", "реплики", "реплик"), usage.messages === 1 ? "turn" : "turns")) : T("0 реплик", "0 turns")) + '</span>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="agy-ctx-compactor-box">' +
      '<div class="agy-ctx-c-title">' + esc(isAccount ? T("Сжатие истории ядром", "Core history compaction") : T("Сжатие шлюза", "Gateway compaction")) + '</div>' +
      '<div style="opacity:.85;margin-top:2px;">' +
        esc(isAccount ? T("Статус сжатия здесь не отслеживается. Расход токенов — оценка.", "Compaction status is not tracked here. Token usage is an estimate.") :
          (cmp.enabled ? T("Включено", "Enabled") : T("Выключено", "Disabled")) + ' · ' + T("Порог: ", "Threshold: ") + cmp.threshold + ' · ' + T("Окно свежих: ", "Recent window: ") + cmp.keepRecent) +
      '</div>' +
      (compactionNote ? '<div style="opacity:.85;margin-top:3px;">' + esc(compactionNote) + '</div>' : '') +
    '</div>' +
    '<div class="agy-ctx-rows">' +
      '<div class="agy-ctx-row"><span class="agy-ctx-lbl">' + esc(T("Контекстное окно:", "Context window:")) + '</span><span class="agy-ctx-val">' + esc(ctxFormatted) + '</span></div>' +
      '<div class="agy-ctx-row"><span class="agy-ctx-lbl">' + esc(T("Макс. вывод:", "Max output:")) + '</span><span class="agy-ctx-val">' + esc(maxOutputStr) + '</span></div>' +
      '<div class="agy-ctx-row"><span class="agy-ctx-lbl">' + esc(T("Характеристики:", "Capabilities:")) + '</span></div>' +
      '<div class="agy-ctx-chips">' +
        '<span class="agy-ctx-chip' + (hasMode("image") ? ' on' : '') + '">' + (hasMode("image") ? '✓ ' : '✕ ') + esc(T("Картинки", "Images")) + '</span>' +
        '<span class="agy-ctx-chip' + (hasMode("audio") ? ' on' : '') + '">' + (hasMode("audio") ? '✓ ' : '✕ ') + esc(T("Аудио", "Audio")) + '</span>' +
        '<span class="agy-ctx-chip' + (hasMode("video") ? ' on' : '') + '">' + (hasMode("video") ? '✓ ' : '✕ ') + esc(T("Видео", "Video")) + '</span>' +
        (info && info.reasoning ? '<span class="agy-ctx-chip purple">✓ Reasoning</span>' : '') +
        '<span class="agy-ctx-chip blue">✓ ' + esc(T("Инструменты", "Tools")) + '</span>' +
        (info && info.effort ? '<span class="agy-ctx-chip">' + esc(T("Мышление: ", "Effort: ") + info.effort) + '</span>' : '') +
      '</div>' +
      '<div class="agy-ctx-row" style="margin-top:4px;"><span class="agy-ctx-lbl">' + esc(T("Источник:", "Source:")) + '</span><span class="agy-ctx-val" style="font-size:10.5px;opacity:.8;">' + esc(src) + '</span></div>' +
    '</div>' +
    '<button type="button" class="agy-ctx-btn" data-act="providers">' + esc(T("Настройки", "Settings")) + '</button>';

    ctxPop.innerHTML = h;
  }

  function toggleContext(btn) {
    if (ctxPop) { closeCtx(); return; }
    if (pop) close();
    panels.request(btn,".agy-ctx-circle-btn",openContext);
  }

  function openContext(btn,box) {
    ctxAnchor = box;
    ctxPop = document.createElement("div");
    ctxPop.id = "agy-ctx-popup";
    ctxPop.setAttribute("data-agy-no-translate", "");
    ctxPop.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
    });
    ctxPop.addEventListener("click", function (e) {
      var t = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
      var actEl = t && t.closest ? t.closest("[data-act]") : null;
      if (!actEl) return;
      var act = actEl.getAttribute("data-act");
      if (act === "close") { closeCtx(); }
      else if (act === "providers") {
        closeCtx();
        if (typeof window.__agyOpenSettings === "function") {
          window.__agyOpenSettings("Providers");
        } else {
          var sBtn = document.querySelector("[data-testid='settings-button'], [aria-label*='Settings'], [aria-label*='Настройки']");
          if (sBtn) sBtn.click();
          setTimeout(function () {
            var pItem = document.querySelector("[data-testid='settings-nav-item-Providers']");
            if (pItem) pItem.click();
          }, 350);
        }
      }
    });
    renderCtx();
    if (!panels.place(ctxPop,box)) { closeCtx(); return; }
    document.body.appendChild(ctxPop);
    stopWatchingContext = panels.watch(box,placeCtx);
    btn.setAttribute("aria-expanded", "true");
  }

  document.addEventListener("pointerdown", function (e) {
    var el = (e.target && e.target.nodeType === 3) ? e.target.parentElement : e.target;
    if (!el || !el.closest) return;
    if (pop && !el.closest("#agy-shield") && !el.closest(".agy-shield-btn")) {
      close();
    }
    if (ctxPop && !el.closest("#agy-ctx-popup") && !el.closest(".agy-ctx-circle-btn")) {
      closeCtx();
    }
  }, true);
  /* Кнопка живёт в React-футере окна ввода, поэтому вставляем её только когда
   * редактор НЕ в фокусе: вставка узла в перерисовываемую строку заставляет
   * React пересобрать композер, фокус теряется и клавиатура закрывается
   * (симметрично attachSubagentButton в agy_ru.js). */
  function editorFocused(box) {
    var ae = document.activeElement;
    if (!ae || ae === document.body || !ae.closest) return false;
    if (box ? !box.contains(ae) : !ae.closest(BOX)) return false;
    return !!(ae.isContentEditable || ae.tagName === "TEXTAREA" ||
      ae.getAttribute("contenteditable") === "true");
  }

  /* Buttons: toolbar group next to mic: [context circle] [shield] */
  function ensureButton() {
    var plus = document.querySelector(BOX + " button[aria-label='Add context'], " + BOX + " button[aria-label='Добавить контекст']");
    var footer = plus && plus.closest("[class*='input-footer']");
    if (!footer) { if (pop && !document.querySelector(BOX)) close(); if (ctxPop && !document.querySelector(BOX)) closeCtx(); return; }
    var group = footer.lastElementChild;
    if (!group || group.contains(plus)) return;
    if (editorFocused()) return;

    var shieldBtn = group.querySelector(".agy-shield-btn");
    var ctxBtn = group.querySelector(".agy-ctx-circle-btn");

    if (!shieldBtn) {
      shieldBtn = document.createElement("button");
      shieldBtn.type = "button";
      shieldBtn.className = "agy-shield-btn";
      shieldBtn.setAttribute("aria-label", T("Безопасность", "Security"));
      shieldBtn.setAttribute("title", T("Безопасность и политики", "Security & policies"));
      shieldBtn.setAttribute("aria-expanded", "false");
      shieldBtn.innerHTML = SVG;
      shieldBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      shieldBtn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); toggleShield(shieldBtn); });
      group.insertBefore(shieldBtn, group.firstChild);
    }

    if (!ctxBtn) {
      ctxBtn = document.createElement("button");
      ctxBtn.type = "button";
      ctxBtn.className = "agy-ctx-circle-btn";
      ctxBtn.setAttribute("aria-label", T("Контекст и данные модели", "Model context & capabilities"));
      ctxBtn.setAttribute("aria-expanded", "false");
      ctxBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      ctxBtn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); toggleContext(ctxBtn); });
      // Insert to the LEFT of the shield button
      group.insertBefore(ctxBtn, shieldBtn);
    } else if (shieldBtn && ctxBtn.nextSibling !== shieldBtn) {
      group.insertBefore(ctxBtn, shieldBtn);
    }
    updateCircleBtn(ctxBtn);
  }
  var raf = 0;
  function schedule() {
    if (!raf) {
      var rafFn = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
      raf = rafFn(function () {
        raf = 0;
        ensureButton();
        if (pop) place();
        if (ctxAnchor && !ctxAnchor.isConnected) closeCtx();
      });
    }
  }
  function start() {
    if (window.__agyDomBus) {
      window.__agyDomBus.onChildFrame(schedule);
    } else if (typeof MutationObserver !== "undefined" && document && document.body) {
      new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    }
    schedule();
  }
  if (document && document.body) start(); else if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", start, { once: true });

  // Редактор отпустил фокус — возвращаем кнопку сразу, не дожидаясь мутации.
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("focusout", function (e) {
      var t = e.target;
      if (t && t.closest && t.closest(BOX)) setTimeout(schedule, 0);
    }, true);
  }

  /* --- Public API for the "Расширенные настройки" card (agy_2412_popups.js):
     the card reads the same sections and writes through the same pick +
     mirrorPick pipeline as this shield popover. */
  window.__agyShieldState = function () {
    try {
      var secs = sections();
      if (!secs) return null;
      return secs.map(function (s) {
        return {
          id: s.id,
          title: s.title,
          value: s.value,
          opts: s.opts.map(function (o) { return { v: o.v, label: o.label, desc: o.desc }; })
        };
      });
    } catch (e) { return null; }
  };
  window.__agyShieldPick = function (id, v) {
    try {
      var secs = sections();
      if (!secs) return Promise.reject(new Error("settings not ready"));
      var s = secs.filter(function (q) { return q.id === id; })[0];
      if (!s) return Promise.reject(new Error("unknown section: " + id));
      return Promise.resolve(s.pick(v)).then(function () {
        if (s.id === "preset") {
          var xx = api(), pp = xx && xx.gEa && xx.gEa[v];
          if (pp) {
            mirrorPick("sbx", pp.sandboxMode === true);
            mirrorPick("term", pp.terminal);
            mirrorPick("file", pp.fileAccess);
            if (pp.internetAccess !== undefined) mirrorPick("net", pp.internetAccess);
            if (pp.browserJs !== undefined) mirrorPick("js", pp.browserJs);
          }
        } else {
          mirrorPick(s.id, v);
        }
        return true;
      });
    } catch (e) { return Promise.reject(e); }
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      getActiveChatId: getActiveChatId,
      getContextUsage: getContextUsage,
      resolveActiveModelInfo: resolveActiveModelInfo,
      getModelProvider: getModelProvider,
      resetContextCache: function (chatId) {
        if (chatId) delete tokenCacheByChat[chatId];
        else tokenCacheByChat = {};
      }
    };
  }
})();
