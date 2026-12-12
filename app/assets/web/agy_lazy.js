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
    customizations: "./agy_customizations.js?v=2f31e6e1",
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

  function loadScript(key) {
    if (loaded[key]) return Promise.resolve();
    if (inflight[key]) return inflight[key];
    var src = FILES[key];
    if (!src) return Promise.reject(new Error("unknown lazy module: " + key));
    inflight[key] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = function () {
        loaded[key] = true;
        resolve();
      };
      s.onerror = function (err) {
        delete inflight[key];
        reject(err || new Error("failed to load " + src));
      };
      (document.head || document.documentElement).appendChild(s);
    });
    return inflight[key];
  }

  function makeMountStub(key, fnName) {
    if (typeof window[fnName] === "function" && !window[fnName].__agyLazyStub) return;
    var stub = function (el) {
      var args = Array.prototype.slice.call(arguments);
      if (el && el.nodeType === 1 && !el.childNodes.length) {
        var ph = document.createElement("div");
        ph.style.cssText = "padding:24px;text-align:center;opacity:.65;font-size:13px;";
        ph.textContent = isRu() ? "Загрузка…" : "Loading…";
        el.appendChild(ph);
      }
      loadScript(key).then(function () {
        var real = window[fnName];
        if (typeof real === "function" && !real.__agyLazyStub) {
          if (el && el.nodeType === 1 && !el.isConnected) return;
          real.apply(window, args);
        }
      }).catch(function (e) {
        try { console.error("[agy_lazy]", fnName, e); } catch (_) {}
      });
    };
    stub.__agyLazyStub = true;
    window[fnName] = stub;
  }

  function makeActionStub(key, fnName) {
    if (typeof window[fnName] === "function" && !window[fnName].__agyLazyStub) return;
    var stub = function () {
      var args = Array.prototype.slice.call(arguments);
      return loadScript(key).then(function () {
        var real = window[fnName];
        if (typeof real === "function" && !real.__agyLazyStub) {
          return real.apply(window, args);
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
        loadScript("tools").then(function () {
          if (typeof window.__agyOpenUpdate === "function" && !window.__agyOpenUpdate.__agyLazyStub) {
            window.__agyOpenUpdate(info);
          }
        });
      }
    } catch (_) {}
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkPendingUpdate(); });
  window.addEventListener("focus", checkPendingUpdate);
  setTimeout(checkPendingUpdate, 2500);
})();
