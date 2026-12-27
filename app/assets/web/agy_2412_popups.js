/* Leostryx 2.41.2: 3.2.6-style popup behaviour helpers.
   Applies 3.2.6 "tight menu" density to short menus (all items <= 30 chars),
   narrow width to group/sort/filter submenus, and touch long-press menus on
   chat/project rows in EVERY list (sidebar, mobile history list, chats
   inside a project, agent rows/threads) — not only the desktop sidebar.
   No dimming; blur only on the slash typeahead (visuals: agy_2412_adapt.css).
*/
(function () {
  if (window.__agy2412Popups) return;
  window.__agy2412Popups = true;

  var rafId = 0;

  /* 3.2.8 behaviour: the artifact window opens full-window. When a pane with
     the native "toggle-maximize-pane" button appears and it hosts artifact
     content (not a terminal), expand it once. A manual toggle is respected. */
  var maximizedPanes = new WeakSet();

  function isArtifactPane(btn) {
    var pane = btn.closest('[role="region"], [role="dialog"], section, aside') || btn.parentElement?.parentElement;
    if (!pane) return false;
    if (pane.querySelector('[data-testid*="terminal"], [class*="terminal-canvas"]')) return false;
    return !!pane.querySelector('iframe, [class*="artifact"], [data-testid*="artifact"], [class*="Artifact"]');
  }

  function maybeMaximizeArtifacts() {
    try {
      var btns = document.querySelectorAll('[data-testid="toggle-maximize-pane"]');
      for (var i = 0; i < btns.length; i++) {
        var btn = btns[i];
        if (maximizedPanes.has(btn)) continue;
        var iconText = (btn.textContent || "").trim();
        if (iconText && iconText.indexOf("fullscreen_exit") === 0) { maximizedPanes.add(btn); continue; }
        if (!isArtifactPane(btn)) continue;
        maximizedPanes.add(btn);
        btn.click();
      }
    } catch (_) {}
  }

  function itemLabel(it) {
    var c = it.cloneNode(true);
    var hints = c.querySelectorAll('.ml-auto, .tabular-nums, kbd, [data-testid="menu-option-trailing-label"]');
    for (var k = 0; k < hints.length; k++) hints[k].remove();
    return (c.textContent || "").replace(/\s+/g, " ").trim();
  }
  /* Group/sort/filter/display submenus of the conversation-list filter menu
     get the 3.2.6 narrow geometry (148-210px, .agy-narrow-menu in agy_ru.css);
     the parent filter menu (it holds the *-submenu-trigger rows) is tagged
     separately so CSS can size it to content instead of native w-72. */
  var NARROW_OPT = '[data-testid^="group-by-option-"], [data-testid^="sort-option-"], ' +
    '[data-testid^="folder-sort-option-"], [data-testid^="filter-option-"], ' +
    '[data-testid^="display-option-"], [data-testid="subtitle-option-location"]';
  var FILTER_TRIG = '[data-testid="group-by-submenu-trigger"], [data-testid="sort-by-submenu-trigger"], ' +
    '[data-testid="sort-folders-submenu-trigger"], [data-testid="filter-submenu-trigger"], ' +
    '[data-testid="display-submenu-trigger"]';
  function decorateTightMenus() {
    var menus;
    try { menus = document.querySelectorAll('[role="menu"], [data-testid="context-menu-popup"], [data-testid="context-menu-submenu-popup"]'); } catch (_) { return; }
    for (var i = 0; i < menus.length; i++) {
      var menu = menus[i];
      // fix4 B7: do NOT skip menus inside a bottom sheet — on mobile the
      // grouping/filter menu renders there, so it never got the narrow/
      // filtermenu tagging and stayed full-width with tall rows.
      /* Direct options only: a parent menu must not inherit narrow from an
         open submenu rendered inside it. */
      var narrow = false, filterParent = false;
      var opts = menu.querySelectorAll(NARROW_OPT);
      for (var n = 0; n < opts.length; n++) {
        if (opts[n].closest('[role="menu"]') === menu) { narrow = true; break; }
      }
      var trigs = menu.querySelectorAll(FILTER_TRIG);
      for (var t = 0; t < trigs.length; t++) {
        if (trigs[t].closest('[role="menu"]') === menu) { filterParent = true; break; }
      }
      menu.classList.toggle("agy-2412-narrow", narrow);
      menu.classList.toggle("agy-2412-filtermenu", filterParent && !narrow);
      var items = menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]');
      /* fix6 (video 12:25 freeze): the model selector renders 100+
         rows; cloning every item label on each DOM mutation batch
         froze opening it. Tight density is for short action menus. */
      if (items.length > 40) {
        if (menu.classList.contains("agy-2412-tight")) menu.classList.remove("agy-2412-tight");
        continue;
      }
      if (!items.length) {
        if (menu.classList.contains("agy-2412-tight")) menu.classList.remove("agy-2412-tight");
        continue;
      }
      var short = true;
      for (var j = 0; j < items.length; j++) {
        var txt = itemLabel(items[j]);
        if (!txt || txt.length > 30) { short = false; break; }
      }
      /* Narrow/filter menus keep regular 14px rows (3.2.6); tight density is
         for short action menus only. */
      menu.classList.toggle("agy-2412-tight", short && !narrow && !filterParent);
    }
  }


  /* ---- Long-press on chat/project rows -> native edit menu (every list) ----
     Native 2.41.2 shows rename/delete/archive/pin only on hover, right-click
     or the hidden kebab. The row component is the same everywhere —
     [data-testid="conversation-row-<variant>"][data-cascade-id] with variant
     "sidebar" (desktop sidebar AND chats inside an expanded project) and
     "history" (mobile conversation list) — wrapped in a Base UI context-menu
     trigger (items = rename/pin/delete/archive/share/... callbacks). Project
     headers ([data-testid="project-header"], inside project-header-container)
     are wrapped the same way (new chat in project, rename, archive, delete).
     Agent rows/threads carry data-sidebar-agent-id / -thread-id.
     So: no container gate. A 420 ms touch long-press anywhere on such a row
     dispatches the synthetic contextmenu the patched main.js accepts
     (nativeEvent.__agyLP bypasses the custom-context-menu pref + touch gate);
     if no menu appears, the row's own kebab / "more" button is clicked.
     A plain tap is untouched (timer only, click suppressed solely after a
     fired long-press on the same row), and scrolling cancels via pointermove. */
  var lp = { t: 0, x: 0, y: 0, target: null, fired: false, firedAt: 0, startedAt: 0 };
  var LP_ROW = '[data-testid^="conversation-row-"][data-cascade-id], ' +
    '[data-testid="project-header"], [data-testid="project-header-container"], ' +
    '[data-sidebar-agent-id], [data-sidebar-agent-thread-id]';
  /* Controls that must keep their own tap: row hover actions, project header
     actions (add-chat / menu buttons), agent expand/more, inputs (rename). */
  var LP_SKIP = 'input, textarea, select, [contenteditable="true"], [role="menuitem"], ' +
    '[role="menu"], [role="dialog"], [data-testid="bottom-sheet"], ' +
    '[data-testid="conversation-view"], [data-testid="new-conversation-button"], ' +
    '[data-testid="conversation-kebab"], [data-testid="conversation-delete-button"], ' +
    '[data-testid="conversation-archive-button"], [data-testid="conversation-pin-button"], ' +
    '[data-testid="conversation-restore-button"], [data-testid="conversation-snooze-button"], ' +
    '[data-testid="conversation-unsnooze-button"], [data-testid="project-header-actions"], ' +
    '[data-testid^="sidebar-agent-more-"], [data-testid^="sidebar-agent-expand-"]';
  function lpCancel() { if (lp.t) { clearTimeout(lp.t); lp.t = 0; } }
  function menuCount() {
    return document.querySelectorAll('[role="menu"], [data-testid="context-menu-popup"], [data-testid="context-menu-submenu-popup"]').length;
  }
  /* Kebab/"more" belonging to THIS row only: inside the row, or in a wrapper
     that contains no other chat row (the old code walked up 8 parents and
     could click the first kebab of a neighbouring chat in the list). */
  function lpFallbackButton(row) {
    var sel = '[data-testid="conversation-kebab"], [data-testid^="sidebar-agent-more-"], ' +
      '[data-testid="project-header-actions"] button[aria-haspopup="menu"], ' +
      '[data-testid="project-header-actions"] button[aria-expanded]';
    var btn = row.querySelector ? row.querySelector(sel) : null;
    if (btn) return btn;
    var up = row.parentElement;
    for (var i = 0; i < 3 && up; i++, up = up.parentElement) {
      var rows = up.querySelectorAll('[data-testid^="conversation-row-"][data-cascade-id], [data-sidebar-agent-id], [data-testid="project-header-container"]');
      if (rows.length > 1) break;
      btn = up.querySelector(sel);
      if (btn) return btn;
    }
    return null;
  }
  function lpFire() {
    lp.t = 0;
    var el = lp.target;
    if (!el || !el.isConnected) return;
    lp.fired = true;
    lp.firedAt = Date.now();
    var before = menuCount();
    try {
      var ax = Math.max(8, Math.min(window.innerWidth - 8, Math.round(lp.x)));
      var ay = Math.max(8, Math.min(window.innerHeight - 8, Math.round(lp.y)));
      var ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window, clientX: ax, clientY: ay, button: 2, buttons: 2 });
      ev.__agyLP = true;
      el.dispatchEvent(ev);
      setTimeout(function () {
        try {
          var cm = document.querySelector('[data-testid="context-menu-popup"]');
          if (cm && document.activeElement && cm.contains(document.activeElement) && document.activeElement !== cm) {
            document.activeElement.blur();
          }
        } catch (_) {}
      }, 30);
    } catch (_) {}
    setTimeout(function () {
      if (menuCount() > before) return;
      var btn = lpFallbackButton(el);
      if (btn) { try { btn.click(); } catch (_) {} }
    }, 180);
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
  }
  function lpStart(target, x, y) {
    if (!target || !target.closest) return;
    if (target.closest(LP_SKIP)) return;
    var rowTarget = target.closest(LP_ROW);
    if (!rowTarget) return;
    /* A nested action button inside the row keeps its tap (the project
       header itself is a button — that one IS the row). */
    var btn = target.closest("button, a[href]");
    if (btn && btn !== rowTarget && !rowTarget.contains(btn)) return;
    /* Any real <button> inside the row is a hover action; the row's own
       full-surface link overlay (<a>) is the normal long-press target. */
    if (btn && btn.tagName === "BUTTON" && btn !== rowTarget) return;
    lp.x = x; lp.y = y; lp.target = rowTarget; lp.startedAt = Date.now();
    lp.t = setTimeout(lpFire, 380);
  }
  document.addEventListener("pointerdown", function (e) {
    lpCancel(); lp.fired = false;
    if ((e.pointerType !== "touch" && e.pointerType !== "pen") || !e.target) return;
    lpStart(e.target, e.clientX, e.clientY);
  }, true);
  /* Android WebView may cancel the pointer stream for its own long-press /
     touch-callout handling before the timer fires, and some builds deliver
     touch events more reliably than pointer events. touchstart is a second
     entry point (deduped by lp.t), pointercancel after a real hold fires
     the menu instead of silently dropping it. */
  document.addEventListener("touchstart", function (e) {
    if (lp.t || lp.fired || !e.touches || e.touches.length !== 1) return;
    lpStart(e.target, e.touches[0].clientX, e.touches[0].clientY);
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (lp.t && (Math.abs(e.clientX - lp.x) > 18 || Math.abs(e.clientY - lp.y) > 18)) lpCancel();
  }, true);
  document.addEventListener("touchmove", function (e) {
    if (lp.t && e.touches && e.touches.length === 1 &&
        (Math.abs(e.touches[0].clientX - lp.x) > 18 || Math.abs(e.touches[0].clientY - lp.y) > 18)) lpCancel();
  }, true);
  document.addEventListener("pointerup", lpCancel, true);
  document.addEventListener("touchend", function () { if (!lp.fired) lpCancel(); }, true);
  document.addEventListener("pointercancel", function () {
    lpCancel();
  }, true);
  /* Native long-press contextmenu on a row: suppress the WebView callout
     and route it through the same __agyLP path if our timer has not fired. */
  document.addEventListener("contextmenu", function (e) {
    if (e.__agyLP || !e.target || !e.target.closest) return;
    var row = e.target.closest(LP_ROW);
    if (!row || e.target.closest(LP_SKIP)) return;
    e.preventDefault();
    if (!lp.fired || Date.now() - lp.firedAt > 800) {
      lpCancel(); lp.target = row; lp.x = e.clientX; lp.y = e.clientY;
      lpFire();
    }
  }, true);
  document.addEventListener("click", function (e) {
    /* Swallow only the synthetic click that follows a fired long-press on
       the same row, so the chat does not open under the menu. */
    if (lp.fired && Date.now() - lp.firedAt < 800 && lp.target &&
        e.target && e.target.closest && e.target.closest(LP_ROW) === lp.target) {
      lp.fired = false; e.preventDefault(); e.stopPropagation();
    }
  }, true);

  /* ---- Model selector: never focus composer input when opening/selecting/closing ---- */
  var modelNoFocusUntil = 0;
  function blurComposerNow(ms) {
    modelNoFocusUntil = Date.now() + (ms || 900);
    try {
      var ae = document.activeElement;
      if (ae && ae.closest && ae.closest('[data-testid="agent-input-box"]') && (ae.isContentEditable || ae.getAttribute("contenteditable") === "true" || ae.tagName === "TEXTAREA")) {
        ae.blur();
      }
    } catch (_) {}
  }
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    if (!t || !t.closest) return;
    if (t.closest(".no-focus-agent-input") || t.closest('[data-testid^="model-selector"]') || t.closest('[data-bottom-sheet-popup]')) {
      if (!t.closest("input, textarea")) blurComposerNow(900);
    }
  }, true);
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    if (!t || !t.closest) return;
    if (t.closest(".no-focus-agent-input") || t.closest('[data-testid^="model-selector"]') || t.closest('[data-bottom-sheet-popup]')) {
      if (!t.closest("input, textarea")) blurComposerNow(900);
    }
  }, true);
  document.addEventListener("focusin", function (e) {
    if (Date.now() < modelNoFocusUntil) {
      var t = e.target;
      if (t && t.closest && t.closest('[data-testid="agent-input-box"]') && (t.isContentEditable || t.getAttribute("contenteditable") === "true" || t.tagName === "TEXTAREA")) {
        try { t.blur(); } catch (_) {}
      }
    }
  }, true);

  /* ---- Model selector: touch tap on submenu rows must select ----
     Gemini/Claude rows are effort-group submenu triggers (chevron). Their
     Base UI trigger (UK in main.js) deliberately ignores touch clicks
     (onDesktopClick only for mouse, hover opens the effort submenu), and
     mobile drill-in needs mobileLayout, which Leostryx host does not get.
     Plain rows (Orchestrator) use onClick and already work. touch_model_menu
     tries synthetic hover + ArrowRight; if no effort submenu is visibly open
     shortly after the tap, replay the tap as a mouse click so UK calls
     onDesktopClick and the model actually switches. */
  /* fix6 (video 10:36/12:25): custom provider rows are NOT replayed.
     They select/expand natively on tap and have no effort submenu, so
     effortSubmenuVisible() stayed false and the replay fired a second
     synthetic click on the same row 380 ms later (double toggle /
     re-select, selector fighting itself). Replay is only for the
     Gemini/Claude effort-group triggers that ignore touch. */
  var MODEL_SUBMENU_ROW = '[data-testid="model-selector-effort-group-row"], ' +
    '[data-testid="model-selector-orchestrator"][aria-haspopup], ' +
    '[data-testid^="model-selector-orchestrator-picker-row"][aria-haspopup]';
  function effortSubmenuVisible() {
    var opts = document.querySelectorAll('[data-testid^="model-selector-effort-option"], [data-testid="model-selector-effort-submenu"]');
    for (var i = 0; i < opts.length; i++) {
      var r = opts[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth &&
          r.bottom > 0 && r.top < window.innerHeight) return true;
    }
    return false;
  }
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    if (!t || !t.closest) return;
    var row = t.closest(MODEL_SUBMENU_ROW);
    if (!row || (row.classList && row.classList.contains("agy-flat-model-row")) || (row.closest && row.closest(".agy-flat-model-row"))) return;
    var x = e.clientX, y = e.clientY;
    setTimeout(function () {
      if (!row.isConnected || effortSubmenuVisible()) return;
      if (row.getAttribute("aria-expanded") === "true") return;
      var rr = row.getBoundingClientRect();
      if (x < rr.left || x > rr.right || y < rr.top || y > rr.bottom) return;
      /* Model may already have switched via touch_model_menu hover path:
         menu closed => row gone or selector closed. Only replay while the
         selector is still open. */
      if (!document.querySelector('[data-testid="model-selector-menu"], [data-testid^="model-selector-item"], ' + MODEL_SUBMENU_ROW)) return;
      try {
        var opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: 1, pointerType: "mouse", pointerId: 9991, isPrimary: true };
        var down = new PointerEvent("pointerdown", opts); down.__agTouchSynthetic = true;
        var up = new PointerEvent("pointerup", opts); up.__agTouchSynthetic = true;
        var click = new MouseEvent("click", opts); click.__agTouchSynthetic = true;
        row.dispatchEvent(down);
        row.dispatchEvent(up);
        row.dispatchEvent(click);
      } catch (_) {}
    }, 380);
  }, true);

  /* ---- Touch: row/project "..." actions must be visible, not hover-only ----
     Row actions are can-hover:opacity-0 and project-header-actions
     opacity-0 until hover; on a phone there is no hover, so rename/delete
     looked absent. On coarse pointers force the kebab/project actions
     visible via inline style (CSS files belong to another agent). */
  var coarsePointer = false;
  try { coarsePointer = window.matchMedia && window.matchMedia("(pointer: coarse)").matches; } catch (_) {}
  function showTouchRowActions() {
    if (!coarsePointer) return;
    try {
      var els = document.querySelectorAll('[data-testid="conversation-kebab"], [data-testid="project-header-actions"]');
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.dataset.agyTouchShown === "1") continue;
        el.dataset.agyTouchShown = "1";
        el.style.opacity = "1";
        el.style.visibility = "visible";
        el.style.pointerEvents = "auto";
        // fix4 B5: the kebab itself was unhidden but an ancestor wrapper
        // (can-hover:opacity-0 / opacity-0 group-hover) could still hide
        // the whole action cluster on touch. Unhide every ancestor up
        // to the row/header container.
        var wrap = el.closest(".agy-row-actions");
        if (wrap) { wrap.style.opacity = "1"; wrap.style.visibility = "visible"; wrap.style.pointerEvents = "auto"; }
        var anc = el.parentElement;
        for (var d = 0; d < 4 && anc; d++, anc = anc.parentElement) {
          if (anc.matches && anc.matches('[data-testid^="conversation-row-"], [data-testid="project-header-container"]')) break;
          var cn = String(anc.className || "");
          if (cn.indexOf("opacity-0") >= 0) {
            anc.style.opacity = "1";
            anc.style.visibility = "visible";
            anc.style.pointerEvents = "auto";
          }
        }
      }
    } catch (_) {}
  }

  /* ---- Lightweight __agyI18n shim for agy_shield.js (shield + tokenizer Russian UI) ---- */
  function isRuLocale() {
    try {
      var ov = localStorage.getItem("agy_locale_override");
      if (ov === "en") return false;
      if (ov === "ru") return true;
      var l = (window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || "ru";
      return String(l).toLowerCase().indexOf("ru") === 0;
    } catch (_) { return true; }
  }
  var SHIELD_RU = {
    "Allow": "Разрешить",
    "Deny": "Запретить",
    "Ask": "Спрашивать",
    "Ask every time": "Спрашивать",
    "Always ask": "Спрашивать",
    "Always proceed": "Не спрашивать",
    "Always run": "Не спрашивать",
    "Auto": "Авто",
    "Off": "Выключена",
    "On": "Включена",
    "Disabled": "Выключена",
    "Enabled": "Включена",
    "Default": "По умолчанию",
    "Turbo": "Турборежим",
    "Turbo mode": "Турборежим",
    "Unrestricted": "Турборежим",
    "Full machine": "Полный доступ",
    "Review": "С подтверждением",
    "Custom": "Свой профиль"
  };
  try {
    var _ruNow = isRuLocale();
    if (document.documentElement) document.documentElement.setAttribute("data-agy-language", _ruNow ? "ru" : "en");
    if (!window.__agyI18n) {
      window.__agyI18n = {
        getLanguage: function () { return isRuLocale() ? "ru" : "en"; },
        getMode: function () { try { return localStorage.getItem("agy_locale_override") || "auto"; } catch (_) { return "auto"; } },
        translate: function (s) { return isRuLocale() && SHIELD_RU[s] ? SHIELD_RU[s] : s; }
      };
    }
  } catch (_) {}

  /* ---- Filter menu: native entries stay visible ----
     "Сортировка проектов" (sort-folders-submenu-trigger, folder-sort-option-*)
     and "Автозакрепление" (view-option-auto-pin) are fully wired in the new
     main.js (value/onValueChange and checked/onCheckedChange), so they are
     NOT hidden anymore — the beta used to drop them, which read as lost
     grouping/sorting. Width is handled by .agy-2412-narrow/-filtermenu.
     This only clears the old hide marker if a previous build set it. */
  function trimFilterMenu() {
    var items = document.querySelectorAll('[data-agy-hide="1"]');
    for (var i = 0; i < items.length; i++) items[i].removeAttribute("data-agy-hide");
  }

  /* ---- Translate Add Context -> Actions (/slash) descriptions to Russian ---- */
  var SLASH_DESC_RU = {
    "goal": "Длительное автономное выполнение задачи до полного достижения цели",
    "schedule": "Запустить инструкцию по расписанию (cron) или по одноразовому таймеру",
    "browser": "Встроенный браузер (agy-browser)",
    "grill-me": "Интерактивное интервью для уточнения плана и архитектурных решений",
    "teamwork-preview": "Запустить команду автономных агентов для совместной работы над проектом",
    "learn": "Запомнить исправление или настройку для всех будущих задач",
    "help": "Показать справку по возможностям и командам Leostryx",
    "compact": "Сжать историю переписки для экономии контекста",
    "clear": "Очистить текущий диалог и начать заново",
    "review": "Провести код-ревью текущих изменений в репозитории",
    "bug": "Найти и исправить ошибку в коде или логах",
    "plan": "Составить подробный план реализации перед внесением правок",
    "fast": "Быстрый ответ без глубокого многошагового планирования",
    "mcp": "Управление и вызов инструментов подключённых MCP-серверов",
    "plugins": "Просмотр и управление установленными плагинами",
    "skills": "Просмотр и запуск специализированных навыков агента",
    "workflows": "Запуск сохранённых рабочих процессов (workflows)",
    "rules": "Просмотр и настройка правил поведения агента",
    "init": "Инициализировать конфигурацию и инструкции проекта",
    "context": "Показать или настроить текущий контекст диалога",
    "model": "Выбрать или переключить активную модель",
    "status": "Показать текущее состояние сессии и фоновых задач",
    "reset": "Сбросить состояние текущей сессии",
    "test": "Написать или запустить тесты проекта",
    "fix": "Найти и исправить ошибки сборки, линтера или тестов",
    "explain": "Подробно объяснить выбранный фрагмент кода или архитектуру",
    "docs": "Сгенерировать или обновить документацию и README",
    "commit": "Подготовить сообщение коммита и зафиксировать изменения",
    "pr": "Подготовить описание Pull Request по текущим изменениям",
    "diff": "Показать и разобрать текущие изменения (git diff)",
    "search": "Поиск по файлам и символам кодовой базы",
    "terminal": "Открыть или выполнить команду в терминале",
    "memory": "Управление сохранённой памятью и заметками агента",
    "think": "Включить режим углублённого рассуждения для сложной задачи",
    "voice": "Голосовой ввод и диктовка запроса"
  };
  var SLASH_HDR_RU = {
    "system": "Системные",
    "commands": "Команды",
    "actions": "Действия",
    "skills": "Навыки",
    "workflows": "Рабочие процессы",
    "built-in": "Встроенные",
    "recent": "Недавние",
    "suggested": "Рекомендуемые"
  };
  function translateSlashActions() {
    if (!isRuLocale()) return;
    var menu = document.getElementById("typeahead-menu") || document.querySelector('[data-chat-mention-menu], [data-testid="chat-mention-menu"]');
    if (!menu) return;
    var opts = menu.querySelectorAll('[role="option"], li, button');
    for (var i = 0; i < opts.length; i++) {
      var opt = opts[i];
      if (opt.getAttribute("data-agy-slash-ru") === "1") continue;
      var txt = (opt.textContent || "").trim();
      var m = txt.match(/^\/([a-z0-9_-]+)/i);
      if (!m) continue;
      var cmd = m[1].toLowerCase();
      var ruDesc = SLASH_DESC_RU[cmd];
      if (!ruDesc) continue;
      var spans = opt.querySelectorAll("span, div, p");
      var replaced = false;
      for (var j = spans.length - 1; j >= 0; j--) {
        var el = spans[j];
        if (el.children.length > 0) continue;
        var st = (el.textContent || "").trim();
        if (!st || st.indexOf("/" + cmd) === 0 || st.toLowerCase() === cmd) continue;
        if (/[A-Za-z]{3,}/.test(st)) {
          el.textContent = ruDesc;
          replaced = true;
          break;
        }
      }
      if (replaced) opt.setAttribute("data-agy-slash-ru", "1");
    }
    var hdrs = menu.querySelectorAll("div, span");
    for (var k = 0; k < hdrs.length; k++) {
      var h = hdrs[k];
      if (h.children.length > 0) continue;
      var ht = (h.textContent || "").trim().toLowerCase();
      if (SLASH_HDR_RU[ht]) h.textContent = SLASH_HDR_RU[ht];
    }
  }

  /* fix4 D15: settings sticky stack header (qOc). CSS alone cannot win:
     agy_ru.css universal inner-layer rule carries ID selectors in its
     :is() list (specificity 1,0,0) and forces every inner div inside a
     dialog/sheet transparent, including this header — scrolled content
     showed through and covered "Назад". Inline !important beats it
     (and the rule itself excludes [style*="background"]). */
  function fixSettingsHeaders() {
    try {
      var hs = document.querySelectorAll("div.sticky.top-0.z-10, [data-agy-submenu-hdr]");
      for (var i = 0; i < hs.length; i++) {
        var h = hs[i];
        if (h.closest && h.closest('[data-testid="bottom-sheet"], [data-testid="model-selector-panel"]')) continue;
        if (h.hasAttribute("data-agy-submenu-hdr")) {
          h.style.setProperty("background", "transparent", "important");
          h.style.setProperty("background-color", "transparent", "important");
          h.style.setProperty("border-bottom", "none", "important");
          h.style.setProperty("box-shadow", "none", "important");
          continue;
        }
        var btn = h.querySelector(":scope > button[aria-label]");
        if (!btn) continue;
        h.style.setProperty("background", "var(--background, #18181c)", "important");
        h.style.setProperty("background-color", "var(--background, #18181c)", "important");
        h.style.setProperty("border-bottom", "none", "important");
        h.style.setProperty("box-shadow", "none", "important");
        h.style.setProperty("z-index", "30", "important");
        h.style.setProperty("opacity", "1", "important");
        h.style.setProperty("position", "sticky", "important");
        h.style.setProperty("top", "0", "important");
        var sc = h.closest(".scroll-pt-12");
        if (sc) {
          sc.style.setProperty("mask-image", "none", "important");
          sc.style.setProperty("-webkit-mask-image", "none", "important");
        }
      }
    } catch (_) {}
  }

  function tagSelectPopups() {
    /* fix4 C9: tagging only. Width/placement of select popups is owned
       by fitSelects() in agy_ru.js (rAF loop, translate-based clamp).
       The old code here ALSO set width + margin-left on the same popup;
       the two systems fought (margin shifted the base fitSelects
       measured from), which is how the security-preset list ended up
       off-screen left with the viewport shifted. One owner now. */
    var ps = document.querySelectorAll("[data-select-popup]");
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (!p.getBoundingClientRect().width) continue;
      /* fix6: share fitSelects' cached verdict (dataset.agyDescribed);
         the innerText line-count test oscillated with wrapping and
         toggled data-agy-wide every update (video 01:57 jump/reload). */
      var described;
      if (p.dataset.agyDescribed !== undefined) {
        described = p.dataset.agyDescribed === "1";
      } else {
        described = !!p.querySelector(
          '[role="option"] .text-muted-foreground, [role="option"] .text-xs, [role="option"] [class*="text-muted"]');
        p.dataset.agyDescribed = described ? "1" : "0";
      }
      if (described) { if (p.getAttribute("data-agy-wide") !== "1") p.setAttribute("data-agy-wide", "1"); }
      else if (p.hasAttribute("data-agy-wide")) p.removeAttribute("data-agy-wide");
      if (p.style.marginLeft) p.style.removeProperty("margin-left");
    }
  }

  /* ---- Android Shade Notifications & Quick Replies (Settings -> Notifications + runtime; fix6: out of Appearance) ---- */
  var SHADE_PREFS_KEY = "agyShadePrefs";
  function getShadePrefs() {
    var def = { enabled: true, onReply: true, onQuestion: true, inForeground: false };
    try {
      var raw = localStorage.getItem(SHADE_PREFS_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === "object") {
          return {
            enabled: o.enabled !== false,
            onReply: o.onReply !== false,
            onQuestion: o.onQuestion !== false,
            inForeground: o.inForeground === true
          };
        }
      }
    } catch (_) {}
    return def;
  }
  function saveShadePrefs(p) {
    try { localStorage.setItem(SHADE_PREFS_KEY, JSON.stringify(p)); } catch (_) {}
    window.__agyShadePrefs = p;
  }
  window.__agyGetShadePrefs = getShadePrefs;
  window.__agyShadePrefs = getShadePrefs();

  function mountShadeSettingsCard() {
    /* fix6: mount in Notifications (after the sound section), not in
       Appearance's fun-done host. #notifications-sound is the dU body;
       its .space-y-2 section's parent is the screen column. */
    var sound = document.getElementById("notifications-sound");
    var section = sound && sound.closest(".space-y-2");
    var host = section && section.parentElement;
    if (!host || !host.isConnected) return;
    if (host.querySelector("[data-agy-shade-card]")) return;
    var ru = isRuLocale();
    var T = function (r, e) { return ru ? r : e; };
    var prefs = getShadePrefs();
    var card = document.createElement("div");
    card.setAttribute("data-agy-shade-card", "1");
    card.style.cssText = "padding:14px;border-radius:12px;border:1px solid var(--border,rgba(127,127,127,.25));background:color-mix(in srgb,var(--card,rgba(255,255,255,0.03)) 50%,transparent);display:flex;flex-direction:column;gap:10px;box-sizing:border-box;";

    function chkRow(key, label) {
      var lbl = document.createElement("label");
      lbl.style.cssText = "display:flex;align-items:center;gap:10px;font-size:13px;color:var(--foreground);cursor:pointer;user-select:none;";
      var inp = document.createElement("input");
      inp.type = "checkbox";
      inp.checked = !!prefs[key];
      inp.style.cssText = "width:16px;height:16px;accent-color:var(--primary,#8b94ff);cursor:pointer;flex-shrink:0;";
      inp.addEventListener("change", function () {
        var cur = getShadePrefs();
        cur[key] = !!inp.checked;
        saveShadePrefs(cur);
      });
      var sp = document.createElement("span");
      sp.textContent = label;
      lbl.appendChild(inp);
      lbl.appendChild(sp);
      return lbl;
    }

    var title = document.createElement("div");
    title.style.cssText = "font-size:14px;font-weight:600;color:var(--foreground);";
    title.textContent = T("Уведомления и ответы из шторки", "Notifications & shade replies");
    var desc = document.createElement("div");
    desc.style.cssText = "font-size:12px;color:var(--muted-foreground);line-height:1.4;";
    desc.textContent = T(
      "Уведомления Android об ответах, вопросах и запросах подтверждения агента. Отвечать и выбирать вариант можно прямо из шторки.",
      "Android notifications for agent replies, questions, and confirmations. Reply or pick an option directly from the shade."
    );
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(chkRow("enabled", T("Включить уведомления в шторке Android", "Enable Android shade notifications")));
    card.appendChild(chkRow("onReply", T("Уведомлять при ответе и завершении задачи", "Notify on agent reply & task completion")));
    card.appendChild(chkRow("onQuestion", T("Уведомлять при вопросе агента и запросе подтверждения (с быстрым ответом)", "Notify on agent questions & confirmations (with quick reply)")));
    card.appendChild(chkRow("inForeground", T("Показывать уведомления, даже когда приложение открыто", "Show notifications even while app is open")));

    // Developer broadcast notices toggle (stored in localStorage.agy_notice_enabled)
    (function () {
      var lbl = document.createElement("label");
      lbl.id = "agy-dev-notice-toggle-row";
      lbl.style.cssText = "display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--foreground);cursor:pointer;user-select:none;";
      var inp = document.createElement("input");
      inp.type = "checkbox";
      try { inp.checked = localStorage.getItem("agy_notice_enabled") !== "0"; } catch (_) { inp.checked = true; }
      inp.style.cssText = "width:16px;height:16px;accent-color:var(--primary,#8b94ff);flex-shrink:0;";
      inp.addEventListener("change", function () {
        try { localStorage.setItem("agy_notice_enabled", inp.checked ? "1" : "0"); } catch (_) {}
      });
      var sp = document.createElement("span");
      sp.textContent = T("Новости и предупреждения разработчика", "Developer news & warnings");
      lbl.appendChild(inp);
      lbl.appendChild(sp);
      card.appendChild(lbl);
    })();

    var row = document.createElement("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;";
    var btnTest = document.createElement("button");
    btnTest.type = "button";
    btnTest.textContent = T("Проверить уведомление", "Test notification");
    btnTest.style.cssText = "padding:7px 12px;border-radius:9px;border:none;background:var(--primary,#8b94ff);color:#fff;font-size:12.5px;font-weight:500;cursor:pointer;";
    btnTest.addEventListener("click", function () {
      try {
        if (window.AgyShade && typeof window.AgyShade.notify === "function") {
          window.AgyShade.notify(
            "agy_test_" + Date.now(),
            T("Leostryx — Проверка уведомлений", "Leostryx — Test notification"),
            T("Уведомления работают! Можете ответить прямо из шторки.", "Notifications work! You can reply directly from the shade."),
            true
          );
        }
      } catch (_) {}
    });
    var btnSys = document.createElement("button");
    btnSys.type = "button";
    btnSys.textContent = T("Настройки Android", "Android settings");
    btnSys.style.cssText = "padding:7px 12px;border-radius:9px;border:none;background:transparent;color:var(--foreground);font-size:12.5px;font-weight:500;cursor:pointer;";
    btnSys.addEventListener("click", function () {
      /* fix7 (video 04:13): button was dead — it called
         AgyShade.openSystemPreferences, but that method lives on
         window.nativeNotifications (verified on device via CDP:
         send/onClicked/openSystemPreferences/clearNotifications).
         openNotifSettings exists in dex but is not exposed to JS. */
      /* fix8 п.19: dex patch rewires the unused AgyShade.cancelAll()
         JS bridge to really open APP_NOTIFICATION_SETTINGS for this
         package (FLAG_ACTIVITY_NEW_TASK). Try it first; the facade
         below stays as fallback, hint only if still in front. */
      try {
        if (window.AgyShade && typeof window.AgyShade.openNotificationSettings === "function") {
          window.AgyShade.openNotificationSettings();
          return;
        }
      } catch (_) {}
      var hosts = [window.nativeNotifications, window.Android, window.AndroidBridge, window.AgyTools];
      var methods = ["openSystemPreferences", "openNotifSettings"];
      var called = false;
      for (var i = 0; i < hosts.length && !called; i++) {
        for (var j = 0; j < methods.length; j++) {
          try {
            if (hosts[i] && typeof hosts[i][methods[j]] === "function") {
              hosts[i][methods[j]]();
              called = true;
              break;
            }
          } catch (_) {}
        }
      }
      /* On the Android host the facade resolves without opening
         anything (verified on emulator). If the app is still in
         front after a beat, tell the user the manual path instead
         of failing silently. */
      setTimeout(function () {
        if (document.visibilityState === "visible") {
          var msg = (localStorage.getItem("agy_locale_override") === "en")
            ? "System settings did not open. Open Android Settings → Apps → Leostryx → Notifications."
            : "Системные настройки не открылись. Откройте Настройки Android → Приложения → Leostryx → Уведомления.";
          if (typeof window.__agyAlert === "function") window.__agyAlert(msg);
          else btnSys.textContent = msg;
        }
      }, 700);
    });
    row.appendChild(btnTest);
    row.appendChild(btnSys);
    card.appendChild(row);
    host.appendChild(card);
  }

  /* Watch for interactive agent question modals (ask_question) and support direct reply from Android shade */
  var lastQSig = "";
  function watchAgentQuestions() {
    try {
      var prefs = getShadePrefs();
      if (!prefs.enabled || !prefs.onQuestion) return;
      if (!prefs.inForeground && !document.hidden) return;
      if (!window.AgyShade || typeof window.AgyShade.notify !== "function") return;
      var dlg = document.querySelector('[role="dialog"]:not([data-bottom-sheet-popup])');
      if (!dlg) { lastQSig = ""; return; }
      var optBtns = dlg.querySelectorAll('button, [role="radio"], [role="checkbox"], [role="option"]');
      if (optBtns.length < 2) return;
      var txt = (dlg.innerText || dlg.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt || txt.length < 8) return;
      var sig = txt.slice(0, 120);
      if (sig === lastQSig) return;
      lastQSig = sig;
      var ru = isRuLocale();
      window.AgyShade.notify(
        "agent_question",
        ru ? "Leostryx — Вопрос агента" : "Leostryx — Agent question",
        txt.slice(0, 220),
        true
      );
    } catch (_) {}
  }
  setInterval(watchAgentQuestions, 2200);

  /* Enhance __agyOnShadeReply so replies from Android shade can also answer an open ask_question modal */
  function patchShadeReplyHandler() {
    if (window.__agyShadeReplyPatched || typeof window.__agyOnShadeReply !== "function") return;
    window.__agyShadeReplyPatched = true;
    var orig = window.__agyOnShadeReply;
    window.__agyOnShadeReply = function (payload) {
      try {
        var text = (payload && payload.text ? String(payload.text) : "").trim();
        if (text && text !== "__AGY_APPROVE__") {
          var dlg = document.querySelector('[role="dialog"]:not([data-bottom-sheet-popup])');
          if (dlg) {
            var num = parseInt(text, 10);
            var choices = Array.prototype.slice.call(dlg.querySelectorAll('[role="radio"], [role="checkbox"], button')).filter(function (el) {
              var t = (el.textContent || "").trim().toLowerCase();
              return t && !/^(отправить|подтвердить|пропустить|отмена|submit|skip|cancel|close)$/i.test(t);
            });
            var picked = null;
            if (num >= 1 && num <= choices.length) {
              picked = choices[num - 1];
            } else {
              var low = text.toLowerCase();
              picked = choices.find(function (el) { return (el.textContent || "").toLowerCase().indexOf(low) >= 0; }) || null;
            }
            if (picked) {
              picked.click();
              setTimeout(function () {
                var sub = Array.prototype.slice.call(dlg.querySelectorAll("button")).find(function (b) {
                  return /^(отправить|подтвердить|далее|submit|confirm|next|ok)$/i.test((b.textContent || "").trim());
                });
                if (sub) sub.click();
              }, 120);
              return;
            }
            var inp = dlg.querySelector('input[type="text"], textarea');
            if (inp) {
              inp.focus();
              var proto = inp.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
              var desc = proto && Object.getOwnPropertyDescriptor(proto, "value");
              if (desc && desc.set) desc.set.call(inp, text);
              else inp.value = text;
              inp.dispatchEvent(new Event("input", { bubbles: true }));
              setTimeout(function () {
                var sub = Array.prototype.slice.call(dlg.querySelectorAll("button")).find(function (b) {
                  return /^(отправить|подтвердить|submit|confirm|ok)$/i.test((b.textContent || "").trim());
                });
                if (sub) sub.click();
              }, 120);
              return;
            }
          }
        }
      } catch (_) {}
      return orig(payload);
    };
  }

  /* ---- Desktop mode on phones: the right side panel overlays the chat ----
     (photo: "правая боковая панель не оптимизирована под мобильный вид").
     On narrow viewports the docked aux pane is promoted to a full-width
     overlay and its resize sash is hidden; side-by-side split stays on wide
     screens. */
  function adaptDesktopSidePanel() {
    try {
      var split = document.querySelector('[data-testid="aux-pane-split"]');
      if (!split) return;
      var narrow = window.innerWidth <= 720;
      var open = !!split.querySelector('[data-side-panel-open="true"]');
      if (narrow && open) {
        var pane = null;
        for (var c = split.children, i = 0; i < c.length; i++) {
          var el = c[i];
          if (el.querySelector && el.querySelector("[data-side-panel-open]")) { pane = el; break; }
        }
        if (pane) {
          pane.setAttribute("data-agy-sidepanel", "overlay");
          var sash = split.querySelector('[data-testid="side-panel-sash"]');
          if (sash) sash.setAttribute("data-agy-sidepanel-sash", "hide");
        }
      } else {
        var els = split.querySelectorAll("[data-agy-sidepanel],[data-agy-sidepanel-sash]");
        for (var j = 0; j < els.length; j++) {
          els[j].removeAttribute("data-agy-sidepanel");
          els[j].removeAttribute("data-agy-sidepanel-sash");
        }
      }
    } catch (_) {}
  }

  /* ---- "Расширенные настройки": browser (JavaScript) settings card ----
     The expander renders this host; the card reuses the shield's pick logic
     (window.__agyShieldPick) so every change is written to the core config. */
  var advSig = null;
  function shieldSections() {
    try { return window.__agyShieldState ? window.__agyShieldState() : null; } catch (_) { return null; }
  }
  function mountAdvancedCard() {
    var host = document.querySelector(".agy-adv-host");
    if (!host || !host.isConnected) { advSig = null; return; }
    var st = shieldSections();
    if (!st) return;
    var js = null;
    for (var i = 0; i < st.length; i++) if (st[i].id === "js") { js = st[i]; break; }
    if (!js) return;
    if (host.firstChild && advSig === String(js.value)) return;
    advSig = String(js.value);
    var ru = isRuLocale();
    var T = function (r, e) { return ru ? r : e; };
    host.innerHTML = "";
    var card = document.createElement("div");
    card.style.cssText = "margin-top:2px;padding:14px;border-radius:14px;border:none;background:var(--card,rgba(255,255,255,0.03));display:flex;flex-direction:column;gap:10px;";
    var title = document.createElement("div");
    title.style.cssText = "font-size:13px;font-weight:600;color:var(--foreground);";
    title.textContent = T("Настройки браузера (JavaScript)", "Browser settings (JavaScript)");
    card.appendChild(title);
    var rowLbl = document.createElement("div");
    rowLbl.style.cssText = "font-size:13px;color:var(--foreground);";
    rowLbl.textContent = js.title;
    card.appendChild(rowLbl);
    for (var k = 0; k < js.opts.length; k++) {
      (function (o) {
        var sel = o.v === js.value;
        var b = document.createElement("button");
        b.type = "button";
        b.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:9px 12px;border-radius:10px;border:1px solid " + (sel ? "var(--primary,#7c5cff)" : "rgba(255,255,255,0.10)") + ";background:" + (sel ? "rgba(124,92,255,0.16)" : "transparent") + ";color:var(--foreground);font-size:13px;cursor:pointer;text-align:left;";
        var l = document.createElement("span");
        l.textContent = o.label;
        b.appendChild(l);
        if (sel) {
          var ok = document.createElement("span");
          ok.textContent = "✓";
          ok.style.cssText = "opacity:0.9;flex-shrink:0;";
          b.appendChild(ok);
        }
        b.addEventListener("click", function () {
          try { window.__agyShieldPick("js", o.v); } catch (_) {}
          advSig = null;
          setTimeout(mountAdvancedCard, 260);
          setTimeout(mountAdvancedCard, 900);
        });
        card.appendChild(b);
      })(js.opts[k]);
    }
    var hint = document.createElement("div");
    hint.style.cssText = "font-size:11.5px;line-height:1.55;color:var(--muted-foreground,rgba(255,255,255,0.55));";
    hint.textContent = T("Те же настройки есть в щите панели ввода: профиль безопасности, доступ к файлам вне папок, доступ в интернет, автовыполнение команд терминала, песочница и JavaScript в браузере.",
                         "The same settings live in the composer shield: security preset, non-workspace file access, internet access, terminal auto execution, sandbox and browser JavaScript.");
    card.appendChild(hint);
    host.appendChild(card);
  }
  window.__agyAdvMount = function () { setTimeout(mountAdvancedCard, 0); };

  /* fix5 F3: settings rows where a long control (select button /
     segmented switch) squeezes the label+description into a narrow
     vertical column (browser JavaScript policy, microphone, queued
     messages, conversation steps — photo 182356, video 01:20/02:13).
     Tag such rows; CSS wraps them so the text gets a normal width and
     the control drops to its own line, right-aligned. Only rows whose
     text column is actually narrow (<150px in a >=300px row) are
     tagged, so normal rows keep their layout. */
  function tagNarrowSettingRows() {
    try {
      var scope = document.querySelector('[data-testid="settings-main-scroller"]') ||
        document.querySelector('[role="dialog"]:has([data-testid^="settings-nav-item-"])') ||
        document.querySelector('[data-testid="bottom-sheet"]:has([data-testid^="settings-nav-item-"])');
      if (!scope) return;
      var controls = scope.querySelectorAll(
        '[role="combobox"], button[aria-haspopup], [role="switch"], button');
      for (var i = 0; i < controls.length; i++) {
        var ctl = controls[i];
        /* fix6: custom screens (Tools/MCP/Customizations/Providers) own
           their layout — tagging the Tools action row wrapped the three
           equal buttons 2+1 (photo 182434). */
        if (ctl.closest(".agy-tools, .agy-mcp, .agy-cust, .agy-providers")) continue;
        var el = ctl.parentElement;
        for (var depth = 0; el && depth < 7; depth++, el = el.parentElement) {
          if (el === scope) break;
          var cs = getComputedStyle(el);
          if (cs.display !== "flex" || cs.flexDirection !== "row") continue;
          var r = el.getBoundingClientRect();
          if (r.width < 300 || el.children.length < 2) continue;
          var textCol = el.children[0];
          if (!textCol || textCol.contains(ctl)) continue;
          /* A button first child is an action row, not a label column. */
          if (textCol.tagName === "BUTTON" || textCol.tagName === "A") break;
          var txt = (textCol.textContent || "").trim();
          if (txt.length < 12) continue;
          var tw = textCol.getBoundingClientRect().width;
          if (tw > 0 && tw < 150) {
            el.classList.add("agy-setting-row-wrap");
            textCol.classList.add("agy-setting-row-text");
          }
          break;
        }
      }
    } catch (_) {}
  }

  /* fix7 (video 04:25): "Модели и использование" rendered as flat text
     with no island card. Tag the quota block (heading + following
     content in the same column) with the island class used by the
     neighbouring settings screens. */
  function mountModelsIsland() {
    try {
      var heads = document.querySelectorAll("h1, h2, h3, div, span");
      for (var i = 0; i < heads.length; i++) {
        var h = heads[i];
        if (h.childElementCount > 0) continue;
        var t = (h.textContent || "").trim();
        if (t !== "Квота моделей" && t !== "Model quota" && t !== "Models quota") continue;
        var block = h.parentElement;
        for (var d = 0; block && d < 4; d++, block = block.parentElement) {
          if (block.classList.contains("agy-models-island")) return;
          /* fix12 п.8: native heading+card already; wrapping it in an
             island made block-inside-block (План/AI-кредиты). */
          if (block.querySelector(".agy-card")) break;
          var txt = block.textContent || "";
          /* No button requirement: without an account the block is
             just heading + "quota unavailable" (verified on device).
             Guard against swallowing the whole page title block. */
          if (txt.length > 25 && txt.length < 4000 &&
              txt.indexOf("Модели и использование") < 0 &&
              txt.indexOf("Models & usage") < 0 &&
              block.getBoundingClientRect().width > 200) {
            block.classList.add("agy-models-island");
            return;
          }
        }
        return;
      }
    } catch (_) {}
  }


  /* fix8: islands for blocks without .agy-card (Models & usage:
     Plan / AI credits / Gemini models / Claude models), add-context
     menu tagging (same narrow geometry in both core modes), chat
     width mirror so the choice survives core switching (п.36). */
  var ISLAND_HEADS = ["План", "Plan", "AI-кредиты", "AI credits",
    "Модели Gemini", "Gemini models", "Модели Claude", "Claude models",
    "Модели Claude и GPT", "Claude and GPT models", "Модели GPT", "GPT models",
    "Квота моделей", "Model quota"];
  function mountIslands() {
    try {
      var scope = document.querySelector('[data-testid="settings-main-scroller"]') || document.body;
      if (!scope) return;
      var heads = scope.querySelectorAll("h1, h2, h3, h4, div, span");
      for (var i = 0; i < heads.length; i++) {
        var h = heads[i];
        if (h.childElementCount > 0) continue;
        var t = (h.textContent || "").trim();
        if (ISLAND_HEADS.indexOf(t) < 0) continue;
        if (!h.closest('[data-testid="bottom-sheet"], [role="dialog"]')) continue;
        if (h.closest(".agy-card, .agy-island, .agy-models-island")) continue;
        var block = h.parentElement;
        for (var d = 0; block && block !== scope && d < 4; d++, block = block.parentElement) {
          /* fix12 п.8: heading is a sibling of the native .agy-card,
             so the old climb wrapped heading+card in an island:
             block-inside-block. Native dU layout is the etalon. */
          if (block.querySelector(".agy-card")) break;
          var txt = block.textContent || "";
          if (txt.length > 25 && txt.length < 4000 &&
              txt.indexOf("Модели и использование") < 0 &&
              txt.indexOf("Models & usage") < 0 &&
              block.getBoundingClientRect().width > 200) {
            block.classList.add("agy-island");
            break;
          }
        }
      }
    } catch (_) {}
  }

  function tagAddContextMenu() {
    try {
      var menus = document.querySelectorAll('[role="menu"], [data-popover-popup]');
      for (var i = 0; i < menus.length; i++) {
        var m = menus[i];
        var txt = m.textContent || "";
        var isAdd = txt.indexOf("Добавить контекст") >= 0 ||
          txt.indexOf("Add context") >= 0 ||
          (txt.indexOf("Диск") >= 0 && txt.indexOf("Настроить") >= 0) ||
          (txt.indexOf("Drive") >= 0 && txt.indexOf("Configure") >= 0);
        if (!isAdd) continue;
        m.classList.add("agy-addctx-menu");
        var items = m.querySelectorAll('[role="menuitem"]');
        for (var j = 0; j < items.length; j++) {
          var kids = items[j].children;
          for (var k = 0; k < kids.length; k++) {
            var kt = (kids[k].textContent || "").trim();
            if (kt === "Настроить" || kt === "Configure" || kt === "Set up") {
              kids[k].classList.add("agy-addctx-trailing");
            }
          }
        }
      }
      /* File menu tagging (п.1): menu sheet with file actions. */
      var sheets = document.querySelectorAll('[data-testid="bottom-sheet"]');
      for (var n = 0; n < sheets.length; n++) {
        var st = sheets[n].textContent || "";
        if ((st.indexOf("Открыть папку") >= 0 || st.indexOf("Open folder") >= 0) &&
            (st.indexOf("Копировать путь") >= 0 || st.indexOf("Copy path") >= 0)) {
          sheets[n].classList.add("agy-file-menu");
        }
      }
    } catch (_) {}
  }

  var CHAT_WIDTHS = {
    "Узкая": [2, "24px", "min(40rem,calc(100vw - 64px))"],
    "Narrow": [2, "24px", "min(40rem,calc(100vw - 64px))"],
    "Средняя": [1, "12px", "min(48rem,calc(100vw - 32px))"],
    "Medium": [1, "12px", "min(48rem,calc(100vw - 32px))"],
    "Широкая": [3, "4px", "min(60rem,calc(100vw - 16px))"],
    "Wide": [3, "4px", "min(60rem,calc(100vw - 16px))"],
    "Растянуть": [4, "0px", "100%"],
    "Stretch": [4, "0px", "100%"]
  };
  var _lastChatWidth = -1;
  function applyChatWidth(v) {
    if (_lastChatWidth === v) return;
    var vals = { 1: ["12px", "min(48rem,calc(100vw - 32px))"],
                 2: ["24px", "min(40rem,calc(100vw - 64px))"],
                 3: ["4px", "min(60rem,calc(100vw - 16px))"],
                 4: ["0px", "100%"] }[v];
    if (!vals) return;
    try {
      document.documentElement.style.setProperty("--agy-composer-inset", vals[0]);
      document.documentElement.style.setProperty("--max-conversation-width", vals[1]);
      _lastChatWidth = v;
    } catch (_) {}
  }
  function syncChatWidth() {
    try {
      var v = parseInt(localStorage.getItem("agyChatWidth") || "", 10);
      if (v >= 1 && v <= 4) applyChatWidth(v);
    } catch (_) {}
  }
  document.addEventListener("click", function (e) {
    try {
      var btn = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!btn) return;
      var t = (btn.textContent || "").trim();
      var w = CHAT_WIDTHS[t];
      if (!w) return;
      var row = btn;
      for (var d = 0; row && d < 6; d++, row = row.parentElement) {
        var rt = row.textContent || "";
        if (rt.indexOf("Ширина диалога") >= 0 || rt.indexOf("Conversation width") >= 0 ||
            rt.indexOf("Ширина чата") >= 0 || rt.indexOf("Chat width") >= 0) {
          localStorage.setItem("agyChatWidth", String(w[0]));
          applyChatWidth(w[0]);
          return;
        }
      }
    } catch (_) {}
  }, true);

  var timerId = 0;
  function update() {
    rafId = 0;
    timerId = 0;
    trimFilterMenu();
    fixSettingsHeaders();
    tagNarrowSettingRows();
    decorateTightMenus();
    showTouchRowActions();
    maybeMaximizeArtifacts();
    translateSlashActions();
    tagSelectPopups();
    adaptDesktopSidePanel();
    mountAdvancedCard();
    mountShadeSettingsCard();
    mountModelsIsland();
    mountIslands();
    tagAddContextMenu();
    syncChatWidth();
    patchShadeReplyHandler();
    if (window.__agyTranslatePluginDom) { try { window.__agyTranslatePluginDom(); } catch (_) {} }
  }

  function schedule() {
    if (timerId || rafId) return;
    timerId = setTimeout(function () {
      timerId = 0;
      if (!rafId) rafId = requestAnimationFrame(update);
    }, 60);
  }

  function start() {
    schedule();
    if (typeof MutationObserver !== "undefined" && document.body) {
      try {
        /* fix7 (video 00:12/06:30): long-press menu jumped on open —
         tight/narrow tagging ran 60ms after mount, resizing the
         already-painted menu. MutationObserver callbacks run as a
         microtask before paint, so decorate synchronously here;
         the rest of update() stays on the debounced schedule. */
      var mo = new MutationObserver(function () {
        try { decorateTightMenus(); tagAddContextMenu(); } catch (_) {}
        schedule();
      });
        mo.observe(document.body, { childList: true, subtree: true });
      } catch (_) {}
    }
    document.addEventListener("click", schedule, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
