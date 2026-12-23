/* fix15 п.3/5/6 — desktop mode adapted to the phone + dead
   "Advanced settings" expander row removed.
   п.1/2/4 geometry lives in agy_ru.js (feedback correction). */
(function () {
  if (window.__agyFix15) return;
  window.__agyFix15 = true;

  function isDesktop() {
    try {
      if (window.Android && typeof window.Android.isDesktopMode === "function")
        return !!window.Android.isDesktopMode();
    } catch (_) {}
    try { return localStorage.getItem("ag_desktop_mode") === "true"; } catch (_) { return false; }
  }
  function ru() {
    try { return localStorage.getItem("agy_locale_override") !== "en"; } catch (_) { return true; }
  }
  function portraitNarrow() {
    return window.innerHeight >= window.innerWidth && window.innerWidth <= 820;
  }
  function exitDesktop() {
    try { localStorage.setItem("ag_desktop_mode", "false"); } catch (_) {}
    try {
      if (window.Android && typeof window.Android.setDesktopMode === "function")
        window.Android.setDesktopMode(false);
    } catch (_) {}
    setTimeout(function () { try { location.reload(); } catch (_) {} }, 80);
  }
  window.__agyFix15ExitDesktop = exitDesktop;

  /* ---- п.3: guaranteed exit pill in desktop mode ---- */
  function ensureChrome() {
    var desk = isDesktop();
    document.documentElement.classList.toggle("agy-fix15-desktop", desk);
    if (!document.body) return;
    if (!document.getElementById("agy-fix15-exit-desktop")) {
      var b = document.createElement("button");
      b.id = "agy-fix15-exit-desktop";
      b.type = "button";
      b.textContent = ru() ? "Выйти из десктопного режима" : "Exit desktop mode";
      b.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation(); exitDesktop();
      }, true);
      document.body.appendChild(b);
    }
    if (!document.getElementById("agy-fix15-scrim")) {
      var s = document.createElement("div");
      s.id = "agy-fix15-scrim";
      s.addEventListener("click", closeDrawer, true);
      document.body.appendChild(s);
    }
    if (!document.getElementById("agy-fix15-settings-back")) {
      var back = document.createElement("button");
      back.id = "agy-fix15-settings-back";
      back.type = "button";
      back.textContent = ru() ? "‹ Разделы" : "‹ Sections";
      back.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        setSettingsMode("list");
      }, true);
      document.body.appendChild(back);
    }
  }
  function closeDrawer() {
    document.documentElement.classList.remove("agy-fix15-drawer-open");
  }
  function openDrawer() {
    if (isDesktop() && portraitNarrow())
      document.documentElement.classList.add("agy-fix15-drawer-open");
  }

  /* ---- п.6: tag native sidebar (chats/settings column) ----
     Desktop sidebar = the column holding the conversation list /
     sidebar rows, left of the conversation view. Tag the narrowest
     ancestor that contains sidebar rows but not the conversation
     view itself. */
  function tagSidebar() {
    if (!isDesktop() || !portraitNarrow()) return;
    var first = document.querySelector(
      '[data-testid="sidebar-split"] > div:first-child');
    if (first) first.setAttribute("data-agy-fix15-sidebar", "1");
  }

  /* ---- п.6: settings list/content in portrait ---- */
  var settingsRoot = null;
  function setSettingsMode(mode) {
    var root = document.querySelector('[data-agy-fix15-settings="1"]');
    if (root) root.setAttribute("data-agy-fix15-settings-mode", mode);
    document.documentElement.classList.toggle(
      "agy-fix15-settings-content", mode === "content" && !!root);
  }
  function tagSettings() {
    if (!isDesktop() || !portraitNarrow()) {
      document.documentElement.classList.remove("agy-fix15-settings-content");
      return;
    }
    var navInner = document.querySelector('[data-testid="settings-sidebar"]');
    var scroller = document.querySelector('[data-testid="settings-main-scroller"]');
    if (!navInner || !scroller) {
      settingsRoot = null;
      document.documentElement.classList.remove("agy-fix15-settings-content");
      return;
    }
    var split = navInner.closest("[data-split-root]");
    var root = document.querySelector(".settings-modal-container") ||
               (split && split.parentElement);
    if (!split || !root || split.children.length < 3) return;
    var nav = split.children[0], main = split.children[2];
    if (settingsRoot !== root) {
      settingsRoot = root;
      root.setAttribute("data-agy-fix15-settings-mode", "list");
      document.documentElement.classList.remove("agy-fix15-settings-content");
    }
    root.setAttribute("data-agy-fix15-settings", "1");
    nav.setAttribute("data-agy-fix15-settings-nav", "1");
    main.setAttribute("data-agy-fix15-settings-main", "1");
    if (!root.getAttribute("data-agy-fix15-settings-mode"))
      root.setAttribute("data-agy-fix15-settings-mode", "list");
  }
  /* Android Back in desktop settings: content -> list -> close,
     instead of being swallowed (native stack absent in desktop). */
  function wrapBack() {
    if (window.__agyFix15BackWrapped) return;
    var orig = window.__agyNavigateBack;
    if (typeof orig !== "function") return;
    window.__agyFix15BackWrapped = true;
    var wrapped = function () {
      try {
        if (isDesktop() && portraitNarrow()) {
          var root = document.querySelector('[data-agy-fix15-settings="1"]');
          if (root) {
            if (root.getAttribute("data-agy-fix15-settings-mode") === "content") {
              setSettingsMode("list"); return true;
            }
            var close = root.querySelector(":scope > button") ||
                        document.querySelector(".settings-modal-container > button");
            if (close) { close.click(); return true; }
          }
          if (document.documentElement.classList.contains("agy-fix15-drawer-open")) {
            closeDrawer(); return true;
          }
        }
      } catch (_) {}
      return orig.apply(this, arguments);
    };
    window.__agyNavigateBack = wrapped;
    window.__agyBack = wrapped;
  }
  document.addEventListener("click", function (e) {
    if (isDesktop() && portraitNarrow() && e.target && e.target.closest &&
        e.target.closest('[data-testid="sidebar-toggle"]')) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      tagSidebar();
      document.documentElement.classList.toggle("agy-fix15-drawer-open");
      return;
    }
    if (e.target && e.target.closest &&
        e.target.closest('[data-agy-fix15-sidebar="1"] [data-testid="settings-button"]'))
      setTimeout(closeDrawer, 60);
    var item = e.target && e.target.closest &&
      e.target.closest('[data-testid^="settings-nav-item-"]');
    if (item && isDesktop() && portraitNarrow()) {
      /* chosen a section: list goes away, settings show (п.6) */
      setTimeout(function () { tagSettings(); setSettingsMode("content"); }, 60);
      closeDrawer();
    }
    /* picking a chat in the drawer closes it */
    if (e.target && e.target.closest &&
        e.target.closest('[data-agy-fix15-sidebar="1"] [data-cascade-id], ' +
                         '[data-agy-fix15-sidebar="1"] [data-testid^="conversation-row-"]'))
      setTimeout(closeDrawer, 60);
  }, true);

  /* ---- п.6: edge swipes ----
     Left edge -> right: open sidebar drawer. Swipe back (leftwards
     while open, or from the drawer): close. Right edge -> left in
     portrait: open artifacts like mobile (click the native aux /
     artifacts toggle if present); landscape keeps native split. */
  var gesture = null;
  window.addEventListener("touchstart", function (e) {
    gesture = null;
    if (!isDesktop() || e.touches.length !== 1) return;
    var t = e.touches[0];
    var open = document.documentElement.classList.contains("agy-fix15-drawer-open");
    if (t.clientX <= 28) gesture = { id: t.identifier, x: t.clientX, y: t.clientY, dir: 1 };
    else if (open && t.clientX <= Math.min(window.innerWidth * 0.5, 320))
      gesture = { id: t.identifier, x: t.clientX, y: t.clientY, dir: -1 };
    else if (t.clientX >= window.innerWidth - 28)
      gesture = { id: t.identifier, x: t.clientX, y: t.clientY, dir: -2 };
    else if (portraitNarrow() && t.clientX > window.innerWidth * 0.5 &&
             document.querySelector('[data-aux-pane-open="true"]'))
      gesture = { id: t.identifier, x: t.clientX, y: t.clientY, dir: -3 };
  }, { capture: true, passive: true });
  window.addEventListener("touchcancel", function () { gesture = null; },
    { capture: true, passive: true });
  window.addEventListener("touchend", function (e) {
    var g = gesture; gesture = null;
    if (!g) return;
    var t = null;
    for (var i = 0; i < e.changedTouches.length; i++)
      if (e.changedTouches[i].identifier === g.id) t = e.changedTouches[i];
    if (!t) return;
    var dx = t.clientX - g.x, dy = Math.abs(t.clientY - g.y);
    if (dy > 80 || Math.abs(dx) < 55 || Math.abs(dx) < dy * 1.4) return;
    if (g.dir === 1 && dx > 55) { tagSidebar(); openDrawer(); }
    else if (g.dir === -1 && dx < -55) closeDrawer();
    else if (g.dir === -2 && dx < -55 && portraitNarrow()) openArtifacts();
    else if (g.dir === -3 && dx > 55 && portraitNarrow()) closeArtifacts();
  }, { capture: true, passive: true });

  function auxToggle() {
    return document.querySelector('[data-testid="toggle-aux-sidebar"]');
  }
  function openArtifacts() {
    var btn = auxToggle();
    if (btn && btn.getAttribute("aria-expanded") !== "true") btn.click();
  }
  function closeArtifacts() {
    var btn = auxToggle();
    if (btn && btn.getAttribute("aria-expanded") === "true") btn.click();
  }
  window.__agyFix15OpenArtifacts = openArtifacts;

  /* п.5: dead "Advanced settings" row removed in the bundle
     (patch_main_fix.py fix15_no_appearance_advanced); no DOM hiding
     here — the same label legitimately exists in General/App. */

  var raf = 0;
  function tick() {
    raf = 0;
    try { ensureChrome(); } catch (_) {}
    try { wrapBack(); } catch (_) {}
    try { tagSidebar(); } catch (_) {}
    try { tagSettings(); } catch (_) {}
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(tick); }
  new MutationObserver(schedule).observe(document.documentElement,
    { childList: true, subtree: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.addEventListener("orientationchange", schedule, { passive: true });
  schedule();
})();
