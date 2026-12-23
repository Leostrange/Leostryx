/* Antigravity RU — small runtime fixes on top of the original 2.4.1 bundle.
 * Never moves or edits React-owned nodes; only adds its own fixed elements. */
(function () {
  "use strict";
  if (window.__agyRuFixes) return;
  window.__agyRuFixes = true;

  /* ---- Единый диспетчер DOM-мутаций (заменяет 12 subtree-MutationObserver) --- */
  var domBus = window.__agyDomBus || (function () {
    var childFrameCbs = [];
    var childMutCbs = [];
    var anyMutCbs = [];
    var frameScheduled = false;
    var dirtyWhileHidden = false;
    var started = false;

    function runChildFrames() {
      frameScheduled = false;
      if (document.hidden) { dirtyWhileHidden = true; return; }
      for (var i = 0; i < childFrameCbs.length; i++) {
        try { childFrameCbs[i](); } catch (_) {}
      }
    }
    function scheduleChildFrame() {
      if (frameScheduled) return;
      if (document.hidden) { dirtyWhileHidden = true; return; }
      frameScheduled = true;
      requestAnimationFrame(runChildFrames);
    }
    function ensureStarted() {
      if (started || typeof MutationObserver === "undefined") return;
      var target = document.documentElement;
      if (!target) return;
      started = true;
      try {
        new MutationObserver(function (records) {
          var childRecs = null;
          for (var i = 0; i < records.length; i++) {
            if (records[i].type === "childList") {
              if (!childRecs) childRecs = [];
              childRecs.push(records[i]);
            }
          }
          if (anyMutCbs.length) {
            for (var a = 0; a < anyMutCbs.length; a++) {
              try { anyMutCbs[a](records); } catch (_) {}
            }
          }
          if (childRecs) {
            for (var c = 0; c < childMutCbs.length; c++) {
              try { childMutCbs[c](childRecs); } catch (_) {}
            }
            if (childFrameCbs.length) scheduleChildFrame();
          }
        }).observe(target, { childList: true, characterData: true, subtree: true });
      } catch (_) {}
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden && dirtyWhileHidden) {
          dirtyWhileHidden = false;
          scheduleChildFrame();
        }
      });
    }
    return {
      onChildFrame: function (fn) {
        if (typeof fn !== "function") return;
        childFrameCbs.push(fn);
        ensureStarted();
      },
      onChildMutations: function (fn) {
        if (typeof fn !== "function") return;
        childMutCbs.push(fn);
        ensureStarted();
      },
      onAnyMutations: function (fn) {
        if (typeof fn !== "function") return;
        anyMutCbs.push(fn);
        ensureStarted();
      },
      scheduleChildFrame: scheduleChildFrame
    };
  })();
  window.__agyDomBus = domBus;

  /* ---- Баг 1: Восстановление маршрута после перезапуска ядра ---------------
   * restartCore() делает полный reload WebView → React монтируется на «/» (проекты).
   * Сохранённый href читаем ДО монтирования React (defer-скрипты выполняются
   * синхронно в порядке загрузки, React тоже defer — выполняется раньше нас,
   * но history.replaceState здесь меняет URL ДО рендера роутера). */
  try {
    var __agyNavRestore = localStorage.getItem("__agyNavRestore");
    if (__agyNavRestore) {
      var __agyNavData = JSON.parse(__agyNavRestore);
      if (__agyNavData && __agyNavData.ts && (Date.now() - __agyNavData.ts) < 300000 && __agyNavData.path) {
        // Относительные URL страницы должны резолвиться от корня ядра: после
        // replaceState на глубокий маршрут (/c/<uuid>/section/…) без <base>
        // ./generated/… уходит в /c/generated/…, ядро отдаёт HTML, и скрипты
        // падают с "Unexpected token '<'". index.html ставит <base> раньше нас,
        // это страховка для повторного выполнения/отдельной сборки.
        try {
          if (!document.querySelector("base")) {
            var __agyBase = document.createElement("base");
            __agyBase.setAttribute("href", "/");
            (document.head || document.documentElement).appendChild(__agyBase);
          }
        } catch (_) {}
        // replaceState до рендера роутера — React Router читает location при монтировании
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, "", __agyNavData.path);
        }
        // Запись оставляем: сорвавшаяся загрузка (ядро отдало HTML вместо
        // скрипта) лечится повторной загрузкой, и путь должен пережить её.
        // Удаляем только когда нужный маршрут действительно отрисовался.
        (function () {
          var tries = 0;
          var t = setInterval(function () {
            var cur = location.pathname + location.search + location.hash;
            var box = document.querySelector("[data-testid='agent-input-box']");
            if ((cur === __agyNavData.path && box) || ++tries > 60) {
              clearInterval(t);
              if (cur === __agyNavData.path && box) {
                try { localStorage.removeItem("__agyNavRestore"); } catch (_) {}
              }
            }
          }, 250);
        })();
      } else {
        localStorage.removeItem("__agyNavRestore");
      }
    }
  } catch (_) {}


  /* Локализация: этот слой дописывает поверх бандла элементы интерфейса,
     поэтому нужен собственный выбор строки RU/EN. Опираемся на тот же
     источник истины, что и остальные модули (window.__agyI18n), с откатом
     на AgyLang и язык системы. */
  function ruLang() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (e) {}
    try {
      var l = window.AgyLang && window.AgyLang.getLang && window.AgyLang.getLang();
      if (l === "ru") return true;
      if (l === "en") return false;
    } catch (e) {}
    return /^ru\b/i.test(navigator.language || "");
  }
  function T(r, e) { return ruLang() ? r : e; }
  window.__agyT = T;

  /* The two Gemini announcement cards are supplied by the core in English. */
  var announcementTranslations = {
    "Gemini 4 Carbon now available!": "Gemini 4 Carbon теперь доступна!",
    "Both Carbon and Argon are now included as part of the entire Gemini entitlement, so you can use them for much longer.": "Carbon и Argon теперь входят в общий лимит Gemini, поэтому ими можно пользоваться значительно дольше.",
    "Introducing Gemini 4 Neon": "Представляем Gemini 4 Neon",
    "Our best balance of intelligence, cost, and latency. Get building today with Neon.": "Оптимальный баланс возможностей, стоимости и скорости ответа. Начните работать с Neon уже сегодня.",
    "Notification Preferences": "Настройки уведомлений",
    "Choose whether to be notified when the agent needs your attention or completes a task.": "Выберите, получать ли уведомления, когда агенту требуется ваше внимание или когда он завершает задачу.",
    "Allow Gemini to notify you when the agent needs your attention or completes a task.": "Разрешите уведомления, когда агенту требуется ваше внимание или когда он завершает задачу."
  };
  function translateAnnouncements(root) {
    if (!ruLang() || !root || !root.isConnected) return;
    if (root.nodeType === Node.TEXT_NODE) {
      var replacement = announcementTranslations[root.nodeValue.trim()];
      if (replacement) root.nodeValue = replacement;
      return;
    }
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      var node = walker.currentNode;
      var translated = announcementTranslations[node.nodeValue.trim()];
      if (translated) node.nodeValue = translated;
    }
  }
  /* fix5 F1: hide the core's informational announcement cards
     ("Upgrade to Antigravity 2.41.1…", the Helium model card). On the
     phone they overlay the composer/bottom panel and stay visible over
     the plugins screen (photos 182354/182355). Match only announcement
     wording, never a bare model name, so the model selector's Helium
     row is untouched. Prefer clicking the card's own Dismiss/Закрыть
     (persists in the core, next card then gets hidden the same way);
     fall back to display:none on the card container. */
  var ANN_RE = /(Upgrade to Antigravity|Antigravity is now available|Introducing[^.]{0,40}Helium|Helium[^.]{0,80}(now available|available now|new model)|модел[ьи]\s+Helium|Helium\s+теперь)/i;
  function hideAnnouncementCard(textNode) {
    var el = textNode.parentElement;
    for (var depth = 0; el && depth < 9; depth++, el = el.parentElement) {
      if (el === document.body || el.id === "root") return;
      var r = el.getBoundingClientRect();
      if (r.width < 220 || r.height < 40 || r.height > 340) continue;
      var btns = el.querySelectorAll("button");
      var dismiss = null;
      for (var i = 0; i < btns.length; i++) {
        if (/^(dismiss|close|закрыть|скрыть|понятно|got it)$/i.test((btns[i].textContent || "").trim())) {
          dismiss = btns[i];
          break;
        }
      }
      var cs = getComputedStyle(el);
      var floating = cs.position === "fixed" || cs.position === "absolute";
      if (!dismiss && !floating) continue;
      if (el.dataset.agyAnnHidden === "1") return;
      el.dataset.agyAnnHidden = "1";
      if (dismiss) {
        try { dismiss.click(); } catch (_) {}
      }
      el.style.setProperty("display", "none", "important");
      return;
    }
  }
  function hideAnnouncements(root) {
    if (!root || !root.isConnected) return;
    var scope = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
    if (!scope || !scope.querySelectorAll) return;
    var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    var hits = [];
    while (walker.nextNode()) {
      if (ANN_RE.test(walker.currentNode.nodeValue || "")) hits.push(walker.currentNode);
    }
    hits.forEach(hideAnnouncementCard);
  }
  var annPending = new Set();
  var annRaf = 0;
  function flushAnnouncements() {
    annRaf = 0;
    annPending.forEach(function (node) {
      if (node && node.isConnected) {
        hideAnnouncements(node);
        translateAnnouncements(node);
      }
    });
    annPending.clear();
  }
  function queueAnnouncement(node) {
    if (!node) return;
    annPending.add(node);
    if (!annRaf) annRaf = requestAnimationFrame(flushAnnouncements);
  }
  domBus.onAnyMutations(function (changes) {
    for (var i = 0; i < changes.length; i++) {
      var change = changes[i];
      if (change.type === "characterData") {
        queueAnnouncement(change.target);
      } else if (change.addedNodes && change.addedNodes.length) {
        for (var j = 0; j < change.addedNodes.length; j++) {
          var node = change.addedNodes[j];
          if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
            queueAnnouncement(node);
          }
        }
      }
    }
  });
  hideAnnouncements(document.documentElement);
  translateAnnouncements(document.documentElement);

  // Apply the form surface directly to the card so sheet styles cannot override it.
  window.__agyPaintSettingsDialog = function (root) {
    var card = root.querySelector(".agy-settings-form");
    if (!card) return;
    var base = getComputedStyle(card).getPropertyValue("--background").trim();
    var light = document.documentElement.matches(".light,.theme-light") ||
      document.body.matches(".light,.theme-light");
    var rgb = parseColorToRgb(base, light ? { r: 235, g: 236, b: 241 } : { r: 36, g: 39, b: 58 });
    card.style.setProperty("background-color", "rgba(" + rgb.r + "," + rgb.g + "," + rgb.b + ",0.96)", "important");
  };

  /* ---- Themed In-App Dialogs (__agyAlert & __agyConfirm) -----------------
   * Replaces native Chromium alert() and confirm() dialogs with elegant
   * themed cards styled to match the active light/dark theme. */
  function createThemedDialog() {
    var old = document.getElementById("agy-themed-dialog");
    if (old) old.remove();
    var dlg = document.createElement("div");
    dlg.id = "agy-themed-dialog";
    dlg.style.cssText = "position:fixed;inset:0;z-index:2147483640;background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;";
    return dlg;
  }

  function agyAlert(msg, title, onClose) {
    try {
      var dlg = createThemedDialog();
      var safeTitle = title ? String(title) : "";
      var safeMsg = String(msg || "");
      dlg.innerHTML =
        '<div class="agy-themed-dialog-card" style="box-sizing:border-box;background:var(--card, #1c1c1e);color:var(--foreground, #eee);border:none;border-radius:18px;padding:20px;width:min(100%,420px);box-shadow:var(--agy-glass-shadow, 0 16px 40px rgba(0,0,0,.5));display:flex;flex-direction:column;gap:14px;">' +
          (safeTitle ? '<div style="font-weight:600;font-size:15px;color:var(--foreground,#eee);">' + safeTitle + '</div>' : '') +
          '<div style="font-size:13.5px;line-height:1.45;color:var(--foreground,#ddd);white-space:pre-wrap;word-break:break-word;">' + safeMsg + '</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">' +
            '<button type="button" class="agy-dialog-ok" style="background:var(--primary, #0b84ff);color:#fff;border:none;border-radius:10px;padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer;">OK</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(dlg);
      var btnOk = dlg.querySelector(".agy-dialog-ok");
      if (btnOk) btnOk.focus();
      var close = function () {
        try { dlg.remove(); } catch (_) {}
        if (typeof onClose === "function") onClose();
      };
      if (btnOk) btnOk.onclick = close;
      dlg.onclick = function (e) { if (e.target === dlg) close(); };
    } catch (_) {
      try { nativeAlert(msg); } catch (__) {}
    }
  }

  function agyConfirm(msg, onOk, title, onCancel) {
    try {
      var dlg = createThemedDialog();
      var safeTitle = title ? String(title) : "";
      var safeMsg = String(msg || "");
      dlg.innerHTML =
        '<div class="agy-themed-dialog-card" style="box-sizing:border-box;background:var(--card, #1c1c1e);color:var(--foreground, #eee);border:none;border-radius:18px;padding:20px;width:min(100%,420px);box-shadow:var(--agy-glass-shadow, 0 16px 40px rgba(0,0,0,.5));display:flex;flex-direction:column;gap:14px;">' +
          (safeTitle ? '<div style="font-weight:600;font-size:15px;color:var(--foreground,#eee);">' + safeTitle + '</div>' : '') +
          '<div style="font-size:13.5px;line-height:1.45;color:var(--foreground,#ddd);white-space:pre-wrap;word-break:break-word;">' + safeMsg + '</div>' +
          '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:4px;">' +
            '<button type="button" class="agy-dialog-cancel" style="background:var(--muted, #2a2a2e);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.3));border-radius:10px;padding:8px 16px;font-size:13px;font-weight:500;cursor:pointer;">' + T("Отмена", "Cancel") + '</button>' +
            '<button type="button" class="agy-dialog-ok" style="background:var(--primary, #0b84ff);color:#fff;border:none;border-radius:10px;padding:8px 18px;font-size:13px;font-weight:600;cursor:pointer;">' + T("Подтвердить", "Confirm") + '</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(dlg);
      var btnCancel = dlg.querySelector(".agy-dialog-cancel");
      var btnOk = dlg.querySelector(".agy-dialog-ok");
      if (btnOk) btnOk.focus();
      var close = function (confirmed) {
        try { dlg.remove(); } catch (_) {}
        if (confirmed) {
          if (typeof onOk === "function") onOk();
        } else {
          if (typeof onCancel === "function") onCancel();
        }
      };
      if (btnCancel) btnCancel.onclick = function () { close(false); };
      if (btnOk) btnOk.onclick = function () { close(true); };
      dlg.onclick = function (e) { if (e.target === dlg) close(false); };
    } catch (_) {
      try { if (nativeConfirm(msg) && typeof onOk === "function") onOk(); } catch (__) {}
    }
  }

  var nativeAlert = window.alert ? window.alert.bind(window) : function () {};
  var nativeConfirm = window.confirm ? window.confirm.bind(window) : function () { return true; };
  window.__agyAlert = agyAlert;
  window.__agyConfirm = agyConfirm;
  window.alert = function (msg) { agyAlert(msg); };

  /* ---- Dynamic Theme-Adaptive Glass Variables ----------------------------
   * Reads the active theme tokens (--background, --foreground) directly from
   * document.documentElement (which main.js updates on theme switch) and sets
   * precise RGBA glass tokens for all menus, dropdowns, and popups.
   * Supports Default Dark, Default Light, and ALL theme presets (Dracula,
   * Catppuccin, One Dark, Monokai, Tokyo Night, Gruvbox, etc.). */
  function parseColorToRgb(str, fallback) {
    if (!str || typeof str !== "string") return fallback;
    str = str.trim();
    if (str.startsWith("#")) {
      var raw = str.slice(1);
      if (raw.length === 3) raw = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
      if (raw.length === 6) {
        var num = parseInt(raw, 16);
        if (!isNaN(num)) return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
      }
      return fallback;
    }
    var m = str.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10) };
    }
    var spaceM = str.match(/^(\d+)\s+(\d+)\s+(\d+)$/);
    if (spaceM) {
      return { r: parseInt(spaceM[1], 10), g: parseInt(spaceM[2], 10), b: parseInt(spaceM[3], 10) };
    }
    return fallback;
  }

  var lastGlassBg = "";
  var lastGlassFg = "";
  var lastGlassDark = null;
  var lastGlassPrimary = "";

  function updateGlassTheme() {
    var doc = document.documentElement;
    var body = document.body;
    if (!doc) return;
    var bg = (doc.style && doc.style.getPropertyValue("--background")) || "";
    var fg = (doc.style && doc.style.getPropertyValue("--foreground")) || "";
    var primary = (doc.style && doc.style.getPropertyValue("--primary")) || "";
    if (!bg) {
      try { bg = getComputedStyle(doc).getPropertyValue("--background") || ""; } catch (e) {}
    }
    if (!fg) {
      try { fg = getComputedStyle(doc).getPropertyValue("--foreground") || ""; } catch (e) {}
    }
    if (!primary) {
      try { primary = getComputedStyle(doc).getPropertyValue("--primary") || ""; } catch (e) {}
    }

    /* agyBrandConfig НЕ перебивает --primary: акцент бренда красит ТОЛЬКО
       лого/иконки/сплэшскрин (agy_brand.js applyColor()), а --primary
       берётся напрямую из выбранного пресета темы (Dracula, Monokai и т.д.) */

    bg = bg.trim();
    fg = fg.trim();

    // Надёжное определение тёмной/светлой темы:
    // 1. Проверяем классы document.body (main.js переключает theme-light / theme-dark именно на body)
    // 2. Вычисляем яркость фона (lum < 128)
    var isLight = !!(body && (body.classList.contains("theme-light") || body.classList.contains("light")));
    var isDarkExplicit = !!(body && (body.classList.contains("dark") || body.classList.contains("theme-dark") || body.classList.contains("dark-theme")));
    var tempBgRgb = parseColorToRgb(bg, { r: 24, g: 24, b: 28 });
    var lum = (tempBgRgb.r * 299 + tempBgRgb.g * 587 + tempBgRgb.b * 114) / 1000;
    var isDark = isLight ? false : (isDarkExplicit ? true : lum < 128);

    // Синхронизируем documentElement.classList со значением темы, чтобы CSS-селекторы html.light и html.dark работали безупречно
    doc.classList.toggle("dark", isDark);
    doc.classList.toggle("light", !isDark);

    primary = primary.trim() || (isDark ? "#a3e635" : "#0b84ff");

    if (bg === lastGlassBg && fg === lastGlassFg && isDark === lastGlassDark && primary === lastGlassPrimary) return;
    lastGlassBg = bg;
    lastGlassFg = fg;
    lastGlassDark = isDark;
    lastGlassPrimary = primary;

    var bgRgb = parseColorToRgb(bg, isDark ? { r: 24, g: 24, b: 28 } : { r: 255, g: 255, b: 255 });
    var fgRgb = parseColorToRgb(fg, isDark ? { r: 220, g: 220, b: 220 } : { r: 20, g: 20, b: 20 });

    // fix5 F6: в стандартной тёмной теме поверхность была ровно цветом
    // фона (alpha 0.96) и сливалась со страницей (фото 182359/182360).
    // Теперь тёмная поверхность заметно светлее фона (подмесь к белому),
    // а все списки/окна чуть прозрачнее по пожеланию автора: alpha 0.93
    // обычная, 0.97 плотная. Без обводки (канон), отделение — тоном+тенью.
    var sR = bgRgb.r;
    var sG = bgRgb.g;
    var sB = bgRgb.b;
    /* fix11 (video 2026-12-21 п.2/3/5/6): settings dropdowns were
       readable through (hex codes, block text) in Tokyo Night.
       Canon now: dense opaque surface, no outline. Ordinary surface
       0.98, dense fully opaque below. */
    var alpha = 0.98;
    if (isDark) {
      var lift = 0.10;
      sR = sR * (1 - lift) + 255 * lift;
      sG = sG * (1 - lift) + 255 * lift;
      sB = sB * (1 - lift) + 255 * lift;
    } else {
      var accent = parseColorToRgb(primary, { r: 11, g: 132, b: 255 });
      var wash = 0.06;
      sR = sR * (1 - wash) + accent.r * wash;
      sG = sG * (1 - wash) + accent.g * wash;
      sB = sB * (1 - wash) + accent.b * wash;
    }
    var surface = "rgba(" + Math.round(sR) + ", " + Math.round(sG) + ", " +
      Math.round(sB) + ", " + alpha + ")";
    /* Плотная поверхность списков: тёмные — ещё светлее обычной, alpha
       0.97; OLED — почти чёрная; светлые — белая 0.97. */
    var surfaceDense = isDark
      ? ((doc.classList.contains("theme-oled") || (body && body.classList.contains("theme-oled")))
          ? "rgb(10, 10, 12)"
          : "rgb(" + Math.min(255, Math.round(sR * 1.06 + 6)) + ", " +
                     Math.min(255, Math.round(sG * 1.06 + 6)) + ", " +
                     Math.min(255, Math.round(sB * 1.10 + 10)) + ")")
      : "rgb(255, 255, 255)";
    var surfaceOpaque = surfaceDense;

    var border = "color-mix(in srgb, " + primary + " " + (isDark ? "26%" : "25%") + ", " + (isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(0, 0, 0, 0.14)") + ")";
    var hover = "color-mix(in srgb, " + primary + " " + (isDark ? "15%" : "14%") + ", transparent)";
    var active = "color-mix(in srgb, " + primary + " " + (isDark ? "26%" : "24%") + ", transparent)";
    // fix4 C8: NO 0 0 0 1px ring — that ring was the thin blue outline
    // still visible on every menu/sheet in fix3 screenshots (canon: no
    // outline at all). Depth comes from the soft shadow only.
    var shadow = isDark
      ? "0 18px 46px -6px rgba(0, 0, 0, 0.55)"
      : "0 14px 38px -4px rgba(0, 0, 0, 0.16)";

    /* fix7 (video 03:10): theme switch painted black frames while
       --background swapped. Pin the page background inline to the
       resolved theme colour; it persists across the var swap and is
       updated here on every real theme change. The native WebView
       repaint itself is outside the web layer. */
    if (bg) {
      try {
        var pageBg = "rgb(" + bgRgb.r + "," + bgRgb.g + "," + bgRgb.b + ")";
        doc.style.setProperty("background-color", pageBg, "important");
        if (body) body.style.setProperty("background-color", pageBg, "important");
      } catch (_) {}
    }
    [doc, body].forEach(function (el) {
      if (!el || !el.style) return;
      el.style.setProperty("--agy-glass-surface", surface, "important");
      el.style.setProperty("--agy-glass-surface-dense", surfaceDense, "important");
      el.style.setProperty("--agy-glass-surface-opaque", surfaceOpaque, "important");
      el.style.setProperty("--agy-menu-bg", surface, "important");
      el.style.setProperty("--agy-glass-border", border, "important");
      el.style.setProperty("--agy-glass-item-hover", hover, "important");
      el.style.setProperty("--agy-glass-item-active", active, "important");
      el.style.setProperty("--agy-glass-shadow", shadow, "important");
      el.style.setProperty("--popover", surface, "important");
    });
  }
  window.__agyUpdateGlassTheme = updateGlassTheme;
  updateGlassTheme();
  if (typeof MutationObserver !== "undefined") {
    try {
      var themeObs = new MutationObserver(updateGlassTheme);
      if (document.documentElement) {
        themeObs.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["style", "class"]
        });
      }
      if (document.body) {
        themeObs.observe(document.body, {
          attributes: true,
          attributeFilter: ["style", "class"]
        });
      }
    } catch (_) {}
  }


  /* ---- Usage: "Refreshing…" without changing the panel height ----------
   * 2.4.1 inserts a status row (+ separator) above the quota list while it
   * refreshes, so the sheet grows and then shrinks. agy_ru.css hides that row;
   * here we mirror its presence as a small spinner pinned to the right end of
   * the sheet header (the row with "‹ Usage"). */
  var ROW_SEL = '[data-testid="model-quota-refreshing"]';
  var badge = null;
  var raf = 0;

  function inlineRow() {
    // Only the inline variant (the empty-state one is a tall flex-col block
    // that IS the content and stays as it is).
    var rows = document.querySelectorAll(ROW_SEL);
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i].classList.contains("flex-col") && rows[i].getClientRects().length === 0) return rows[i];
    }
    return null;
  }

  function headerFor(row) {
    // The scroll list is the row's parent; the header is the nearest preceding
    // block above it that starts higher on screen inside the same sheet.
    var list = row.parentElement;
    if (!list) return null;
    var listTop = list.getBoundingClientRect().top;
    var node = list;
    for (var depth = 0; node && depth < 6; depth++) {
      var prev = node.previousElementSibling;
      while (prev) {
        var r = prev.getBoundingClientRect();
        if (r.height > 16 && r.bottom <= listTop + 2 && r.width > 120) return prev;
        prev = prev.previousElementSibling;
      }
      node = node.parentElement;
    }
    return null;
  }

  function label() {
    var lang = "";
    try { lang = (window.AgyLang && window.AgyLang.getLang()) || ""; } catch (e) {}
    if (lang === "system" || !lang) lang = /^ru\b/i.test(navigator.language || "") ? "ru" : "en";
    return lang === "ru" ? "Обновление…" : "Refreshing…";
  }

  function place() {
    raf = 0;
    var row = inlineRow();
    var header = row && headerFor(row);
    if (!header) {
      if (badge) badge.style.display = "none";
      return;
    }
    if (!badge) {
      badge = document.createElement("div");
      badge.className = "agy-usage-refreshing";
      badge.setAttribute("role", "status");
      badge.setAttribute("aria-live", "polite");
      badge.innerHTML = '<span class="agy-usage-spin" aria-hidden="true"></span><span class="agy-usage-text"></span>';
      document.body.appendChild(badge);
    }
    badge.querySelector(".agy-usage-text").textContent = label();
    var r = header.getBoundingClientRect();
    badge.style.display = "flex";
    badge.style.top = Math.round(r.top) + "px";
    badge.style.height = Math.round(r.height) + "px";
    badge.style.right = Math.max(12, Math.round(window.innerWidth - r.right + 16)) + "px";
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(place); }

  function start() {
    domBus.onChildFrame(place);
    window.addEventListener("resize", schedule, { passive: true });
    document.addEventListener("scroll", schedule, { passive: true, capture: true });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });

  /* ---- Composer focus stability --------------------------------------------
   * Tapping toolbar controls (+, model selector, shield, mic, subagent) must NOT
   * steal focus or cause unwanted keyboard opening when closed, but user focus
   * on the editor must NEVER be blocked, rejected or blurred. */
  var BOX = "[data-testid='agent-input-box']";
  var CONTROL_BUTTONS = "[data-testid^='model-selector'],[aria-label='Add context'],[aria-label='Добавить контекст']," +
                        "#agy-subagent-btn,.agy-shield-btn,[data-testid='model-selector-trigger']";

  function isEditor(el) {
    return !!(el && el.nodeType === 1 && el.closest && el.closest(BOX) &&
      (el.isContentEditable || el.tagName === "TEXTAREA" || el.getAttribute("contenteditable") === "true"));
  }

  var toolbarSuppressFocusUntil = 0;
  function suppressComposerAutofocus(ms) {
    toolbarSuppressFocusUntil = Date.now() + (ms || 600);
    var ed = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true']");
    if (ed && document.activeElement === ed) {
      try { ed.blur(); } catch (_) {}
    }
    var ae = document.activeElement;
    if (ae && isEditor(ae)) {
      try { ae.blur(); } catch (_) {}
    }
  }

  // При клике на кнопки панели управления (модель, добавить контекст, щит, субагенты), если открывается меню,
  // убираем фокус с редактора и блокируем паразитный автофокус, чтобы меню отобразилось без открытой клавиатуры.
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    if (!t || !t.closest) return;
    var btn = t.closest(CONTROL_BUTTONS) || t.closest("[data-testid^='model-selector'],[aria-label*='context'],[aria-label*='контекст'],[data-testid='model-selector-trigger'],.agy-add-context-menu,[role='menu'],[data-select-popup]");
    if (btn) {
      suppressComposerAutofocus(700);
    }
  }, true);

  /* Защита от паразитного автофокуса клавиатуры при открытии и выборе в меню */
  document.addEventListener("focusin", function (e) {
    if (Date.now() < toolbarSuppressFocusUntil) {
      var t = e.target;
      if (t && isEditor(t)) {
        try { t.blur(); } catch (_) {}
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        e.preventDefault();
      }
    }
  }, true);

  /* Проблема 6: клик по селектору моделей не должен ставить фокус.
     preventDefault на mousedown убирает захват фокуса кнопкой, но НЕ блокирует
     click (в отличие от pointerdown), поэтому меню моделей продолжит открываться. */
  document.addEventListener("mousedown", function (e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : null;
    if (!t || !t.closest) return;
    if (t.closest("[data-testid^='model-selector'],[data-testid='model-selector-trigger'],[aria-label*='context'],[aria-label*='контекст']")) {
      suppressComposerAutofocus(700);
      try { e.preventDefault(); } catch (_) {}
    }
  }, true);

  // Клик в область редактора передаёт фокус; клики по кнопкам/панели инструментов клавиатуру не вызывают
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : null;
    if (!t || !t.closest) return;
    var box = t.closest(BOX);
    if (!box) return;
    if (t.closest("button,[role='button'],input,select,textarea,.agy-shield-btn,.agy-ctx-circle-btn,.agy-input-expand-btn,[data-testid='input-expand-toggle'],#agy-subagent-btn,[data-testid='input-attachment']")) {
      suppressComposerAutofocus(600);
      return;
    }
    var ed = box.querySelector("[contenteditable='true']");
    if (ed && (t === ed || ed.contains(t))) {
      toolbarSuppressFocusUntil = 0;
      if (document.activeElement !== ed) {
        try { ed.focus({ preventScroll: true }); } catch (_) { try { ed.focus(); } catch (__) {} }
      }
    }
  }, true);

  /* ---- Focus allowed again once an attachment is really added --- */
  domBus.onChildMutations(function (list) {
    for (var i = 0; i < list.length; i++) {
      var added = list[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        var n = added[j];
        if (n.nodeType === 1 && (n.matches("[data-testid='input-attachment']") || n.querySelector("[data-testid='input-attachment']"))) {
          setTimeout(focusEditor, 120);
          return;
        }
      }
    }
  });

  /* ---- Focus the chat input (after an action / after an attachment) ------ */
  function focusEditor() {
    var box = document.querySelector(BOX);
    if (!box) return;
    var el = box.querySelector("[contenteditable='true']");
    if (!el || box.contains(document.activeElement)) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (_) {} }
  }

  /* ---- Attach: Media must be as fast as Folder ---------------------------
   * `Folder` creates a *bare* <input type=file> (no accept) and Chromium hands
   * it to DocumentsUI at once. `Media` reuses the composer input; if that input
   * carries a long accept list (~80 MIME entries) the WebView resolves every
   * entry before the chooser is created — that is the visible delay.
   * The fix lives in the bundle (`generated/main.js`: PYb is the wildcard MIME),
   * so normally nothing is intercepted here. This listener is only a safety net
   * for a bundle update that brings the heavy list back: collapse `accept` to the
   * wildcard MIME and let the native path run unchanged.
   *
   * IMPORTANT: never preventDefault / stopPropagation on this click. React's
   * onClick is what calls input.click(); cancelling it (the old fast-picker
   * workaround did exactly that) leaves the dialog closed when the synthetic
   * picker fails, which is worse than the delay it tried to remove.
   * MainActivity.onShowFileChooser ignores `accept` entirely (always
   * ACTION_OPEN_DOCUMENT + ALLOW_MULTIPLE), so both entries behave identically. */
  function composerFileInput() {
    var box = document.querySelector(BOX) || document;
    var list;
    try { list = box.querySelectorAll("input[type='file']"); } catch (e) { return null; }
    for (var i = 0; i < list.length; i++) {
      if (!list[i].hasAttribute("webkitdirectory")) return list[i];
    }
    return null;
  }

  var MEDIA_LABEL = /^(Media|Медиа)$/;
  var ACTION_LABEL = /^(Mentions|Actions|Browser|Упоминания|Действия|Браузер)$/;

  function menuItemOf(el) {
    if (!el || !el.closest) return null;
    return el.closest("[role='menuitem'],[role='option']") ||
      el.closest("[role='menu'] button,[data-testid='bottom-sheet'] button");
  }

  document.addEventListener("click", function (e) {
    var item = menuItemOf(e.target);
    if (!item) return;
    var label = (item.textContent || "").trim();
    if (MEDIA_LABEL.test(label)) {
      var target = composerFileInput();
      var accept = target ? (target.getAttribute("accept") || "").trim() : "";
      if (accept.length > 40 && accept !== "*/*") {
        /* Heavy MIME list came back (bundle update): drop it. The native
           chooser ignores accept, so this only removes the pre-dialog stall. */
        target.setAttribute("accept", "*/*");
      }
      return;
    }
    /* Mentions / Actions / Browser insert a chip — the user types next, so the
       keyboard must come back without an extra tap. */
    if (ACTION_LABEL.test(label)) setTimeout(focusEditor, 140);
  }, true);

  /* ---- Chat input repaint nudge (No scroll jiggle) ------------------------ */
  /* `conversation-view` must never scroll: it is the flex column that holds the
   * message list AND the composer as siblings, so Chromium uses it to reveal the
   * caret when the keyboard opens, dragging the whole chat up ("detached" bug).
   * The only real scroller is `autoscroll-viewport` (the message list), which
   * does not contain the caret, so it is never auto-scrolled by the IME.
   * agy_ru.css already forces `overflow:hidden` here; this pins the offset in
   * case something else nudged it (and neutralises a stale pan on keyboard
   * open/close). Safe to run always — it is a no-op once the offset is 0. */
  var CONVO = "[data-testid='conversation-view']";
  function pinConvoScroll() {
    var list;
    try { list = document.querySelectorAll(CONVO); } catch (e) { return; }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.scrollTop) el.scrollTop = 0;
      if (el.scrollLeft) el.scrollLeft = 0;
    }
  }
  document.addEventListener("scroll", function (e) {
    var t = e.target;
    if (t && t.matches && t.matches(CONVO)) pinConvoScroll();
  }, { capture: true, passive: true });

  function nudge() {
    pinConvoScroll();
    var box = document.querySelector(BOX);
    if (!box || !box.contains(document.activeElement)) return;
    compositingAncestors(document.activeElement || box).forEach(repaint);
  }
  function nudgeSeries() { [120, 350, 700].forEach(function (ms) { setTimeout(nudge, ms); }); }

  /* Whole-page repaint after returning from a system window */
  var OVERLAY_SEL = '[role="menu"],[role="listbox"],[role="dialog"],[data-select-popup],' +
    '[data-radix-popper-content-wrapper],.typeahead-popover,#typeahead-menu,' +
    '[data-testid="bottom-sheet"],[class*="animate-slideIn"],[class*="animate-in"],.z-\\[6000\\]';
  function repaintOverlays() {
    var nodes;
    try { nodes = document.querySelectorAll(OVERLAY_SEL); } catch (e) { return; }
    for (var i = 0; i < nodes.length; i++) repaint(nodes[i]);
  }
  function nudgePage() {
    repaintOverlays();
    var ae = document.activeElement;
    if (ae && ae !== document.body) compositingAncestors(ae).forEach(repaint);
  }
  var pageTimers = [];
  function nudgePageSeries() {
    pageTimers.forEach(clearTimeout);
    pageTimers = [0, 150, 400, 800].map(function (ms) { return setTimeout(nudgePage, ms); });
  }

  /* Settings / Providers inputs live inside the settings panel, which is a
   * transformed (animated) subtree with its own scroll container and compositing
   * layer. Toggling body opacity does not force that layer to repaint, so the
   * keyboard can leave a black overlay over the fields. Repaint the field's own
   * scroll ancestor directly (a 1px scroll jiggle + an opacity/transform no-op). */
  function scrollAncestor(el) {
    for (var p = el && el.parentElement; p; p = p.parentElement) {
      var cs;
      try { cs = getComputedStyle(p); } catch (e) { continue; }
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 2) return p;
    }
    return document.scrollingElement || document.documentElement;
  }
  // Ancestors that sit on their own compositing layer (transform/filter/opacity/
  // fixed) — on this WebView the keyboard can leave that layer's texture black,
  // and only repainting THAT layer clears it.
  function compositingAncestors(el) {
    var out = [];
    for (var p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
      var cs; try { cs = getComputedStyle(p); } catch (e) { continue; }
      if ((cs.transform && cs.transform !== "none") || (cs.filter && cs.filter !== "none") ||
          (cs.backdropFilter && cs.backdropFilter !== "none") || /transform|opacity/.test(cs.willChange || "") ||
          (cs.opacity && cs.opacity !== "1") || cs.position === "fixed" || cs.position === "sticky") out.push(p);
    }
    return out;
  }
  /* Clear the black GPU texture on an ALREADY-compositing element by forcing it
   * to re-rasterize. A brief opacity delta does this; 0.999 for two frames is
   * imperceptible. CRITICAL: only call this on an element that is ALREADY its own
   * compositing layer (transform/filter/opacity/fixed). Never on <body> or a big
   * content scroller — toggling opacity there restructures child layers and makes
   * them flash black ("черные пятна"). That is why the earlier broad version was
   * wrong: here we repaint ONLY the specific layer that blacked out. */
  // Do not mutate compositing transforms on live app layers. Concurrent
  // repaint timers can overwrite an animation or change stacking order.
  function repaint(n) { if (n) void n.offsetWidth; }
  function revealProviderField(el) {
    if (!el || !el.isConnected || document.activeElement !== el) return;
    var rect = el.getBoundingClientRect();
    var vv = window.visualViewport;
    var bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    var top = vv ? vv.offsetTop : 0;
    if (rect.bottom > bottom - 12 || rect.top < top + 12) {
      try { el.scrollIntoView({block: "center", behavior: "auto"}); } catch (e) {}
    }
  }
  function revealProviderSeries(el) {
    fieldTimers.forEach(clearTimeout);
    fieldTimers = [0, 120, 300, 600].map(function (ms) { return setTimeout(function () { revealProviderField(el); }, ms); });
  }
  function nudgeField(el) {
    if (!el || !el.isConnected) return;
    try { el.scrollIntoView({ block: "center", behavior: "auto" }); } catch (e) {}
    // Compositing-safe: jiggle the scroll container by 1px (keeps the field above
    // the keyboard, re-rasterizes without layer changes).
    var sc = scrollAncestor(el);
    try { var top = sc.scrollTop; sc.scrollTop = top + 1; sc.scrollTop = top; } catch (e) {}
    // Clear the black texture ONLY on the containers that are already their own
    // compositing layer (the settings panel / popover). NOT body, NOT the scroll
    // container — repainting those causes the flashing black spots.
    compositingAncestors(el).forEach(repaint);
  }
  var fieldTimers = [];
  function nudgeFieldSeries(el) {
    fieldTimers.forEach(clearTimeout);
    fieldTimers = [0, 120, 300, 600, 1100, 1800].map(function (ms) { return setTimeout(function () { nudgeField(el); }, ms); });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      nudgePageSeries();
    }
  });

  /* Slash / mention list: show every item without an inner scroll (Out27),
   * compact rows, kept right above the input box. */
  // One viewport budget for the chat, the editable draft and the actions list.
  // The native WebView already excludes Android's navigation bar.
  /* Чипы «Добавить контекст» (Действия/Браузер): крестик удаления в main.js
   * (xVd) — can-hover:opacity-0 + h-3, на тач-WebView невидим и непопадаем.
   * Делаем его всегда видимым, статичным и с нормальной зоной тапа, как уже
   * сделано для input-attachment-remove в CSS. */
  (function chipRemoveStyle() {
    if (document.getElementById("agy-chip-remove-css")) return;
    var st = document.createElement("style");
    st.id = "agy-chip-remove-css";
    st.textContent =
      "[data-testid='attached-context-pill']{display:inline-flex!important;align-items:center;gap:2px;overflow:visible!important}" +
      "[data-testid='attached-context-pill-remove']{position:static!important;opacity:1!important;" +
      "display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 auto;" +
      "width:26px!important;height:26px!important;min-width:26px;min-height:26px;padding:0!important;" +
      "border-radius:999px;pointer-events:auto!important;touch-action:manipulation;z-index:2}" +
      "[data-testid='attached-context-pill-remove'] svg{width:14px!important;height:14px!important}" +
      "[data-testid='input-attachment-remove']{opacity:1!important;pointer-events:auto!important;touch-action:manipulation}";
    (document.head || document.documentElement).appendChild(st);
  })();

  function fitComposerViewport() {
    var views = document.querySelectorAll('[data-testid="conversation-view"]');
    var viewport = window.visualViewport;
    /* Клавиатура закрыта (visualViewport снова во всю высоту / нет фокуса
     * в редакторе): сбрасываем переменную, а не оставляем уменьшенную
     * высоту от открытой клавиатуры — иначе под композером остаётся
     * чёрный прямоугольник (conversation-view обрезан max-height). */
    var ae = document.activeElement;
    var editing = !!(ae && ae !== document.body && ae.matches &&
      ae.matches("input:not([type='checkbox']):not([type='radio']),textarea,[contenteditable='true']"));
    var kbClosed = !viewport || viewport.height >= window.innerHeight * 0.85 || !editing;
    if (kbClosed && (!viewport || viewport.height >= window.innerHeight * 0.85)) {
      for (var j = 0; j < views.length; j++) {
        views[j].style.removeProperty("--agy-chat-visible-height");
      }
      return;
    }
    var visibleBottom = viewport
      ? Math.min(document.documentElement.clientHeight, viewport.offsetTop + viewport.height)
      : document.documentElement.clientHeight;
    for (var i = 0; i < views.length; i++) {
      var bounds = views[i].getBoundingClientRect();
      if (!bounds.width) continue;
      var limit = Math.max(0, Math.floor(visibleBottom - bounds.top)) + "px";
      if (views[i].style.getPropertyValue("--agy-chat-visible-height") !== limit) {
        views[i].style.setProperty("--agy-chat-visible-height", limit);
      }
    }
  }

  function fitTypeahead() {
    var menu = document.getElementById("typeahead-menu");
    var box = document.querySelector(BOX);
    if (!menu || !box || !box.closest('[data-testid="conversation-view"]')) return;
    menu.classList.add("agy-typeahead");
    var anchor = box.querySelector('[data-testid="input-attachment"]') || box;
    var chat = box.closest('[data-testid="conversation-view"]');
    var viewport = window.visualViewport;
    var top = Math.max(chat.getBoundingClientRect().top, viewport ? viewport.offsetTop : 0) + 4;
    var edge = anchor.getBoundingClientRect().top - 6;
    var available = Math.max(0, Math.floor(edge - top));
    menu.style.setProperty("max-height", "min(42vh, 260px, " + available + "px)", "important");
    var list = menu.querySelector("ul,[role=listbox]");
    if (list && list !== menu) {
      list.style.setProperty("max-height", "min(42vh, 250px, " + Math.max(0, available - 10) + "px)", "important");
      list.style.setProperty("overflow-y", "auto", "important");
    }
    menu.style.setProperty("top", Math.round(Math.max(top, edge - menu.getBoundingClientRect().height) + window.pageYOffset) + "px", "important");
  }
  /* Popovers / menus (projects "+", filter, …): narrow vertical cards like
   * Out27 — width by content, and the current value shown next to a row with
   * a submenu ("Group by  Project >") is hidden: it is visible in the submenu. */
  function fitPopups() {
    var ps = document.querySelectorAll("[class*='animate-slideIn']");
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (p.closest("[data-testid^='model-selector']") || p.querySelector("[data-testid^='model-selector'],[data-testid='model-quota-refreshing']")) continue;
      if (p.matches("[data-select-popup],[role='listbox'],[role='menu']")) continue;   // menus keep their own width   // selects keep trigger width
      if (p.hasAttribute("data-agy-color-picker") || p.querySelector("[data-agy-color-picker]")) continue;   // fix14 п.1: picker geometry is set by fitColorPicker()
      if (p.querySelector("input,textarea,[contenteditable='true']")) continue;
      p.style.setProperty("width", "max-content", "important");
      p.style.setProperty("min-width", "0", "important");
      p.style.setProperty("max-width", "min(240px, calc(100vw - 16px))", "important");
      var rows = p.querySelectorAll("button,[role='menuitem'],.main-row-trigger");
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var texts = [];
        for (var c = 0; c < row.children.length; c++) {
          var ch = row.children[c];
          if (ch.tagName !== "svg" && (ch.textContent || "").trim()) texts.push(ch);
        }
        if (texts.length < 2 || !row.querySelector("svg")) continue;
        for (var t = 1; t < texts.length; t++) {
          if (/text-(muted|secondary)-foreground/.test(texts[t].className || "") || texts[t].querySelector("[class*='text-muted'],[class*='text-secondary']") || t === texts.length - 1) {
            texts[t].style.setProperty("display", "none", "important");
          }
        }
      }
    }
  }
  /* Позиционирование всплывающих окон и списков из архива 03_popup_positioning_engine.js:
   * Защита от вылета за правый и левый край экрана без ломки ширины и геометрии Base UI. */
  function compactPoppers() {
    var popups = document.querySelectorAll(
      "[role='menu'], [class*='animate-slideIn']:not([data-select-popup])"
    );
    var viewW = (window.visualViewport && window.visualViewport.width) || window.innerWidth;
    for (var i = 0; i < popups.length; i++) {
      var popup = popups[i];
      if (popup.closest("[data-testid*='model-selector']") || popup.matches("[data-select-popup]") || popup.closest("[data-select-popup]") || popup.closest("[data-radix-popper-content-wrapper]") || popup.closest(".z-\\[6000\\]")) continue;
      /* fix14 п.1/3: colour picker and Fork submenu are placed by the
         fix14 fitters below (fixed wrapper); shifting style.left here
         would fight them. */
      if (popup.hasAttribute("data-agy-color-picker") || popup.querySelector("[data-agy-color-picker]") ||
          popup.dataset.agyFix14Fork === "1") continue;
      var rect = popup.getBoundingClientRect();
      if (rect.width < 2 && rect.height < 2) continue;
      if (rect.right > viewW - 6) {
        var overflow = rect.right - (viewW - 6);
        var currentLeft = parseFloat(popup.style.left) || rect.left;
        popup.style.left = Math.max(6, Math.round(currentLeft - overflow)) + "px";
      }
      if (rect.left < 6) {
        popup.style.left = "6px";
      }
    }
  }

  /* Selects (Base UI select popup):
   * Списки с описанием пунктов (в Настройках: «Профиль безопасности», «Браузер»)
   * точно подгоняются по ширине карточки/колонки и выравниваются по ее левому краю,
   * не выходя за границы. */
  var selTrigger = null, selLoop = 0;
  function selTick() {
    selLoop = 0;
    if (!document.querySelector("[data-select-popup]")) return;
    fitSelects();
    selLoop = requestAnimationFrame(selTick);
  }
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[role='combobox'],[aria-haspopup],button") : null;
    if (t && !t.closest("[data-select-popup]")) selTrigger = t;
    if (!selLoop) requestAnimationFrame(selTick);
  }, true);
  document.addEventListener("click", function () {
    if (!selLoop) requestAnimationFrame(selTick);
  }, true);
  /* «Профиль безопасности» / «Security Preset» и «Политика выполнения
     JavaScript в браузере» / «Browser JavaScript Execution Policy» — только эти
     два списка получают плотное стекло (CSS: [data-select-popup][data-agy-dense]).
     Триггер показывает ТЕКУЩЕЕ значение («Турборежим», «Не спрашивать»), но сам
     селект помечает себя aria-labelledby="dropdown-label-… dropdown-value-…",
     где первый id — <span> с заголовком строки настройки. Читаем заголовок
     оттуда: это не зависит от языка, темы и вёрстки. */
  var DENSE_LABEL = /(Профиль безопасности|Security Preset|Политика выполнения|Execution Polic)/i;
  function denseLabelledBy(tr) {
    var ids = ((tr.getAttribute && tr.getAttribute("aria-labelledby")) || "").split(/\s+/), txt = "";
    for (var i = 0; i < ids.length; i++) {
      var el = ids[i] && document.getElementById(ids[i]);
      if (el) txt += " " + (el.textContent || "");
    }
    return DENSE_LABEL.test(txt);
  }
  /* Резерв, если aria-labelledby пропал: поднимаемся по строке настройки, пока
     она содержит ровно один селект — за её пределы не выходим, иначе под
     совпадение попали бы все списки страницы. */
  function isDenseSelect(tr, p) {
    if (!tr) return false;
    if (denseLabelledBy(tr)) return true;
    var n = tr, depth = 0;
    while (n && n !== document.body && depth < 5) {
      var tx = n.innerText || "";
      if (tx.length < 400 && DENSE_LABEL.test(tx)) return true;
      if (depth && n.querySelectorAll("[role='combobox'],button[aria-haspopup],button[aria-expanded]").length > 1) break;
      n = n.parentElement;
      depth++;
    }
    /* Резервные кандидаты (триггер мог быть определён по aria-controls или
       aria-expanded) проверяем только по заголовку — без обхода вверх. */
    var cands = [p.id && document.querySelector('[aria-controls="' + p.id + '"]'),
                 document.querySelector('[role="combobox"][aria-expanded="true"], button[aria-expanded="true"]')];
    for (var c = 0; c < cands.length; c++) {
      if (cands[c] && cands[c] !== tr && denseLabelledBy(cands[c])) return true;
    }
    return false;
  }

  function selectTriggerFor(p) {
    return (p.id ? document.querySelector('[aria-controls="' + p.id + '"]') : null) ||
      (p.querySelector("[role='listbox']") && p.querySelector("[role='listbox']").id ?
        document.querySelector('[aria-controls="' + p.querySelector("[role='listbox']").id + '"]') : null) ||
      document.querySelector('.agy-select-trigger[aria-expanded="true"], .agy-select-trigger[data-popup-open], [role="combobox"][aria-expanded="true"]') ||
      (selTrigger && selTrigger.isConnected && selTrigger.closest &&
        (selTrigger.classList.contains("agy-select-trigger") ||
          selTrigger.getAttribute("role") === "combobox" ||
          selTrigger.hasAttribute("aria-haspopup")) ? selTrigger : null);
  }

  /* fix5 F4/F5: an over-wide popup made the settings scroller scroll
     horizontally, shifting the whole page left (photos 182357/182358,
     video 03:00). Zero any horizontal scroll on the way up from the
     trigger so the page itself never stays shifted. */
  function resetHorizontalScroll(el) {
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      if (n.scrollLeft) n.scrollLeft = 0;
    }
    if (document.documentElement.scrollLeft) document.documentElement.scrollLeft = 0;
    if (document.body && document.body.scrollLeft) document.body.scrollLeft = 0;
  }

  function fitSelects() {
    var ps = document.querySelectorAll("[data-select-popup]");
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      /* fix6 (video 01:04/01:57): described is decided ONCE per popup
         from the presence of a description element. The old innerText
         line-count test flipped with wrapping (narrow = one truncated
         line, wide = two lines), so the popup oscillated wide/narrow
         every frame: jitter on small dropdowns, security-preset list
         jumping/reloading after a pick. */
      var described;
      if (p.dataset.agyDescribed !== undefined) {
        described = p.dataset.agyDescribed === "1";
      } else {
        described = !!p.querySelector(
          "[role='option'] .text-muted-foreground, [role='option'] .text-xs, [role='option'] [class*='text-muted']");
        p.dataset.agyDescribed = described ? "1" : "0";
      }
      if (p.dataset.agyDense !== "1") p.dataset.agyDense = "1";
      if (p.style.getPropertyValue("isolation") !== "isolate")
        p.style.setProperty("isolation", "isolate", "important");
      if (p.style.getPropertyValue("box-sizing") !== "border-box")
        p.style.setProperty("box-sizing", "border-box", "important");
      if (p.style.marginLeft) p.style.removeProperty("margin-left");
      var vw = window.innerWidth;
      var tr = selectTriggerFor(p);
      var trRect = tr && tr.getBoundingClientRect ? tr.getBoundingClientRect() : null;
      if (tr) resetHorizontalScroll(tr);
      /* fix8 п.5/7/11: popup portal sits inside the settings
         scroller; reset its ancestors too (CSS overflow-x:clip on
         the scroller makes the shift impossible in the first place). */
      resetHorizontalScroll(p);

      var targetW, targetLeft;
      if (!described) {
        /* fix5 F8: simple lists exactly as wide as the trigger button,
           measured from the button itself. The CSS var(--anchor-width)
           path left the theme-preset list wider than its button (photo
           182361) and the language list narrower (182359); the font
           list (described, full-width button) is the geometry etalon
           and is not touched by this branch. */
        if (trRect && trRect.width > 40) {
          /* fix14 п.6 (video 00:08/00:48 «Разрешить»): a simple list is
             EXACTLY the trigger button's width, left edge on the
             button's left edge. The fix11 content-widening (widest
             option, right edge kept) made «Разрешить»/MCP/network
             lists wider than their button and shifted left of it;
             long option labels truncate inside the button width
             instead (adapt.css fix14: nowrap + ellipsis). */
          targetW = Math.round(trRect.width);
          targetLeft = Math.round(trRect.left);
        } else {
          targetW = Math.round(p.getBoundingClientRect().width) || 200;
          targetLeft = Math.round(p.getBoundingClientRect().left);
        }
      } else {
        /* Described lists (security preset, browser JavaScript, fonts):
           width of the settings block/card, left edge aligned to it. */
        var denseSurface = getComputedStyle(document.documentElement)
          .getPropertyValue("--agy-glass-surface-opaque").trim() ||
          getComputedStyle(document.documentElement)
          .getPropertyValue("--agy-glass-surface-dense").trim();
        if (denseSurface && !p.hasAttribute("data-leostryx-settings-menu") &&
            p.style.getPropertyValue("background-color") !== denseSurface) {
          p.style.setProperty("background", denseSurface, "important");
          p.style.setProperty("background-color", denseSurface, "important");
        }
        /* fix14 п.6/7 (video 00:00 «Профиль разрешений», 02:40
           политика JS): a described list is EXACTLY its settings
           block's width, left edge on the block's left edge. The old
           climb rejected a card wider than vw-16 (the block sits
           ~6px from the sheet edges), kept climbing to the whole
           section and fell back to {left:8, width:vw-16} — the list
           stuck out past both block edges. Take the NEAREST card
           (.agy-card is the native block; generic rounded/divide
           containers only as fallback) and use its rect as-is when
           it lies inside the viewport; never climb past it. */
        var card = tr && tr.closest &&
          (tr.closest(".agy-card") ||
           tr.closest(".rounded-xl, .divide-y, [class*='rounded-xl']"));
        if (card && trRect && card.getBoundingClientRect().width < trRect.width)
          card = card.parentElement && card.parentElement.closest &&
            card.parentElement.closest(".agy-card, .rounded-xl, .divide-y");
        var cr = card ? card.getBoundingClientRect() : null;
        if (cr && cr.width > 80 && cr.left >= -1 && cr.right <= vw + 1) {
          targetW = Math.round(cr.width);
          targetLeft = Math.round(cr.left);
        } else if (trRect && trRect.width > 40) {
          /* No measurable block: button width beats a viewport-wide
             guess that overshoots the block. */
          targetW = Math.round(trRect.width);
          targetLeft = Math.round(trRect.left);
        } else {
          targetW = vw - 16;
          targetLeft = 8;
        }
      }
      /* fix14 п.6: clamp only to the viewport itself — the old
         vw-16 / left>=8 clamp re-broke the exact button/block
         geometry whenever the block sat closer than 8px to an edge. */
      targetW = Math.min(targetW, vw);
      targetLeft = Math.max(0, Math.min(targetLeft, vw - targetW));
      /* fix12 п.1/2/7 (профиль, политика JS, темы — один корень):
         geometry is FROZEN at first fit. Before, every rAF frame
         recomputed width/left from the live trigger; picking a value
         changed the trigger width, Base UI repositioned, and the
         list visibly jumped / rebuilt the settings window. The
         positioner also sat absolute in body, so its layout box
         widened the page's horizontal scroll area and focusing an
         option scrolled the whole page left (theme photo). Now the
         wrapper is position:fixed in the viewport — page layout is
         never touched — and width/left never change while open.
         Only the vertical side follows the trigger. */
      if (p.dataset.agyFrozenW) {
        var frozenW = parseFloat(p.dataset.agyFrozenW);
        /* fix14 п.6: a frozen width wider than the live button/block
           target was measured before layout settled (or by the old
           fallback) — drop it and refreeze at the exact geometry.
           A narrower/equal frozen width still holds (fix12: picking
           a value must not make the list jump). */
        if (frozenW > targetW + 1) {
          p.dataset.agyFrozenW = String(targetW);
          p.dataset.agyFrozenLeft = String(targetLeft);
        } else {
          targetW = frozenW;
          targetLeft = parseFloat(p.dataset.agyFrozenLeft);
        }
      } else if (trRect && trRect.width > 40) {
        /* Freeze only a sane first measurement. */
        p.dataset.agyFrozenW = String(targetW);
        p.dataset.agyFrozenLeft = String(targetLeft);
      }
      var curW = parseFloat(p.style.getPropertyValue("width")) || 0;
      if (Math.abs(curW - targetW) > 1) {
        p.style.setProperty("width", targetW + "px", "important");
      }
      /* fix14 п.6: min/max always pinned to the exact width — the
         stylesheet cap (100vw-16) otherwise shrinks a block-width
         list whose block sits closer than 8px to the sheet edges. */
      p.style.setProperty("min-width", "0", "important");
      p.style.setProperty("max-width", targetW + "px", "important");
      if (p.style.getPropertyValue("translate")) p.style.removeProperty("translate");
      var wrap = p.parentElement;
      if (wrap && trRect) {
        var ph = p.getBoundingClientRect().height || 0;
        var vh = window.innerHeight;
        var top = Math.round(trRect.bottom + 4);
        if (ph && top + ph > vh - 8 && trRect.top - ph - 4 >= 8)
          top = Math.round(trRect.top - ph - 4);
        top = Math.max(8, Math.min(top, Math.max(8, vh - 8 - ph)));
        var tf = "translate(" + targetLeft + "px, " + top + "px)";
        if (wrap.style.getPropertyValue("position") !== "fixed")
          wrap.style.setProperty("position", "fixed", "important");
        if (wrap.style.getPropertyValue("left") !== "0px")
          wrap.style.setProperty("left", "0", "important");
        if (wrap.style.getPropertyValue("top") !== "0px")
          wrap.style.setProperty("top", "0", "important");
        if (wrap.style.getPropertyValue("margin") !== "0px")
          wrap.style.setProperty("margin", "0", "important");
        if (wrap.style.getPropertyValue("max-width") !== "100vw")
          wrap.style.setProperty("max-width", "100vw", "important");
        wrap.dataset.agyTf = tf;
        wrap.style.setProperty("transform", tf, "important");
        /* fix15 п.1/2: the positioner sits inside the settings sheet,
           whose own transform/scale (UI scale, sheet animation) offsets
           position:fixed — on the phone the described lists landed
           shifted LEFT past the block edge (photos 182623/182624)
           although targetLeft was the block's left edge. Measure the
           painted rect and correct transform+width by the delta
           (divided by the ancestor scale) in the same frame, so the
           list is exactly block-width, edges on the block edges. */
        var pr2 = p.getBoundingClientRect();
        if (pr2.width > 40) {
          var sc = pr2.width / targetW;
          if (sc > 0.5 && sc < 2.5) {
            var dx = (targetLeft - pr2.left) / sc;
            var dy = (top - pr2.top) / sc;
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(sc - 1) > 0.01) {
              var cw = Math.round(targetW / sc);
              p.style.setProperty("width", cw + "px", "important");
              p.style.setProperty("max-width", cw + "px", "important");
              wrap.style.setProperty("transform",
                "translate(" + Math.round(targetLeft + dx) + "px, " +
                Math.round(top + dy) + "px)", "important");
            }
          }
        }
      }
      /* fix7 (video 02:16/02:44): dropdown rebuilt/jumped on open —
         it painted at native geometry, then fitSelects resized and
         translated it. CSS keeps the list invisible until this flag
         is set, so the first visible frame is already final. */
      if (p.getAttribute("data-agy-fitted") !== "1")
        p.setAttribute("data-agy-fitted", "1");
    }
  }

  /* =====================================================================
     fix14 п.1/3: colour picker square + Fork submenu rectangle.
     Both are Base UI popups whose native placement breaks on the
     phone: the picker anchors bottom-end to the tiny swatch inside
     the hex input (shifted right/down from the marked square), and
     the Fork submenu's long single item fits neither side of the
     parent menu, so collision handling drops it under the parent
     and the parent grows. Same method as fitSelects (fix12): the
     positioner wrapper goes position:fixed in the viewport with an
     explicit transform — page/parent layout is never touched — and
     a rAF loop keeps it glued while open (scroll, Base UI
     repositioning). The loop runs only while one of them is open.
     ===================================================================== */
  var f14Loop = 0, f14ColorMode = null;
  function f14SetWrap(wrap, left, top, w, h, el) {
    if (!wrap) return;
    var tf = "translate(" + Math.round(left) + "px, " + Math.round(top) + "px)";
    if (wrap.style.getPropertyValue("position") !== "fixed")
      wrap.style.setProperty("position", "fixed", "important");
    wrap.style.setProperty("left", "0", "important");
    wrap.style.setProperty("top", "0", "important");
    wrap.style.setProperty("margin", "0", "important");
    wrap.style.setProperty("width", Math.round(w) + "px", "important");
    wrap.style.setProperty("height", h ? Math.round(h) + "px" : "auto", "important");
    wrap.style.setProperty("max-width", "100vw", "important");
    wrap.style.setProperty("pointer-events", "auto", "important");
    wrap.dataset.agyF14Tf = tf;
    wrap.style.setProperty("transform", tf, "important");
    /* fix15 п.4: same ancestor transform/scale offset as the select
       lists — the picker landed right/down of the marked square and
       oversized (photos 182625-182627). Measure the painted rect and
       correct transform and size by the delta in the same frame. */
    if (el && w > 40) {
      var r = el.getBoundingClientRect();
      if (r.width > 40) {
        var sc = r.width / w;
        if (sc > 0.5 && sc < 2.5 &&
            (Math.abs(left - r.left) > 1 || Math.abs(top - r.top) > 1 ||
             Math.abs(sc - 1) > 0.01)) {
          var cw = Math.round(w / sc);
          wrap.style.setProperty("width", cw + "px", "important");
          if (h) wrap.style.setProperty("height", Math.round(h / sc) + "px", "important");
          el.style.setProperty("width", cw + "px", "important");
          el.style.setProperty("max-width", cw + "px", "important");
          if (h) {
            el.style.setProperty("height", Math.round(h / sc) + "px", "important");
            el.style.setProperty("max-height", Math.round(h / sc) + "px", "important");
          }
          wrap.style.setProperty("transform",
            "translate(" + Math.round(left + (left - r.left) / sc) + "px, " +
            Math.round(top + (top - r.top) / sc) + "px)", "important");
        }
      }
    }
  }
  function f14SetPopup(p, w, h) {
    p.style.setProperty("width", Math.round(w) + "px", "important");
    p.style.setProperty("min-width", "0", "important");
    p.style.setProperty("max-width", Math.round(w) + "px", "important");
    if (h) {
      p.style.setProperty("height", Math.round(h) + "px", "important");
      p.style.setProperty("max-height", Math.round(h) + "px", "important");
    }
    p.style.setProperty("box-sizing", "border-box", "important");
    p.style.setProperty("margin", "0", "important");
    p.style.setProperty("transform", "none", "important");
    p.style.setProperty("translate", "none", "important");
    p.style.setProperty("animation", "none", "important");
  }

  /* п.1: picker exactly in the user's square — top edge on the
     divider between «Предустановка» and «Фон», bottom edge on the
     divider between «Акцентный цвет» and «Предпросмотр кода», left
     edge offset inside the block so a finger can drag across the
     SV square. Width = that height (a square), capped by the
     viewport. Same square whichever of the three hex rows opened
     it. Row ids are native: theme-{light,dark}-preset/background/
     foreground/accent + theme-code-preview-toggle[data-mode]. */
  function fitColorPicker() {
    var p = document.querySelector("[data-agy-color-picker]");
    if (!p) return false;
    var popup = p.closest("[data-popover-popup]") || p;
    var modes = f14ColorMode ? [f14ColorMode, f14ColorMode === "light" ? "dark" : "light"]
                             : ["light", "dark"];
    var rows = null;
    for (var i = 0; i < modes.length; i++) {
      var preset = document.getElementById("theme-" + modes[i] + "-preset");
      var accent = document.getElementById("theme-" + modes[i] + "-accent");
      if (!preset || !accent) continue;
      var pr = preset.getBoundingClientRect(), ar = accent.getBoundingClientRect();
      if (pr.height < 4 || ar.height < 4) continue;
      var toggle = document.querySelector(
        '[data-testid="theme-code-preview-toggle"][data-mode="' + modes[i] + '"]');
      var top = pr.bottom;
      var bottom = toggle ? toggle.getBoundingClientRect().top : ar.bottom;
      if (bottom - top < 60) continue;
      rows = { left: pr.left, top: top, bottom: bottom };
      break;
    }
    if (!rows) return true;   /* rows not laid out yet; keep trying */
    var vw = window.innerWidth;
    var h = rows.bottom - rows.top;
    var left = rows.left + 24;
    var w = Math.min(h, vw - left - 8);
    if (w < 80) { w = Math.min(80, vw - 16); left = Math.max(8, vw - 8 - w); }
    popup.dataset.agyFix14Color = "1";
    /* Finger drag must not scroll the settings sheet. */
    popup.style.setProperty("touch-action", "none", "important");
    /* fix15 п.4: the picker painted as an empty grey square — the
       SV/hue content was washed out/collapsed by the glass-clear
       rules and the square sizing. Force the inner layout inline:
       container fills the square, SV flexes with its hue colour and
       white->transparent / transparent->black gradients on top,
       hue strip under it, thumbs visible. Inline !important beats
       every stylesheet layer; the SV base colour stays the native
       inline backgroundColor (pure hue), so фон=чёрный area,
       основной=белый, акцентный=лиловый read correctly. */
    popup.style.setProperty("opacity", "1", "important");
    popup.style.setProperty("visibility", "visible", "important");
    var inner = p.querySelector(":scope > div") || p.firstElementChild;
    if (inner) {
      inner.style.setProperty("width", "100%", "important");
      inner.style.setProperty("height", "100%", "important");
      inner.style.setProperty("display", "flex", "important");
      inner.style.setProperty("flex-direction", "column", "important");
      inner.style.setProperty("gap", "4px", "important");
      inner.style.setProperty("opacity", "1", "important");
      inner.style.setProperty("visibility", "visible", "important");
    }
    var sv = p.querySelector("[data-agy-cp-sv]");
    if (sv) {
      sv.style.setProperty("position", "relative", "important");
      sv.style.setProperty("flex", "1 1 auto", "important");
      sv.style.setProperty("width", "100%", "important");
      sv.style.setProperty("height", "auto", "important");
      sv.style.setProperty("min-height", "60px", "important");
      sv.style.setProperty("opacity", "1", "important");
      sv.style.setProperty("visibility", "visible", "important");
      sv.style.setProperty("touch-action", "none", "important");
      var grads = sv.children;
      if (grads[0]) {
        grads[0].style.setProperty("position", "absolute", "important");
        grads[0].style.setProperty("inset", "0", "important");
        grads[0].style.setProperty("background",
          "linear-gradient(to right, #ffffff, rgba(255,255,255,0))", "important");
        grads[0].style.setProperty("opacity", "1", "important");
        grads[0].style.setProperty("pointer-events", "none", "important");
      }
      if (grads[1]) {
        grads[1].style.setProperty("position", "absolute", "important");
        grads[1].style.setProperty("inset", "0", "important");
        grads[1].style.setProperty("background",
          "linear-gradient(to bottom, rgba(0,0,0,0), #000000)", "important");
        grads[1].style.setProperty("opacity", "1", "important");
        grads[1].style.setProperty("pointer-events", "none", "important");
      }
      if (grads[2]) {
        grads[2].style.setProperty("opacity", "1", "important");
        grads[2].style.setProperty("visibility", "visible", "important");
        grads[2].style.setProperty("pointer-events", "none", "important");
      }
    }
    var hue = p.querySelector("[data-agy-cp-hue]");
    if (hue) {
      hue.style.setProperty("position", "relative", "important");
      hue.style.setProperty("flex", "0 0 18px", "important");
      hue.style.setProperty("width", "100%", "important");
      hue.style.setProperty("height", "18px", "important");
      hue.style.setProperty("background",
        "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
        "important");
      hue.style.setProperty("opacity", "1", "important");
      hue.style.setProperty("visibility", "visible", "important");
      hue.style.setProperty("touch-action", "none", "important");
    }
    f14SetPopup(popup, w, h);
    f14SetWrap(popup.parentElement, left, rows.top, w, h, popup);
    return true;
  }

  /* п.3: Fork submenu like Copy — a side rectangle, parent menu
     never elongates, item text shortened so it fits, side chosen
     by available space (right on a tablet when it fits there). */
  var F14_FORK_SHORT = {
    "Создать ответвление в текущей папке": "Текущая папка",
    "Создать ответвление в текущем рабочем пространстве": "Текущее пространство",
    "Создать ответвление в новом рабочем пространстве": "Новое пространство",
    "Создать ответвление в общем рабочем пространстве": "Общее пространство",
    "Fork conversation in this folder": "This folder",
    "Fork in this folder": "This folder",
    "Fork in current workspace": "Current workspace",
    "Fork in new workspace": "New workspace",
    "Fork in shared workspace": "Shared workspace"
  };
  var F14_FORK_ITEM = /(ответвление|Fork (conversation )?in|In this folder|This folder|В текущей папке|Текущая папка|пространство$|workspace$)/i;
  function f14ShortenForkText(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      var t = (node.nodeValue || "").trim();
      if (F14_FORK_SHORT[t]) node.nodeValue = node.nodeValue.replace(t, F14_FORK_SHORT[t]);
      else if (/^Создать ответвление в /.test(t))
        node.nodeValue = node.nodeValue.replace(t, t.replace(/^Создать ответвление в /, "В "));
    }
  }
  /* fix17 п.1: Fork submenu — настоящий корень глубже regex fix16.
     Рендер (main.js): три точки чата — DropdownMenu (JK/KK/LK), не
     context-menu; подменю TK/UK/LK side=right align=start,
     collisionAvoidance={side:"flip",align:"shift",
     fallbackAxisSide:"end"} — длинный пункт не влезает ни справа, ни
     слева, Floating UI падает на fallback снизу: широкая полоска под
     родителем, список визуально удлиняется. «Копировать» короче и
     влезает слева нативно, поэтому работает без фиттера.
     Почему фиттер fix14-16 не удерживал геометрию на телефоне:
     1) он позиционировал positioner-обёртку inline transform
        !important, но Base UI/React переписывает style positioner'а
        обычным присваиванием при autoUpdate (ResizeObserver после
        сокращения текста/смены ширины, scroll, layout shift), а
        обычное присваивание el.style.transform в Chromium
        ПЕРЕБИВАЕТ inline !important и сбрасывает приоритет
        (проверено на тестовой машине) — нативная полоска снизу
        возвращалась поверх фиттера;
     2) детект шёл перебором всех [role=menu] с первым совпадением
        по тексту и мог зацепить чужое/скрытое меню, триггер искался
        только по ^тексту (иконки-лигатуры в textContent ломают ^),
        а rAF-цикл останавливался на первом кадре без подменю
        (задержка открытия на тапе) и зависел от domBus.
     Теперь: геометрия — на самом popup через инжектнутый stylesheet
     !important + CSS-переменные (React style popup'а transform/width
     не ведёт, positioner может переписываться сколько угодно),
     детект — по видимому пункту conversation-fork-… и тексту и
     открытому триггеру, цикл жив, пока открыто меню, плюс свой
     MutationObserver. Сторона по месту: справа, если влезает
     (планшет), иначе слева; ширина — по сокращённому тексту, не
     шире свободного места; верх — по строке «Ответвить». */
  (function forkStyle() {
    if (document.getElementById("agy-fix17-fork-css")) return;
    var st = document.createElement("style");
    st.id = "agy-fix17-fork-css";
    st.textContent =
      "html body [data-agy-fix17-fork='1']:not(#_){position:fixed!important;" +
      "left:var(--agy-fork-x,0px)!important;top:var(--agy-fork-y,0px)!important;" +
      "right:auto!important;bottom:auto!important;margin:0!important;" +
      "width:var(--agy-fork-w,max-content)!important;min-width:0!important;" +
      "max-width:calc(100vw - 8px)!important;box-sizing:border-box!important;" +
      "transform:none!important;translate:none!important;animation:none!important;z-index:8000!important}" +
      "html body [data-agy-fix17-fork='1']:not(#_) [role='menuitem']{min-width:0!important;white-space:nowrap!important;" +
      "overflow:hidden!important;text-overflow:ellipsis!important}" +
      "html body [data-agy-fix17-fork='1']:not(#_) [role='menuitem'] span{min-width:0!important;white-space:nowrap!important;" +
      "overflow:hidden!important;text-overflow:ellipsis!important}" +
      "html body [data-agy-fix18-compact='1']:not(#_){padding:2px 5px!important;height:var(--agy-fork-h,auto)!important;" +
      "min-height:0!important;display:flex!important;align-items:center!important}" +
      "html body [data-agy-fix18-compact='1']:not(#_) [role='menuitem']{padding:4px 7px!important;min-height:0!important;" +
      "height:100%!important;display:flex!important;align-items:center!important}" +
      "html body [data-agy-fix18-copy='1']:not(#_){padding:4px!important}";
    (document.head || document.documentElement).appendChild(st);
  })();
  function f17NormText(el) {
    return ((el && el.textContent) || "")
      .replace(/fork_left|chevron_right|content_copy|more_vert/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function f17IsForkTrigger(el) {
    var t = f17NormText(el);
    return /^(?:Ответвить|Ответить|Fork)(?![\p{L}\p{N}_])/u.test(t) && !F14_FORK_ITEM.test(t);
  }
  function f17Visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function fitForkSubmenu() {
    /* 1. Видимый пункт подменю -> его popup. Пункт надёжнее меню:
       родительское меню в DOM содержит подменю вложенно (LK без
       портала), а чужие keepMounted-меню могут совпасть по тексту. */
    var sub = null, item = null;
    var cands = document.querySelectorAll(
      '[data-testid^="conversation-fork-"], [data-testid="fork-target-option"]');
    for (var i = 0; i < cands.length; i++) {
      if (!f17Visible(cands[i])) continue;
      var menu = cands[i].closest('[role="menu"], [data-testid="context-menu-submenu-popup"]');
      if (menu && f17Visible(menu)) { sub = menu; item = cands[i]; break; }
    }
    if (!sub) {
      var menus = document.querySelectorAll(
        '[data-testid="context-menu-submenu-popup"], [role="menu"]');
      for (var m = 0; m < menus.length && !sub; m++) {
        if (!f17Visible(menus[m])) continue;
        var items = menus[m].querySelectorAll('[role="menuitem"]');
        if (!items.length || items.length > 4) continue;
        for (var j = 0; j < items.length; j++) {
          if (F14_FORK_ITEM.test(f17NormText(items[j]))) {
            sub = menus[m]; item = items[j]; break;
          }
        }
      }
    }
    /* Триггер: сначала открытый submenu-триггер, потом любая строка
       «Ответвить» вне подменю. Родитель — меню триггера, либо меню,
       в которое подменю вложено в DOM. */
    var trigger = null, rows = document.querySelectorAll('[role="menuitem"]');
    for (var pass = 0; pass < 2 && !trigger; pass++) {
      for (var r = 0; r < rows.length; r++) {
        if (sub && sub.contains(rows[r])) continue;
        if (!f17IsForkTrigger(rows[r]) || !f17Visible(rows[r])) continue;
        var open = rows[r].hasAttribute("data-popup-open") ||
                   rows[r].getAttribute("aria-expanded") === "true";
        if (pass === 0 && !open) continue;
        trigger = rows[r]; break;
      }
    }
    if (!sub) {
      /* Подменю ещё не смонтировалось (задержка открытия на тапе),
         но меню с «Ответвить» открыто — цикл не останавливаем. */
      return !!trigger;
    }
    f14ShortenForkText(sub);
    if (!trigger) return true;
    var parent = trigger.closest('[data-testid="context-menu-popup"], [role="menu"]') ||
      (sub.parentElement && sub.parentElement.closest &&
       sub.parentElement.closest('[role="menu"]')) || trigger.parentElement;
    if (!parent || parent === sub) return true;
    sub.dataset.agyFix14Fork = "1";
    sub.dataset.agyFix17Fork = "1";
    /* Inline transform/width от старых фиттеров и compactPoppers
       не должны спорить со stylesheet !important. */
    sub.style.removeProperty("transform");
    sub.style.removeProperty("translate");
    sub.style.removeProperty("left");
    sub.style.removeProperty("top");
    sub.style.removeProperty("width");
    sub.style.removeProperty("max-width");
    var vw = window.innerWidth, vh = window.innerHeight;
    var forkItems = sub.querySelectorAll('[role="menuitem"]');
    var isSingle = forkItems.length === 1;
    if (isSingle) sub.dataset.agyFix18Compact = "1";
    else delete sub.dataset.agyFix18Compact;
    var pr = parent.getBoundingClientRect(), tr = trigger.getBoundingClientRect();
    if (isSingle && tr.height > 18) {
      sub.style.setProperty("--agy-fork-h", Math.round(tr.height) + "px");
    } else {
      sub.style.removeProperty("--agy-fork-h");
    }
    /* Желаемая ширина по сокращённому тексту, замер один раз на текст. */
    var sig = "f20:" + f17NormText(item) + ":" + forkItems.length;
    if (sub.dataset.agyF17Sig !== sig) {
      sub.dataset.agyF17Sig = sig;
      sub.style.setProperty("--agy-fork-w", "max-content");
      var mw = sub.getBoundingClientRect().width;
      sub.dataset.agyF17W = String(Math.ceil(Math.min(mw || 130, 210)) || 130);
    }
    var desired = parseFloat(sub.dataset.agyF17W) || 130;
    var GAP = 8;
    var leftSpace = pr.left - GAP - 6, rightSpace = vw - pr.right - GAP - 6;
    /* Всегда слева, если слева влезает или слева больше места (на телефоне справа не помещается). */
    var side = (leftSpace >= desired || leftSpace >= rightSpace) ? "left" : "right";
    var space = side === "left" ? leftSpace : rightSpace;
    var w = Math.max(92, Math.min(desired, space, vw - 16));
    sub.style.setProperty("--agy-fork-w", Math.round(w) + "px");
    if (!sub.style.getPropertyValue("--agy-fork-x")) sub.style.setProperty("--agy-fork-x", "0px");
    if (!sub.style.getPropertyValue("--agy-fork-y")) sub.style.setProperty("--agy-fork-y", "0px");
    var targetBottom = Math.min(pr.bottom, vh - 4);
    for (var it = 0; it < 4; it++) {
      var rect = sub.getBoundingClientRect();
      if (rect.width < 2) break;
      var wantLeft = side === "left"
        ? Math.max(4, pr.left - GAP - rect.width)
        : Math.min(vw - 4 - rect.width, pr.right + GAP);
      var dx = wantLeft - rect.left;
      var dy = targetBottom - rect.bottom;
      if (rect.top + dy < 4) dy = 4 - rect.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) break;
      var curX = parseFloat(sub.style.getPropertyValue("--agy-fork-x")) || 0;
      var curY = parseFloat(sub.style.getPropertyValue("--agy-fork-y")) || 0;
      sub.style.setProperty("--agy-fork-x", Math.round(curX + dx) + "px");
      sub.style.setProperty("--agy-fork-y", Math.round(curY + dy) + "px");
    }
    sub.dataset.agySubReady = "1";
    return true;
  }

  function f18IsCopyTrigger(el) {
    var t = f17NormText(el);
    return /^(?:Копировать|Copy)(?![\p{L}\p{N}_])/u.test(t);
  }
  var F18_COPY_ITEM = /(Название диалога|ID диалога|Conversation title|Conversation ID|Title|ID|Ссылка|Link|Path|Путь)/i;
  function fitCopySubmenu() {
    var trigger = null, rows = document.querySelectorAll('[role="menuitem"]');
    for (var pass = 0; pass < 2 && !trigger; pass++) {
      for (var r = 0; r < rows.length; r++) {
        if (!f18IsCopyTrigger(rows[r]) || !f17Visible(rows[r])) continue;
        var open = rows[r].hasAttribute("data-popup-open") ||
                   rows[r].getAttribute("aria-expanded") === "true";
        if (pass === 0 && !open) continue;
        trigger = rows[r]; break;
      }
    }
    if (!trigger) return false;
    var parent = trigger.closest('[data-testid="context-menu-popup"], [role="menu"]');
    if (!parent) return false;
    var sub = null;
    var menus = document.querySelectorAll('[data-testid="context-menu-submenu-popup"], [role="menu"]');
    for (var m = 0; m < menus.length; m++) {
      var cand = menus[m];
      if (cand === parent || !f17Visible(cand)) continue;
      if (cand.dataset.agyFix14Fork === "1") continue;
      var items = cand.querySelectorAll('[role="menuitem"]');
      if (!items.length || items.length > 6) continue;
      for (var j = 0; j < items.length; j++) {
        if (F18_COPY_ITEM.test(f17NormText(items[j]))) { sub = cand; break; }
      }
      if (sub) break;
    }
    if (!sub) return true;
    sub.dataset.agyFix17Fork = "1";
    sub.dataset.agyFix18Copy = "1";
    sub.style.removeProperty("transform");
    sub.style.removeProperty("translate");
    sub.style.removeProperty("left");
    sub.style.removeProperty("top");
    sub.style.removeProperty("width");
    sub.style.removeProperty("max-width");
    var vw = window.innerWidth, vh = window.innerHeight;
    var sig = "c18:" + f17NormText(sub);
    if (sub.dataset.agyC18Sig !== sig) {
      sub.dataset.agyC18Sig = sig;
      sub.style.setProperty("--agy-fork-w", "max-content");
      var mw = sub.getBoundingClientRect().width;
      sub.dataset.agyC18W = String(Math.ceil(Math.min(mw || 170, 220)) || 170);
    }
    var desired = parseFloat(sub.dataset.agyC18W) || 160;
    var pr = parent.getBoundingClientRect();
    var GAP = 8;
    var leftSpace = pr.left - GAP - 6, rightSpace = vw - pr.right - GAP - 6;
    /* Всегда слева, если слева влезает или слева больше места (иначе вылезает справа за экран). */
    var side = (leftSpace >= desired || leftSpace >= rightSpace) ? "left" : "right";
    var space = side === "left" ? leftSpace : rightSpace;
    var w = Math.max(106, Math.min(desired, space, vw - 16));
    sub.style.setProperty("--agy-fork-w", Math.round(w) + "px");
    if (!sub.style.getPropertyValue("--agy-fork-x")) sub.style.setProperty("--agy-fork-x", "0px");
    if (!sub.style.getPropertyValue("--agy-fork-y")) sub.style.setProperty("--agy-fork-y", "0px");
    var targetBottom = Math.min(pr.bottom, vh - 4);
    for (var it = 0; it < 4; it++) {
      var rect = sub.getBoundingClientRect();
      if (rect.width < 2) break;
      var wantLeft = side === "left"
        ? Math.max(4, pr.left - GAP - rect.width)
        : Math.min(vw - 4 - rect.width, pr.right + GAP);
      var dx = wantLeft - rect.left;
      var dy = targetBottom - rect.bottom;
      if (rect.top + dy < 4) dy = 4 - rect.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) break;
      var curX = parseFloat(sub.style.getPropertyValue("--agy-fork-x")) || 0;
      var curY = parseFloat(sub.style.getPropertyValue("--agy-fork-y")) || 0;
      sub.style.setProperty("--agy-fork-x", Math.round(curX + dx) + "px");
      sub.style.setProperty("--agy-fork-y", Math.round(curY + dy) + "px");
    }
    sub.dataset.agySubReady = "1";
    return true;
  }

  function f14Tick() {
    f14Loop = 0;
    var active = false;
    try { active = fitColorPicker() || active; } catch (_) {}
    try { active = fitForkSubmenu() || active; } catch (_) {}
    try { active = fitCopySubmenu() || active; } catch (_) {}
    if (active) f14Loop = requestAnimationFrame(f14Tick);
  }
  function f14Kick() { if (!f14Loop) f14Loop = requestAnimationFrame(f14Tick); }
  document.addEventListener("pointerdown", function (e) {
    var row = e.target && e.target.closest &&
      e.target.closest('[id^="theme-light-"], [id^="theme-dark-"]');
    if (row) f14ColorMode = row.id.indexOf("theme-light-") === 0 ? "light" : "dark";
    f14Kick();
  }, true);
  document.addEventListener("click", f14Kick, true);
  document.addEventListener("pointerup", f14Kick, true);
  document.addEventListener("touchend", f14Kick, true);
  domBus.onChildMutations(function () {
    if (document.querySelector("[data-agy-color-picker]") ||
        document.querySelector('[data-testid="context-menu-submenu-popup"], [data-testid^="conversation-fork-"]')) f14Kick();
  });
  /* fix17 п.1: свой observer вдобавок к domBus — его диспетчер без
     try на каждый callback, чужое исключение в батче мутаций не
     должно глушить kick подменю. */
  try {
    new MutationObserver(function () {
      if (document.querySelector('[data-agy-submenu="1"], [data-testid^="conversation-fork-"], [data-testid="context-menu-submenu-popup"], [data-agy-fix17-fork="1"]')) {
        try { fitForkSubmenu(); } catch (_) {}
        try { fitCopySubmenu(); } catch (_) {}
        var subs = document.querySelectorAll('[data-agy-submenu="1"]:not([data-agy-sub-ready="1"]), [data-testid="context-menu-submenu-popup"]:not([data-agy-sub-ready="1"])');
        for (var si = 0; si < subs.length; si++) {
          if (f17Visible(subs[si]) && subs[si].dataset.agyFix17Fork !== "1") subs[si].dataset.agySubReady = "1";
        }
        f14Kick();
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}
  window.addEventListener("scroll", f14Kick, true);
  window.addEventListener("resize", f14Kick, true);

  /* fix12: the settings sheet must never scroll sideways. Focus
     scrolling an option/trigger used to shift the whole window
     left; clip CSS covers most, this catches any scroller the
     selectors missed. Scoped to the sheet so code blocks in chat
     keep their horizontal scroll. */
  document.addEventListener("scroll", function (e) {
    var t = e.target;
    if (t && t !== document && t.scrollLeft &&
        t.closest && t.closest('[data-testid="bottom-sheet"], .aux-drawer-popup')) {
      t.scrollLeft = 0;
    }
  }, true);
  domBus.onChildFrame(function () { fitPopups(); compactPoppers(); if (!selLoop) selTick(); });
  window.addEventListener("scroll", function () { if (!selLoop && document.querySelector("[data-select-popup]")) selTick(); }, true);
  window.addEventListener("resize", function () { if (!selLoop && document.querySelector("[data-select-popup]")) selTick(); }, true);

  var taRaf = 0;
  function queueComposerLayout() {
    if (taRaf) return;
    taRaf = requestAnimationFrame(function () {
      taRaf = 0;
      fitComposerViewport();
      fitTypeahead();
    });
  }
  domBus.onChildFrame(function () { fitComposerViewport(); fitTypeahead(); });
  window.addEventListener("resize", queueComposerLayout, {passive: true});
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", queueComposerLayout, {passive: true});
    window.visualViewport.addEventListener("scroll", queueComposerLayout, {passive: true});
    /* Закрытие клавиатуры: финальный resize может прийти до конца анимации,
     * повторяем пересчёт серией, чтобы чёрный прямоугольник не остался. */
    window.visualViewport.addEventListener("resize", function () {
      [120, 350, 700].forEach(function (ms) { setTimeout(queueComposerLayout, ms); });
    }, {passive: true});
  }
  document.addEventListener("focusout", function () {
    [0, 120, 350, 700].forEach(function (ms) { setTimeout(queueComposerLayout, ms); });
  }, true);
  queueComposerLayout();
  window.addEventListener("focus", nudgePageSeries);
  window.addEventListener("pageshow", nudgePageSeries);
  document.addEventListener("load", function (e) {
    if (e.target && e.target.tagName === "IMG" && e.target.closest && e.target.closest("[data-testid='input-attachment']")) nudgePageSeries();
  }, true);
  domBus.onChildMutations(function (list) {
    for (var i = 0; i < list.length; i++) {
      var rm = list[i].removedNodes, ad = list[i].addedNodes, all = [];
      for (var a = 0; a < ad.length; a++) all.push(ad[a]);
      for (var r = 0; r < rm.length; r++) all.push(rm[r]);
      for (var j = 0; j < all.length; j++) {
        var n = all[j];
        if (n.nodeType === 1 && (n.matches("[data-testid='input-attachment']") || n.querySelector("[data-testid='input-attachment']"))) { nudgePageSeries(); return; }
      }
    }
  });

  /* A context menu / select popover / bottom sheet opens on its own compositing
   * layer; on this WebView that layer can appear fully black. Repaint it the
   * moment it is added (and once more after its slide-in settles). */
  var ovTimers = [];
  function repaintOverlaysSeries() {
    ovTimers.forEach(clearTimeout);
    ovTimers = [0, 60, 180, 360].map(function (ms) { return setTimeout(repaintOverlays, ms); });
  }
  domBus.onChildMutations(function (list) {
    for (var i = 0; i < list.length; i++) {
      var ad = list[i].addedNodes;
      for (var j = 0; j < ad.length; j++) {
        var n = ad[j];
        if (n.nodeType !== 1) continue;
        try {
          if ((n.matches && n.matches(OVERLAY_SEL)) || (n.querySelector && n.querySelector(OVERLAY_SEL))) { repaintOverlaysSeries(); return; }
        } catch (e) {}
      }
    }
  });

  /* The reasoning ("Размышление"/Thinking) block is a maxHeight collapsible with
   * its own scroll/transform panel; on this WebView that panel renders fully
   * black while it streams or when expanded. Repaint its compositing layers as it
   * updates. */
  var THINK = "[data-testid='thinking-collapsible-trigger']";
  function repaintThinking() {
    var trigs;
    try { trigs = document.querySelectorAll(THINK); } catch (e) { return; }
    for (var i = 0; i < trigs.length; i++) {
      var blk = trigs[i].parentElement; if (!blk) continue;
      compositingAncestors(trigs[i]).forEach(repaint);
      var kids = blk.querySelectorAll("*");
      for (var j = 0; j < kids.length && j < 80; j++) {
        var cs; try { cs = getComputedStyle(kids[j]); } catch (e) { continue; }
        if ((cs.transform && cs.transform !== "none") || /(auto|scroll)/.test(cs.overflowY) ||
            /transform|opacity/.test(cs.willChange || "") || (cs.opacity && cs.opacity !== "1") ||
            cs.position === "sticky") repaint(kids[j]);
      }
    }
  }
  var thTimer = 0;
  function repaintThinkingSoon() {
    if (thTimer) return;                         // throttle to ~8/sec while streaming
    thTimer = setTimeout(function () { thTimer = 0; repaintThinking(); }, 120);
  }
  domBus.onAnyMutations(function () {
    // About/changelog updates are unrelated to the background chat. Scanning
    // and forcing layout on its thinking blocks can disturb the transparent UI.
    try {
      if (document.querySelector('.agy-about-host [data-about-section], [data-changelog-modal]')) return;
      if (document.querySelector(THINK)) repaintThinkingSoon();
    } catch (e) {}
  });
  // Expand / collapse: repaint through the animation.
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t && t.closest && t.closest(THINK)) { [0, 80, 220, 420].forEach(function (ms) { setTimeout(repaintThinking, ms); }); }
  }, true);

  document.addEventListener("focusin", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest(BOX)) { nudgeSeries(); return; }
    if (t.closest('.agy-providers')) {
      pageTimers.forEach(clearTimeout); revealProviderSeries(t);
      return;
    }
    // Any other editable field (settings inputs, Providers, Tools): opening the
    // keyboard can leave black areas on this WebView — repaint the whole page and
    // the field's own (transformed) scroll container.
    if (t.matches && t.matches("input:not([type='checkbox']):not([type='radio']),textarea,select,[contenteditable='true']")) { nudgePageSeries(); nudgeFieldSeries(t); }
  }, true);
  if (window.visualViewport) {
    var vvTimer = 0;
    window.visualViewport.addEventListener("resize", function () {
      clearTimeout(vvTimer);
      var ae = document.activeElement;
      var isInput = (ae && ae !== document.body && ae.matches && ae.matches("input:not([type='checkbox']):not([type='radio']),textarea,[contenteditable='true']"));
      if (!isInput) {
        // Keyboard is closing/closed: don't delay or jiggle scroll, let chat drop down smoothly
        return;
      }
      vvTimer = setTimeout(function () {
        var active = document.activeElement;
        if (active && active.closest && active.closest('.agy-providers')) { revealProviderSeries(active); return; }
        nudgeSeries();
        var e = document.activeElement;
        if (e && e.matches && e.matches("input:not([type='checkbox']):not([type='radio']),textarea,select,[contenteditable='true']") && !e.closest(BOX)) nudgeFieldSeries(e);
      }, 50);
    }, { passive: true });
  }

  /* ---- Compact menus & Glass Popovers (Release 3.0.7) --------------------- */
  var lastTrigger = null;
  var sheetTriggers = new WeakMap();
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("button,[role='button']") : null;
    if (t) {
      var sh = t.closest("[data-testid='bottom-sheet']");
      if (!sh || sh.querySelector("[data-testid='bottom-sheet-grabber']")) lastTrigger = t;
    }
  }, true);

  var ITEM = "[role='menuitem'],[role='menuitemradio'],[role='menuitemcheckbox'],[role='option']";
  function sheetKind(sheet, trigger) {
    if (!sheet) return null;
    // Bottom sheet grabber indicates a modal full-sheet (Settings, Drawers), never a compact popover
    if (sheet.querySelector("[data-testid='bottom-sheet-grabber']")) return null;
    if (sheet.querySelector("[data-testid^='settings-nav-item'],[data-testid^='settings-']")) return null;
    if (sheet.querySelector(".agy-tools, .agy-tools-host, .agy-providers, .agy-providers-host, .agy-cust, .agy-customizations-host, .agy-mcp, .agy-mcp-host, .agy-backup, .agy-backup-host, .agy-about, .agy-about-host, .agy-feedback-host, .agy-dictation-host")) return null;
    if (trigger && trigger.closest && (trigger.closest("[data-testid^='settings-nav-item']") || trigger.closest("[data-testid='model-selector-trigger']"))) return null;

    // Model selector: keep native bottom sheet as in builds prior to 3.0.6
    if (sheet.querySelector("[data-testid^='model-selector'],[data-testid='model-selector-panel'],[data-testid='model-quota-refreshing']")) return null;

    // fix4 C9/B7: conversation-list filter (grouping/sorting) menu.
    // Its text is long (many rows + current values), so the length gate
    // below left it a full-width sheet; it is a menu, compact it.
    if (sheet.querySelector('[data-testid="group-by-submenu-trigger"], [data-testid="sort-by-submenu-trigger"], [data-testid^="group-by-option-"], [data-testid^="sort-option-"]')) return "menu";

    // Tabs / complex sheets (Settings, Workspace Drawer, Terminal, Files, History, Artifacts)
    if (sheet.querySelector("[role='tablist'], [role='tab']")) return null;

    // Any sheet that contains form inputs
    if (sheet.querySelector("input:not([type='checkbox']):not([type='radio']),textarea,[contenteditable='true']")) return null;

    var txt = (sheet.textContent || "").trim();
    if (txt.length > 220) return null;
    if (/^(Настройки|Settings|Оформление|Appearance|Провайдер|Поставщик|Provider|Пользователь|Customiz|MCP|Инструмент|Tools|Резерв|Backup|О приложении|About|Субагенты|Subagents|Файлы|Files|Терминал|Terminal|История|History|Артефакты|Artifacts|Изменённые|Modified)/i.test(txt)) return null;

    var btns = sheet.querySelectorAll("button, [role='menuitem'], [role='option']");
    if (btns.length === 0 || btns.length > 8) {
      if (sheet.querySelector('[data-testid="group-by-submenu-trigger"], [data-testid="sort-by-submenu-trigger"]')) return "menu";
      return null;
    }

    if (sheet.querySelector("[role='option'],[role='menuitemradio']")) return "select";
    if (sheet.querySelector(ITEM)) return "menu";
    if (!sheet.style.height && btns.length <= 8 && txt.length < 220) return "menu";
    return null;
  }

  function lines(el) {
    /* textContent вместо innerText: innerText принудительно пересчитывает
       layout (рефлоу) и вызывал подтормаживание при открытии медиа-меню. */
    return (el.textContent || "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function layoutCompact() {
    /* Ранний выход: если bottom-sheet нет в DOM, ничего не делаем —
       избегаем лишних querySelectorAll/getComputedStyle на каждую мутацию. */
    if (!document.querySelector("[data-testid='bottom-sheet']")) {
      if (sheetTriggers.size) sheetTriggers.clear();
      return;
    }
    var sheets = document.querySelectorAll("[data-testid='bottom-sheet']");
    var backs = document.querySelectorAll("[data-testid='bottom-sheet-backdrop']");
    var compactBacks = new Set();
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      var kind = sheetKind(sh, sheetTriggers.get(sh) || lastTrigger);
      if (!kind) {
        sheetTriggers.delete(sh);
        if (sh.classList.contains("agy-compact-sheet")) {
          sh.classList.remove("agy-compact-sheet", "agy-tight-menu", "agy-model-menu");
          ["left", "top", "bottom", "width", "max-height", "transform"].forEach(function (k) { sh.style.removeProperty(k); });
        }
        if (sh.querySelector("[data-testid^='model-selector'],[data-testid='model-selector-panel'],[data-testid='model-quota-refreshing']")) {
          var mLayer = sh.parentElement;
          var mz = mLayer ? parseInt(getComputedStyle(mLayer).zIndex, 10) : NaN;
          for (var mk = 0; mk < backs.length; mk++) {
            if (backs.length === 1 || parseInt(getComputedStyle(backs[mk]).zIndex, 10) === mz - 1) compactBacks.add(backs[mk]);
          }
        }
        continue;
      }
      if (!sheetTriggers.has(sh) && lastTrigger && lastTrigger.isConnected) sheetTriggers.set(sh, lastTrigger);
      sh.classList.add("agy-compact-sheet");
      sh.classList.toggle("agy-model-menu", kind === "model-menu");
      var layer = sh.parentElement;
      var z = layer ? parseInt(getComputedStyle(layer).zIndex, 10) : NaN;
      for (var k = 0; k < backs.length; k++) {
        if (parseInt(getComputedStyle(backs[k]).zIndex, 10) === z - 1) compactBacks.add(backs[k]);
      }
      var viewport = window.visualViewport;
      var vw = window.innerWidth, vh = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      var trigger = sheetTriggers.get(sh);
      var r = trigger && trigger.isConnected ? trigger.getBoundingClientRect() : null;
      var tw = r ? r.width : 0;
      var ls = lines(sh);
      var short = ls.length > 0 && ls.every(function (x) { return x.length <= 26; });
      var w;
      if (kind === "model-menu") w = Math.round(Math.min(340, vw - 20));
      else if (kind === "select" && tw >= 60) w = tw;
      else if (short) w = Math.round(Math.min(188, Math.max(tw, 124)));
      else w = 0;
      sh.classList.toggle("agy-tight-menu", short);
      if (w) sh.style.setProperty("width", Math.min(w, vw - 16) + "px", "important");
      else sh.style.removeProperty("width");
      var rect = sh.getBoundingClientRect();
      var ww = rect.width, h = rect.height;
      var left, placeAbove = false, top = 0, bottom = 0;
      if (r) {
        if (kind === "select") left = r.left;
        else left = (r.left + r.width / 2 > vw / 2) ? r.right - ww : r.left;
        var spaceBelow = vh - r.bottom - 8, spaceAbove = r.top - 8;
        placeAbove = spaceBelow < Math.min(h, 260) && spaceAbove > spaceBelow;
        if (placeAbove) bottom = Math.round(window.innerHeight - r.top + 6);
        else top = Math.round(r.bottom + 6);
      } else {
        left = (vw - ww) / 2; placeAbove = true; bottom = 16;
      }
      left = Math.max(8, Math.min(left, vw - ww - 8));
      sh.style.setProperty("left", Math.round(left) + "px", "important");
      if (placeAbove) {
        sh.style.setProperty("bottom", bottom + "px", "important");
        sh.style.setProperty("top", "auto", "important");
        sh.style.setProperty("max-height", Math.max(120, (r ? r.top : vh) - 14) + "px", "important");
      } else {
        sh.style.setProperty("top", top + "px", "important");
        sh.style.setProperty("bottom", "auto", "important");
        sh.style.setProperty("max-height", Math.max(120, vh - top - 8) + "px", "important");
      }
    }
    for (var b = 0; b < backs.length; b++) backs[b].classList.toggle("agy-compact-backdrop", compactBacks.has(backs[b]));
  }
  var compactRaf = 0;
  function scheduleCompact() { if (!compactRaf) compactRaf = requestAnimationFrame(function () { compactRaf = 0; layoutCompact(); }); }
  domBus.onChildFrame(layoutCompact);
  window.addEventListener("resize", scheduleCompact, { passive: true });
  window.addEventListener("scroll", scheduleCompact, { passive: true });
  document.addEventListener("scroll", scheduleCompact, { passive: true, capture: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleCompact, { passive: true });
    window.visualViewport.addEventListener("scroll", scheduleCompact, { passive: true });
  }
  if (window.ResizeObserver) {
    var composerObserver = new ResizeObserver(scheduleCompact);
    function watchComposer() {
      var box = document.querySelector(BOX);
      if (box && !box.__agyCompactObserved) { box.__agyCompactObserved = true; composerObserver.observe(box); }
    }
    domBus.onChildFrame(watchComposer);
    watchComposer();
  }

})();

