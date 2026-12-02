// Fast theme bootstrap. Runs before the app bundle so the first paint already
// uses the host-selected color scheme. Fixed: honor "light" instead of always
// forcing the dark class.
(function () {
  'use strict';

  var theme = 'system';
  try {
    var params = new URLSearchParams(window.location.search);
    theme = params.get('hostTheme') || window.__AG_HOST_THEME__ || 'system';
  } catch (e) {
    theme = window.__AG_HOST_THEME__ || 'system';
  }
  if (theme === 'system') {
    var isDark;
    if (typeof window !== 'undefined' && window.Android && typeof window.Android.getTheme === 'function') {
      try {
        var t = window.Android.getTheme();
        if (t === 'dark' || t === 'light') isDark = (t === 'dark');
      } catch (e) {}
    }
    if (isDark === undefined && typeof window !== 'undefined' && window.__AG_RESOLVED_THEME__) {
      isDark = (window.__AG_RESOLVED_THEME__ === 'dark');
    }
    if (isDark === undefined) {
      isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    theme = isDark ? 'dark' : 'light';
  } else {
    theme = theme === 'light' ? 'light' : 'dark';
  }

  document.documentElement.style.colorScheme = theme;
  document.documentElement.classList.add(theme);

  // Keep rem-based layout on its original scale. font-size-adjust changes
  // glyph metrics at each element's own font size, including inline px labels.
  var activeFont, activeSize, activeBrightness;
  function applyTextAppearance(config, family) {
    activeFont = family || "system-ui, sans-serif";
    activeSize = Math.min(120, Math.max(85, Number(config.size) || 100));
    activeBrightness = Number(config.brightness) || 100;
    paintText();
  }

  function paintText() {
    var css = "";
    if (activeSize !== 100) {
      var ctx = document.createElement("canvas").getContext("2d");
      function ratio(family) {
        if (!ctx) return (0.52 * activeSize / 100).toFixed(4);
        ctx.font = "100px " + family;
        var height = ctx.measureText("x").actualBoundingBoxAscent || 52;
        return (height * activeSize / 10000).toFixed(4);
      }
      css += "body,button,input,textarea,select{font-size-adjust:" + ratio(activeFont) + " !important}";
      var mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
      css += "pre,code,.font-mono{font-size-adjust:" + ratio(mono && !mono.includes("var(") ? mono : "monospace") + " !important}";
    }
    if (activeBrightness !== 100) {
      var glyphs = "body,body :where(div,span,p,a,em,strong,b,i,small,label,button,textarea,input,select,option,li,dt,dd,td,th,h1,h2,h3,h4,h5,h6,pre,code,kbd,samp,blockquote,summary,time,legend,figcaption)";
      var preview = "#agy-font-preview-text";
      var previewInk;
      if (activeBrightness < 100) {
        // Alpha blends each glyph against its actual surface, including an
        // accent button or a custom card. The surface itself stays untouched.
        var opacity = activeBrightness <= 70 ? 70 : 85;
        css += glyphs + "{-webkit-text-fill-color:color-mix(in srgb,currentColor " + opacity + "%,transparent)!important}";
        previewInk = "color-mix(in srgb,var(--foreground) " + opacity + "%,transparent)";
      } else {
        // Boost each channel around mid-grey. A subpixel stroke also makes
        // the bright setting visible for lettering already at white or black.
        var contrastInk = "rgb(from currentColor calc(r * 1.45 - 57) calc(g * 1.45 - 57) calc(b * 1.45 - 57) / alpha)";
        css += glyphs + "{-webkit-text-fill-color:" + contrastInk + "!important;-webkit-text-stroke:0.22px currentColor}";
        css += ":root{--agy-preview-peak:#000}:root.dark,:root.theme-dark,:root.theme-oled{--agy-preview-peak:#fff}";
        previewInk = "color-mix(in srgb,var(--foreground) 38%,var(--agy-preview-peak))";
      }
      // The preview is rebuilt by the settings component on every selection.
      // Style its ordinary text color directly so all samples update together.
      css += preview + "," + preview + " *{color:" + previewInk + "!important;-webkit-text-fill-color:currentColor!important}";
      css += "input::placeholder,textarea::placeholder,::selection{-webkit-text-fill-color:currentColor;-webkit-text-stroke:0}";
    }
    if (css) {
      css += "[class*='material-symbols'],[class*='material-icons'],.codicon,.codicon::before,svg,svg *{font-size-adjust:none!important;-webkit-text-fill-color:currentColor!important;-webkit-text-stroke:0!important}";
    }
    var style = document.getElementById("agy-text-appearance");
    if (!style && css) {
      style = document.createElement("style");
      style.id = "agy-text-appearance";
      document.head.appendChild(style);
    }
    if (style && style.textContent !== css) style.textContent = css;
  }
  window.__agyApplyTextAppearance = applyTextAppearance;
  if (document.fonts) document.fonts.addEventListener("loadingdone", function () {
    if (activeFont && activeSize !== 100) paintText();
  });

  try {
    var fontCfg;
    ["agyBrandConfig", "agy_font_config"].forEach(function (key) {
      try {
        var saved = JSON.parse(localStorage.getItem(key));
        if (!saved || typeof saved !== "object") return;
        if (Number(saved.size) === 130) {
          saved.size = 120;
          localStorage.setItem(key, JSON.stringify(saved));
        }
        if (!fontCfg) fontCfg = saved;
      } catch (_) {}
    });

    var fId = localStorage.getItem("agyFontFamily") || (fontCfg && fontCfg.font);
    var fontMap = {
      inter: "'Inter', system-ui, -apple-system, sans-serif",
      jetbrains_mono: "'JetBrains Mono', ui-monospace, monospace",
      fira_code: "'Fira Code', ui-monospace, monospace",
      roboto: "'Roboto', 'RobotoFlex', sans-serif",
      geist: "'Geist', sans-serif",
      montserrat: "'Montserrat', sans-serif",
      ubuntu: "'Ubuntu', sans-serif",
      pt_root_ui: "'PT Root UI', 'PT Sans', sans-serif"
    };
    var fam = (fId && fId !== "system") ? fontMap[fId] : null;

    applyTextAppearance(fontCfg || {}, fam);
    if (fam) {
      var st = document.getElementById("agy-font-override-css");
      if (!st) {
        st = document.createElement("style");
        st.id = "agy-font-override-css";
        (document.head || document.documentElement).appendChild(st);
      }
      var css = "";
      if (fam) {
        css += ":root, html, body, button, input, select, textarea, .font-sans { --default-font-family: " + fam + " !important; --font-sans: " + fam + " !important; --vscode-font-family: " + fam + " !important; font-family: " + fam + " !important; }\n";
        if (fId === "jetbrains_mono" || fId === "fira_code") {
          css += "code, pre, .font-mono { --default-mono-font-family: " + fam + " !important; --font-mono: " + fam + " !important; --editor-font-family: " + fam + " !important; font-family: " + fam + " !important; }\n";
        }
      }
      st.textContent = css;
    }
  } catch (e) {}
})();

