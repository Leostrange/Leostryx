/* Leostryx Interface Scale — WebView typography & spacing scale (75%..130%).
 * Persisted in localStorage ("agyInterfaceScale") and mounted in Settings -> Appearance. */
(function () {
  "use strict";
  if (window.__agyScaleReady) return;
  window.__agyScaleReady = true;

  var KEY = "agyInterfaceScale";
  var MIN = 75;
  var MAX = 130;
  var STEP = 5;

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (_) {}
    return /^ru\b/i.test(navigator.language || "");
  }
  function T(r, e) { return isRu() ? r : e; }

  function clamp(v) {
    var n = parseInt(v, 10);
    if (!isFinite(n)) return 100;
    n = Math.round(n / STEP) * STEP;
    return Math.max(MIN, Math.min(MAX, n));
  }

  function readScale() {
    try { return clamp(localStorage.getItem(KEY) || 100); } catch (_) { return 100; }
  }

  function applyScale(pct) {
    var v = clamp(pct);
    try {
      if (v === 100) {
        document.documentElement.style.removeProperty("font-size");
      } else {
        document.documentElement.style.setProperty("font-size", v + "%");
      }
      document.documentElement.setAttribute("data-agy-scale", String(v));
    } catch (_) {}
    return v;
  }

  function saveScale(pct) {
    var v = applyScale(pct);
    try {
      if (v === 100) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(v));
    } catch (_) {}
    return v;
  }

  // Apply saved scale immediately on load
  applyScale(readScale());

  function renderCard(host) {
    if (!host || host.dataset.agyScaleMounted === "1") return;
    host.dataset.agyScaleMounted = "1";
    host.setAttribute("data-agy-no-translate", "");
    var cur = readScale();

    var card = document.createElement("div");
    card.style.cssText =
      "margin:12px 0;padding:14px 16px;border-radius:12px;" +
      "border:1px solid var(--border, rgba(148,163,184,.22));" +
      "background:var(--card, rgba(24,24,27,.6));";

    var head = document.createElement("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;";

    var title = document.createElement("div");
    title.style.cssText = "font-size:14px;font-weight:600;";
    title.textContent = T("Масштаб интерфейса", "Interface scale");

    var valBadge = document.createElement("span");
    valBadge.style.cssText =
      "font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;" +
      "background:var(--secondary, rgba(148,163,184,.18));";
    valBadge.textContent = cur + "%";

    head.appendChild(title);
    head.appendChild(valBadge);

    var desc = document.createElement("div");
    desc.style.cssText = "font-size:12px;opacity:.75;margin-bottom:10px;";
    desc.textContent = T(
      "Масштабирует текст и отступы интерфейса (75%–130%). Применяется сразу.",
      "Scales UI typography and spacing (75%–130%). Applies immediately."
    );

    var slider = document.createElement("input");
    slider.type = "range";
    slider.min = String(MIN);
    slider.max = String(MAX);
    slider.step = String(STEP);
    slider.value = String(cur);
    slider.style.cssText = "width:100%;accent-color:var(--primary, #38bdf8);cursor:pointer;";

    var presets = document.createElement("div");
    presets.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;";

    function syncUI(v) {
      valBadge.textContent = v + "%";
      slider.value = String(v);
    }

    slider.addEventListener("input", function () {
      var v = saveScale(slider.value);
      syncUI(v);
    });

    [85, 95, 100, 110, 120].forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = p === 100 ? T("100% (по умолч.)", "100% (default)") : (p + "%");
      b.style.cssText =
        "font-size:12px;padding:4px 10px;border-radius:8px;cursor:pointer;" +
        "border:1px solid var(--border, rgba(148,163,184,.28));" +
        "background:transparent;color:inherit;";
      b.addEventListener("click", function () {
        var v = saveScale(p);
        syncUI(v);
      });
      presets.appendChild(b);
    });

    card.appendChild(head);
    card.appendChild(desc);
    card.appendChild(slider);
    card.appendChild(presets);
    host.appendChild(card);
  }

  function mountAppearance() {
    var host = document.querySelector(".agy-scale-host");
    if (!host) {
      var anchor = document.querySelector(".agy-brand-host");
      if (!anchor) return;
      host = document.createElement("div");
      host.className = "agy-scale-host";
      anchor.insertAdjacentElement("afterend", host);
    }
    renderCard(host);
  }

  mountAppearance();
  if (window.__agyDomBus) {
    window.__agyDomBus.onChildFrame(mountAppearance);
  } else if (typeof MutationObserver !== "undefined") {
    new MutationObserver(mountAppearance).observe(document.documentElement, { childList: true, subtree: true });
  }

  window.__agyScale = { get: readScale, set: saveScale, apply: applyScale };
})();