/* Dismiss expired November 2026 third-party model notice (Claude 4.6 -> 5.5) */
(function () {
  var scheduled = false, seen = new WeakSet();
  function dismissNotice() {
    scheduled = false;
    if (!document.body) return;

    // Check only small standalone notice dialogs/alerts/cards, never bottom-sheets, loading screen or settings pages
    var candidates = document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], [role="alert"], [data-radix-portal], .fixed, [class*="z-50"]'
    );
    for (var k = 0; k < candidates.length; k++) {
      var node = candidates[k];
      if (
        node.id === 'agy-loading' ||
        node.getAttribute('data-testid') === 'bottom-sheet' ||
        node.closest('#agy-loading, .agy-load, [data-testid="bottom-sheet"], [data-testid="agent-input-box"], .agy-providers, .agy-cust, .agy-mcp, .agy-tools, .agy-backup, .agy-about, [data-testid^="settings-"]') ||
        node.querySelector('#agy-loading, .agy-load, [data-testid="bottom-sheet"], [data-testid^="settings-"], .agy-providers, .agy-cust, .agy-mcp, .agy-tools, .agy-backup, .agy-about')
      ) {
        continue;
      }
      var text = (node.textContent || '').toLowerCase();
      if (text.length > 450 || text.length < 20) continue;
      var hasModelNotice =
        (text.indexOf('opus 5.5') >= 0 || text.indexOf('sonnet 5.5') >= 0) &&
        (text.indexOf('2 ноября') >= 0 || text.indexOf('november 2') >= 0);
      var hasNotifNotice =
        (text.indexOf('настройки уведомлений') >= 0 || text.indexOf('notification preferences') >= 0) &&
        (text.indexOf('получать ли уведомления') >= 0 || text.indexOf('choose whether to be notified') >= 0 || text.indexOf('разрешите уведомления') >= 0);
      if (!hasModelNotice && !hasNotifNotice) continue;

      var container = node;

      // Click close / ok / dismiss button
      var btns = container.querySelectorAll('button');
      var clicked = false;
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        if (seen.has(b)) continue;
        var lbl = (b.textContent || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim().toLowerCase();
        if (/^(понятно|ok|ок|закрыть|close|dismiss|got it|хорошо|продолжить|continue)$/i.test(lbl)) {
          seen.add(b);
          try { b.click(); } catch (e) {}
          clicked = true;
          break;
        }
      }
      if (!clicked && btns.length === 1 && !seen.has(btns[0])) {
        seen.add(btns[0]);
        try { btns[0].click(); } catch (e) {}
      }

      // Hide container immediately to prevent flashing
      container.style.display = 'none';
      container.setAttribute('aria-hidden', 'true');
    }
  }

  function schedule() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(dismissNotice);
    }
  }

  function start() {
    if (window.__agyDomBus) {
      window.__agyDomBus.onChildFrame(dismissNotice);
    } else {
      new MutationObserver(function () { schedule(); }).observe(
        document.body,
        { childList: true, subtree: true }
      );
    }
    schedule();
    // Re-check a few times after initial login
    setTimeout(schedule, 500);
    setTimeout(schedule, 1500);
    setTimeout(schedule, 3000);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();

/* -------------------------------------------------------------------------- */
/* Agent Shade Reply & Chat Insertion Bridge (Release 3.0.6)                  */
/* -------------------------------------------------------------------------- */
(function() {
  var BOX = "[data-testid='agent-input-box']";

  /* Этот IIFE имеет собственный scope: T() из первого блока здесь не виден.
     Раньше строки были захардкожены по-русски, а в 3.1.9 их перевели на T() —
     из-за этого блок падал с ReferenceError при инициализации и всё, что ниже
     (кнопка субагентов, keep-alive, восстановление черновика), не запускалось.
     Берём общий локализатор из window.__agyT, иначе остаёмся на русском. */
  var T = window.__agyT || function (r, e) { return r; };

  function getEditor() {
    var box = document.querySelector(BOX);
    if (!box) return document.querySelector("[contenteditable='true']");
    return box.querySelector("[contenteditable='true']") || box.querySelector("textarea") || box;
  }

  function placeCaretAtEnd(ed) {
    try {
      var sel = window.getSelection();
      if (!sel) return;
      if (!sel.rangeCount || !ed.contains(sel.anchorNode)) {
        var r = document.createRange();
        r.selectNodeContents(ed);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    } catch (e) {}
  }

  window.__agyInsertIntoChat = function(text, send) {
    if (!text) return false;
    var ed = getEditor();
    if (!ed) return false;

    var ok = false;
    // 1. Direct native Lexical injection
    try {
      if (typeof window.__agyInsertIntoLexical === "function") {
        ok = window.__agyInsertIntoLexical(text);
      }
    } catch (_) {}

    // 2. DataTransfer paste (native Lexical PASTE_COMMAND)
    if (!ok) {
      try {
        if (ed.__lexicalEditor && typeof ed.__lexicalEditor.focus === "function") {
          ed.__lexicalEditor.focus();
        }
      } catch (_) {}
      try { ed.focus(); } catch (e) {}
      placeCaretAtEnd(ed);
      try {
        if (typeof ClipboardEvent === "function" && typeof DataTransfer === "function") {
          var dt = new DataTransfer();
          dt.setData("text/plain", text);
          var pasteEv = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
          ed.dispatchEvent(pasteEv);
          if (pasteEv.defaultPrevented) ok = true;
        }
      } catch (ePaste) {}
    }

    // 3. Fallback to execCommand
    if (!ok) {
      try {
        ok = document.execCommand("insertText", false, text);
      } catch (e) {}
    }

    // 4. Fallback to InputEvent
    if (!ok) {
      try {
        ed.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: text, bubbles: true, cancelable: true }));
        ed.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: text, bubbles: true }));
        ok = true;
      } catch (e2) {}
    }

    if (send) {
      setTimeout(function() {
        var box = document.querySelector(BOX);
        var sendBtn = box ? (box.querySelector("button[data-testid='send-button']") || box.querySelector("button[aria-label*='Send']")) : null;
        if (!sendBtn) sendBtn = document.querySelector("button[data-testid='send-button']") || document.querySelector("button[aria-label*='Send']");
        if (sendBtn && !sendBtn.disabled) {
          sendBtn.click();
        }
      }, 100);
    }
    return ok;
  };

  /* ---- Баг 3: Восстановление черновика текста после перезапуска ядра --------
   * agy_providers.js сохраняет текст в __agyDraftRestore перед restartCore().
   * localStorage переживает reload (тот же origin). Ждём появления редактора.
   * Вставка может попасть в момент, когда приложение ещё поднимает сессию и
   * затирает содержимое окна ввода, поэтому проверяем результат и повторяем. */
  (function restoreDraftAfterRestart() {
    try {
      var raw = localStorage.getItem("__agyDraftRestore");
      if (!raw) return;
      var d = JSON.parse(raw);
      /* Черновик сохраняется через innerText, поэтому чипы в нём превращаются в
         мусорные литералы "@contextScopeItemMention" — вырезаем их перед вставкой. */
      if (d && typeof d.text === "string") {
        d.text = d.text.replace(/@(?:contextScopeItemMention|scopeItemMention)(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])(?:contextScopeItemMention|scopeItemMention)(?![A-Za-z0-9_])/g, "");
      }
      if (!d || !d.text || (Date.now() - d.ts) > 300000) {
        localStorage.removeItem("__agyDraftRestore"); return;
      }

      var navTarget = null;
      try {
        var nav = JSON.parse(localStorage.getItem("__agyNavRestore") || "null");
        if (nav && nav.path) navTarget = nav.path;
      } catch (_) {}

      // Черновик принадлежит конкретному диалогу. Если первая загрузка после
      // рестарта ядра сорвалась (ядро отдало HTML вместо скрипта), приложение
      // открывается на «Проектах» — вставлять текст в композер главного экрана
      // нельзя, он должен вернуться в тот же чат.
      function convId(p) {
        var m = /^\/c\/([0-9a-f-]{8,})/i.exec(p || "");
        return m ? m[1] : null;
      }

      // Маршрут после перезагрузки может отличаться хэшем/query (приложение
      // нормализует адрес), из-за чего строгое сравнение не срабатывало и текст
      // черновика удалялся. Сравниваем ещё и по id диалога.
      function onTargetRoute() {
        var cur = location.pathname + location.search + location.hash;
        if (navTarget && cur === navTarget) return true;
        var a = convId(location.pathname), b = convId(navTarget);
        if (a && b) return a === b;
        if (navTarget) return false;
        return location.pathname !== "/";
      }

      function insertDraft(left) {
        var BOX_SEL = "[data-testid='agent-input-box']";
        var ed = document.querySelector(BOX_SEL + " [contenteditable='true']");
        if (!ed) {
          if (left > 0) setTimeout(function () { insertDraft(left - 1); }, 400);
          return;
        }
        var cur = ((ed.innerText !== undefined ? ed.innerText : ed.textContent) || "").trim();
        var targetText = (d.text || "").trim();
        // Защита от дублирования: если текст уже присутствует в редакторе (React восстановил состояние сам) — не дублируем!
        if (cur && (cur === targetText || cur.indexOf(targetText) >= 0 || targetText.indexOf(cur) >= 0)) {
          try { localStorage.removeItem("__agyDraftRestore"); } catch (_) {}
          return;
        }
        window.__agyInsertIntoChat(d.text, false);
        try { console.info("[AGY draft] restored " + targetText.length + " chars into " + location.pathname); } catch (_) {}
        // React может перерисовать композер и стереть вставку — проверяем и
        // повторяем один раз, но запись удаляем только после успешной вставки.
        setTimeout(function () {
          try {
            var ed2 = document.querySelector(BOX_SEL + " [contenteditable='true']");
            var now = ed2 ? ((ed2.innerText !== undefined ? ed2.innerText : ed2.textContent) || "").trim() : "";
            if (now && now.indexOf(targetText) >= 0) {
              localStorage.removeItem("__agyDraftRestore");
            } else {
              try { console.warn("[AGY draft] text vanished after insert, retrying"); } catch (_) {}
              window.__agyInsertIntoChat(d.text, false);
              setTimeout(function () { try { localStorage.removeItem("__agyDraftRestore"); } catch (_) {} }, 600);
            }
          } catch (_) {}
        }, 1200);
      }

      var attempts = 0;
      var t = setInterval(function () {
        var BOX_SEL = "[data-testid='agent-input-box']";
        var ed = document.querySelector(BOX_SEL + " [contenteditable='true']");
        if (ed && onTargetRoute()) {
          clearInterval(t);
          setTimeout(function () { insertDraft(3); }, 500);
          return;
        }
        if (++attempts > 100) {
          clearInterval(t);
          // маршрут так и не вернулся — не оставляем черновик чужому чату
          try { console.warn("[AGY draft] route did not return (" + navTarget + " vs " + location.pathname + "), draft dropped"); } catch (_) {}
          try { localStorage.removeItem("__agyDraftRestore"); } catch (_) {}
        }
      }, 300);
    } catch (_) {}
  })();

  var lastShadeTime = 0;
  window.__agyOnShadeReply = function(payload) {
    if (!payload) return;
    if (payload.time && payload.time === lastShadeTime) return;
    if (payload.time) lastShadeTime = payload.time;
    var text = payload.text || "";
    var isApprove = (payload.type === "approve" || text === "__AGY_APPROVE__");

    if (isApprove) {
      var btns = Array.from(document.querySelectorAll("button"));
      var approveBtn = btns.find(function(b) {
        if (!b.offsetParent) return false;
        var tid = b.getAttribute("data-testid") || "";
        if (tid === "run-button" || tid === "accept-action-button" || tid === "approve-button") return true;
        var t = (b.textContent || "").trim().toLowerCase();
        return /^(разрешить|разрешить один раз|разрешить всегда|выполнить|продолжить|run|allow|allow once|always allow|accept)$/i.test(t);
      });
      if (approveBtn) {
        approveBtn.click();
      }
      return;
    }

    if (text && text !== "__AGY_APPROVE__") {
      window.__agyInsertIntoChat(text, true);
    }
  };

  /* Poll notifications replies from Android shade */
  setInterval(function () {
    try {
      if (window.AgyShade && typeof window.AgyShade.pollReplies === "function") {
        var res = window.AgyShade.pollReplies();
        if (res && res !== "[]") {
          var arr = JSON.parse(res);
          for (var i = 0; i < arr.length; i++) {
            window.__agyOnShadeReply(arr[i]);
          }
        }
      }
    } catch (e) {}
  }, 1200);

  /* Watch for approval prompts and agent responses to post Android notifications */
  var lastNotifiedApproval = 0;
  var lastApprovalSnippet = "";
  var lastNotifiedMessage = "";
  var lastProgressNotify = 0;
  var progressNotifiedThisRun = false;
  var progressRunningLast = false;
  // Shield "Не спрашивать" (auto) mode = terminal auto-execution EAGER (3)
  // in the agyShieldOv mirror. In that mode no approval notification should
  // ever be sent — at most a passive progress message.
  function shieldAutoMode() {
    try {
      var o = JSON.parse(window.localStorage.getItem("agyShieldOv") || "{}");
      return !!o && o.term === 3;
    } catch (e) { return false; }
  }
  function checkAgentActivity() {
    try { /*agy-shade-prefs*/
      if (!window.AgyShade || typeof window.AgyShade.notify !== "function") return;
      var __sp = (window.__agyGetShadePrefs ? window.__agyGetShadePrefs() : { enabled: true, onReply: true, onQuestion: true, inForeground: false });
      if (!__sp.enabled) return;
      var __allowNow = document.hidden || !!__sp.inForeground;
      if (!__allowNow && window.AgyShade.cancel) {
        try { window.AgyShade.cancel("agent_progress"); window.AgyShade.cancel("agent_approval"); } catch (e) {}
      }

      // 1. Approval requests: buttons exist only when the Shield requires confirmation.
      //    Notify (with action) ONLY when the app is minimized; in foreground the user sees it.
      var btns = (__allowNow && __sp.onQuestion) ? Array.from(document.querySelectorAll("button")) : [];
      var approveBtn = null;
      if (!shieldAutoMode()) {
        approveBtn = btns.find(function (b) {
          if (b.disabled) return false;
          if (b.closest("[data-testid='bottom-sheet'],.agy-providers,.agy-cust,.agy-mcp,.agy-tools")) return false;
          var t = (b.textContent || "").trim().toLowerCase();
          return /^(разрешить|разрешить один раз|разрешить всегда|allow|allow once|always allow)$/i.test(t) ||
            b.getAttribute("data-testid") === "run-button" || b.getAttribute("data-testid") === "accept-action-button";
        });
      }

      if (approveBtn) {
        var now = Date.now();
        var container = approveBtn.closest("[class*='step'],[class*='card'],[role='dialog']") || approveBtn.parentElement;
        var textSnippet = container ? (container.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160) : T("Требуется подтверждение действия агента", "The agent requires your confirmation");
        // Deduplicate by snippet: the same pending approval notifies ONCE.
        // Re-allow the same snippet only after 5 minutes (user dismissed it).
        if (textSnippet !== lastApprovalSnippet || (now - lastNotifiedApproval > 300000)) {
          lastApprovalSnippet = textSnippet;
          lastNotifiedApproval = now;
          window.AgyShade.notify("agent_approval", T("Leostryx — Требуется подтверждение", "Leostryx — Confirmation required"), textSnippet, true);
        }
      } else if (document.hidden) {
        // Approval resolved (or none pending): drop stale approval / progress notifications.
        if (lastApprovalSnippet) {
          lastApprovalSnippet = "";
          try { if (window.AgyShade.cancel) window.AgyShade.cancel("agent_approval"); } catch (e) {}
        }
        try { if (window.AgyShade.cancel) window.AgyShade.cancel("agent_progress"); } catch (e) {}
      }

      // 2. Detect Agent Response completion (background or foreground if enabled)
      if (__allowNow && __sp.onReply) {
        var responses = document.querySelectorAll("[data-testid='agent-turn'],[class*='agent-message'],[data-testid='cascade-step']");
        if (responses.length > 0) {
          var lastResp = responses[responses.length - 1];
          var respText = (lastResp.textContent || "").replace(/\s+/g, " ").trim();
          if (respText && respText !== lastNotifiedMessage && respText.length > 10) {
            var isStreaming = !!lastResp.querySelector("[class*='animate-spin'],.spinner,[data-testid='spinner']");
            if (!isStreaming) {
              lastNotifiedMessage = respText;
              var snippet = respText.slice(0, 150) + (respText.length > 150 ? "..." : "");
              window.AgyShade.notify("agent_reply", T("Leostryx — Ответ агента", "Leostryx — Agent reply"), snippet, false);
            }
          }
        }
      }
    } catch (e) {}
  }
  setInterval(checkAgentActivity, 2000);
  var SVG_ICONS = {
    bot: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    bug: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></svg>',
    code: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    doc: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>',
    shield: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
    test: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/></svg>',
    image: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
    cpu: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/></svg>'
  };

  var CHAT_SUBAGENTS = [
    { id: "self", name: "self", title: T("Текущий агент", "Current agent"), desc: T("Копия контекста и инструментов", "Copy of context and tools"), svg: SVG_ICONS.bot },
    { id: "research", name: "research", title: T("Исследователь", "Researcher"), desc: T("Поиск в кодовой базе и сети", "Codebase and web search"), svg: SVG_ICONS.search },
    { id: "android-debugger", name: "android-debugger", title: T("Android отладчик", "Android debugger"), desc: T("Краши, logcat, JNI, jadx-agy", "Crashes, logcat, JNI, jadx-agy"), svg: SVG_ICONS.bug },
    { id: "code-reviewer", name: "code-reviewer", title: T("Код-ревью", "Code review"), desc: T("Поиск багов и утечек памяти", "Bug and memory-leak hunting"), svg: SVG_ICONS.code },
    { id: "docs-architect", name: "docs-architect", title: T("Архитектор доков", "Docs architect"), desc: T("README, CHANGELOG, Mermaid", "README, CHANGELOG, Mermaid"), svg: SVG_ICONS.doc },
    { id: "security-auditor", name: "security-auditor", title: T("Аудитор безопасности", "Security auditor"), desc: T("OWASP Top 10, уязвимости", "OWASP Top 10, vulnerabilities"), svg: SVG_ICONS.shield },
    { id: "test-engineer", name: "test-engineer", title: T("Инженер тестов", "Test engineer"), desc: T("Модульные и интеграционные тесты", "Unit and integration tests"), svg: SVG_ICONS.test },
    { id: "image-generator", name: "image-generator", title: T("Генератор картинок", "Image generator"), desc: T("Создание и редактирование изображений", "Image creation and editing"), svg: SVG_ICONS.image }
  ];

  function getSubagentsCatalog() {
    var list = CHAT_SUBAGENTS.slice();
    try {
      var raw = localStorage.getItem("agyCustomSubagents");
      if (raw) {
        var extra = JSON.parse(raw);
        if (Array.isArray(extra)) {
          extra.forEach(function (x) {
            if (x && x.name && !list.some(function (i) { return i.name === x.name; })) {
              list.push({ id: x.name, name: x.name, title: x.title || x.name, desc: x.desc || T("Кастомный субагент", "Custom subagent"), svg: SVG_ICONS.cpu });
            }
          });
        }
      }
    } catch (e) {}
    return list;
  }

  const subagentPanels = window.__agyComposerPopovers;
  let stopWatchingAgents = null;

  function closeSubagentsMenu() {
    stopWatchingAgents?.();
    stopWatchingAgents = null;
    var old = document.getElementById("agy-subagents-popover");
    if (!old) return false;
    old.remove();
    return true;
  }
  window.__agySubagentsClose = closeSubagentsMenu;

  function toggleSubagentsMenu(button) {
    if (closeSubagentsMenu()) return;
    subagentPanels.request(button,"#agy-subagent-btn",openSubagentsMenu);
  }

  function openSubagentsMenu(button,box) {
    var pop = document.createElement("div");
    pop.id = "agy-subagents-popover";
    pop.setAttribute("data-agy-no-translate", "");
    pop.style.cssText = "position:fixed;z-index:9000;" +
      "background:var(--agy-glass-surface);border:none;" +
      "border-radius:16px;box-shadow:var(--agy-glass-shadow);" +
      "padding:10px;display:flex;flex-direction:column;gap:4px;overflow-y:auto;box-sizing:border-box";

    var hdr = document.createElement("div");
    hdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:4px 6px 8px;" +
      "border-bottom:1px solid rgba(127,127,127,.18);margin-bottom:4px;font-size:13px;font-weight:600;color:var(--foreground,#eee)";
    hdr.innerHTML = "<span style='display:inline-flex;align-items:center;gap:6px'>" + SVG_ICONS.bot +
      "<span>" + T("Субагенты", "Subagents") + "</span></span>" +
      "<span style='font-size:11px;font-weight:400;color:#888'>" + T("нажмите для вызова", "tap to invoke") + "</span>";
    pop.appendChild(hdr);

    var list = getSubagentsCatalog();
    list.forEach(function (ag) {
      var item = document.createElement("button");
      item.type = "button";
      item.style.cssText = "display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;" +
        "border:0;border-radius:10px;background:transparent;cursor:pointer;text-align:left;font:inherit;" +
        "color:var(--foreground,#eee);transition:background .12s";
      item.onmouseenter = function () { item.style.background = "var(--agy-glass-item-hover, rgba(255,255,255,.08))"; };
      item.onmouseleave = function () { item.style.background = "transparent"; };

      var ic = document.createElement("span");
      ic.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;color:var(--primary,#0b84ff);flex-shrink:0";
      ic.innerHTML = ag.svg || SVG_ICONS.bot;
      item.appendChild(ic);

      var txtWrap = document.createElement("div");
      txtWrap.style.cssText = "display:flex;flex-direction:column;gap:1px;min-width:0;flex:1";

      var tTitle = document.createElement("div");
      tTitle.style.cssText = "font-size:13px;font-weight:600;line-height:1.2;color:var(--foreground,#eee);display:flex;align-items:center;gap:6px";
      tTitle.textContent = ag.title;
      var tBadge = document.createElement("span");
      tBadge.style.cssText = "font-size:10.5px;font-weight:400;color:var(--primary,#0b84ff);font-family:ui-monospace,monospace";
      tBadge.textContent = "@" + ag.name;
      tTitle.appendChild(tBadge);
      txtWrap.appendChild(tTitle);

      var tDesc = document.createElement("div");
      tDesc.style.cssText = "font-size:11px;color:#999;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
      tDesc.textContent = ag.desc;
      txtWrap.appendChild(tDesc);

      item.appendChild(txtWrap);

      item.onclick = function (ev) {
        ev.stopPropagation();
        closeSubagentsMenu();
        var prompt = "@" + ag.name + " ";
        window.__agyInsertIntoChat(prompt, false);
      };
      pop.appendChild(item);
    });

    if (!subagentPanels.place(pop,box)) return;
    document.body.appendChild(pop);
    stopWatchingAgents = subagentPanels.watch(box,() => {
      if (!subagentPanels.place(pop,box)) closeSubagentsMenu();
    });
  }

  document.addEventListener("pointerdown", function (e) {
    var p = document.getElementById("agy-subagents-popover");
    if (!p) return;
    if (!p.contains(e.target) && !e.target.closest("#agy-subagent-btn")) {
      closeSubagentsMenu();
    }
  }, true);

  /* React владеет футером окна ввода, а наша кнопка — чужой узел в его списке
   * детей. React перерисовывает эту строку на каждое изменение состояния
   * композера (первый символ, появление «отправить», чипы вложений); вставка
   * узла в этот момент заставляет React пересобрать строку, contenteditable
   * пересоздаётся, фокус теряется, и Android закрывает клавиатуру — она
   * начинает открываться/закрываться при каждом тапе по полю. Поэтому футер
   * правится только когда редактор НЕ в фокусе; после потери фокуса кнопка
   * возвращается сразу (focusout) или следующим тиком 400 мс. */
  function composerEditorFocused() {
    var ae = document.activeElement;
    if (!ae || ae === document.body || !ae.closest) return false;
    if (!ae.closest(BOX)) return false;
    return !!(ae.isContentEditable || ae.tagName === "TEXTAREA" ||
      ae.getAttribute("contenteditable") === "true");
  }

  function attachSubagentButton() {
    var box = document.querySelector(BOX);
    if (!box) { closeSubagentsMenu(); return; }
    if (composerEditorFocused()) return;     // не трогаем DOM во время ввода

    var plus = box.querySelector("button[aria-label='Add context'], button[aria-label='Добавить контекст'], [data-testid='attach-button']");
    var footer = plus ? plus.closest("[class*='input-footer']") : box.querySelector("[class*='input-footer']");
    if (!footer) return;
    var group = footer.lastElementChild;
    if (!group || (plus && group.contains(plus))) return;
    if (group.querySelector("#agy-subagent-btn")) return;

    var stale = document.getElementById("agy-subagent-btn");
    if (stale) { try { stale.remove(); } catch (_) {} }

    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "agy-subagent-btn";
    btn.title = T("Субагенты (вызов в чате)", "Subagents (invoke in chat)");
    btn.setAttribute("aria-label", T("Субагенты", "Subagents"));
    btn.className = "agy-subagent-btn p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer";
    btn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;" +
      "padding:0;border:0;border-radius:9999px;background:transparent;cursor:pointer;line-height:1;" +
      "color:var(--secondary-foreground, currentColor);flex-shrink:0;transition:background-color .15s, color .15s";
    btn.innerHTML = SVG_ICONS.bot;
    btn.addEventListener("pointerdown", function (e) {
      e.preventDefault();       // иначе тап по кнопке уводит фокус и дёргает клавиатуру
      e.stopPropagation();
    });
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      toggleSubagentsMenu(btn);
    });

    var shield = group.querySelector(".agy-shield-btn");
    if (shield) {
      group.insertBefore(btn, shield);
    } else {
      group.insertBefore(btn, group.firstChild);
    }
  }

  // Attach via unified rAF-throttled DOM bus (fallback timer only if unavailable)
  try {
    if (window.__agyDomBus) {
      window.__agyDomBus.onChildFrame(attachSubagentButton);
      if (document.body) attachSubagentButton();
      else document.addEventListener("DOMContentLoaded", attachSubagentButton, { once: true });
    } else {
      setInterval(attachSubagentButton, 1500);
    }
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) attachSubagentButton();
    });
  } catch (_) {
    setInterval(attachSubagentButton, 1500);
  }

  // Пока редактор в фокусе мы молчим — вернуть кнопку сразу после blur.
  document.addEventListener("focusout", function (e) {
    var t = e.target;
    if (t && t.closest && t.closest(BOX)) setTimeout(attachSubagentButton, 0);
  }, true);

  /* ---- Background Keep-Alive for Uninterrupted Chat & Agent Execution ------
   * When the user minimizes the app, Chromium WebView on Android throttles
   * DOM timers to >=1min and suspends streaming fetch/SSE connections unless
   * a background thread (Web Worker) and active media playback are present.
   * We combine:
   * 1. Dedicated background Web Worker with high-frequency tick.
   * 2. Silent PCM HTML5 Audio loop with MediaSession metadata (immune to Doze/freezing).
   * 3. Network keep-alive ping on return from background. */
  var bgAudio = null;
  var bgWorker = null;
  var isKeepAliveActive = false;
  var lastUserActivity = 0;
  var PROTECT_WINDOW_MS = 30 * 60 * 1000;

  function generateSilentPcmWav() {
    try {
      var sampleRate = 8000;
      var numSamples = sampleRate; // 1 second mono
      var buffer = new Uint8Array(44 + numSamples);
      buffer.set([0x52, 0x49, 0x46, 0x46]); // "RIFF"
      var fileSize = 36 + numSamples;
      buffer[4] = fileSize & 0xff; buffer[5] = (fileSize >> 8) & 0xff;
      buffer[6] = (fileSize >> 16) & 0xff; buffer[7] = (fileSize >> 24) & 0xff;
      buffer.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
      buffer.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
      buffer.set([16, 0, 0, 0], 16); buffer.set([1, 0], 20); buffer.set([1, 0], 22);
      buffer[24] = sampleRate & 0xff; buffer[25] = (sampleRate >> 8) & 0xff;
      buffer[28] = sampleRate & 0xff; buffer[29] = (sampleRate >> 8) & 0xff;
      buffer.set([1, 0], 32); buffer.set([8, 0], 34);
      buffer.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
      buffer[40] = numSamples & 0xff; buffer[41] = (numSamples >> 8) & 0xff;
      for (var i = 0; i < numSamples; i++) buffer[44 + i] = 128; // PCM 8-bit center/silence
      var binary = "";
      for (var j = 0; j < buffer.length; j++) binary += String.fromCharCode(buffer[j]);
      return "data:audio/wav;base64," + btoa(binary);
    } catch (_) {
      return "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
    }
  }

  function initWorker() {
    if (bgWorker) return;
    try {
      var code = "var t=null;self.onmessage=function(e){if(e.data==='start'){if(!t)t=setInterval(function(){self.postMessage('tick');},1000);}else if(e.data==='stop'){if(t){clearInterval(t);t=null;}}};";
      var blob = new Blob([code], { type: "application/javascript" });
      bgWorker = new Worker(URL.createObjectURL(blob));
      bgWorker.onmessage = function (ev) {
        if (ev.data === "tick" && document.hidden) {
          // Keep internal timing alive in background
          if (shouldProtect() && !isKeepAliveActive) startKeepAlive();
        }
      };
    } catch (_) {}
  }

  function markUserActivity() {
    lastUserActivity = Date.now();
  }

  function isChatRunning() {
    try {
      if (document.querySelector(
        "[data-tooltip-id='input-send-button-cancel-tooltip']," +
        "[data-tooltip-id='input-send-button-cancel']," +
        "[data-testid='send-button-pending']," +
        "[aria-label='Stop'],[aria-label='Остановить']," +
        "[aria-label='Cancel'],[aria-label='Отмена']," +
        "[data-state='streaming'],[data-streaming='true']," +
        ".agy-streaming-indicator")) {
        return true;
      }
    } catch (e) {}
    return false;
  }

  function shouldProtect() {
    if (isChatRunning()) return true;
    if (!lastUserActivity) return false;
    return (Date.now() - lastUserActivity) < PROTECT_WINDOW_MS;
  }

  function startKeepAlive() {
    if (isKeepAliveActive) return;
    try {
      initWorker();
      if (bgWorker) bgWorker.postMessage("start");
      if (!bgAudio) {
        bgAudio = new Audio(generateSilentPcmWav());
        bgAudio.loop = true;
        bgAudio.volume = 0.05;
      }
      isKeepAliveActive = true;
      var p = bgAudio.play();
      if (p && p.catch) p.catch(function () { isKeepAliveActive = false; });
      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: "Leostryx Background Worker",
            artist: "Leostryx"
          });
          navigator.mediaSession.playbackState = "playing";
        } catch (_) {}
      }
    } catch (e) {
      isKeepAliveActive = false;
    }
  }

  function stopKeepAlive() {
    if (!isKeepAliveActive) return;
    try {
      if (bgWorker) bgWorker.postMessage("stop");
      if (bgAudio) bgAudio.pause();
      if ("mediaSession" in navigator) {
        try { navigator.mediaSession.playbackState = "paused"; } catch (_) {}
      }
    } catch (e) {}
    isKeepAliveActive = false;
  }

  function checkBackgroundState() {
    if (document.hidden) {
      markUserActivity();
      startKeepAlive();
    } else if (isChatRunning()) {
      startKeepAlive();
    } else if (isKeepAliveActive) {
      stopKeepAlive();
    }
  }

  document.addEventListener("visibilitychange", checkBackgroundState);
  document.addEventListener("pointerdown", markUserActivity, true);
  document.addEventListener("keydown", markUserActivity, true);
  document.addEventListener("input", markUserActivity, true);

  markUserActivity();
  setInterval(function () {
    if (isKeepAliveActive) return;
    if (document.hidden && shouldProtect()) startKeepAlive();
  }, 1500);

  function recoverAfterBackground() {
    markUserActivity();
    if (document.hidden || shouldProtect()) startKeepAlive();

  }
  window.addEventListener("agy:host-resume", recoverAfterBackground);
  document.addEventListener("resume", recoverAfterBackground);
  window.addEventListener("focus", recoverAfterBackground);
  window.addEventListener("pageshow", recoverAfterBackground);

  /* ---- Battery optimisation (Doze) bootstrap ------------------------------
   * With an active screen-off Doze the OS blocks the app's network, the
   * core↔gateway stream stalls and the running session is dropped. The native
   * `power` op whitelists the app through Shizuku when it is available, and
   * always reports the state to the log so the cause is diagnosable. Runs at
   * most once every 6 hours, silently. */
  (function ensurePowerExemption() {
    var KEY = "agyPowerExemptCheck", SIX_H = 6 * 60 * 60 * 1000;
    try {
      if (Date.now() - parseInt(localStorage.getItem(KEY) || "0", 10) < SIX_H) return;
    } catch (e) { return; }
    var bridge = window.AgyTools;
    if (!bridge || typeof bridge.start !== "function" || typeof bridge.read !== "function") return;
    var job = "";
    try { job = bridge.start("power", ""); } catch (e) { return; }
    if (!job || /^ERR/.test(job)) return;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      var res = {};
      try { res = JSON.parse(bridge.read(job) || "{}"); } catch (e) {}
      var done = res && res.rc !== undefined && res.rc !== "";
      if (!done && tries < 20) return;
      clearInterval(timer);
      var log = (res && res.log) || "";
      var m = /whitelisted=([A-Za-z-]+)/.exec(log);
      var st = m ? m[1] : "";
      if (st === "no") {
        console.warn("[AGY power] Battery optimisation is ON for the app: " +
          "background sessions may drop when the screen turns off.");
      } else if (st && st !== "yes") {
        console.warn("[AGY power] Battery optimisation state unavailable (" + st + ").");
      }
    }, 700);
  })();

  try { sessionStorage.removeItem("agy_composer_draft"); } catch (e) {}
})();

