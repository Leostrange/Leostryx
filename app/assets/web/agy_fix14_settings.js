/* fix14: General settings subsections (Security / Notifications / Language /
   Accessibility / Input & voice), language moved out of Appearance,
   desktop-mode row to the bottom of Appearance, compact gaps.
   Sections themselves are moved in the bundle (patch_main_fix.py fix14_*);
   this layer only adds subsection headings, the language card and the
   gif/sound host, and orders blocks. */
(function () {
  if (window.__agyFix14Settings) return;
  window.__agyFix14Settings = true;
  function ru() {
    try { return localStorage.getItem("agy_locale_override") !== "en"; } catch (_) { return true; }
  }
  function heading(text, cls) {
    var h = document.createElement("div");
    h.className = "agy-fix14-subhead " + (cls || "");
    h.textContent = text;
    return h;
  }
  function sectionOf(el) {
    var n = el;
    while (n && n.parentElement && !n.parentElement.classList.contains("agy-fix14-bu")) n = n.parentElement;
    return n;
  }
  function general() {
    var perm = document.getElementById("agent-permissions");
    if (!perm) return;
    var col = perm.parentElement;
    if (!col) return;
    col.classList.add("agy-fix14-general");
    if (!col.querySelector(".agy-fix14-sec-head")) {
      var h = heading(ru() ? "Безопасность и разрешения" : "Security & permissions", "agy-fix14-sec-head");
      col.insertBefore(h, perm);
    }
    /* BU container = sibling holding the section headings */
    var bu = null;
    for (var i = 0; i < col.children.length; i++) {
      var c = col.children[i];
      if (c.querySelector && c.querySelector("#notifications-sound, #accessibility")) { bu = c; break; }
    }
    if (!bu) return;
    bu.classList.add("agy-fix14-bu");
    var notif = document.getElementById("agy-notifications");
    var sound = document.getElementById("notifications-sound");
    var a11y = document.getElementById("accessibility");
    if (notif && !bu.querySelector(".agy-fix14-notif-head")) {
      var nh = heading(ru() ? "Уведомления" : "Notifications", "agy-fix14-notif-head");
      var sec = sectionOf(notif);
      if (sec) bu.insertBefore(nh, sec);
    }
    if (sound && !bu.querySelector(".agy-fix14-lang")) {
      var ssec = sectionOf(sound);
      var fun = document.createElement("div");
      fun.className = "agy-fun-done-host agy-fix14-fun";
      var langHead = heading(ru() ? "Язык" : "Language", "agy-fix14-lang-head");
      var card = document.createElement("div");
      card.className = "agy-fix14-lang agy-card";
      var row = document.createElement("div");
      row.className = "agy-fix14-lang-row";
      var label = document.createElement("span");
      label.textContent = ru() ? "Язык интерфейса" : "Interface Language";
      var sel = document.createElement("select");
      sel.className = "agy-fix14-lang-select";
      [["auto", "Auto"], ["ru", "Русский"], ["en", "English"]].forEach(function (o) {
        var op = document.createElement("option");
        op.value = o[0]; op.textContent = o[1]; sel.appendChild(op);
      });
      try { sel.value = localStorage.getItem("agy_locale_override") || "auto"; } catch (_) {}
      sel.addEventListener("change", function () {
        try {
          if (sel.value === "auto") localStorage.removeItem("agy_locale_override");
          else localStorage.setItem("agy_locale_override", sel.value);
          location.reload();
        } catch (_) {}
      });
      row.appendChild(label); row.appendChild(sel); card.appendChild(row);
      if (ssec && ssec.parentElement === bu) {
        ssec.insertAdjacentElement("afterend", card);
        card.insertAdjacentElement("beforebegin", langHead);
        langHead.insertAdjacentElement("beforebegin", fun);
      }
      if (window.__agyFunDoneMount) { try { window.__agyFunDoneMount(fun); } catch (_) {} }
    }
    /* Input & voice heading before the input section (first BU section
       that is not notifications/accessibility) */
    if (!bu.querySelector(".agy-fix14-input-head")) {
      var heads = bu.querySelectorAll("h3");
      for (var j = 0; j < heads.length; j++) {
        var t = (heads[j].textContent || "").trim();
        if (/Поле ввода|Input/i.test(t)) {
          var isec = sectionOf(heads[j]);
          if (isec) bu.insertBefore(heading(ru() ? "Ввод и голос" : "Input & voice", "agy-fix14-input-head"), isec);
          break;
        }
      }
    }
    if (a11y) { var asec = sectionOf(a11y); if (asec) asec.classList.add("agy-fix14-a11y-sec"); }
  }
  function appearance() {
    var host = document.querySelector(".agy-desktop-lang-host");
    if (!host) return;
    /* language row out of Appearance (now in General > Language) */
    var spans = host.querySelectorAll("span");
    for (var i = 0; i < spans.length; i++) {
      var t = (spans[i].textContent || "").trim();
      if (t === "Язык интерфейса" || t === "Interface Language") {
        var row = spans[i].parentElement;
        if (row && row !== host) row.style.setProperty("display", "none", "important");
      }
    }
    /* Restore GIF & sound settings host inside Appearance */
    var col0 = host.parentElement;
    if (col0) {
      var funApp = col0.querySelector(".agy-fun-done-host-appearance");
      if (!funApp) {
        funApp = document.createElement("div");
        funApp.className = "agy-fun-done-host agy-fun-done-host-appearance";
        col0.insertBefore(funApp, host);
      }
      if (window.__agyFunDoneMount && !funApp.querySelector("#agy-fun-done-settings")) {
        try { window.__agyFunDoneMount(funApp); } catch (_) {}
      }
    }
    /* desktop mode to the very bottom of Appearance */
    host.classList.add("agy-fix14-desktop-bottom");
    var col = host.parentElement;
    if (col) col.classList.add("agy-fix14-appearance");
  }
  var raf = 0;
  function tick() {
    raf = 0;
    try { general(); } catch (_) {}
    try { appearance(); } catch (_) {}
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(tick); }
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
