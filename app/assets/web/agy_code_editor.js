/* Leostryx — Full-screen offline CodeMirror 6 IDE Editor.
 * Lazy-loaded by agy_paths.js on demand. Uses AgyTools bridge ops:
 * filelist, fileread, filesave. */
(function () {
  "use strict";
  if (window.__agyIdeEditor) return;

  function ru() {
    try { return window.__agyI18n ? window.__agyI18n.getLanguage() === "ru" : true; } catch (_) { return true; }
  }
  function T(r, e) { return ru() ? r : e; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function bridge(name) {
    try { return window.AgyTools && typeof window.AgyTools[name] === "function" ? window.AgyTools : null; } catch (_) { return null; }
  }
  function utf8ToB64(str) {
    var bytes = new TextEncoder().encode(String(str || ""));
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToUtf8(b64) {
    var bin = atob(String(b64 || "").replace(/\s+/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
  function pollJob(id, cb, tries) {
    var b = bridge("read");
    if (!b) { cb({ rc: "1", log: "" }); return; }
    var r = {};
    try { r = JSON.parse(b.read(id) || "{}"); } catch (_) {}
    if (r.rc !== undefined && r.rc !== "") { cb(r); return; }
    if ((tries || 0) > 250) { cb({ rc: "1", log: "@@error Timeout\n" }); return; }
    setTimeout(function () { pollJob(id, cb, (tries || 0) + 1); }, 80);
  }
  function fmtSize(sz) {
    var n = Number(sz) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function isDark() {
    try {
      if (document.documentElement.classList.contains("light")) return false;
      if (document.body && (document.body.classList.contains("light") || document.body.classList.contains("theme-light"))) return false;
      var t = document.documentElement.getAttribute("data-theme") || "";
      if (/light/i.test(t)) return false;
    } catch (_) {}
    return true;
  }

  var cmLoading = null;
  function loadCodeMirror(cb) {
    if (window.__agyCodeMirror && typeof window.__agyCodeMirror.create === "function") {
      cb(window.__agyCodeMirror);
      return;
    }
    if (cmLoading) { cmLoading.push(cb); return; }
    cmLoading = [cb];
    var done = function (api) {
      var list = cmLoading || [];
      cmLoading = null;
      list.forEach(function (fn) { try { fn(api); } catch (_) {} });
    };
    try {
      var sc = document.createElement("script");
      var isHttp = typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:");
      sc.src = (isHttp ? "/agy_codemirror.js" : "./agy_codemirror.js") + "?v=leostryx-3.2.3";
      sc.async = true;
      sc.onload = function () {
        done(window.__agyCodeMirror && typeof window.__agyCodeMirror.create === "function" ? window.__agyCodeMirror : null);
      };
      sc.onerror = function () { done(null); };
      (document.head || document.documentElement || document.body).appendChild(sc);
    } catch (_) { done(null); }
  }

  function rememberRecent(p) {
    if (!p) return;
    try {
      var list = JSON.parse(localStorage.getItem("agyRecentFiles") || "[]");
      if (!Array.isArray(list)) list = [];
      list = [p].concat(list.filter(function (x) { return x && x !== p; })).slice(0, 8);
      localStorage.setItem("agyRecentFiles", JSON.stringify(list));
      var sl = p.lastIndexOf("/");
      if (sl > 0) localStorage.setItem("agyEditorLastDir", p.slice(0, sl));
    } catch (_) {}
  }
  function getRecent() {
    try {
      var list = JSON.parse(localStorage.getItem("agyRecentFiles") || "[]");
      return Array.isArray(list) ? list : [];
    } catch (_) { return []; }
  }

  var STYLE_ID = "agy-ide-editor-style";
  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent =
      ".agy-ide{position:fixed;inset:0;z-index:2147483600;display:flex;flex-direction:column;font-family:var(--font-family,system-ui,-apple-system,sans-serif);overscroll-behavior:none}" +
      ".agy-ide.dark{background:var(--background,#181a20);color:var(--foreground,#e5e7eb);--ide-bar:var(--card,#1e2028);--ide-tab:var(--background,#14161b);--ide-border:var(--border,rgba(255,255,255,.1));--ide-muted:var(--muted,#262934);--ide-sub:var(--muted-foreground,#9ca3af);--ide-accent:var(--primary,#0b84ff)}" +
      ".agy-ide.light{background:var(--background,#ffffff);color:var(--foreground,#111827);--ide-bar:var(--card,#f3f4f6);--ide-tab:var(--muted,#e5e7eb);--ide-border:var(--border,rgba(0,0,0,.12));--ide-muted:var(--muted,#e5e7eb);--ide-sub:var(--muted-foreground,#6b7280);--ide-accent:var(--primary,#0b84ff)}" +
      ".agy-ide-hdr{flex:none;height:calc(50px + env(safe-area-inset-top,0px));padding:env(safe-area-inset-top,0px) 8px 0;display:flex;align-items:center;gap:6px;background:var(--ide-bar);border-bottom:1px solid var(--ide-border);box-sizing:border-box}" +
      ".agy-ide-ibtn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9px;border:none;background:transparent;color:inherit;cursor:pointer;flex:none;padding:0}" +
      ".agy-ide-ibtn:active{background:var(--ide-muted)}" +
      ".agy-ide-ibtn[data-active='1']{background:rgba(11,132,255,.2);color:#60a5fa}" +
      ".agy-ide-ibtn:disabled{opacity:.38;cursor:default}" +
      ".agy-ide-titlebox{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;padding:0 4px}" +
      ".agy-ide-fname{font-size:14px;font-weight:600;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:5px}" +
      ".agy-ide-dot{width:7px;height:7px;border-radius:999px;background:#f59e0b;flex:none;display:none}" +
      ".agy-ide-dot.on{display:inline-block}" +
      ".agy-ide-fpath{font-size:11px;color:var(--ide-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25}" +
      ".agy-ide-save{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:none;background:var(--ide-accent);color:#fff;font-size:13px;font-weight:600;cursor:pointer;flex:none}" +
      ".agy-ide-save:disabled{opacity:.42;cursor:default}" +
      ".agy-ide-tabs{flex:none;display:flex;align-items:center;gap:2px;padding:4px 6px 0;background:var(--ide-tab);border-bottom:1px solid var(--ide-border);overflow-x:auto;scrollbar-width:none}" +
      ".agy-ide-tabs::-webkit-scrollbar{display:none}" +
      ".agy-ide-tab{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:8px 8px 0 0;border:1px solid transparent;border-bottom:none;background:transparent;color:var(--ide-sub);font-size:12px;cursor:pointer;white-space:nowrap;flex:none}" +
      ".agy-ide-tab.active{background:inherit;color:inherit;border-color:var(--ide-border);background:var(--ide-bar);font-weight:600}" +
      ".agy-ide-tab-x{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;font-size:15px;opacity:.75;margin-right:-4px}" +
      ".agy-ide-tab-x:hover{background:var(--ide-muted);opacity:1}" +
      ".agy-ide-main{flex:1;min-height:0;position:relative;display:flex;overflow:hidden}" +
      ".agy-ide-host{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden}" +
      ".agy-ide-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;color:var(--ide-sub)}" +
      ".agy-ide-bar{flex:none;height:calc(44px + env(safe-area-inset-bottom,0px));padding:0 6px env(safe-area-inset-bottom,0px);display:flex;align-items:center;justify-content:space-between;gap:4px;background:var(--ide-bar);border-top:1px solid var(--ide-border);box-sizing:border-box}" +
      ".agy-ide-tools{display:flex;align-items:center;gap:2px;overflow-x:auto;scrollbar-width:none}" +
      ".agy-ide-tools::-webkit-scrollbar{display:none}" +
      ".agy-ide-tbtn{display:inline-flex;align-items:center;justify-content:center;height:32px;min-width:32px;padding:0 7px;border-radius:7px;border:none;background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer;flex:none}" +
      ".agy-ide-tbtn:active{background:var(--ide-muted)}" +
      ".agy-ide-tbtn[data-active='1']{background:rgba(11,132,255,.2);color:#60a5fa}" +
      ".agy-ide-tbtn:disabled{opacity:.35;cursor:default}" +
      ".agy-ide-stat{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--ide-sub);white-space:nowrap;padding-right:4px;flex:none}" +
      ".agy-ide-lang{padding:2px 7px;border-radius:6px;background:var(--ide-muted);color:inherit;font-weight:600;font-size:11px}" +
      ".agy-ide-drawer-bg{position:absolute;inset:0;z-index:20;background:rgba(0,0,0,.45);display:none}" +
      ".agy-ide-drawer-bg.open{display:block}" +
      ".agy-ide-drawer{position:absolute;top:0;bottom:0;left:0;z-index:21;width:min(310px,86vw);background:var(--ide-bar);border-right:1px solid var(--ide-border);display:flex;flex-direction:column;transform:translateX(-102%);transition:transform .18s ease;box-shadow:8px 0 28px rgba(0,0,0,.45)}" +
      ".agy-ide-drawer.open{transform:translateX(0)}" +
      ".agy-ide-dhdr{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--ide-border)}" +
      ".agy-ide-dpath{padding:6px 10px;font-size:11px;color:var(--ide-sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-bottom:1px solid var(--ide-border);background:var(--ide-tab)}" +
      ".agy-ide-dlist{flex:1;min-height:0;overflow:auto;padding:6px;display:grid;gap:3px;align-content:start}" +
      ".agy-ide-ditem{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 9px;border-radius:8px;border:none;background:transparent;color:inherit;font-size:12.5px;cursor:pointer}" +
      ".agy-ide-ditem:active,.agy-ide-ditem:hover{background:var(--ide-muted)}" +
      ".agy-ide-toast{position:fixed;bottom:calc(56px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:2147483647;padding:8px 14px;border-radius:10px;background:#111827;color:#fff;font-size:12.5px;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.14)}";
    (document.head || document.documentElement).appendChild(st);
  }

  var SVG = {
    back:   '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    folder: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    save:   '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
    undo:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    redo:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    wrap:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/><line x1="3" y1="18" x2="10" y2="18"/></svg>',
    up:     '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>',
    plus:   '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    close:  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  var root = null;
  var tabs = [];       // { path, content, dirty, line, col, markError, lang }
  var activeIdx = -1;
  var cmApi = null;
  var fallbackTa = null;
  var wrapOn = (function () { try { return localStorage.getItem("agyIdeWrap") === "1"; } catch (_) { return false; } })();
  var fontSize = (function () { try { return parseInt(localStorage.getItem("agyIdeFont"), 10) || 13; } catch (_) { return 13; } })();
  var drawerCurDir = "";
  var drawerParent = "";
  var drawerEntries = [];
  var drawerFilter = "";

  function toast(msg) {
    var el = document.createElement("div");
    el.className = "agy-ide-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.remove(); }, 2200);
  }

  function destroyCm() {
    if (cmApi && typeof cmApi.destroy === "function") { try { cmApi.destroy(); } catch (_) {} }
    cmApi = null;
    fallbackTa = null;
  }

  function currentTab() {
    return (activeIdx >= 0 && activeIdx < tabs.length) ? tabs[activeIdx] : null;
  }

  function syncCurrentContent() {
    var t = currentTab();
    if (!t) return;
    if (cmApi) t.content = cmApi.getValue();
    else if (fallbackTa) t.content = fallbackTa.value;
  }

  function updateHeaderAndStatus() {
    if (!root) return;
    var t = currentTab();
    var fnEl = root.querySelector("[data-ide-fname]");
    var dotEl = root.querySelector("[data-ide-dot]");
    var fpEl = root.querySelector("[data-ide-fpath]");
    var saveBtn = root.querySelector('[data-act="save"]');
    var langEl = root.querySelector("[data-ide-lang]");
    var posEl = root.querySelector("[data-ide-pos]");
    var wrapBtn = root.querySelector('[data-act="wrap"]');

    if (wrapBtn) wrapBtn.setAttribute("data-active", wrapOn ? "1" : "0");

    if (!t) {
      fnEl.textContent = T("Редактор кода", "Code Editor");
      dotEl.classList.remove("on");
      fpEl.textContent = T("Выберите файл в проводнике", "Choose a file in Explorer");
      saveBtn.disabled = true;
      langEl.textContent = "—";
      posEl.textContent = "";
      root.querySelectorAll("[data-need-file]").forEach(function (b) { b.disabled = true; });
      return;
    }

    var slash = t.path.lastIndexOf("/");
    fnEl.textContent = slash >= 0 ? t.path.slice(slash + 1) : t.path;
    fpEl.textContent = slash > 0 ? t.path.slice(0, slash) : "/";
    dotEl.classList.toggle("on", !!t.dirty);
    saveBtn.disabled = !t.dirty;
    langEl.textContent = t.lang || "Text";
    posEl.textContent = T("Стр ", "Ln ") + (t.line || 1) + T(", Кол ", ", Col ") + (t.col || 1);
    root.querySelectorAll("[data-need-file]").forEach(function (b) { b.disabled = false; });
  }

  function renderTabs() {
    if (!root) return;
    var bar = root.querySelector("[data-ide-tabs]");
    if (!tabs.length) { bar.style.display = "none"; bar.innerHTML = ""; return; }
    bar.style.display = "flex";
    bar.innerHTML = tabs.map(function (t, i) {
      var nm = t.path.split("/").pop() || t.path;
      return '<div class="agy-ide-tab' + (i === activeIdx ? " active" : "") + '" data-tab-idx="' + i + '">' +
        (t.dirty ? '<span style="color:#f59e0b;font-size:10px">●</span>' : '') +
        '<span>' + esc(nm) + '</span>' +
        '<span class="agy-ide-tab-x" data-tab-close="' + i + '">×</span>' +
      '</div>';
    }).join("");
  }

  function mountActiveTab() {
    if (!root) return;
    destroyCm();
    var host = root.querySelector("[data-ide-host]");
    var t = currentTab();
    renderTabs();
    updateHeaderAndStatus();
    if (!t) {
      host.innerHTML = '<div class="agy-ide-empty">' +
        '<div style="font-size:15px;font-weight:600;color:inherit">' + esc(T("Нет открытых файлов", "No open files")) + '</div>' +
        '<div style="font-size:12.5px">' + esc(T("Откройте файл из рабочей области или создайте новый.", "Open a file from your workspace or create a new one.")) + '</div>' +
        '<button type="button" class="agy-ide-save" data-act="drawer">' + SVG.folder + ' ' + esc(T("Открыть проводник", "Open Explorer")) + '</button>' +
      '</div>';
      return;
    }
    host.innerHTML = '<div style="padding:16px;font-size:13px;color:var(--ide-sub)">' + esc(T("Инициализация редактора…", "Initializing editor…")) + '</div>';
    loadCodeMirror(function (cm) {
      if (!root || currentTab() !== t) return;
      host.innerHTML = "";
      if (cm && typeof cm.create === "function") {
        try {
          cmApi = cm.create(host, {
            doc: t.content,
            filename: t.path,
            line: t.line || 1,
            col: t.col || 1,
            markError: !!t.markError,
            dark: isDark(),
            wrap: wrapOn,
            fontSize: fontSize,
            onChange: function () {
              if (!t.dirty) {
                t.dirty = true;
                renderTabs();
                updateHeaderAndStatus();
              }
            },
            onCursor: function (ln, cl) {
              t.line = ln;
              t.col = cl;
              var posEl = root && root.querySelector("[data-ide-pos]");
              if (posEl) posEl.textContent = T("Стр ", "Ln ") + ln + T(", Кол ", ", Col ") + cl;
            },
            onSave: saveActive
          });
          t.lang = cmApi.langLabel || "Text";
          updateHeaderAndStatus();
          return;
        } catch (_) {
          cmApi = null;
        }
      }
      var ta = document.createElement("textarea");
      ta.setAttribute("spellcheck", "false");
      ta.style.cssText = "width:100%;height:100%;box-sizing:border-box;resize:none;border:0;margin:0;padding:12px;background:transparent;color:inherit;font-family:'JetBrains Mono',ui-monospace,monospace;font-size:" + fontSize + "px;line-height:1.5;white-space:" + (wrapOn ? "pre-wrap" : "pre") + ";overflow:auto;outline:none";
      ta.value = t.content;
      ta.addEventListener("input", function () {
        if (!t.dirty) { t.dirty = true; renderTabs(); updateHeaderAndStatus(); }
      });
      host.appendChild(ta);
      fallbackTa = ta;
      updateHeaderAndStatus();
    });
  }

  function saveActive() {
    var t = currentTab();
    if (!t) return;
    syncCurrentContent();
    var st = bridge("start");
    if (!st) { toast(T("Нативный мост недоступен.", "Native bridge unavailable.")); return; }
    var saveBtn = root.querySelector('[data-act="save"]');
    if (saveBtn) saveBtn.disabled = true;
    var snap = t.content;
    var b64 = utf8ToB64(snap);
    function onDone(res) {
      if (String(res.rc) === "0") {
        t.dirty = (t.content !== snap);
        rememberRecent(t.path);
        renderTabs();
        updateHeaderAndStatus();
        toast(T("Сохранено: ", "Saved: ") + (t.path.split("/").pop() || t.path));
      } else {
        updateHeaderAndStatus();
        toast(T("Ошибка сохранения файла.", "Failed to save file."));
      }
    }
    function startChecked(op, arg, cb) {
      var id = "";
      try { id = String(st.start(op, arg) || ""); } catch (_) { id = "ERR:bridge"; }
      if (!id || /^ERR/.test(id)) { onDone({ rc: "1", log: id }); return; }
      pollJob(id, cb, 0);
    }
    if (b64.length <= 28000) {
      startChecked("filesave", t.path + "|" + b64, onDone);
      return;
    }
    var token = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    var CHUNK = 20000;
    var offset = 0;
    startChecked("filesave-begin", token + "|" + t.path, function (r0) {
      if (String(r0.rc) !== "0") { onDone(r0); return; }
      function nextChunk() {
        if (offset >= b64.length) {
          startChecked("filesave-commit", token + "|" + t.path, onDone);
          return;
        }
        var part = b64.slice(offset, offset + CHUNK);
        offset += CHUNK;
        startChecked("filesave-chunk", token + "|" + part, function (rc) {
          if (String(rc.rc) !== "0") { onDone(rc); return; }
          nextChunk();
        });
      }
      nextChunk();
    });
  }

  function openFile(absPath, line, col, markError) {
    if (!absPath) return;
    syncCurrentContent();
    for (var i = 0; i < tabs.length; i++) {
      if (tabs[i].path === absPath) {
        activeIdx = i;
        if (line) { tabs[i].line = line; tabs[i].col = col || 1; tabs[i].markError = !!markError; }
        mountActiveTab();
        setDrawer(false);
        return;
      }
    }
    var host = root && root.querySelector("[data-ide-host]");
    if (host) host.innerHTML = '<div style="padding:16px;font-size:13px;color:var(--ide-sub)">' + esc(T("Загрузка файла…", "Loading file…")) + '</div>';

    function onLoaded(resolved, content) {
      if (!root) return;
      rememberRecent(resolved);
      tabs.push({
        path: resolved,
        content: content,
        dirty: false,
        line: Math.max(1, parseInt(line, 10) || 1),
        col: Math.max(1, parseInt(col, 10) || 1),
        markError: !!markError,
        lang: ""
      });
      activeIdx = tabs.length - 1;
      setDrawer(false);
      mountActiveTab();
    }

    function readViaBridge() {
      var st = bridge("start");
      if (!st) { toast(T("Нативный мост недоступен.", "Native bridge unavailable.")); mountActiveTab(); return; }
      var id = st.start("fileread", absPath);
      if (!id || /^ERR/.test(id)) {
        toast(T("Не удалось открыть файл.", "Could not open file."));
        mountActiveTab();
        return;
      }
      pollJob(id, function (res) {
        if (!root) return;
        var chunks = [], resolved = absPath, err = "";
        String(res.log || "").split("\n").forEach(function (l) {
          var m;
          if ((m = /^@@file-resolved (.+)$/.exec(l))) resolved = m[1].trim();
          else if ((m = /^@@file-b64 (.+)$/.exec(l))) chunks.push(m[1].trim());
          else if ((m = /^@@error (.+)$/.exec(l))) err = m[1].trim();
        });
        if (err || String(res.rc) !== "0") {
          toast(err || T("Не удалось прочитать файл.", "Could not read file."));
          mountActiveTab();
          return;
        }
        var content = "";
        try { content = chunks.length ? b64ToUtf8(chunks.join("")) : ""; } catch (e) {
          toast(T("Ошибка декодирования файла.", "File decode error."));
          mountActiveTab();
          return;
        }
        onLoaded(resolved, content);
      }, 0);
    }

    /* Основной путь: прямое чтение через WebChannel (без лимита 24 КБ и с поддержкой кириллицы/пробелов). */
    if (typeof window.__agyReadFile === "function") {
      var proj = "";
      try { proj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}
      window.__agyReadFile(absPath, proj, 1048576).then(function (res) {
        if (!root) return;
        if (res && res.ok) {
          onLoaded(res.path || absPath, String(res.content || ""));
          return;
        }
        var err = (res && res.error) || "";
        if (err === "FILE_TOO_LARGE" || err === "BINARY_FILE") {
          toast(err === "BINARY_FILE"
            ? T("Бинарный файл — открываю в приложении…", "Binary file — opening in app…")
            : T("Файл слишком большой для редактора — открываю в приложении…", "File too large for editor — opening in app…"));
          if (!tabs.length) closeEditor();
          else mountActiveTab();
          if (typeof window.__agyOpenFile === "function") window.__agyOpenFile((res && res.path) || absPath, proj);
          return;
        }
        if (err === "FILE_NOT_FOUND") {
          toast(T("Файл не найден: ", "File not found: ") + (absPath.split("/").pop() || absPath));
          mountActiveTab();
          return;
        }
        readViaBridge();
      }).catch(function () {
        readViaBridge();
      });
      return;
    }
    readViaBridge();
  }

  function setDrawer(open) {
    if (!root) return;
    var bg = root.querySelector("[data-ide-drawer-bg]");
    var dr = root.querySelector("[data-ide-drawer]");
    var btn = root.querySelector('[data-act="drawer"]');
    if (bg) bg.classList.toggle("open", !!open);
    if (dr) dr.classList.toggle("open", !!open);
    if (btn) btn.setAttribute("data-active", open ? "1" : "0");
    if (open && !drawerCurDir) {
      var initDir = "";
      try { initDir = localStorage.getItem("agyEditorLastDir") || localStorage.getItem("agyProjectPath") || ""; } catch (_) {}
      loadDrawerDir(initDir);
    }
  }

  function renderDrawerList() {
    if (!root) return;
    var listEl = root.querySelector("[data-ide-dlist]");
    var q = drawerFilter.trim().toLowerCase();
    var shown = q ? drawerEntries.filter(function (it) { return it.name.toLowerCase().indexOf(q) >= 0; }) : drawerEntries;
    var h = "";
    if (!q) {
      var rec = getRecent();
      if (rec.length) {
        h += '<div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--ide-sub);padding:4px 6px">' + esc(T("Недавние", "Recent")) + '</div>';
        rec.slice(0, 4).forEach(function (rp) {
          var nm = rp.split("/").pop() || rp;
          h += '<button type="button" class="agy-ide-ditem" data-dfile="' + esc(rp) + '"><span style="opacity:.7">🕒</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(nm) + '</span></button>';
        });
        h += '<div style="height:1px;background:var(--ide-border);margin:4px 0"></div>';
      }
    }
    if (!shown.length) {
      h += '<div style="padding:12px;font-size:12px;color:var(--ide-sub)">' + esc(T("Нет файлов.", "No files.")) + '</div>';
    } else {
      shown.forEach(function (it) {
        var full = (drawerCurDir.endsWith("/") ? drawerCurDir : drawerCurDir + "/") + it.name;
        if (it.kind === "d") {
          h += '<button type="button" class="agy-ide-ditem" data-ddir="' + esc(full) + '"><span>📁</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500">' + esc(it.name) + '</span></button>';
        } else {
          h += '<button type="button" class="agy-ide-ditem" data-dfile="' + esc(full) + '"><span>📄</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.name) + '</span><span style="font-size:11px;color:var(--ide-sub)">' + esc(fmtSize(it.size)) + '</span></button>';
        }
      });
    }
    listEl.innerHTML = h;
  }

  function loadDrawerDir(dir) {
    if (!root) return;
    var st = bridge("start");
    var listEl = root.querySelector("[data-ide-dlist]");
    if (!st) { listEl.innerHTML = '<div style="padding:12px;font-size:12px;color:#f87171">' + esc(T("Мост недоступен.", "Bridge unavailable.")) + '</div>'; return; }
    listEl.innerHTML = '<div style="padding:12px;font-size:12px;color:var(--ide-sub)">' + esc(T("Загрузка…", "Loading…")) + '</div>';
    var id = st.start("filelist", dir || "");
    pollJob(id, function (res) {
      if (!root) return;
      drawerEntries = [];
      drawerParent = "";
      String(res.log || "").split("\n").forEach(function (l) {
        var m;
        if ((m = /^@@fl-dir (.+)$/.exec(l))) drawerCurDir = m[1].trim();
        else if ((m = /^@@fl-parent (.+)$/.exec(l))) drawerParent = m[1].trim();
        else if ((m = /^@@fl-entry ([df]) (\d+) (.+)$/.exec(l))) drawerEntries.push({ kind: m[1], size: parseInt(m[2], 10) || 0, name: m[3] });
      });
      var dp = root.querySelector("[data-ide-dpath]");
      if (dp) dp.textContent = drawerCurDir || "/";
      var up = root.querySelector('[data-act="up"]');
      if (up) up.disabled = !drawerParent;
      if (drawerCurDir) { try { localStorage.setItem("agyEditorLastDir", drawerCurDir); } catch (_) {} }
      renderDrawerList();
    }, 0);
  }

  function closeEditor() {
    if (!root) return false;
    syncCurrentContent();
    var hasDirty = tabs.some(function (t) { return t.dirty; });
    if (hasDirty) {
      if (!confirm(T("Есть несохранённые изменения. Выйти из редактора без сохранения?", "You have unsaved changes. Exit without saving?"))) {
        return true;
      }
    }
    destroyCm();
    root.remove();
    root = null;
    return true;
  }

  function buildShell() {
    ensureStyles();
    root = document.createElement("div");
    root.className = "agy-ide " + (isDark() ? "dark" : "light");
    root.setAttribute("data-agy-no-translate", "");
    root.innerHTML =
      '<header class="agy-ide-hdr">' +
        '<button type="button" class="agy-ide-ibtn" data-act="exit" title="' + esc(T("Выйти из редактора", "Exit editor")) + '">' + SVG.back + '</button>' +
        '<button type="button" class="agy-ide-ibtn" data-act="drawer" title="' + esc(T("Файлы рабочей области", "Workspace files")) + '">' + SVG.folder + '</button>' +
        '<div class="agy-ide-titlebox">' +
          '<div class="agy-ide-fname"><span class="agy-ide-dot" data-ide-dot></span><span data-ide-fname></span></div>' +
          '<div class="agy-ide-fpath" data-ide-fpath></div>' +
        '</div>' +
        '<button type="button" class="agy-ide-save" data-act="save" disabled>' + SVG.save + '<span>' + esc(T("Сохранить", "Save")) + '</span></button>' +
      '</header>' +
      '<div class="agy-ide-tabs" data-ide-tabs style="display:none"></div>' +
      '<main class="agy-ide-main">' +
        '<div class="agy-ide-host" data-ide-host></div>' +
        '<div class="agy-ide-drawer-bg" data-ide-drawer-bg></div>' +
        '<aside class="agy-ide-drawer" data-ide-drawer>' +
          '<div class="agy-ide-dhdr">' +
            '<strong style="flex:1;font-size:13.5px">' + esc(T("Файлы", "Files")) + '</strong>' +
            '<button type="button" class="agy-ide-ibtn" style="width:30px;height:30px" data-act="up" title="' + esc(T("Наверх", "Up")) + '" disabled>' + SVG.up + '</button>' +
            '<button type="button" class="agy-ide-ibtn" style="width:30px;height:30px" data-act="newfile" title="' + esc(T("Новый файл", "New file")) + '">' + SVG.plus + '</button>' +
            '<button type="button" class="agy-ide-ibtn" style="width:30px;height:30px" data-act="drawer-close" title="' + esc(T("Закрыть", "Close")) + '">' + SVG.close + '</button>' +
          '</div>' +
          '<div class="agy-ide-dpath" data-ide-dpath></div>' +
          '<div style="padding:6px 8px;border-bottom:1px solid var(--ide-border)">' +
            '<input type="text" data-ide-dfilter placeholder="' + esc(T("Поиск файла…", "Filter files…")) + '" style="width:100%;box-sizing:border-box;padding:6px 9px;border-radius:8px;border:1px solid var(--ide-border);background:var(--ide-tab);color:inherit;font-size:12px;outline:none">' +
          '</div>' +
          '<div class="agy-ide-dlist" data-ide-dlist></div>' +
        '</aside>' +
      '</main>' +
      '<footer class="agy-ide-bar">' +
        '<div class="agy-ide-tools">' +
          '<button type="button" class="agy-ide-tbtn" data-act="undo" data-need-file title="' + esc(T("Отменить", "Undo")) + '">' + SVG.undo + '</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="redo" data-need-file title="' + esc(T("Повторить", "Redo")) + '">' + SVG.redo + '</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="search" data-need-file title="' + esc(T("Поиск и замена", "Find & replace")) + '">' + SVG.search + '</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="goto" data-need-file title="' + esc(T("Перейти к строке", "Go to line")) + '">:N</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="wrap" data-need-file title="' + esc(T("Перенос строк", "Word wrap")) + '">' + SVG.wrap + '</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="font-dec" data-need-file title="' + esc(T("Уменьшить шрифт", "Smaller font")) + '">A−</button>' +
          '<button type="button" class="agy-ide-tbtn" data-act="font-inc" data-need-file title="' + esc(T("Увеличить шрифт", "Larger font")) + '">A+</button>' +
        '</div>' +
        '<div class="agy-ide-stat">' +
          '<span data-ide-pos></span>' +
          '<span class="agy-ide-lang" data-ide-lang>—</span>' +
        '</div>' +
      '</footer>';

    root.querySelector("[data-ide-drawer-bg]").addEventListener("click", function () { setDrawer(false); });
    root.querySelector("[data-ide-dfilter]").addEventListener("input", function (e) {
      drawerFilter = e.target.value || "";
      renderDrawerList();
    });

    root.addEventListener("click", function (e) {
      var closeTabBtn = e.target.closest ? e.target.closest("[data-tab-close]") : null;
      if (closeTabBtn) {
        e.stopPropagation();
        var idx = parseInt(closeTabBtn.getAttribute("data-tab-close"), 10);
        if (isNaN(idx) || !tabs[idx]) return;
        if (tabs[idx].dirty && !confirm(T("Закрыть вкладку без сохранения?", "Close tab without saving?"))) return;
        tabs.splice(idx, 1);
        if (activeIdx >= tabs.length) activeIdx = tabs.length - 1;
        mountActiveTab();
        return;
      }
      var tabBtn = e.target.closest ? e.target.closest("[data-tab-idx]") : null;
      if (tabBtn) {
        var ti = parseInt(tabBtn.getAttribute("data-tab-idx"), 10);
        if (!isNaN(ti) && ti !== activeIdx) {
          syncCurrentContent();
          activeIdx = ti;
          mountActiveTab();
        }
        return;
      }
      var ddir = e.target.closest ? e.target.closest("[data-ddir]") : null;
      if (ddir) {
        drawerFilter = "";
        root.querySelector("[data-ide-dfilter]").value = "";
        loadDrawerDir(ddir.getAttribute("data-ddir"));
        return;
      }
      var dfile = e.target.closest ? e.target.closest("[data-dfile]") : null;
      if (dfile) {
        openFile(dfile.getAttribute("data-dfile"), 1, 1, false);
        return;
      }
      var btn = e.target.closest ? e.target.closest("button[data-act]") : null;
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute("data-act");
      if (act === "exit") { closeEditor(); }
      else if (act === "drawer") {
        var dr = root.querySelector("[data-ide-drawer]");
        setDrawer(!(dr && dr.classList.contains("open")));
      }
      else if (act === "drawer-close") { setDrawer(false); }
      else if (act === "up" && drawerParent) {
        drawerFilter = "";
        root.querySelector("[data-ide-dfilter]").value = "";
        loadDrawerDir(drawerParent);
      }
      else if (act === "newfile") {
        var base = drawerCurDir || "/storage/emulated/0/Leostryx Projects";
        var nm = prompt(T("Имя нового файла в " + base + ":", "New filename in " + base + ":"), "script.py");
        if (!nm || !nm.trim()) return;
        var cleanNm = nm.trim().replace(/^\/+/, "");
        var fullPath = (base.endsWith("/") ? base : base + "/") + cleanNm;
        syncCurrentContent();
        tabs.push({ path: fullPath, content: "", dirty: true, line: 1, col: 1, markError: false, lang: "" });
        activeIdx = tabs.length - 1;
        setDrawer(false);
        mountActiveTab();
      }
      else if (act === "save") { saveActive(); }
      else if (act === "undo") { if (cmApi) cmApi.undo(); }
      else if (act === "redo") { if (cmApi) cmApi.redo(); }
      else if (act === "search") { if (cmApi) cmApi.openSearch(); }
      else if (act === "goto") {
        var cur = currentTab();
        var ans = prompt(T("Перейти к строке:", "Go to line:"), String((cur && cur.line) || 1));
        var n = parseInt(ans, 10);
        if (!isNaN(n) && n >= 1 && cmApi) cmApi.gotoLine(n, 1, false);
      }
      else if (act === "wrap") {
        wrapOn = !wrapOn;
        try { localStorage.setItem("agyIdeWrap", wrapOn ? "1" : "0"); } catch (_) {}
        if (cmApi) cmApi.setWrap(wrapOn);
        else if (fallbackTa) fallbackTa.style.whiteSpace = wrapOn ? "pre-wrap" : "pre";
        updateHeaderAndStatus();
      }
      else if (act === "font-dec" || act === "font-inc") {
        fontSize = Math.max(10, Math.min(20, fontSize + (act === "font-inc" ? 1 : -1)));
        try { localStorage.setItem("agyIdeFont", String(fontSize)); } catch (_) {}
        if (cmApi) cmApi.setFontSize(fontSize);
        else if (fallbackTa) fallbackTa.style.fontSize = fontSize + "px";
        toast(T("Шрифт: ", "Font: ") + fontSize + "px");
      }
    });

    document.body.appendChild(root);
  }

  window.__agyIdeEditor = {
    isOpen: function () { return !!root; },
    close: closeEditor,
    open: function (opts) {
      opts = opts || {};
      if (!root) buildShell();
      if (opts.dir) drawerCurDir = "";
      if (opts.path) {
        openFile(opts.path, opts.line || 1, opts.col || 1, !!opts.markError);
      } else {
        mountActiveTab();
        if (!tabs.length || opts.showDrawer) {
          setDrawer(true);
          if (opts.dir) loadDrawerDir(opts.dir);
        }
      }
    }
  };
})();