/* ---- Баг 3: вложения в окне ввода переживают переключение ядра ------------
 * Переключение ядра — это остановка core. UI грузится по HTTPS с того же
 * самого core (https://127.0.0.1:48175/), поэтому restartCore() = страница
 * умирает и грузится заново: React-состояние окна ввода (текст и файлы)
 * исчезает. Текст восстанавливает __agyDraftRestore, а вложения так нельзя —
 * File-объекты живут только в памяти вкладки.
 *
 * Поэтому выбранные файлы сразу складываем в IndexedDB (origin тот же —
 * https://127.0.0.1:48175) и после возврата ядра отдаём их обратно в штатный
 * <input type=file> окна ввода: приложение само их загрузит и покажет как
 * обычные вложения, без обходов React-состояния.
 *
 * Копию удаляем, когда вложения исчезли из окна ввода (отправка или удаление),
 * чтобы при следующем переключении не воскресить уже отправленный файл. */
(function () {
  var DB_NAME = "agyComposerRestore", STORE = "pending", KEY = "attachments";
  var TS_KEY = "__agyAttachTs";
  var TTL = 180000;          // сколько живёт отметка о выборе файлов
  var injecting = false;     // защита от повторного перехвата своего же change
  var lastPickAt = 0;

  function openDB() {
    return new Promise(function (resolve, reject) {
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore(STORE); } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function tx(mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var t = db.transaction(STORE, mode), st = t.objectStore(STORE), out;
          out = fn(st);
          t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : true); };
          t.onerror = function () { resolve(false); };
          t.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function store(files) { return tx("readwrite", function (st) { return st.put(files, KEY); }); }
  function drop() { return tx("readwrite", function (st) { return st.delete(KEY); }); }
  function peek() {
    return tx("readonly", function (st) {
      var out = { result: null };
      var req = st.get(KEY);
      req.onsuccess = function () { out.result = req.result || null; };
      return out;
    });
  }
  function appendFiles(newFiles) {
    return peek().then(function (existing) {
      var list = (existing && Array.isArray(existing)) ? existing.slice() : [];
      for (var i = 0; i < newFiles.length; i++) {
        var f = newFiles[i];
        var dup = false;
        for (var j = 0; j < list.length; j++) {
          if (list[j].name === f.name && list[j].size === f.size && list[j].lastModified === f.lastModified) {
            dup = true;
            break;
          }
        }
        if (!dup) list.push(f);
      }
      return store(list);
    });
  }
  window.__agyAppendFiles = appendFiles;

  function take() {
    return tx("readwrite", function (st) {
      var out = { result: null };
      var req = st.get(KEY);
      req.onsuccess = function () { out.result = req.result || null; };
      st.delete(KEY);
      return out;
    });
  }

  function fileInputs() {
    var all = Array.prototype.slice.call(document.querySelectorAll("input[type='file']"));
    return all.filter(function (el) {
      // У загрузки файлов проекта свой data-testid, у диалогов — свои input'ы:
      // трогаем только поле выбора вложений окна ввода.
      if (el.getAttribute("data-testid")) return false;
      if (el.closest("[role='dialog'],[aria-modal='true']")) return false;
      return true;
    });
  }
  function composerInput() {
    var list = fileInputs();
    if (list.length <= 1) return list[0] || null;
    var near = list.filter(function (el) {
      return !!(el.closest("[data-testid='agent-input-box']") || el.closest("footer"));
    });
    return near[near.length - 1] || list[list.length - 1];
  }

  /* 1. Запоминаем каждый выбор файла в окне ввода (накапливаем, а не перезаписываем). */
  document.addEventListener("change", function (e) {
    if (injecting) return;
    var el = e.target;
    if (!el || el.tagName !== "INPUT" || el.type !== "file") return;
    if (el.getAttribute("data-testid")) return;
    if (el.closest("[role='dialog'],[aria-modal='true']")) return;
    var files = el.files;
    if (!files || !files.length) return;
    lastPickAt = Date.now();
    var arr = Array.prototype.slice.call(files);
    appendFiles(arr).then(function (ok) {
      try { localStorage.setItem(TS_KEY, String(Date.now())); } catch (e) {}
      if (!ok) console.warn("[AGY draft] attachments were not stored for restore");
    });
  }, true);

  /* 2. Вложения удаляем ТОЛЬКО после отправки сообщения или явного удаления пользователем. */
  (function watchConsumed() {
    var prev = -1;
    setInterval(function () {
      // Защита: во время смены ядра или показа экрана загрузки НЕ сбрасываем вложения!
      try {
        if (localStorage.getItem("__agyCoreRestart") || (window.__agyLoading && typeof window.__agyLoading.isActive === "function" && window.__agyLoading.isActive())) {
          return;
        }
      } catch (_) {}

      var chips = document.querySelectorAll("[data-testid='input-attachment']");
      var n = chips.length;
      if (prev > 0 && n === 0 && Date.now() - lastPickAt > 4000) {
        drop();
      } else if (prev > n && n > 0) {
        peek().then(function (existing) {
          if (!existing || !existing.length) return;
          var labels = Array.prototype.map.call(chips, function (c) {
            var open = c.querySelector("[data-testid='input-attachment-open']");
            return ((open && open.getAttribute("aria-label")) || c.getAttribute("aria-label") || c.textContent || "").toLowerCase();
          });
          var filtered = existing.filter(function (f) {
            var fn = (f.name || "").toLowerCase();
            return labels.some(function (l) { return l.indexOf(fn) >= 0; });
          });
          if (filtered.length !== existing.length) store(filtered);
        });
      }
      prev = n;
    }, 900);
  })();

  /* 3. После возврата ядра отдаём файлы обратно в окно ввода. */
  (function restoreAfterRestart() {
    var ts = 0;
    try { ts = parseInt(localStorage.getItem(TS_KEY) || "0", 10); } catch (e) { return; }
    if (!ts || (Date.now() - ts) > TTL) return;
    var navTarget = null;
    try {
      var nav = JSON.parse(localStorage.getItem("__agyNavRestore") || "null");
      if (nav && nav.path) navTarget = nav.path;
    } catch (_) {}
    function onTargetRoute() {
      var cur = location.pathname + location.search + location.hash;
      if (navTarget) return cur === navTarget;
      return location.pathname !== "/";
    }
    var attempts = 0;
    var timer = setInterval(function () {
      var input = composerInput();
      var editor = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true']");
      if ((input && editor && onTargetRoute()) || ++attempts > 60) {
        clearInterval(timer);
        if (!input || !editor || !onTargetRoute()) {
          drop(); try { localStorage.removeItem(TS_KEY); } catch (e) {}
          return;
        }
        setTimeout(function () {
          take().then(function (files) {
            if (!files || !files.length) { try { localStorage.removeItem(TS_KEY); } catch (e) {} return; }
            try { localStorage.removeItem(TS_KEY); } catch (e) {}
            try {
              var dt = new DataTransfer();
              for (var i = 0; i < files.length; i++) {
                var f = files[i];
                if (f instanceof File) {
                  dt.items.add(f);
                } else if (f instanceof Blob) {
                  dt.items.add(new File([f], f.name || ("attachment-" + i), { type: f.type || "application/octet-stream" }));
                }
              }
              injecting = true;
              input.files = dt.files;
              input.dispatchEvent(new Event("change", { bubbles: true }));
              input.dispatchEvent(new Event("input", { bubbles: true }));
              setTimeout(function () { injecting = false; }, 4000);
            } catch (err) {
              injecting = false;
              console.warn("[AGY draft] attachment restore failed: " + err);
            }
          });
        }, 1200);
      }
    }, 500);
  })();
  // Ensure mobile extra-keys bar loads even if WebView served a cached index.html.
  if (!window.__agyTermKeysReady && !document.querySelector('script[src*="agy_term_keys.js"]')) {
    var tk = document.createElement("script");
    var isHttpTk = location && (location.protocol === "http:" || location.protocol === "https:");
    tk.src = (isHttpTk ? "/agy_term_keys.js" : "./agy_term_keys.js") + "?v=leostryx-3.2.2n";
    (document.head || document.documentElement).appendChild(tk);
  }
})();
