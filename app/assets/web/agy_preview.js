/* Leostryx fix28 — Isolated localhost preview client bridge & UI.
 * Routes http://localhost:<port> / http://127.0.0.1:<port> links and sidecar
 * pop-outs through Android's LoopbackPreviewProxy + SandboxPreviewActivity,
 * allowing HTML artifacts to keep strict frame-src 'none'. */
(function () {
  "use strict";
  if (window.__agyPreviewReady) return;
  window.__agyPreviewReady = true;

  var BLOCKED_PORTS = { 48155: 1, 48158: 1, 48175: 1, 48176: 1, 48178: 1, 48180: 1 };

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (_) {}
    return /^ru\b/i.test((window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || "ru");
  }

  function T(ru, en) { return isRu() ? ru : en; }

  function enginePort() {
    try {
      var ep = window.__AG_ENDPOINTS__ && Number(window.__AG_ENDPOINTS__.enginePort);
      if (ep > 0) return ep;
      if (window.Android && typeof window.Android.getEnginePort === "function") {
        return Number(window.Android.getEnginePort()) || 0;
      }
    } catch (_) {}
    return 0;
  }

  function showToast(msg, isError) {
    try {
      var old = document.getElementById("agy-preview-toast");
      if (old) old.remove();
      var el = document.createElement("div");
      el.id = "agy-preview-toast";
      el.setAttribute("role", "status");
      el.textContent = String(msg || "");
      el.style.cssText =
        "position:fixed;left:16px;right:16px;bottom:calc(74px + env(safe-area-inset-bottom,0px));" +
        "z-index:2147483640;padding:11px 14px;border-radius:12px;font-size:13px;line-height:1.4;" +
        "color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.45);text-align:center;" +
        "background:" + (isError ? "rgba(153,27,27,.97)" : "rgba(23,27,38,.97)") + ";" +
        "border:1px solid " + (isError ? "rgba(248,113,113,.45)" : "rgba(255,255,255,.14)") + ";";
      document.body.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.remove(); }, 3800);
    } catch (_) {}
  }

  function parseLocalPreviewUrl(raw) {
    if (!raw || typeof raw !== "string") return null;
    var s = raw.trim();
    if (!/^https?:\/\//i.test(s)) return null;
    var u;
    try { u = new URL(s); } catch (_) { return null; }
    var host = (u.hostname || "").toLowerCase();
    if (host !== "127.0.0.1" && host !== "localhost") return null;
    if (u.username || u.password) return null;
    var port = u.port ? parseInt(u.port, 10) : (u.protocol === "https:" ? 443 : 80);
    if (!port || BLOCKED_PORTS[port] || port === enginePort()) return null;
    return { href: u.href, protocol: u.protocol, port: port };
  }

  function openPreview(url, title) {
    var parsed = parseLocalPreviewUrl(url);
    if (!parsed) {
      showToast(T("Этот адрес нельзя открыть в изолированном превью.", "This address cannot be opened in isolated preview."), true);
      return { ok: false, code: "INVALID_URL" };
    }
    var bridge = window.AgyPreview;
    if (!bridge || typeof bridge.open !== "function") {
      showToast(T("Мост изолированного превью недоступен в этой сборке.", "Isolated preview bridge is unavailable in this build."), true);
      return { ok: false, code: "NO_BRIDGE" };
    }
    try {
      var rawRes = bridge.open(parsed.href, title || ("Localhost :" + parsed.port));
      var res = rawRes ? JSON.parse(rawRes) : { ok: false, code: "EMPTY_RESPONSE" };
      if (!res.ok) {
        var fallbackMsg =
          res.code === "HTTPS_ONLY" ? T("Превью поддерживает только plain HTTP. Попросите агента запустить сервер по HTTP на этом порту.", "Preview only supports plain HTTP. Ask the agent to serve HTTP on this port.")
          : res.code === "PORT_BLOCKED" ? T("Этот служебный порт недоступен для превью.", "This system port is blocked for preview.")
          : res.code === "NON_LOOPBACK" ? T("Превью доступно только для localhost / 127.0.0.1.", "Preview only supports localhost / 127.0.0.1.")
          : (res.message || T("Не удалось открыть превью.", "Failed to open preview."));
        showToast(fallbackMsg, true);
      }
      return res;
    } catch (e) {
      showToast(T("Ошибка открытия превью: ", "Failed to open preview: ") + (e && e.message || e), true);
      return { ok: false, code: "EXCEPTION" };
    }
  }

  window.__agyOpenPreview = openPreview;
  window.__agyParseLocalPreviewUrl = parseLocalPreviewUrl;

  document.addEventListener("click", function (e) {
    if (!e || e.defaultPrevented || e.button > 0) return;
    var target = e.target;
    if (!target || !target.closest) return;
    if (target.closest("[data-agy-preview-ignore]")) return;

    var anchor = target.closest("a[href]");
    if (anchor) {
      var href = anchor.getAttribute("href") || "";
      var info = parseLocalPreviewUrl(href);
      if (info) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
        openPreview(info.href, (anchor.textContent || "").trim().slice(0, 48) || ("Localhost :" + info.port));
        return;
      }
    }

    var code = target.closest("code");
    if (code && !code.closest("pre") && !code.closest("input,textarea,[contenteditable='true']")) {
      var txt = (code.textContent || "").trim().replace(/[),.;]+$/, "");
      if (/^https?:\/\/(?:127\.0\.0\.1|localhost):\d{2,5}(?:\/\S*)?$/i.test(txt)) {
        var cinfo = parseLocalPreviewUrl(txt);
        if (cinfo) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
          openPreview(cinfo.href, "Localhost :" + cinfo.port);
        }
      }
    }
  }, true);

  function syncSidecarPopout() {
    var win = document.querySelector('[data-testid="leostryx-artifacts-fullscreen"]');
    if (!win) return;
    var strip = win.querySelector("[data-side-panel-strip]");
    if (!strip) return;
    var slot = win.querySelector('[data-testid="sidecar-iframe-slot"][data-visible="true"]');
    var url = slot ? (slot.getAttribute("data-sidecar-url") || "") : "";
    var parsed = url ? parseLocalPreviewUrl(url) : null;
    var existing = strip.querySelector("[data-agy-preview-popout]");
    if (!parsed) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      existing = document.createElement("button");
      existing.type = "button";
      existing.setAttribute("data-agy-preview-popout", "1");
      existing.setAttribute("data-agy-no-translate", "");
      existing.title = T("Открыть в отдельном превью", "Open in isolated preview");
      existing.setAttribute("aria-label", existing.title);
      existing.style.cssText =
        "display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;" +
        "border-radius:8px;border:none;background:transparent;color:inherit;cursor:pointer;order:7;flex-shrink:0;";
      existing.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' +
        '<polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
      existing.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var cur = existing.getAttribute("data-url") || "";
        if (cur) openPreview(cur, existing.getAttribute("data-title") || "Sidecar Preview");
      });
      strip.appendChild(existing);
    }
    existing.setAttribute("data-url", parsed.href);
    existing.setAttribute("data-title", (slot.getAttribute("data-sidecar-id") || "Sidecar") + " Preview");
  }

  var popTimer = 0;
  function scheduleSync() {
    if (popTimer) return;
    popTimer = setTimeout(function () {
      popTimer = 0;
      try { syncSidecarPopout(); } catch (_) {}
    }, 180);
  }

  if (typeof MutationObserver === "function") {
    var mo = new MutationObserver(scheduleSync);
    function startMo() {
      if (!document.body) { setTimeout(startMo, 100); return; }
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-visible", "data-sidecar-url"] });
      scheduleSync();
    }
    startMo();
  }
})();
