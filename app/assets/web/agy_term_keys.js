/* Leostryx — Mobile extra keys bar + quick commands + terminal themes/customization
 * for the built-in xterm.js terminal.
 * Mounted as a fixed bar on document.body (so terminal-surface's `overflow-hidden`
 * never clips it), tracks window.visualViewport to sit cleanly above the soft
 * keyboard, and auto-hides whenever no .xterm surface is visible. */
(function () {
  "use strict";
  if (window.__agyTermKeysReady) return;
  window.__agyTermKeysReady = true;

  var STYLE_ID = "agy-term-keys-style";
  var THEME_STYLE_ID = "agy-term-theme-style";
  var BAR_ID = "agy-term-keys-bar";
  var MENU_ID = "agy-term-keys-menu";
  var THEME_KEY = "agyTermThemeV1";

  function isRu() {
    try { return window.__agyI18n ? window.__agyI18n.getLanguage() === "ru" : true; } catch (_) { return true; }
  }
  function T(ru, en) { return isRu() ? ru : en; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* -------------------------------------------------------- themes catalog */
  var THEMES = [
    { id: "default",   ru: "Тема приложения", en: "App theme",     bg: "",        fg: "",        cur: "",        acc: "",        glow: false, scan: false, mono: false },
    { id: "matrix",    ru: "Матрица",         en: "Matrix",        bg: "#040b05", fg: "#00ff41", cur: "#39ff14", acc: "#00cc33", glow: false, scan: false, mono: false },
    { id: "amber",     ru: "Янтарный CRT",    en: "Amber CRT",     bg: "#0d0802", fg: "#ffb000", cur: "#ffd24c", acc: "#e08e00", glow: false, scan: false, mono: false },
    { id: "cyberpunk", ru: "Киберпанк",       en: "Cyberpunk",     bg: "#0b0718", fg: "#00f5d4", cur: "#ff2a85", acc: "#ff2a85", glow: false, scan: false, mono: false },
    { id: "dracula",   ru: "Dracula",         en: "Dracula",       bg: "#282a36", fg: "#f8f8f2", cur: "#bd93f9", acc: "#bd93f9", glow: false, scan: false, mono: false },
    { id: "nord",      ru: "Nord",            en: "Nord",          bg: "#2e3440", fg: "#d8dee9", cur: "#88c0d0", acc: "#88c0d0", glow: false, scan: false, mono: false },
    { id: "gruvbox",   ru: "Gruvbox",         en: "Gruvbox",       bg: "#1d2021", fg: "#ebdbb2", cur: "#fe8019", acc: "#fe8019", glow: false, scan: false, mono: false },
    { id: "paper",     ru: "Светлая (под тему)", en: "Light (adaptive)", bg: "#f6f5ef", fg: "#1e2028", cur: "#0b63ce", acc: "#0b63ce", glow: false, scan: false, mono: false, adaptiveLight: true }
  ];

  var DEFAULT_CFG = {
    theme: "default",
    fontSize: 13,
    opacity: 75,
    opTouched: false,
    glow: false,
    scanlines: false,
    mono: false,
    customBg: "#040b05",
    customFg: "#00ff41",
    useCustom: false
  };

  function loadCfg() {
    var out = {};
    Object.keys(DEFAULT_CFG).forEach(function (k) { out[k] = DEFAULT_CFG[k]; });
    try {
      var raw = JSON.parse(localStorage.getItem(THEME_KEY) || "null");
      if (raw && typeof raw === "object") {
        Object.keys(DEFAULT_CFG).forEach(function (k) {
          if (raw[k] !== undefined) out[k] = raw[k];
        });
        // Migrate old untouched opacity defaults (95% / 80%) to 75% glass translucency
        if ((raw.opacity === 95 || raw.opacity === 80) && !raw.opTouched) out.opacity = 75;
      }
    } catch (_) {}
    return out;
  }
  var cfg = loadCfg();
  function saveCfg() {
    try { localStorage.setItem(THEME_KEY, JSON.stringify(cfg)); } catch (_) {}
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== "#") return "";
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6) return hex;
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return "rgba(" + r + "," + g + "," + b + "," + (alpha / 100).toFixed(2) + ")";
  }

  function isAppLight() {
    var de = document.documentElement, bd = document.body;
    if (de && de.classList.contains("light")) return true;
    if (bd && (bd.classList.contains("light") || bd.classList.contains("theme-light"))) return true;
    if (de && de.classList.contains("dark")) return false;
    if (bd && (bd.classList.contains("dark") || bd.classList.contains("theme-dark"))) return false;
    return false;
  }

  function getActivePalette() {
    if (cfg.useCustom) {
      return { id: "custom", bg: cfg.customBg, fg: cfg.customFg, cur: cfg.customFg, acc: cfg.customFg };
    }
    for (var i = 0; i < THEMES.length; i++) {
      if (THEMES[i].id === cfg.theme) {
        if (THEMES[i].adaptiveLight && !isAppLight()) return THEMES[0];
        return THEMES[i];
      }
    }
    return THEMES[0];
  }

  function isLightHex(hex) {
    if (!hex || hex[0] !== "#") return false;
    var h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6) return false;
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 140;
  }

  var SURFACES = [
    "[data-testid='terminal-surface']",
    "[data-testid='terminal-tab-surface']",
    "[data-testid^='terminal-pane-']"
  ];
  function onSurf(sub) {
    var s = sub || "";
    return SURFACES.map(function (base) { return base + s; }).join(",");
  }

  function resolveSurfaceColors(p) {
    if (!p.bg) return { bg: "", barBg: "", sideBg: "", fg: "", cur: "", border: "", accBorder: "", accBg: "", btnBg: "", light: false };
    var op = cfg.opacity;
    if (p.adaptiveLight) {
      var appL = isAppLight();
      var baseBg = appL ? "var(--background, #f6f5ef)" : "#f6f5ef";
      var baseFg = appL ? "var(--foreground, #1e2028)" : "#1e2028";
      var acc = "var(--primary, #0b63ce)";
      var tinted = "color-mix(in srgb, " + baseBg + " 93%, " + acc + ")";
      return {
        bg: "color-mix(in srgb, " + tinted + " " + op + "%, transparent)",
        barBg: "color-mix(in srgb, " + tinted + " 92%, transparent)",
        sideBg: "color-mix(in srgb, " + tinted + " 90%, transparent)",
        fg: baseFg,
        cur: acc,
        border: "color-mix(in srgb, " + acc + " 28%, rgba(0,0,0,0.16))",
        accBorder: "color-mix(in srgb, " + acc + " 45%, rgba(0,0,0,0.14))",
        accBg: "color-mix(in srgb, " + acc + " 14%, transparent)",
        btnBg: "color-mix(in srgb, " + baseFg + " 7%, transparent)",
        light: true
      };
    }
    var cur = p.cur || p.fg;
    return {
      bg: hexToRgba(p.bg, op),
      barBg: hexToRgba(p.bg, Math.min(96, op + 12)),
      sideBg: hexToRgba(p.bg, 90),
      fg: p.fg,
      cur: cur,
      border: hexToRgba(p.fg || p.acc, 32),
      accBorder: hexToRgba(cur || p.acc || p.fg, 48),
      accBg: hexToRgba(cur || p.acc || p.fg, 16),
      btnBg: hexToRgba(p.fg, 9),
      light: isLightHex(p.bg)
    };
  }

  var DRAWER_SEL = '[role="dialog"],[data-radix-dialog-content],[data-testid="bottom-sheet"],[class*="animate-slideIn"]';

  function findDrawerHost(surf) {
    if (!surf) return null;
    var direct = surf.closest ? surf.closest(DRAWER_SEL) : null;
    if (direct && direct !== document.body && direct.id !== "root") {
      if (!direct.querySelector || !direct.querySelector("[data-testid='agent-input-box']")) {
        return direct;
      }
    }
    // Fallback: walk up to 30 levels to find the outermost non-transparent drawer container.
    var outer = null;
    var el = surf.parentElement;
    for (var i = 0; i < 30 && el && el !== document.body && el !== document.documentElement; i++) {
      if (el.id === "root" || el.getAttribute("data-testid") === "leostryx-artifacts-fullscreen" || el.hasAttribute("data-side-panel-body")) break;
      if (el.querySelector && el.querySelector("[data-testid='agent-input-box']")) break;
      if (el.querySelector && (el.querySelector("[data-testid='leostryx-artifacts-header']") || el.querySelector("[data-side-panel-strip]"))) break;
      if (el.hasAttribute("data-agy-tglass")) {
        outer = el;
      } else {
        var bg = getComputedStyle(el).backgroundColor || "";
        if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") outer = el;
      }
      el = el.parentElement;
    }
    return outer;
  }

  function clearGlassOverrides() {
    var hosts = document.querySelectorAll("[data-agy-tglass]");
    for (var i = 0; i < hosts.length; i++) {
      hosts[i].removeAttribute("data-agy-tglass");
      hosts[i].removeAttribute("data-agy-tglass-bg");
      hosts[i].style.removeProperty("--agy-glass-surface");
      hosts[i].style.removeProperty("background");
      hosts[i].style.removeProperty("background-color");
    }
    var mids = document.querySelectorAll("[data-agy-tmid]");
    for (var m = 0; m < mids.length; m++) {
      mids[m].removeAttribute("data-agy-tmid");
      mids[m].style.removeProperty("background");
      mids[m].style.removeProperty("background-color");
    }
  }

  function applySurfaceBg() {
    var p = getActivePalette();
    var c = resolveSurfaceColors(p);
    var nodes = document.querySelectorAll(onSurf(""));
    var usedDrawer = false;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (c.bg) {
        var drawer = isVisible(n) ? findDrawerHost(n) : null;
        if (drawer) {
          usedDrawer = true;
          var mode = c.light ? "light" : "dark";
          if (drawer.getAttribute("data-agy-tglass") !== mode || drawer.getAttribute("data-agy-tglass-bg") !== c.bg) {
            drawer.setAttribute("data-agy-tglass", mode);
            drawer.setAttribute("data-agy-tglass-bg", c.bg);
            drawer.style.setProperty("--agy-glass-surface", c.bg, "important");
            drawer.style.setProperty("background", c.bg, "important");
            drawer.style.setProperty("background-color", c.bg, "important");
          }
          // Keep terminal-surface and any intermediate wrappers transparent so there
          // is strictly ONE translucent layer (drawer) — identical to App theme.
          if (n.getAttribute("data-agy-tbg") !== "transparent") {
            n.setAttribute("data-agy-tbg", "transparent");
            n.style.setProperty("background", "transparent", "important");
            n.style.setProperty("background-color", "transparent", "important");
          }
          var el = n.parentElement;
          for (var j = 0; j < 30 && el && el !== drawer; j++) {
            if (!el.hasAttribute("data-agy-tmid")) {
              var bg = getComputedStyle(el).backgroundColor || "";
              if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
                el.setAttribute("data-agy-tmid", "1");
                el.style.setProperty("background", "transparent", "important");
                el.style.setProperty("background-color", "transparent", "important");
              }
            }
            el = el.parentElement;
          }
        } else {
          if (n.getAttribute("data-agy-tbg") !== c.bg) {
            n.setAttribute("data-agy-tbg", c.bg);
            n.style.setProperty("background", c.bg, "important");
            n.style.setProperty("background-color", c.bg, "important");
          }
        }
      } else if (n.hasAttribute("data-agy-tbg") || n.style.background || n.style.backgroundColor) {
        n.removeAttribute("data-agy-tbg");
        n.style.removeProperty("background");
        n.style.removeProperty("background-color");
      }
    }
    if (!c.bg || !usedDrawer) {
      clearGlassOverrides();
    }
  }

  function applyThemeCSS() {
    var el = document.getElementById(THEME_STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = THEME_STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    var p = getActivePalette();
    var c = resolveSurfaceColors(p);
    var css = "";

    if (c.bg) {
      var sb = "html body [data-agy-tglass] [data-testid='in-tab-sidebar-overlay']";
      css +=
        onSurf(" .xterm") + "," + onSurf(" .xterm-viewport") + "," + onSurf(" .xterm-screen") + "{background:transparent !important;}" +
        "#" + BAR_ID + "{background:" + c.barBg + " !important;border-top-color:" + c.border + " !important;}" +
        "#" + BAR_ID + " .agy-tk-btn{color:" + c.fg + " !important;border-color:" + c.border + " !important;background:" + c.btnBg + " !important;}" +
        "#" + BAR_ID + " .agy-tk-btn.is-menu{color:" + c.cur + " !important;border-color:" + c.cur + " !important;}" +
        sb + "{" +
          "background:" + c.sideBg + " !important;" +
          "background-color:" + c.sideBg + " !important;" +
          "border-color:" + c.accBorder + " !important;" +
          "color:" + c.fg + " !important;" +
          "--primary:" + c.cur + ";--ring:" + c.cur + ";--border:" + c.accBorder + ";--accent:" + c.accBg + ";" +
        "}" +
        sb + " :is(h1,h2,h3,p,span,div,button,a,label){color:" + c.fg + " !important;}" +
        sb + " svg{color:" + c.cur + " !important;}" +
        sb + " :is([data-active='true'],[aria-selected='true'],[aria-current='true']){background:" + c.accBg + " !important;border-color:" + c.accBorder + " !important;}" +
        sb + " button:hover," + sb + " [role='button']:hover{background:" + c.btnBg + " !important;}";
      // Menus are portalled outside the terminal window, so they need the
      // active terminal palette explicitly rather than the application palette.
      var menu = "html body:has([data-agy-tglass]) :is([role='menu'], .agy-aux-plus-menu)";
      css += menu + ",html body:has([data-agy-tglass]) .z-\\[6000\\] > .agy-aux-plus-menu{background:" + c.sideBg + " !important;background-color:" + c.sideBg + " !important;border-color:" + c.accBorder + " !important;color:" + c.fg + " !important;}" +
        menu + " :is(button,span,svg,[role='menuitem']){color:" + c.fg + " !important;}" +
        menu + " :is([role='menuitem']:hover,[role='menuitem'][data-highlighted]){background:" + c.accBg + " !important;}" +
        "html body [data-agy-tglass] :is([data-testid='aux-panel-plus-dropdown-trigger'],[data-testid='terminal-add-button']){color:" + c.fg + " !important;}";
      if (c.light) {
        css +=
          "[data-agy-tglass='light'],[data-agy-tglass='light'] button,[data-agy-tglass='light'] span,[data-agy-tglass='light'] svg{color:" + c.fg + " !important;}";
      }
    }
    if (c.fg) {
      css +=
        onSurf(" .xterm-rows") + "," + onSurf(" .xterm-rows > div") + "{color:" + c.fg + " !important;}" +
        onSurf(" .xterm-rows span:not([class*='xterm-fg-'])") + "{color:" + c.fg + " !important;}" +
        onSurf(" .xterm-cursor-block") + "{background:" + c.cur + " !important;color:" + (p.bg || "#000") + " !important;}" +
        onSurf(" .xterm-cursor-bar") + "," + onSurf(" .xterm-cursor-underline") + "{border-color:" + c.cur + " !important;}";
      if (c.light) {
        // On light themes, force dark ink on all spans by default so xterm's
        // dark-mode inline minimumContrastRatio colors can never turn white-on-white,
        // then restore readable dark ANSI hues for standard colors 1..6 / 9..14.
        css +=
          onSurf(" .xterm-rows span") + "{color:" + c.fg + " !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-1") + "," + onSurf(" .xterm-rows span.xterm-fg-9") + "{color:#b91c1c !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-2") + "," + onSurf(" .xterm-rows span.xterm-fg-10") + "{color:#15803d !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-3") + "," + onSurf(" .xterm-rows span.xterm-fg-11") + "{color:#a16207 !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-4") + "," + onSurf(" .xterm-rows span.xterm-fg-12") + "{color:#1d4ed8 !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-5") + "," + onSurf(" .xterm-rows span.xterm-fg-13") + "{color:#7e22ce !important;}" +
          onSurf(" .xterm-rows span.xterm-fg-6") + "," + onSurf(" .xterm-rows span.xterm-fg-14") + "{color:#0e7490 !important;}";
      }
    }
    if (cfg.mono) {
      if (c.fg) {
        css +=
          onSurf(" .xterm-rows span") + "," +
          onSurf(" .xterm-rows span[class]") + "," +
          onSurf(" .xterm-rows span[style]") + "{color:" + c.fg + " !important;}";
      } else {
        css += onSurf(" .xterm-rows") + "{filter:grayscale(1) !important;}";
      }
    }
    if (cfg.glow) {
      var g1 = (p.fg && !p.adaptiveLight) ? hexToRgba(p.fg, 72) : "currentColor";
      var g2 = (p.fg && !p.adaptiveLight) ? hexToRgba(p.fg, 32) : "currentColor";
      css += onSurf(" .xterm-rows") + "{text-shadow:0 0 6px " + g1 + ", 0 0 14px " + g2 + " !important;}";
    }
    if (cfg.fontSize && cfg.fontSize !== 13) {
      css += onSurf(" .xterm-rows") + "{font-size:" + cfg.fontSize + "px !important;line-height:1.25 !important;}";
    }
    if (cfg.scanlines) {
      css +=
        onSurf("::after") + "{" +
          "content:'';position:absolute;inset:0;pointer-events:none;z-index:4;" +
          "background:repeating-linear-gradient(0deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 2px,rgba(0,0,0,.22) 3px,rgba(0,0,0,.22) 4px);" +
        "}";
    }
    if (el.textContent !== css) el.textContent = css;
    applySurfaceBg();
  }

  /* ------------------------------------------------------ commands catalog */
  var COMMAND_GROUPS = [
    {
      ru: "Терминал и редакторы", en: "Terminal & editors",
      items: [
        { cmd: "micro ", ru: "Редактор micro (Ctrl+S сохр., Ctrl+Q выход)", en: "micro editor (Ctrl+S save, Ctrl+Q quit)" },
        { cmd: "nvim ", ru: "Neovim (i вставка, Esc :wq сохр., :q! выход)", en: "Neovim (i insert, Esc :wq save, :q! quit)" },
        { cmd: "tmux new -s dev", ru: "Новая сессия tmux (Ctrl+B d свернуть)", en: "New tmux session (Ctrl+B d detach)" },
        { cmd: "tmux attach -t dev", ru: "Вернуться в сессию tmux dev", en: "Attach to tmux session dev" },
        { cmd: "tmux ls", ru: "Список активных сессий tmux", en: "List active tmux sessions" },
        { cmd: "eza -la --git", ru: "Список файлов с цветами и git-статусом", en: "List files with colors and git status" },
        { cmd: "eza --tree -L 2", ru: "Дерево каталога (глубина 2)", en: "Directory tree (depth 2)" },
        { cmd: "bat -n ", ru: "Просмотр файла с подсветкой и номерами строк", en: "View file with syntax highlight & line numbers" },
        { cmd: "fzf", ru: "Интерактивный нечёткий поиск файлов", en: "Interactive fuzzy file finder" }
      ]
    },
    {
      ru: "Реверс-инжиниринг", en: "Reverse engineering",
      items: [
        { cmd: "r2 -A ", ru: "Radare2: открыть бинарник с автоанализом", en: "Radare2: open binary with auto-analysis" },
        { cmd: "rabin2 -I ", ru: "Информация о бинарнике (ELF/DEX/PE)", en: "Binary info (ELF/DEX/PE)" },
        { cmd: "rabin2 -z ", ru: "Строки в секции данных бинарника", en: "Strings in binary data section" },
        { cmd: "rasm2 -a arm -b 64 'nop'", ru: "Ассемблировать инструкцию ARM64", en: "Assemble ARM64 instruction" },
        { cmd: "cstool arm64 1f2003d5", ru: "Capstone: дизассемблировать байты ARM64", en: "Capstone: disassemble ARM64 bytes" },
        { cmd: "binwalk ", ru: "Поиск встроенных файлов и сигнатур", en: "Scan for embedded files & signatures" },
        { cmd: "d2j-dex2jar ", ru: "Конвертировать DEX/APK в JAR", en: "Convert DEX/APK to JAR" },
        { cmd: "apktool d ", ru: "Разобрать APK (ресурсы и smali)", en: "Decode APK (resources & smali)" },
        { cmd: "jadx-agy -j 2 --no-res -d out ", ru: "Декомпилировать APK/DEX в Java (безопасный режим)", en: "Decompile APK/DEX to Java (safe mode)" },
        { cmd: "ropper --file ", ru: "Поиск ROP-гаджетов через Ropper", en: "Search ROP gadgets with Ropper" },
        { cmd: "ROPgadget --binary ", ru: "Поиск ROP-гаджетов через ROPgadget", en: "Search ROP gadgets with ROPgadget" },
        { cmd: "pwn checksec ", ru: "Проверить защиты ELF (NX/PIE/RELRO/Canary)", en: "Check ELF mitigations (NX/PIE/RELRO/Canary)" }
      ]
    },
    {
      ru: "Данные и форматы", en: "Data & formats",
      items: [
        { cmd: "sqlite3 ", ru: "Открыть базу данных SQLite", en: "Open SQLite database" },
        { cmd: "litecli ", ru: "SQLite с автодополнением и подсветкой", en: "SQLite CLI with autocompletion" },
        { cmd: "jq '.' ", ru: "Отформатировать и подсветить JSON", en: "Pretty-print JSON" },
        { cmd: "yq '.' ", ru: "Обработка YAML/JSON/XML", en: "Process YAML/JSON/XML" },
        { cmd: "dasel -i json ", ru: "Запрос к JSON/YAML/TOML через dasel", en: "Query JSON/YAML/TOML with dasel" },
        { cmd: "duckdb", ru: "Запустить аналитическую SQL-консоль DuckDB", en: "Launch DuckDB SQL console" }
      ]
    },
    {
      ru: "Качество кода и Git", en: "Code quality & Git",
      items: [
        { cmd: "lazygit", ru: "Интерактивный TUI-клиент Git", en: "Interactive Git TUI" },
        { cmd: "git diff | delta", ru: "Красивый цветной git diff через delta", en: "Colorized git diff via delta" },
        { cmd: "ruff check .", ru: "Проверить Python-код линтером Ruff", en: "Lint Python code with Ruff" },
        { cmd: "shellcheck ", ru: "Проверить shell-скрипт на ошибки", en: "Lint shell script" },
        { cmd: "shfmt -d ", ru: "Показать diff форматирования shell-скрипта", en: "Show shell script formatting diff" },
        { cmd: "gitleaks detect --no-git -s .", ru: "Поиск утечек токенов и ключей в папке", en: "Scan directory for leaked secrets" },
        { cmd: "rg ", ru: "Быстрый поиск текста по файлам (ripgrep)", en: "Fast text search across files (ripgrep)" },
        { cmd: "fd ", ru: "Быстрый поиск файлов по имени", en: "Fast file finder by name" }
      ]
    },
    {
      ru: "Сеть и удалёнка", en: "Network & remote",
      items: [
        { cmd: "mosh user@host", ru: "Устойчивое подключение к серверу (mosh)", en: "Roamable SSH session (mosh)" },
        { cmd: "autossh -M 0 -N -L 8080:127.0.0.1:8080 user@host", ru: "Автовосстанавливаемый SSH-туннель", en: "Auto-reconnecting SSH tunnel" },
        { cmd: "rclone config", ru: "Настроить облачное хранилище / S3", en: "Configure cloud storage / S3" },
        { cmd: "cloudflared tunnel --url http://127.0.0.1:8080", ru: "Быстрый Cloudflare Tunnel на локальный порт", en: "Quick Cloudflare Tunnel for local port" }
      ]
    },
    {
      ru: "Система и пакеты", en: "System & packages",
      items: [
        { cmd: "pkg search ", ru: "Поиск пакета в репозитории pkg", en: "Search package in pkg repository" },
        { cmd: "pkg install ", ru: "Установить пакет через pkg", en: "Install package via pkg" },
        { cmd: "agy-daemon status", ru: "Статус фонового демона и задач", en: "Background daemon & tasks status" },
        { cmd: "rish -c \"logcat -d -t 80 *:W\"", ru: "Последние предупреждения/ошибки Android (Shizuku)", en: "Recent Android warnings/errors (Shizuku)" }
      ]
    }
  ];

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement("style");
    s.id = STYLE_ID;
    s.textContent =
      "#" + BAR_ID + "{" +
        "position:fixed;left:0;right:0;bottom:0;z-index:2147483000;" +
        "display:none;align-items:center;gap:5px;" +
        "padding:6px 8px calc(6px + env(safe-area-inset-bottom, 0px));" +
        "overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;" +
        "scrollbar-width:none;box-sizing:border-box;width:100%;" +
        "background:var(--card, rgba(22,22,30,.97));" +
        "border-top:1px solid var(--border, rgba(160,160,190,.28));" +
        "backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);" +
        "box-shadow:0 -4px 16px rgba(0,0,0,.35);" +
        "user-select:none;-webkit-user-select:none;touch-action:pan-x;" +
      "}" +
      "#" + BAR_ID + ".is-visible{display:flex;}" +
      "#" + BAR_ID + "::-webkit-scrollbar{display:none;}" +
      "#" + BAR_ID + " .agy-tk-btn{" +
        "flex:0 0 auto;min-width:36px;height:32px;padding:0 9px;" +
        "border-radius:8px;border:1px solid var(--border, rgba(160,160,190,.32));" +
        "background:var(--muted, rgba(255,255,255,.08));" +
        "color:var(--foreground, #eef);" +
        "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;" +
        "font-size:12px;font-weight:600;line-height:30px;text-align:center;" +
        "cursor:pointer;box-sizing:border-box;" +
        "transition:background .1s,border-color .1s,color .1s;" +
      "}" +
      "#" + BAR_ID + " .agy-tk-btn.is-menu{" +
        "border-color:color-mix(in srgb, var(--primary, #7c6ef6) 55%, transparent);" +
        "color:var(--primary, #b8adff);" +
      "}" +
      "#" + BAR_ID + " .agy-tk-btn:active{opacity:.72;transform:scale(.96);}" +
      "#" + BAR_ID + " .agy-tk-btn.is-armed{" +
        "background:var(--primary, #7c6ef6);color:#fff;" +
        "border-color:var(--primary, #7c6ef6);" +
      "}" +
      "#" + BAR_ID + " .agy-tk-btn.is-locked{" +
        "background:var(--primary, #7c6ef6);color:#fff;" +
        "border-color:#fff;box-shadow:0 0 0 1px var(--primary, #7c6ef6);" +
      "}" +
      /* Submenu drawer */
      "#" + MENU_ID + "{" +
        "position:fixed;inset:0;z-index:2147483001;display:none;" +
        "background:rgba(0,0,0,.48);align-items:flex-end;justify-content:center;" +
      "}" +
      "#" + MENU_ID + ".is-open{display:flex;}" +
      ".agy-tk-sheet{" +
        "width:100%;max-width:640px;max-height:76vh;display:flex;flex-direction:column;" +
        "background:var(--card, #1c1d28);color:var(--foreground, #eef);" +
        "border:1px solid var(--border, rgba(160,160,190,.28));border-bottom:0;" +
        "border-radius:16px 16px 0 0;overflow:hidden;" +
        "box-shadow:0 -10px 32px rgba(0,0,0,.5);" +
        "padding-bottom:env(safe-area-inset-bottom, 0px);" +
      "}" +
      ".agy-tk-mhead{" +
        "display:flex;align-items:center;justify-content:space-between;gap:8px;" +
        "padding:10px 14px;border-bottom:1px solid var(--border, rgba(160,160,190,.18));" +
      "}" +
      ".agy-tk-tabs{display:flex;gap:6px;}" +
      ".agy-tk-tab{" +
        "padding:6px 12px;border-radius:9px;font-size:13px;font-weight:600;cursor:pointer;" +
        "border:1px solid var(--border, rgba(160,160,190,.25));" +
        "background:var(--muted, rgba(255,255,255,.05));color:var(--muted-foreground, #aab);" +
      "}" +
      ".agy-tk-tab.is-active{" +
        "background:var(--primary, #7c6ef6);color:#fff;border-color:var(--primary, #7c6ef6);" +
      "}" +
      ".agy-tk-mclose{" +
        "width:30px;height:30px;border-radius:8px;border:1px solid var(--border, rgba(160,160,190,.25));" +
        "background:var(--muted, rgba(255,255,255,.07));color:var(--foreground, #eef);" +
        "font-size:14px;cursor:pointer;" +
      "}" +
      ".agy-tk-msearch-wrap{padding:8px 14px;border-bottom:1px solid var(--border, rgba(160,160,190,.14));}" +
      ".agy-tk-msearch{" +
        "width:100%;box-sizing:border-box;padding:8px 11px;border-radius:9px;" +
        "border:1px solid var(--border, rgba(160,160,190,.28));" +
        "background:var(--muted, rgba(255,255,255,.06));color:var(--foreground, #eef);" +
        "font-size:13px;outline:none;" +
      "}" +
      ".agy-tk-mlist{" +
        "flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;" +
        "padding:8px 14px 18px;overscroll-behavior:contain;" +
      "}" +
      ".agy-tk-mgrp{" +
        "font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;" +
        "color:var(--muted-foreground, #9aa);margin:12px 0 6px;" +
      "}" +
      ".agy-tk-mitem{" +
        "display:flex;align-items:center;justify-content:space-between;gap:8px;" +
        "padding:8px 10px;margin-bottom:6px;border-radius:10px;" +
        "background:var(--muted, rgba(255,255,255,.05));" +
        "border:1px solid var(--border, rgba(160,160,190,.16));" +
      "}" +
      ".agy-tk-minfo{min-width:0;flex:1 1 auto;}" +
      ".agy-tk-mcmd{" +
        "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;" +
        "font-size:12px;font-weight:600;color:var(--foreground, #fff);" +
        "word-break:break-all;" +
      "}" +
      ".agy-tk-mdesc{font-size:11.5px;color:var(--muted-foreground, #aab);margin-top:2px;}" +
      ".agy-tk-macts{display:flex;align-items:center;gap:5px;flex:0 0 auto;}" +
      ".agy-tk-mact{" +
        "height:30px;padding:0 9px;border-radius:7px;font-size:12px;font-weight:600;cursor:pointer;" +
        "border:1px solid var(--border, rgba(160,160,190,.28));" +
        "background:var(--card, rgba(255,255,255,.08));color:var(--foreground, #eef);" +
      "}" +
      ".agy-tk-mact.is-ins{" +
        "background:var(--primary, #7c6ef6);color:#fff;border-color:var(--primary, #7c6ef6);" +
      "}" +
      ".agy-tk-mact.is-ok{background:#1f7a4c;color:#fff;border-color:#1f7a4c;}" +
      /* Themes tab */
      ".agy-tk-tgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:6px;}" +
      ".agy-tk-tcard{" +
        "display:flex;flex-direction:column;gap:6px;padding:9px 10px;border-radius:11px;cursor:pointer;" +
        "border:1.5px solid var(--border, rgba(160,160,190,.22));" +
        "background:var(--muted, rgba(255,255,255,.04));text-align:left;" +
      "}" +
      ".agy-tk-tcard.is-sel{border-color:var(--primary, #7c6ef6);box-shadow:0 0 0 1px var(--primary, #7c6ef6);}" +
      ".agy-tk-tprev{" +
        "height:30px;border-radius:7px;padding:5px 8px;box-sizing:border-box;" +
        "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;" +
        "display:flex;align-items:center;gap:4px;border:1px solid rgba(127,127,127,.22);" +
      "}" +
      ".agy-tk-tcur{display:inline-block;width:6px;height:12px;border-radius:1px;}" +
      ".agy-tk-tname{font-size:12px;font-weight:600;color:var(--foreground, #eef);}" +
      ".agy-tk-row{" +
        "display:flex;align-items:center;justify-content:space-between;gap:10px;" +
        "padding:9px 10px;margin-top:8px;border-radius:10px;" +
        "background:var(--muted, rgba(255,255,255,.05));border:1px solid var(--border, rgba(160,160,190,.16));" +
      "}" +
      ".agy-tk-rlbl{font-size:12.5px;font-weight:500;}" +
      ".agy-tk-chips{display:flex;gap:4px;flex-wrap:wrap;}" +
      ".agy-tk-chip{" +
        "padding:4px 8px;border-radius:7px;font-size:11.5px;font-weight:600;cursor:pointer;" +
        "border:1px solid var(--border, rgba(160,160,190,.28));" +
        "background:var(--card, rgba(255,255,255,.06));color:var(--foreground, #eef);" +
      "}" +
      ".agy-tk-chip.is-on{background:var(--primary, #7c6ef6);color:#fff;border-color:var(--primary, #7c6ef6);}" +
      ".agy-tk-color{width:34px;height:28px;border:0;border-radius:6px;background:transparent;cursor:pointer;padding:0;}";
    (document.head || document.documentElement).appendChild(s);
  }

  var SPECIAL_KEYS = {
    Escape:     { key: "Escape",     code: "Escape",     keyCode: 27 },
    Tab:        { key: "Tab",        code: "Tab",        keyCode: 9  },
    ArrowUp:    { key: "ArrowUp",    code: "ArrowUp",    keyCode: 38 },
    ArrowDown:  { key: "ArrowDown",  code: "ArrowDown",  keyCode: 40 },
    ArrowLeft:  { key: "ArrowLeft",  code: "ArrowLeft",  keyCode: 37 },
    ArrowRight: { key: "ArrowRight", code: "ArrowRight", keyCode: 39 },
    Home:       { key: "Home",       code: "Home",       keyCode: 36 },
    End:        { key: "End",        code: "End",        keyCode: 35 },
    PageUp:     { key: "PageUp",     code: "PageUp",     keyCode: 33 },
    PageDown:   { key: "PageDown",   code: "PageDown",   keyCode: 34 }
  };

  var state = { ctrl: 0, alt: 0, lastTap: { ctrl: 0, alt: 0 } };
  var modButtons = {};
  var barEl = null;
  var menuEl = null;
  var menuTab = "commands"; // "commands" | "themes"
  var activeXterm = null;

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return false;
    if (r.right <= 20 || r.left >= window.innerWidth - 20 || r.bottom <= 20 || r.top >= window.innerHeight - 20) return false;
    var cur = el;
    for (var d = 0; cur && d < 6; d++, cur = cur.parentElement) {
      var cs = window.getComputedStyle(cur);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      if (parseFloat(cs.opacity) < 0.7) return false;
    }
    return true;
  }

  function findActiveXterm() {
    var nodes = document.querySelectorAll(".xterm, [data-testid='terminal-surface'], [data-testid='terminal-tab-surface'], [data-testid^='terminal-pane-']");
    var best = null;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!isVisible(el)) continue;
      var ta = el.querySelector("textarea.xterm-helper-textarea");
      if (ta && document.activeElement === ta) return el;
      if (el.classList && el.classList.contains("xterm")) return el;
      if (!best) best = el;
    }
    return best;
  }

  function getTa() {
    if (!activeXterm || !isVisible(activeXterm)) activeXterm = findActiveXterm();
    if (!activeXterm) return null;
    return activeXterm.querySelector("textarea.xterm-helper-textarea") ||
      document.querySelector(".xterm textarea.xterm-helper-textarea");
  }

  function syncMods() {
    ["ctrl", "alt"].forEach(function (m) {
      var b = modButtons[m];
      if (!b) return;
      b.classList.toggle("is-armed", state[m] === 1);
      b.classList.toggle("is-locked", state[m] === 2);
    });
  }

  function consumeMods() {
    var c = state.ctrl > 0, a = state.alt > 0;
    if (state.ctrl === 1) state.ctrl = 0;
    if (state.alt === 1) state.alt = 0;
    syncMods();
    return { ctrl: c, alt: a };
  }

  function toggleMod(m) {
    var now = Date.now();
    if (state[m] === 0) state[m] = 1;
    else if (state[m] === 1 && now - state.lastTap[m] < 450) state[m] = 2;
    else state[m] = 0;
    state.lastTap[m] = now;
    syncMods();
    var ta = getTa();
    if (ta) { try { ta.focus({ preventScroll: true }); } catch (_) {} }
  }

  function dispatchKey(ta, opts) {
    if (!ta || !ta.isConnected) return;
    try { if (document.activeElement !== ta) ta.focus({ preventScroll: true }); } catch (_) {}
    var init = {
      key: opts.key,
      code: opts.code || "",
      keyCode: opts.keyCode || 0,
      which: opts.keyCode || 0,
      ctrlKey: !!opts.ctrlKey,
      altKey: !!opts.altKey,
      shiftKey: !!opts.shiftKey,
      bubbles: true,
      cancelable: true
    };
    var ev = new KeyboardEvent("keydown", init);
    try {
      Object.defineProperty(ev, "keyCode", { get: function () { return init.keyCode; } });
      Object.defineProperty(ev, "which", { get: function () { return init.which; } });
    } catch (_) {}
    ta.dispatchEvent(ev);
    ta.dispatchEvent(new KeyboardEvent("keyup", init));
  }

  function sendText(ta, text) {
    if (!ta || !ta.isConnected || !text) return;
    try { if (document.activeElement !== ta) ta.focus({ preventScroll: true }); } catch (_) {}
    ta.value = text;
    try {
      ta.dispatchEvent(new InputEvent("input", {
        data: text, inputType: "insertText", bubbles: true, cancelable: true
      }));
    } catch (_) {
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function sendChar(ta, ch, ctrl, alt) {
    if (!ta || !ta.isConnected || !ch) return;
    if (ctrl || alt) {
      var upper = ch.toUpperCase();
      var code = /^[A-Z]$/.test(upper) ? ("Key" + upper) : "";
      dispatchKey(ta, { key: ch, code: code, keyCode: upper.charCodeAt(0), ctrlKey: ctrl, altKey: alt });
      return;
    }
    sendText(ta, ch);
  }

  function copyText(text, done) {
    function fallback() {
      try {
        var el = document.createElement("textarea");
        el.value = text;
        el.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
        document.body.appendChild(el);
        el.focus(); el.select();
        var ok = document.execCommand("copy");
        el.remove();
        if (done) done(!!ok);
      } catch (_) { if (done) done(false); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { if (done) done(true); }, fallback);
    } else {
      fallback();
    }
  }

  function closeMenu() {
    if (!menuEl || !menuEl.classList.contains("is-open")) return;
    menuEl.classList.remove("is-open");
    try {
      if (document.activeElement && menuEl.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    } catch (_) {}
  }

  function renderCommands(listEl, query) {
    var q = String(query || "").trim().toLowerCase();
    var html = "";
    COMMAND_GROUPS.forEach(function (g, gi) {
      var matched = g.items.filter(function (it) {
        if (!q) return true;
        return it.cmd.toLowerCase().indexOf(q) >= 0 ||
          it.ru.toLowerCase().indexOf(q) >= 0 ||
          it.en.toLowerCase().indexOf(q) >= 0;
      });
      if (!matched.length) return;
      html += '<div class="agy-tk-mgrp">' + esc(T(g.ru, g.en)) + "</div>";
      matched.forEach(function (it) {
        var idx = g.items.indexOf(it);
        html +=
          '<div class="agy-tk-mitem">' +
            '<div class="agy-tk-minfo">' +
              '<div class="agy-tk-mcmd">' + esc(it.cmd.trim()) + "</div>" +
              '<div class="agy-tk-mdesc">' + esc(T(it.ru, it.en)) + "</div>" +
            "</div>" +
            '<div class="agy-tk-macts">' +
              '<button type="button" class="agy-tk-mact" data-act="copy" data-g="' + gi + '" data-i="' + idx + '">' + esc(T("Копировать", "Copy")) + "</button>" +
              '<button type="button" class="agy-tk-mact is-ins" data-act="ins" data-g="' + gi + '" data-i="' + idx + '" title="' + esc(T("Вставить в терминал", "Insert into terminal")) + '">↵</button>' +
            "</div>" +
          "</div>";
      });
    });
    if (!html) {
      html = '<div style="padding:20px;text-align:center;color:var(--muted-foreground,#9aa);font-size:13px">' +
        esc(T("Ничего не найдено", "Nothing found")) + "</div>";
    }
    listEl.innerHTML = html;
  }

  function renderThemes(listEl) {
    var appL = isAppLight();
    var activeId = getActivePalette().id;
    var html = '<div class="agy-tk-mgrp">' + esc(T("Цветовые схемы", "Color themes")) + '</div><div class="agy-tk-tgrid">';
    THEMES.forEach(function (th) {
      var locked = !!(th.adaptiveLight && !appL);
      var sel = !cfg.useCustom && !locked && activeId === th.id;
      var bg = th.adaptiveLight
        ? ("color-mix(in srgb, " + (appL ? "var(--background, #f6f5ef)" : "#f6f5ef") + " 90%, var(--primary, #0b63ce))")
        : (th.bg || "var(--card, #1d1e2a)");
      var fg = th.adaptiveLight
        ? (appL ? "var(--foreground, #1e2028)" : "#1e2028")
        : (th.fg || "var(--foreground, #eef)");
      var cur = th.adaptiveLight ? "var(--primary, #0b63ce)" : (th.cur || "var(--primary, #7c6ef6)");
      var glow = th.glow ? ("text-shadow:0 0 6px " + fg + ";") : "";
      var label = locked ? T("Светлая (для светлой темы)", "Light (light app theme)") : T(th.ru, th.en);
      html +=
        '<button type="button" class="agy-tk-tcard' + (sel ? " is-sel" : "") + '"' +
          (locked ? ' disabled style="opacity:.42;cursor:not-allowed"' : '') +
          ' data-theme="' + th.id + '">' +
          '<div class="agy-tk-tprev" style="background:' + bg + ';color:' + fg + ';' + glow + '">' +
            '<span>$ ls</span><span class="agy-tk-tcur" style="background:' + cur + '"></span>' +
          "</div>" +
          '<div class="agy-tk-tname">' + esc(label) + "</div>" +
        "</button>";
    });
    html += "</div>";

    html += '<div class="agy-tk-mgrp">' + esc(T("Тонкая настройка", "Customization")) + "</div>";

    // Font size
    html += '<div class="agy-tk-row"><span class="agy-tk-rlbl">' + esc(T("Размер шрифта", "Font size")) + '</span><div class="agy-tk-chips">';
    [11, 12, 13, 14, 16, 18].forEach(function (sz) {
      html += '<button type="button" class="agy-tk-chip' + (cfg.fontSize === sz ? " is-on" : "") + '" data-fs="' + sz + '">' + sz + "</button>";
    });
    html += "</div></div>";

    // Opacity
    html += '<div class="agy-tk-row"><span class="agy-tk-rlbl">' + esc(T("Плотность фона", "Background opacity")) + '</span><div class="agy-tk-chips">';
    [50, 65, 75, 85, 100].forEach(function (op) {
      html += '<button type="button" class="agy-tk-chip' + (cfg.opacity === op ? " is-on" : "") + '" data-op="' + op + '">' + op + "%</button>";
    });
    html += "</div></div>";

    // Effects toggles
    html += '<div class="agy-tk-row"><span class="agy-tk-rlbl">' + esc(T("Эффекты", "Effects")) + '</span><div class="agy-tk-chips">' +
      '<button type="button" class="agy-tk-chip' + (cfg.glow ? " is-on" : "") + '" data-toggle="glow">' + esc(T("Свечение", "Glow")) + "</button>" +
      '<button type="button" class="agy-tk-chip' + (cfg.scanlines ? " is-on" : "") + '" data-toggle="scanlines">' + esc(T("CRT-линии", "Scanlines")) + "</button>" +
      '<button type="button" class="agy-tk-chip' + (cfg.mono ? " is-on" : "") + '" data-toggle="mono">' + esc(T("Монохром (без ANSI)", "Monochrome (no ANSI)")) + "</button>" +
    "</div></div>";

    // Custom colors
    html += '<div class="agy-tk-row"><span class="agy-tk-rlbl">' + esc(T("Свои цвета (фон / текст)", "Custom colors (bg / fg)")) + '</span>' +
      '<div class="agy-tk-chips" style="align-items:center">' +
        '<input type="color" class="agy-tk-color" data-cbg value="' + esc(cfg.customBg) + '" title="' + esc(T("Фон", "Background")) + '">' +
        '<input type="color" class="agy-tk-color" data-cfg value="' + esc(cfg.customFg) + '" title="' + esc(T("Текст", "Text")) + '">' +
        '<button type="button" class="agy-tk-chip' + (cfg.useCustom ? " is-on" : "") + '" data-toggle="useCustom">' + esc(T("Свой", "Custom")) + "</button>" +
      "</div></div>";

    listEl.innerHTML = html;
  }

  function renderMenuContent() {
    if (!menuEl) return;
    var tabs = menuEl.querySelectorAll(".agy-tk-tab");
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle("is-active", tabs[i].getAttribute("data-tab") === menuTab);
    }
    var sw = menuEl.querySelector(".agy-tk-msearch-wrap");
    var inp = menuEl.querySelector(".agy-tk-msearch");
    var lst = menuEl.querySelector(".agy-tk-mlist");
    if (menuTab === "commands") {
      if (sw) sw.style.display = "";
      renderCommands(lst, inp ? inp.value : "");
    } else {
      if (sw) sw.style.display = "none";
      renderThemes(lst);
    }
  }

  function openMenu(tab) {
    injectStyle();
    var ta0 = getTa();
    if (ta0 && document.activeElement === ta0) { try { ta0.blur(); } catch (_) {} }
    if (tab) menuTab = tab;
    if (!menuEl || !menuEl.isConnected) {
      menuEl = document.createElement("div");
      menuEl.id = MENU_ID;
      menuEl.setAttribute("data-agy-no-translate", "");
      menuEl.innerHTML =
        '<div class="agy-tk-sheet">' +
          '<div class="agy-tk-mhead">' +
            '<div class="agy-tk-tabs">' +
              '<button type="button" class="agy-tk-tab" data-tab="commands">⌘ ' + esc(T("Команды", "Commands")) + "</button>" +
              '<button type="button" class="agy-tk-tab" data-tab="themes">🎨 ' + esc(T("Темы", "Themes")) + "</button>" +
            "</div>" +
            '<button type="button" class="agy-tk-mclose" data-close>✕</button>' +
          "</div>" +
          '<div class="agy-tk-msearch-wrap">' +
            '<input type="search" class="agy-tk-msearch" placeholder="' + esc(T("Поиск команды или инструмента…", "Search command or tool…")) + '">' +
          "</div>" +
          '<div class="agy-tk-mlist"></div>' +
        "</div>";

      menuEl.addEventListener("click", function (e) {
        if (e.target === menuEl || e.target.closest("[data-close]")) { closeMenu(); return; }
        var tabBtn = e.target.closest(".agy-tk-tab");
        if (tabBtn) { menuTab = tabBtn.getAttribute("data-tab"); renderMenuContent(); return; }

        // Theme card click
        var tcard = e.target.closest("[data-theme]");
        if (tcard) {
          var tid = tcard.getAttribute("data-theme");
          var found = null;
          for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === tid) { found = THEMES[i]; break; }
          if (found && !(found.adaptiveLight && !isAppLight())) {
            cfg.theme = found.id;
            cfg.useCustom = false;
            saveCfg();
            applyThemeCSS();
            renderMenuContent();
          }
          return;
        }
        // Font size
        var fsBtn = e.target.closest("[data-fs]");
        if (fsBtn) {
          cfg.fontSize = Number(fsBtn.getAttribute("data-fs")) || 13;
          saveCfg(); applyThemeCSS(); renderMenuContent(); return;
        }
        // Opacity
        var opBtn = e.target.closest("[data-op]");
        if (opBtn) {
          cfg.opacity = Number(opBtn.getAttribute("data-op")) || 75;
          cfg.opTouched = true;
          saveCfg(); applyThemeCSS(); renderMenuContent(); return;
        }
        // Toggles
        var tgBtn = e.target.closest("[data-toggle]");
        if (tgBtn) {
          var k = tgBtn.getAttribute("data-toggle");
          cfg[k] = !cfg[k];
          saveCfg(); applyThemeCSS(); renderMenuContent(); return;
        }
        // Command actions
        var btn = e.target.closest(".agy-tk-mact");
        if (!btn) return;
        var g = COMMAND_GROUPS[Number(btn.getAttribute("data-g"))];
        var it = g && g.items[Number(btn.getAttribute("data-i"))];
        if (!it) return;
        var act = btn.getAttribute("data-act");
        if (act === "copy") {
          copyText(it.cmd.trim(), function (ok) {
            if (!ok) return;
            var prev = btn.textContent;
            btn.textContent = "✓";
            btn.classList.add("is-ok");
            setTimeout(function () { btn.textContent = prev; btn.classList.remove("is-ok"); }, 1100);
          });
        } else if (act === "ins") {
          closeMenu();
          setTimeout(function () {
            var ta = getTa();
            if (ta) sendText(ta, it.cmd);
          }, 40);
        }
      });

      menuEl.addEventListener("input", function (e) {
        if (e.target.classList.contains("agy-tk-msearch")) {
          renderCommands(menuEl.querySelector(".agy-tk-mlist"), e.target.value);
        } else if (e.target.hasAttribute("data-cbg")) {
          cfg.customBg = e.target.value;
          cfg.useCustom = true;
          saveCfg(); applyThemeCSS();
        } else if (e.target.hasAttribute("data-cfg")) {
          cfg.customFg = e.target.value;
          cfg.useCustom = true;
          saveCfg(); applyThemeCSS();
        }
      });

      (document.body || document.documentElement).appendChild(menuEl);
    }
    var inp = menuEl.querySelector(".agy-tk-msearch");
    if (inp && menuTab === "commands") inp.value = "";
    renderMenuContent();
    menuEl.classList.add("is-open");
  }

  function bindTextarea(ta) {
    if (!ta || ta.__agyTermKeysBound) return;
    ta.__agyTermKeysBound = true;
    var synthetic = false;
    ta.addEventListener("beforeinput", function (e) {
      if (synthetic || (state.ctrl === 0 && state.alt === 0)) return;
      var data = e.data;
      if (!data || data.length !== 1) return;
      e.preventDefault();
      var mods = consumeMods();
      synthetic = true;
      try { sendChar(ta, data, mods.ctrl, mods.alt); } finally { synthetic = false; }
    }, true);
    ta.addEventListener("input", function (e) {
      if (synthetic || (state.ctrl === 0 && state.alt === 0)) return;
      var val = ta.value;
      if (!val) return;
      var ch = val.slice(-1);
      ta.value = "";
      e.stopImmediatePropagation();
      var mods = consumeMods();
      synthetic = true;
      try { sendChar(ta, ch, mods.ctrl, mods.alt); } finally { synthetic = false; }
    }, true);
  }

  function ensureBar() {
    if (barEl && barEl.isConnected) return barEl;
    injectStyle();
    applyThemeCSS();
    barEl = document.createElement("div");
    barEl.id = BAR_ID;
    barEl.setAttribute("data-agy-no-translate", "");

    var KEYS = [
      { label: "⌘",    menu: "commands" },
      { label: "🎨",   menu: "themes" },
      { label: "⌨",    kbd: true },
      { label: "ESC",  special: "Escape" },
      { label: "TAB",  special: "Tab" },
      { label: "CTRL", mod: "ctrl" },
      { label: "ALT",  mod: "alt" },
      { label: "↑",    special: "ArrowUp",    repeat: true },
      { label: "↓",    special: "ArrowDown",  repeat: true },
      { label: "←",    special: "ArrowLeft",  repeat: true },
      { label: "→",    special: "ArrowRight", repeat: true },
      { label: "^C",   combo: { ch: "c", ctrl: true } },
      { label: "^D",   combo: { ch: "d", ctrl: true } },
      { label: "^Z",   combo: { ch: "z", ctrl: true } },
      { label: "-",    ch: "-" },
      { label: "/",    ch: "/" },
      { label: "~",    ch: "~" },
      { label: "|",    ch: "|" },
      { label: ":",    ch: ":" },
      { label: "HOME", special: "Home" },
      { label: "END",  special: "End" },
      { label: "PGUP", special: "PageUp" },
      { label: "PGDN", special: "PageDown" }
    ];

    function wakeKeyboard(toggle) {
      var ta = getTa();
      if (!ta) return;
      bindTextarea(ta);
      var vv = window.visualViewport;
      var kbdOpen = vv ? (window.innerHeight - vv.height > 100) : false;
      if (toggle && kbdOpen) {
        try { ta.blur(); } catch (_) {}
        return;
      }
      // On Android WebView, calling focus() on an already-focused offscreen
      // textarea is a no-op and won't raise the IME; blur+focus wakes it.
      try {
        if (document.activeElement === ta) ta.blur();
        ta.focus({ preventScroll: true });
      } catch (_) {}
    }

    KEYS.forEach(function (def) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "agy-tk-btn" + (def.menu || def.kbd ? " is-menu" : "");
      btn.textContent = def.label;
      btn.setAttribute("tabindex", "-1");
      if (def.menu === "commands") btn.title = T("Список команд", "Command list");
      if (def.menu === "themes") btn.title = T("Темы терминала", "Terminal themes");
      if (def.kbd) btn.title = T("Клавиатура", "Keyboard");
      if (def.mod) modButtons[def.mod] = btn;

      if (def.menu) {
        btn.addEventListener("click", function () { openMenu(def.menu); });
        barEl.appendChild(btn);
        return;
      }
      if (def.kbd) {
        btn.addEventListener("click", function () { wakeKeyboard(true); });
        barEl.appendChild(btn);
        return;
      }

      function fire() {
        var ta = getTa();
        bindTextarea(ta);
        if (def.mod) { toggleMod(def.mod); return; }
        if (!ta) return;
        if (def.combo) {
          sendChar(ta, def.combo.ch, !!def.combo.ctrl, !!def.combo.alt);
          return;
        }
        var mods = consumeMods();
        if (def.special) {
          var sp = SPECIAL_KEYS[def.special];
          dispatchKey(ta, {
            key: sp.key, code: sp.code, keyCode: sp.keyCode,
            ctrlKey: mods.ctrl, altKey: mods.alt
          });
        } else if (def.ch) {
          sendChar(ta, def.ch, mods.ctrl, mods.alt);
        }
      }

      var repTimer = 0, repInt = 0;
      function stopRep() {
        if (repTimer) { clearTimeout(repTimer); repTimer = 0; }
        if (repInt) { clearInterval(repInt); repInt = 0; }
      }
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        fire();
        if (def.repeat) {
          stopRep();
          repTimer = setTimeout(function () { repInt = setInterval(fire, 65); }, 320);
        }
      });
      btn.addEventListener("pointerup", stopRep);
      btn.addEventListener("pointercancel", stopRep);
      btn.addEventListener("pointerleave", stopRep);
      btn.addEventListener("mousedown", function (e) { e.preventDefault(); });
      barEl.appendChild(btn);
    });

    (document.body || document.documentElement).appendChild(barEl);
    return barEl;
  }

  // Record whether xterm's textarea was ALREADY focused BEFORE the tap began
  // (e.g. user hid Android keyboard via Back button). Never blur() a textarea
  // that xterm just focused during the current tap, or Android IME gets cancelled.
  var wasFocusedBeforeTap = false;
  document.addEventListener("pointerdown", function (e) {
    if (menuEl && menuEl.classList.contains("is-open")) return;
    var term = e.target && e.target.closest ? e.target.closest(".xterm") : null;
    if (term) {
      var ta = term.querySelector("textarea.xterm-helper-textarea");
      wasFocusedBeforeTap = !!(ta && document.activeElement === ta);
    } else {
      wasFocusedBeforeTap = false;
    }
  }, true);

  document.addEventListener("click", function (e) {
    if (menuEl && menuEl.classList.contains("is-open")) return;
    var term = e.target && e.target.closest ? e.target.closest(".xterm") : null;
    if (term) {
      var sel = window.getSelection ? String(window.getSelection()) : "";
      if (!sel) {
        var ta = term.querySelector("textarea.xterm-helper-textarea");
        var vv = window.visualViewport;
        var kbdOpen = vv ? (window.innerHeight - vv.height > 100) : false;
        if (ta && !kbdOpen) {
          try {
            if (wasFocusedBeforeTap) {
              ta.blur();
              ta.focus({ preventScroll: true });
            } else if (document.activeElement !== ta) {
              ta.focus({ preventScroll: true });
            }
          } catch (_) {}
        }
      }
      wasFocusedBeforeTap = false;
    } else if (lastVisible) {
      // User tapped outside the terminal (e.g. close panel / switch tab): re-check immediately.
      schedule();
    }
  }, false);

  var lastBottom = "";
  function updatePosition() {
    if (!barEl) return;
    // With viewport meta interactive-widget=resizes-content, layout viewport
    // already shrinks with the Android IME; pinning to 0px avoids visual lag
    // between window.innerHeight and visualViewport.height when IME closes.
    var next = "0px";
    if (next !== lastBottom) {
      lastBottom = next;
      barEl.style.bottom = next;
    }
  }

  var lastVisible = false;
  var lastAppLight = null;
  function sync() {
    var x = findActiveXterm();
    activeXterm = x;
    var bar = ensureBar();
    var vis = !!x;
    if (vis) {
      bindTextarea(x.querySelector("textarea.xterm-helper-textarea"));
      var curLight = isAppLight();
      if (curLight !== lastAppLight) {
        lastAppLight = curLight;
        applyThemeCSS();
      } else {
        applySurfaceBg();
      }
      if (!lastVisible) {
        lastVisible = true;
        bar.classList.add("is-visible");
        updatePosition();
      }
    } else if (lastVisible) {
      lastVisible = false;
      bar.classList.remove("is-visible");
      closeMenu();
      clearGlassOverrides();
    }
  }

  var rafId = 0;
  function schedule() {
    if (rafId) return;
    rafId = requestAnimationFrame(function () { rafId = 0; sync(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", schedule, { once: true });
  } else {
    schedule();
  }
  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden"]
  });
  window.addEventListener("resize", updatePosition);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", updatePosition);
    window.visualViewport.addEventListener("scroll", updatePosition);
  }
  document.addEventListener("focusin", schedule, true);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) schedule(); });
})();
