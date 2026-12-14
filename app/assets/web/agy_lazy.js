/* Leostryx lazy loader — defers parsing of heavy on-demand screens
 * (agy_tools.js, agy_customizations.js, agy_mcp.js, agy_export_session.js — ~400 KB)
 * until the user actually opens Settings or exports a session. */
(function () {
  "use strict";
  if (window.__agyLazyLoader) return;
  window.__agyLazyLoader = true;

  // Hashes are refreshed automatically by rebuild.py (refresh_index_cache_bust).
  var FILES = {
    tools: "./agy_tools.js?v=ce9b4390",
    customizations: "./agy_customizations.js?v=2429ed30",
    mcp: "./agy_mcp.js?v=baa9515a",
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

  function makeMountStub(key, fnName) {
    if (isRealFn(fnName)) return;
    var stub = function (el) {
      var args = Array.prototype.slice.call(arguments);
      if (el && el.nodeType === 1) {
        el.innerHTML = "";
        var ph = document.createElement("div");
        ph.style.cssText = "padding:24px;text-align:center;opacity:.65;font-size:13px;";
        ph.textContent = isRu() ? "Загрузка…" : "Loading…";
        el.appendChild(ph);
      }
      loadScript(key, fnName).then(function () {
        if (isRealFn(fnName)) {
          if (el && el.nodeType === 1 && !el.isConnected) return;
          window[fnName].apply(window, args);
        }
      }).catch(function (e) {
        try { console.error("[agy_lazy]", fnName, e); } catch (_) {}
        if (el && el.nodeType === 1 && el.isConnected) {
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
          btn.addEventListener("click", function () { stub.apply(window, args); });
          box.appendChild(msg);
          box.appendChild(btn);
          el.appendChild(box);
        }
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
  function checkPendingUpdate() {
    if (loaded.tools) return;
    try {
      var u = window.AgyUpdate;
      if (!u || typeof u.consumePendingUpdate !== "function") return;
      var raw = u.consumePendingUpdate();
      if (!raw) return;
      var info = JSON.parse(raw);
      if (info && info.latest) {
        loadScript("tools", "__agyOpenUpdate").then(function () {
          if (isRealFn("__agyOpenUpdate")) {
            window.__agyOpenUpdate(info);
          }
        }).catch(function () {});
      }
    } catch (_) {}
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkPendingUpdate(); });
  window.addEventListener("focus", checkPendingUpdate);
  setTimeout(checkPendingUpdate, 2500);
})();
