/* Leostryx developer broadcast notices (notice.json -> Android shade + in-app card)
 * - Regular users ONLY read raw.githubusercontent.com/Leostrange/Leostryx/main/notice.json.
 * - No GitHub token is ever bundled in the APK.
 * - Developer publisher panel is unlocked by 7 taps on the app version (About screen)
 *   or if a personal GitHub PAT (contents: write) is saved locally on this device. */
(function () {
  "use strict";
  if (window.__agyNoticeInit) return;
  window.__agyNoticeInit = true;

  var OWNER_REPO = "Leostrange/Leostryx";
  var BRANCH = "main";
  var NOTICE_PATH = "notice.json";
  var RAW_URL = "https://raw.githubusercontent.com/" + OWNER_REPO + "/" + BRANCH + "/" + NOTICE_PATH;
  var API_URL = "https://api.github.com/repos/" + OWNER_REPO + "/contents/" + NOTICE_PATH;

  var K_ENABLED = "agy_notice_enabled";
  var K_LAST_ID = "agy_notice_last_id";
  var K_LAST_CHECK = "agy_notice_last_check";
  var K_DISMISSED = "agy_notice_dismissed_id";
  var K_PAT = "agy_notice_dev_pat";
  var K_UNLOCKED = "agy_notice_dev_unlocked";
  var CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

  function isDevUnlocked() {
    try {
      return localStorage.getItem(K_UNLOCKED) === "1" || !!localStorage.getItem(K_PAT);
    } catch (_) {
      return false;
    }
  }
  function setDevUnlocked(v) {
    try {
      if (v) localStorage.setItem(K_UNLOCKED, "1");
      else localStorage.removeItem(K_UNLOCKED);
    } catch (_) {}
  }

  function getLang() {
    try {
      var ov = localStorage.getItem("agy_locale_override");
      if (ov === "ru" || ov === "en") return ov;
    } catch (_) {}
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        var l = window.__agyI18n.getLanguage();
        if (l === "ru" || l === "en") return l;
      }
    } catch (_) {}
    return /^ru\b/i.test(navigator.language || "") ? "ru" : "en";
  }

  function isRu() { return getLang() === "ru"; }
  function T(ru, en) { return isRu() ? ru : en; }

  function isEnabled() {
    try { return localStorage.getItem(K_ENABLED) !== "0"; } catch (_) { return true; }
  }
  function setEnabled(v) {
    try { localStorage.setItem(K_ENABLED, v ? "1" : "0"); } catch (_) {}
  }

  function getBuildCode() {
    try {
      if (window.AgyUpdate && typeof window.AgyUpdate.getVersionCode === "function") {
        var n = Number(window.AgyUpdate.getVersionCode());
        if (n > 0) return n;
      }
    } catch (_) {}
    return Number(window.__AGY_BUILD_CODE__ || 0) || 0;
  }

  function pickText(notice) {
    var lang = getLang();
    var block = notice && notice[lang];
    if (!block || (!block.title && !block.body)) {
      block = notice && (lang === "ru" ? notice.en : notice.ru);
    }
    return {
      title: (block && block.title) ? String(block.title).trim() : "Leostryx",
      body: (block && block.body) ? String(block.body).trim() : ""
    };
  }

  function matchesBuild(notice) {
    var build = getBuildCode();
    if (!build) return true;
    var minB = Number(notice.minBuild || 0);
    var maxB = Number(notice.maxBuild || 0);
    if (minB > 0 && build < minB) return false;
    if (maxB > 0 && build > maxB) return false;
    return true;
  }

  function postToShade(title, body, tag, url, level) {
    // 1. Primary: native Android NotificationManager via WebChannel (no Shizuku required!)
    try {
      if (typeof window.__agyPostNotice === "function") {
        window.__agyPostNotice({
          title: title,
          body: body,
          tag: tag || "agy_dev_notice",
          url: url || "",
          level: level || "info"
        }).then(function (ok) {
          if (!ok) fallbackPostToShade(title, body, tag, url);
        }).catch(function () {
          fallbackPostToShade(title, body, tag, url);
        });
        return true;
      }
    } catch (_) {}

    return fallbackPostToShade(title, body, tag, url);
  }

  function fallbackPostToShade(title, body, tag, url) {
    // 1b. Native AgyShade bridge (already built into the app, no Shizuku needed)
    try {
      if (window.AgyShade && typeof window.AgyShade.notify === "function") {
        window.AgyShade.notify(tag || "agy_dev_notice", title, body, true);
        return true;
      }
    } catch (_) {}

    // 2. Web Notification API (if permission granted)
    try {
      if (typeof Notification === "function" && Notification.permission === "granted") {
        var n = new Notification(title, { body: body, tag: tag || "agy_dev_notice" });
        if (url) {
          n.onclick = function () { try { window.open(url, "_blank"); } catch (_) {} };
        }
        return true;
      }
    } catch (_) {}

    // 3. Fallback via agy-notify CLI if Shizuku/rish is available
    try {
      var tb = window.AgyTools;
      if (tb && typeof tb.start === "function") {
        var q = function (s) { return "'" + String(s || "").replace(/'/g, "'\\''") + "'"; };
        var cmd = "agy-notify post -t " + q(title) + " -m " + q(body) + " --tag " + q(tag || "agy_dev_notice");
        tb.start("termrun", btoa(unescape(encodeURIComponent(cmd))));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function showInAppBanner(notice, text) {
    var old = document.getElementById("agy-dev-notice-banner");
    if (old) old.remove();
    var color = notice.level === "critical" ? "#ef4444" : notice.level === "holiday" ? "#f59e0b" : "#3b82f6";
    var wrap = document.createElement("div");
    wrap.id = "agy-dev-notice-banner";
    wrap.style.cssText =
      "position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:99990;" +
      "background:var(--card,rgba(20,24,36,.97));color:var(--foreground,#f8fafc);" +
      "border:1px solid " + color + ";border-radius:14px;padding:12px 14px;" +
      "box-shadow:0 10px 30px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:8px;font-size:13px;";
    wrap.innerHTML =
      '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">' +
        '<div style="font-weight:700;color:' + color + ';">' + escapeHtml(text.title) + '</div>' +
        '<button type="button" data-dn-close style="background:none;border:0;color:inherit;opacity:.7;font-size:16px;line-height:1;padding:0 2px;cursor:pointer;">✕</button>' +
      '</div>' +
      (text.body ? '<div style="line-height:1.4;opacity:.92;white-space:pre-wrap;">' + escapeHtml(text.body) + '</div>' : '') +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
        (notice.url ? '<a href="' + escapeHtml(notice.url) + '" target="_blank" rel="noopener" style="padding:6px 12px;border-radius:8px;background:' + color + ';color:#fff;text-decoration:none;font-weight:600;font-size:12px;">' + escapeHtml(T("Открыть", "Open")) + '</a>' : '') +
        '<button type="button" data-dn-ok style="padding:6px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.3);background:rgba(148,163,184,.14);color:inherit;font-size:12px;font-weight:600;cursor:pointer;">' + escapeHtml(T("Понятно", "Got it")) + '</button>' +
      '</div>';
    var close = function (markDismissed) {
      if (markDismissed && notice.id) {
        try { localStorage.setItem(K_DISMISSED, String(notice.id)); } catch (_) {}
      }
      wrap.remove();
    };
    var bClose = wrap.querySelector("[data-dn-close]");
    var bOk = wrap.querySelector("[data-dn-ok]");
    if (bClose) bClose.addEventListener("click", function () { close(true); });
    if (bOk) bOk.addEventListener("click", function () { close(true); });
    (document.body || document.documentElement).appendChild(wrap);
  }

  function handleNotice(notice, force) {
    if (!notice || typeof notice !== "object") return;
    if (!notice.active || !notice.id) return;
    if (!force && !isEnabled()) return;
    if (!matchesBuild(notice)) return;
    var text = pickText(notice);
    if (!text.title && !text.body) return;
    var id = String(notice.id);
    var lastId = "";
    var dismissedId = "";
    try {
      lastId = localStorage.getItem(K_LAST_ID) || "";
      dismissedId = localStorage.getItem(K_DISMISSED) || "";
    } catch (_) {}

    if (force || id !== lastId) {
      postToShade(text.title, text.body, "agy_notice_" + id, notice.url || "", notice.level || "info");
      try { localStorage.setItem(K_LAST_ID, id); } catch (_) {}
    }
    if (force || id !== dismissedId || notice.level === "critical") {
      if (document.body) showInAppBanner(notice, text);
    }
  }

  function checkNotice(force) {
    if (!force && !isEnabled()) return Promise.resolve(null);
    var now = Date.now();
    try {
      var last = Number(localStorage.getItem(K_LAST_CHECK) || 0);
      if (!force && now - last < CHECK_INTERVAL_MS) return Promise.resolve(null);
      localStorage.setItem(K_LAST_CHECK, String(now));
    } catch (_) {}

    var url = RAW_URL + "?t=" + now;
    return fetch(url, { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (data) handleNotice(data, !!force);
        return data;
      })
      .catch(function () { return null; });
  }

  // Toggle now lives cleanly inside the "Уведомления и ответы из шторки" card (agy_2412_popups.js).
  function mountToggle() {
    var old = document.querySelector("#agy-notifications > #agy-dev-notice-toggle-row");
    if (old) old.remove();
  }

  function mountAboutDevCard() {
    var about = document.querySelector("[data-about-section]");
    if (!about) return;
    var existing = about.querySelector("#agy-dev-notice-about-card");
    if (!isDevUnlocked()) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    var card = document.createElement("div");
    card.id = "agy-dev-notice-about-card";
    card.style.cssText =
      "background:rgba(255,255,255,.025);border:1px solid rgba(59,130,246,.35);" +
      "border-radius:16px;padding:16px;margin-bottom:12px;display:flex;flex-direction:column;gap:10px;";
    card.innerHTML =
      '<div style="font-size:15px;font-weight:600;color:var(--foreground,#eee);">' +
        escapeHtml(T("Уведомления разработчика", "Developer notifications")) +
      '</div>' +
      '<div style="font-size:12.5px;line-height:1.45;color:#94a3b8;">' +
        escapeHtml(T("Отправка коротких сообщений, поздравлений и предупреждений о багах прямо в шторку пользователей.", "Send short announcements, greetings and bug warnings straight to users' notification shade.")) +
      '</div>' +
      '<button type="button" data-dp-open style="width:100%;padding:10px 14px;border-radius:10px;border:0;background:#0b84ff;color:#fff;font-size:13.5px;font-weight:600;cursor:pointer;">' +
        escapeHtml(T("Открыть панель рассылки", "Open broadcast panel")) +
      '</button>';
    var btn = card.querySelector("[data-dp-open]");
    if (btn) btn.addEventListener("click", openDevPublisher);
    about.appendChild(card);
  }

  // Developer publisher modal (never embeds any token)
  function b64Utf8(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  function openDevPublisher() {
    var old = document.getElementById("agy-dev-pub-modal");
    if (old) old.remove();
    var savedPat = "";
    try { savedPat = localStorage.getItem(K_PAT) || ""; } catch (_) {}

    var modal = document.createElement("div");
    modal.id = "agy-dev-pub-modal";
    modal.style.cssText =
      "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.65);" +
      "display:flex;align-items:center;justify-content:center;padding:14px;";
    var fieldCss =
      "width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;" +
      "border:1px solid rgba(148,163,184,.35);background:rgba(15,23,42,.65);color:#f8fafc;font-size:13px;";
    modal.innerHTML =
      '<div style="width:100%;max-width:440px;max-height:90vh;overflow:auto;background:var(--card,#111827);color:var(--foreground,#f8fafc);border:1px solid rgba(148,163,184,.28);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;">' +
          '<div style="font-weight:700;font-size:15px;">' + escapeHtml(T("Уведомления разработчика", "Developer Broadcast")) + '</div>' +
          '<button type="button" data-dp-close style="background:none;border:0;color:inherit;font-size:18px;cursor:pointer;">✕</button>' +
        '</div>' +
        '<label style="font-size:12px;opacity:.85;">GitHub Token (contents: write)<input type="password" data-dp-pat value="' + escapeHtml(savedPat) + '" placeholder="ghp_..." style="' + fieldCss + 'margin-top:4px;"></label>' +
        '<div style="display:flex;gap:8px;">' +
          '<label style="flex:1;font-size:12px;opacity:.85;">' + escapeHtml(T("Тип", "Level")) +
            '<select data-dp-level style="' + fieldCss + 'margin-top:4px;">' +
              '<option value="info">' + escapeHtml(T("Информация", "Info")) + '</option>' +
              '<option value="holiday">' + escapeHtml(T("Поздравление", "Holiday")) + '</option>' +
              '<option value="critical">' + escapeHtml(T("Критический баг", "Critical bug")) + '</option>' +
            '</select>' +
          '</label>' +
          '<label style="flex:1;font-size:12px;opacity:.85;">maxBuild (0 = ' + escapeHtml(T("всем", "all")) + ')' +
            '<input type="number" data-dp-maxbuild value="0" min="0" style="' + fieldCss + 'margin-top:4px;">' +
          '</label>' +
        '</div>' +
        '<label style="font-size:12px;opacity:.85;">' + escapeHtml(T("Заголовок (RU)", "Title (RU)")) + '<input type="text" data-dp-ru-t style="' + fieldCss + 'margin-top:4px;"></label>' +
        '<label style="font-size:12px;opacity:.85;">' + escapeHtml(T("Текст (RU)", "Body (RU)")) + '<textarea rows="2" data-dp-ru-b style="' + fieldCss + 'margin-top:4px;"></textarea></label>' +
        '<label style="font-size:12px;opacity:.85;">Title (EN)<input type="text" data-dp-en-t style="' + fieldCss + 'margin-top:4px;"></label>' +
        '<label style="font-size:12px;opacity:.85;">Body (EN)<textarea rows="2" data-dp-en-b style="' + fieldCss + 'margin-top:4px;"></textarea></label>' +
        '<label style="font-size:12px;opacity:.85;">' + escapeHtml(T("Ссылка по тапу (необязательно)", "Link on tap (optional)")) + '<input type="url" data-dp-url placeholder="https://github.com/Leostrange/Leostryx/releases/latest" style="' + fieldCss + 'margin-top:4px;"></label>' +
        '<div data-dp-status style="font-size:12px;min-height:16px;opacity:.85;"></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">' +
          '<button type="button" data-dp-test style="padding:8px 12px;border-radius:8px;border:1px solid rgba(148,163,184,.3);background:rgba(148,163,184,.14);color:inherit;font-size:12.5px;cursor:pointer;">' + escapeHtml(T("Тест", "Test")) + '</button>' +
          '<button type="button" data-dp-clear style="padding:8px 12px;border-radius:8px;border:1px solid rgba(239,68,68,.4);background:rgba(239,68,68,.15);color:#fca5a5;font-size:12.5px;cursor:pointer;">' + escapeHtml(T("Снять активное", "Clear active")) + '</button>' +
          '<button type="button" data-dp-send style="padding:8px 14px;border-radius:8px;border:0;background:#2563eb;color:#fff;font-weight:600;font-size:12.5px;cursor:pointer;">' + escapeHtml(T("Отправить", "Publish")) + '</button>' +
        '</div>' +
      '</div>';

    var st = modal.querySelector("[data-dp-status]");
    var setSt = function (msg, color) { st.textContent = msg; st.style.color = color || "#cbd5e1"; };
    var val = function (sel) { var el = modal.querySelector(sel); return el ? String(el.value || "").trim() : ""; };

    function pushNotice(payload, label) {
      var pat = val("[data-dp-pat]");
      if (!pat) { setSt(T("Введите GitHub Token", "Enter GitHub Token"), "#fca5a5"); return; }
      try { localStorage.setItem(K_PAT, pat); } catch (_) {}
      setSt(T("Отправка…", "Publishing…"));
      fetch(API_URL, {
        headers: {
          "Authorization": "Bearer " + pat,
          "Accept": "application/vnd.github+json"
        }
      })
        .then(function (r) {
          if (r.status === 404) return null;
          if (!r.ok) throw new Error("GET HTTP " + r.status);
          return r.json();
        })
        .then(function (meta) {
          var body = {
            message: "notice: " + label,
            content: b64Utf8(JSON.stringify(payload, null, 2) + "\n"),
            branch: BRANCH
          };
          if (meta && meta.sha) body.sha = meta.sha;
          return fetch(API_URL, {
            method: "PUT",
            headers: {
              "Authorization": "Bearer " + pat,
              "Accept": "application/vnd.github+json",
              "Content-Type": "application/json"
            },
            body: JSON.stringify(body)
          });
        })
        .then(function (r) {
          if (!r.ok) {
            return r.json().catch(function () { return {}; }).then(function (ej) {
              throw new Error("PUT HTTP " + r.status + (ej && ej.message ? ": " + ej.message : ""));
            });
          }
          setSt(T("Опубликовано в notice.json!", "Published to notice.json!"), "#4ade80");
        })
        .catch(function (err) {
          setSt(T("Ошибка: ", "Error: ") + (err && err.message ? err.message : err), "#fca5a5");
        });
    }

    modal.querySelector("[data-dp-close]").addEventListener("click", function () { modal.remove(); });
    modal.addEventListener("click", function (ev) { if (ev.target === modal) modal.remove(); });
    modal.querySelector("[data-dp-test]").addEventListener("click", function () {
      var n = {
        active: true,
        id: "test-" + Date.now(),
        level: val("[data-dp-level]") || "info",
        maxBuild: 0,
        url: val("[data-dp-url]"),
        ru: { title: val("[data-dp-ru-t]") || "Тест Leostryx", body: val("[data-dp-ru-b]") || "Проверка уведомления разработчика" },
        en: { title: val("[data-dp-en-t]") || "Leostryx Test", body: val("[data-dp-en-b]") || "Developer broadcast preview" }
      };
      var t = pickText(n);
      postToShade(t.title, t.body, n.id, n.url, n.level);
      showInAppBanner(n, t);
      setSt(T("Локальный тест отправлен", "Local test sent"), "#4ade80");
    });
    modal.querySelector("[data-dp-clear]").addEventListener("click", function () {
      pushNotice({
        active: false, id: "", level: "info", minBuild: 0, maxBuild: 0, url: "",
        ts: new Date().toISOString(),
        ru: { title: "", body: "" }, en: { title: "", body: "" }
      }, "clear");
    });
    modal.querySelector("[data-dp-send]").addEventListener("click", function () {
      var id = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
      var payload = {
        active: true,
        id: id,
        level: val("[data-dp-level]") || "info",
        minBuild: 0,
        maxBuild: Number(val("[data-dp-maxbuild]") || 0) || 0,
        url: val("[data-dp-url]"),
        ts: new Date().toISOString(),
        ru: { title: val("[data-dp-ru-t]"), body: val("[data-dp-ru-b]") },
        en: { title: val("[data-dp-en-t]"), body: val("[data-dp-en-b]") }
      };
      if (!payload.ru.title && !payload.en.title) {
        setSt(T("Заполните заголовок хотя бы на одном языке", "Fill in at least one title"), "#fca5a5");
        return;
      }
      pushNotice(payload, payload.id);
    });

    (document.body || document.documentElement).appendChild(modal);
  }

  // Secret unlock: 7 rapid taps on the About version badge
  var tapCount = 0;
  var tapTimer = 0;
  document.addEventListener("click", function (ev) {
    var tgt = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
    if (!tgt || !tgt.closest) return;
    var about = tgt.closest("[data-about-section], .agy-about-host, .agy-about");
    if (!about) return;
    var isVer = !!tgt.closest("[data-agy-ver], .agy-about-ver") ||
      /\d+\.\d+\.\d+|build\s*\d+|версия|version/i.test(String(tgt.textContent || "").trim());
    if (!isVer) return;
    tapCount++;
    if (tapTimer) clearTimeout(tapTimer);
    tapTimer = setTimeout(function () { tapCount = 0; }, 2200);
    if (tapCount >= 7) {
      tapCount = 0;
      setDevUnlocked(true);
      mountAboutDevCard();
      openDevPublisher();
    }
  }, true);

  window.__agyNoticeCheck = checkNotice;
  window.__agyNoticeDevOpen = openDevPublisher;

  try {
    new MutationObserver(function () { mountToggle(); mountAboutDevCard(); }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}
  mountToggle();
  mountAboutDevCard();

  setTimeout(function () { checkNotice(false); }, 4500);
  setInterval(function () { checkNotice(false); }, CHECK_INTERVAL_MS);
})();
