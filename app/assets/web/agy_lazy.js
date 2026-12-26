/* Leostryx lazy loader — defers parsing of heavy on-demand screens
 * (agy_tools.js, agy_customizations.js, agy_mcp.js, agy_export_session.js — ~400 KB)
 * until the user actually opens Settings or exports a session. */
(function () {
  "use strict";
  if (window.__agyLazyLoader) return;
  window.__agyLazyLoader = true;

  // Hashes are refreshed automatically by rebuild.py (refresh_index_cache_bust).
  var FILES = {
    tools: "./agy_tools.js?v=197ae5ff",
    customizations: "./agy_customizations.js?v=9f3f8c6b",
    mcp: "./agy_mcp.js?v=bde7f68c",
    exportSession: "./agy_export_session.js?v=1d0506bd"
  };

  var inflight = {};
  var loaded = {};

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (_) {}
    return /^ru\b/i.test(navigator.language || "");
  }

  function resolveUrl(rel) {
    if (!rel) return "";
    try {
      var proto = location && location.protocol;
      if ((proto === "http:" || proto === "https:") && rel.indexOf("./") === 0) {
        return "/" + rel.slice(2);
      }
    } catch (_) {}
    return rel;
  }

  function isRealFn(fnName) {
    return !!(fnName && typeof window[fnName] === "function" && !window[fnName].__agyLazyStub);
  }

  function loadScript(key, checkFnName) {
    if (loaded[key] && (!checkFnName || isRealFn(checkFnName))) return Promise.resolve();
    if (inflight[key]) return inflight[key];
    var rawSrc = FILES[key];
    if (!rawSrc) return Promise.reject(new Error("unknown lazy module: " + key));
    var src = resolveUrl(rawSrc);
    inflight[key] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = function () {
        if (checkFnName && !isRealFn(checkFnName)) {
          delete inflight[key];
          try { if (s.parentNode) s.parentNode.removeChild(s); } catch (_) {}
          reject(new Error("module loaded but " + checkFnName + " not registered (" + src + ")"));
          return;
        }
        loaded[key] = true;
        delete inflight[key];
        resolve();
      };
      s.onerror = function (err) {
        delete inflight[key];
        try { if (s.parentNode) s.parentNode.removeChild(s); } catch (_) {}
        reject(err || new Error("failed to load " + src));
      };
      (document.head || document.documentElement).appendChild(s);
    });
    return inflight[key];
  }

  // Host element class per mount fn (set by the settings renderer in
  // main.js). Used to find the *current* host after React remounts it:
  // in desktop mode the settings host is recreated while the lazy module
  // is still loading, so the element captured by the stub is detached
  // (isConnected === false) by the time the module arrives and the
  // section stayed empty forever.
  var HOST_CLASS = {
    __agyToolsMount: "agy-tools-host",
    __agyBackupMount: "agy-backup-host",
    __agyAboutMount: "agy-about-host",
    __agyFeedbackMount: "agy-feedback-host",
    __agyCustomizationsMount: "agy-customizations-host",
    __agyMcpMount: "agy-mcp-host"
  };

  // fnName -> {args, el, stub, deadline} for mounts waiting on a module
  // load or on a connected host element.
  var pendingMounts = {};
  var remountObserver = null;
  var remountTimer = 0;

  function currentHost(fnName, fallbackEl) {
    if (fallbackEl && fallbackEl.nodeType === 1 && fallbackEl.isConnected) return fallbackEl;
    var cls = HOST_CLASS[fnName];
    if (cls && document.querySelector) {
      var found = document.querySelector("." + cls);
      if (found && found.isConnected) return found;
    }
    return null;
  }

  function showPlaceholder(el) {
    if (!el || el.nodeType !== 1) return;
    el.innerHTML = "";
    var ph = document.createElement("div");
    ph.setAttribute("data-agy-lazy-placeholder", "1");
    ph.style.cssText = "padding:24px;text-align:center;opacity:.65;font-size:13px;";
    ph.textContent = isRu() ? "Загрузка…" : "Loading…";
    el.appendChild(ph);
  }

  function showError(el, retry) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return;
    el.innerHTML = "";
    var box = document.createElement("div");
    box.style.cssText = "padding:24px;text-align:center;font-size:13px;display:flex;flex-direction:column;align-items:center;gap:10px;";
    var msg = document.createElement("div");
    msg.style.cssText = "opacity:.8;";
    msg.textContent = isRu() ? "Не удалось загрузить раздел настроек." : "Failed to load settings section.";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = isRu() ? "Повторить" : "Retry";
    btn.style.cssText = "padding:7px 14px;border-radius:8px;border:1px solid var(--border,rgba(148,163,184,0.3));background:var(--secondary,rgba(148,163,184,0.16));color:inherit;font-size:12.5px;font-weight:600;cursor:pointer;";
    btn.addEventListener("click", retry);
    box.appendChild(msg);
    box.appendChild(btn);
    el.appendChild(box);
  }

  // Try to satisfy every pending mount whose real fn is registered and
  // whose host (captured or re-found by class) is connected. Mounts
  // whose host never appears expire after their deadline so a section
  // the user already left does not mount into a later screen.
  function flushPendingMounts() {
    var now = Date.now();
    var stillWaiting = false;
    Object.keys(pendingMounts).forEach(function (fnName) {
      var p = pendingMounts[fnName];
      if (!p) return;
      if (now > p.deadline) { delete pendingMounts[fnName]; return; }
      if (!isRealFn(fnName)) { stillWaiting = true; return; }
      var host = currentHost(fnName, p.el);
      if (!host) { stillWaiting = true; return; }
      delete pendingMounts[fnName];
      var args = p.args.slice();
      args[0] = host;
      try { window[fnName].apply(window, args); } catch (e) {
        try { console.error("[agy_lazy] mount failed", fnName, e); } catch (_) {}
      }
    });
    if (!stillWaiting) stopRemountWatch();
    return stillWaiting;
  }

  function startRemountWatch() {
    if (remountObserver || typeof MutationObserver !== "function") {
      if (!remountTimer) {
        remountTimer = setInterval(function () {
          if (!flushPendingMounts()) { clearInterval(remountTimer); remountTimer = 0; }
        }, 250);
      }
      return;
    }
    remountObserver = new MutationObserver(function () { flushPendingMounts(); });
    var root = document.body || document.documentElement;
    if (root) remountObserver.observe(root, { childList: true, subtree: true });
    // Safety net: observer alone can miss a host that was already
    // connected before the watch started.
    if (!remountTimer) {
      remountTimer = setInterval(function () {
        if (!flushPendingMounts()) { clearInterval(remountTimer); remountTimer = 0; }
      }, 250);
    }
  }

  function stopRemountWatch() {
    if (remountObserver) { remountObserver.disconnect(); remountObserver = null; }
    if (remountTimer) { clearInterval(remountTimer); remountTimer = 0; }
  }

  // ErrorBoundary "Send feedback" / "Отправить отзыв" handler:
  // When the React tree has already crashed, main.js tries to open the "Provide Feedback"
  // settings screen inside the dead tree (no-op). Intercept clicks here and send via email.
  document.addEventListener("click", function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
    if (!btn) return;
    var label = String(btn.textContent || "").trim().toLowerCase();
    if (label !== "отправить отзыв" && label !== "send feedback") return;
    var wrap = btn.closest("div.max-w-2xl, div.h-\\[100dvh\\]");
    var h1 = wrap ? wrap.querySelector("h1") : null;
    var h1Text = h1 ? String(h1.textContent || "").trim().toLowerCase() : "";
    if (!h1Text || (h1Text.indexOf("что-то пошло не так") === -1 && h1Text.indexOf("something went wrong") === -1)) return;
    ev.preventDefault();
    ev.stopPropagation();
    var pre = wrap ? wrap.querySelector("pre") : null;
    var errText = pre ? String(pre.textContent || "").trim() : "Unknown crash";
    var subject = "[Leostryx] Crash Report";
    var body = "Ошибка в приложении Leostryx:\n" + errText +
      "\n\n---\nURL: " + String(location.href || "") +
      "\nUA: " + String(navigator.userAgent || "") +
      "\nВремя: " + new Date().toISOString();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(subject + "\n\n" + body).catch(function () {});
      }
    } catch (_) {}
    var mailto = "mailto:xmetalcore@outlook.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    try {
      var a = document.createElement("a");
      a.href = mailto;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (_) {}
    setTimeout(function () {
      try {
        var b = window.AgyTools;
        if (b && typeof b.start === "function") {
          var cmd = "rish -c \"am start -a android.intent.action.SENDTO -d '" + mailto.replace(/'/g, "'\\''") + "'\"";
          b.start("termrun", btoa(cmd));
        }
      } catch (_) {}
    }, 350);
    var prev = btn.textContent;
    btn.textContent = isRu() ? "Открываем почту…" : "Opening mail…";
    setTimeout(function () { btn.textContent = prev; }, 2200);
  }, true);

  // Manual/debug entry: re-run pending mounts (also useful after a
  // desktop-mode reload remounts the settings tree).
  window.__agyLazyRemount = function () { return flushPendingMounts(); };

  function makeMountStub(key, fnName) {
    if (isRealFn(fnName)) return;
    var stub = function (el) {
      var args = Array.prototype.slice.call(arguments);
      // Already loaded (stub reference captured earlier): mount into the
      // current host directly, no placeholder flash.
      if (isRealFn(fnName)) {
        var hostNow = currentHost(fnName, el);
        if (hostNow) { args[0] = hostNow; window[fnName].apply(window, args); return; }
      }
      if (el && el.nodeType === 1 && el.isConnected) showPlaceholder(el);
      // Remember the latest request for this section; a remount during
      // load replaces the captured element instead of being dropped.
      pendingMounts[fnName] = { args: args, el: el, stub: stub, deadline: Date.now() + 30000 };
      startRemountWatch();
      loadScript(key, fnName).then(function () {
        // Module arrived: mount into the captured host if still
        // connected, otherwise into the remounted host found by class,
        // otherwise keep waiting (watcher) until it appears.
        if (!flushPendingMounts()) return;
        startRemountWatch();
      }).catch(function (e) {
        try { console.error("[agy_lazy]", fnName, e); } catch (_) {}
        var p = pendingMounts[fnName];
        if (!p || p.args !== args) return;
        delete pendingMounts[fnName];
        var host = currentHost(fnName, p.el || el);
        showError(host, function () { stub.apply(window, args); });
      });
    };
    stub.__agyLazyStub = true;
    window[fnName] = stub;
  }

  function makeActionStub(key, fnName) {
    if (isRealFn(fnName)) return;
    var stub = function () {
      var args = Array.prototype.slice.call(arguments);
      return loadScript(key, fnName).then(function () {
        if (isRealFn(fnName)) {
          return window[fnName].apply(window, args);
        }
      }).catch(function (e) {
        try { console.error("[agy_lazy]", fnName, e); } catch (_) {}
      });
    };
    stub.__agyLazyStub = true;
    window[fnName] = stub;
  }

  // agy_tools.js (208 KB)
  makeMountStub("tools", "__agyToolsMount");
  makeMountStub("tools", "__agyBackupMount");
  makeMountStub("tools", "__agyAboutMount");
  makeMountStub("tools", "__agyFeedbackMount");
  makeActionStub("tools", "__agyOpenUpdate");
  makeActionStub("tools", "__agyOpenChangelog");

  // agy_customizations.js (92 KB)
  makeMountStub("customizations", "__agyCustomizationsMount");

  // agy_mcp.js (54 KB)
  makeMountStub("mcp", "__agyMcpMount");

  // agy_export_session.js (45 KB)
  makeActionStub("exportSession", "__agyExportSession");

  // Preserve native update-notification deep-link without eagerly parsing agy_tools.js
  var _pendingUpdateRaw = null;
  var _checkingPendingUpdate = false;
  function checkPendingUpdate() {
    if (loaded.tools || _checkingPendingUpdate) return;
    try {
      var u = window.AgyUpdate;
      if (!u || typeof u.consumePendingUpdate !== "function") return;
      if (_pendingUpdateRaw == null) {
        if (typeof u.peekPendingUpdate === "function") {
          if (!u.peekPendingUpdate()) return;
        } else {
          var got = u.consumePendingUpdate();
          if (!got) return;
          _pendingUpdateRaw = got;
        }
      }
      _checkingPendingUpdate = true;
      loadScript("tools", "__agyOpenUpdate").then(function () {
        _checkingPendingUpdate = false;
        try {
          var raw = _pendingUpdateRaw != null ? _pendingUpdateRaw : u.consumePendingUpdate();
          _pendingUpdateRaw = null;
          if (!raw) return;
          var info = JSON.parse(raw);
          if (info && info.latest && isRealFn("__agyOpenUpdate")) {
            window.__agyOpenUpdate(info);
          }
        } catch (_) {}
      }).catch(function () { _checkingPendingUpdate = false; });
    } catch (_) { _checkingPendingUpdate = false; }
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkPendingUpdate(); });
  window.addEventListener("focus", checkPendingUpdate);
  setTimeout(checkPendingUpdate, 2500);
})();
