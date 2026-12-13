/* Leostryx — экран перезапуска ядра (вместо тостов).
 *
 * Показывается на время переключения провайдеров: тап → экран → остановка и
 * запуск ядра → (WebView перезагружается) → экран возвращается на новой
 * странице, пока не отрисуется чат.
 *
 * Стилистика берётся из темы приложения, а не из фиксированной палитры:
 * приложение держит токены на documentElement (--background, --foreground,
 * --primary, --card, --border, --muted-foreground, --font-family) и меняет их
 * при смене светлой/тёмной/кастомной темы. Поэтому фон экрана равен
 * var(--background) — ровно как у нативного сплэша (SplashLoadingHtml тоже
 * рисуется цветами темы), из-за чего переход между ним и экраном не даёт
 * «чёрной вспышки».
 *
 * API:
 *   window.__agyLoading.show({ target: "Google Gemini", mode: "switch" })
 *   window.__agyLoading.hide()
 *   window.__agyLoading.isActive()
 */
(function () {
  "use strict";
  if (window.__agyLoading && window.__agyLoading.__installed) return;

  var T = function (ru, en) {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru" ? ru : en;
      }
    } catch (e) {}
    return ru;
  };

  var CSS = [
    ":is(html[style*='color-scheme: light'], html.theme-light, body.theme-light) .agy-load__sweep,html[style*='color-scheme: light'] .agy-load__fill:after,html.theme-light .agy-load__fill:after,body.theme-light .agy-load__fill:after{display:none!important;animation:none!important}",
    ".agy-load{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;",
    "--agy-bg:var(--bg-main,var(--background,#0b0e17));",
    "--agy-fg:var(--text-primary,var(--foreground,#f1f5f9));",
    "--agy-card:var(--bg-card,var(--card,#121726));",
    "--agy-border:var(--card-border,var(--border,#1e2640));",
    "--agy-accent:var(--primary,#007acc);",
    "--agy-accent-fg:var(--primary-foreground,#ffffff);",
    "--agy-muted:var(--muted,#151b2d);",
    "--agy-muted-fg:var(--text-secondary,var(--muted-foreground,#94a3b8));",
    /* Фон обязан быть непрозрачным: тема может отдавать --background/--card
     * с альфой (стеклянные темы), и тогда сквозь экран загрузки просвечивал
     * уже отрисованный чат — обрезанным прямоугольным тайлом в районе
     * логотипа («артефакт части чата вместо логотипа»). Альфу срезает
     * opaqueColor() в applyTheme(), здесь — страховка на случай, если
     * токены подъехали позже показа. */
    "background-color:#0b0e17;background-color:var(--agy-bg);",
    "font-family:var(--font-family,'JetBrains Mono','SFMono-Regular',ui-monospace,Menlo,Consolas,monospace);",
    "color:var(--agy-fg);opacity:0;transition:opacity .2s ease;overflow:hidden;isolation:isolate;contain:paint}",
    ".agy-load.in{opacity:1}.agy-load.out{opacity:0}",
    /* сканлайны: тот же оттенок, что и акцент темы, но почти прозрачный */
    ".agy-load__scan{position:absolute;inset:-10% 0;pointer-events:none;opacity:.1;",
    "background:repeating-linear-gradient(180deg,color-mix(in srgb,var(--agy-accent) 45%,transparent) 0 1px,transparent 1px 4px);",
    "animation:agyScan 6s linear infinite}",
    "@keyframes agyScan{from{transform:translateY(0)}to{transform:translateY(4px)}}",
    ".agy-load__glow{position:absolute;width:52vmax;height:52vmax;border-radius:50%;pointer-events:none;",
    "background:radial-gradient(circle,color-mix(in srgb,var(--agy-accent) 16%,transparent),transparent 64%);filter:blur(8px)}",
    ".agy-load__frame{position:relative;width:min(680px,calc(100vw - 12px));height:min(840px,calc(100vh - 16px));height:min(840px,calc(100dvh - 16px));min-height:480px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;padding:22px 18px 18px;",
    "border:1px solid color-mix(in srgb,var(--agy-border) 82%,transparent);background-color:#121726;background-color:var(--agy-card);",
    "border-radius:18px;box-shadow:0 24px 80px rgba(0,0,0,.45),inset 0 0 60px color-mix(in srgb,var(--agy-accent) 7%,transparent);overflow:hidden}",
    ".agy-load__frame:before,.agy-load__frame:after{content:'';position:absolute;width:14px;height:14px;",
    "border:1px solid color-mix(in srgb,var(--agy-accent) 70%,transparent)}",
    ".agy-load__frame:before{top:-1px;left:-1px;border-right:0;border-bottom:0;border-top-left-radius:16px}",
    ".agy-load__frame:after{bottom:-1px;right:-1px;border-left:0;border-top:0;border-bottom-right-radius:16px}",
    ".agy-load__top{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;",
    "letter-spacing:.16em;text-transform:uppercase;color:var(--agy-muted-fg)}",
    ".agy-load__brand{color:var(--agy-fg);font-weight:600}",
    ".agy-load__meta{color:var(--agy-muted-fg)}",
    ".agy-load__stage{position:relative;display:flex;align-items:center;justify-content:center;height:156px;margin:4px 0 2px;overflow:hidden;contain:paint}",
    ".agy-load__logo-wrap{position:relative;width:120px;height:120px;z-index:2;display:flex;align-items:center;justify-content:center;overflow:hidden;contain:paint}",
    ".agy-load__logo-wrap > svg{display:block;width:100%;height:100%;overflow:hidden}",
    ".agy-load__logo{fill:currentColor;color:var(--agy-accent, var(--agy-fg));",
    "filter:drop-shadow(0 0 14px color-mix(in srgb,var(--agy-accent) 26%,transparent))}",
    "[data-no-brand-accent] .agy-load__halo{display:none !important}",
    "[data-no-brand-accent] .agy-load__logo{filter:none !important;color:inherit !important}",
    "[data-no-brand-accent][data-variant='glow'] .agy-load__logo{filter:drop-shadow(0 0 10px color-mix(in srgb,var(--agy-fg) 18%,transparent)) !important}",
    ".agy-load__halo{position:absolute;width:190px;height:190px;border-radius:50%;pointer-events:none;",
    "background:radial-gradient(circle,color-mix(in srgb,var(--agy-accent) 20%,transparent),transparent 68%);",
    "filter:blur(7px);opacity:.7}",
    ".agy-load__ring-o{position:absolute;width:152px;height:152px;border-radius:50%;pointer-events:none;",
    "border:1px dashed color-mix(in srgb,var(--agy-accent) 45%,transparent);opacity:0}",
    ".agy-load__ring-o--2{width:182px;height:182px}",
    ".agy-load__sweep{position:absolute;inset:-24% -30%;pointer-events:none;opacity:0;",
    "background:linear-gradient(100deg,transparent 42%,color-mix(in srgb,var(--agy-accent) 28%,transparent) 50%,transparent 58%)}",
    /* hexagon fallback, пока логотип не загрузился */
    ".agy-load__hex{fill:none;stroke:color-mix(in srgb,var(--agy-accent) 78%,transparent);stroke-width:12;",
    "transform-origin:60px 60px;animation:agyPulse 2.4s ease-in-out infinite}",
    ".agy-load__hex2{fill:none;stroke:color-mix(in srgb,var(--agy-accent) 45%,transparent);stroke-width:8}",
    "@keyframes agyPulse{0%,100%{opacity:.5;transform:scale(.97)}50%{opacity:1;transform:scale(1.03)}}",
    /* ---- варианты анимации логотипа ---- */
    "[data-variant='pulse'] .agy-load__logo{animation:agyLogoPulse 2.4s ease-in-out infinite}",
    "@keyframes agyLogoPulse{0%,100%{transform:scale(.97);opacity:.9}50%{transform:scale(1.03);opacity:1}}",
    "[data-variant='pulse'] .agy-load__halo{animation:agyHalo 2.4s ease-in-out infinite}",
    "@keyframes agyHalo{0%,100%{opacity:.4;transform:scale(.94)}50%{opacity:.9;transform:scale(1.06)}}",
    "[data-variant='orbit'] .agy-load__logo{animation:agyLogoBreathe 3.2s ease-in-out infinite}",
    "[data-variant='orbit'] .agy-load__ring-o{opacity:.55;animation:agySpin 7s linear infinite}",
    "[data-variant='orbit'] .agy-load__ring-o--2{opacity:.5;border-style:solid;",
    "border-color:color-mix(in srgb,var(--agy-accent) 40%,transparent);border-left-color:transparent;",
    "border-right-color:transparent;animation:agySpinR 4.5s linear infinite}",
    "@keyframes agyLogoBreathe{0%,100%{opacity:.82}50%{opacity:1}}",
    "@keyframes agySpin{to{transform:rotate(360deg)}}@keyframes agySpinR{to{transform:rotate(-360deg)}}",
    "[data-variant='rise'] .agy-load__logo{animation:agyLogoRise .95s cubic-bezier(.16,1,.3,1) both}",
    "@keyframes agyLogoRise{from{opacity:0;transform:translateY(16px) scale(.9)}to{opacity:1;transform:none}}",
    "[data-variant='scan'] .agy-load__sweep{opacity:1;animation:agySweep 2.8s cubic-bezier(.4,0,.2,1) infinite}",
    "@keyframes agySweep{0%{transform:translateX(-70%)}65%,100%{transform:translateX(70%)}}",
    "[data-variant='scan'] .agy-load__logo{animation:agyFlicker 4s steps(1) infinite}",
    "@keyframes agyFlicker{0%,97%,100%{opacity:1}98%{opacity:.7}99%{opacity:.92}}",
    "[data-variant='rings'] .agy-load__halo{animation:agyHalo 2.8s ease-in-out infinite}",
    "[data-variant='rings'] .agy-load__ring-o{opacity:0;animation:agyRingOut 2.8s ease-out infinite}",
    "[data-variant='rings'] .agy-load__ring-o--2{animation-delay:1.4s}",
    "@keyframes agyRingOut{0%{opacity:.65;transform:scale(.55)}70%,100%{opacity:0;transform:scale(1.18)}}",
    "[data-variant='glow'] .agy-load__logo{animation:agyLogoGlow 2.2s ease-in-out infinite}",
    "@keyframes agyLogoGlow{0%,100%{opacity:.9;filter:drop-shadow(0 0 6px color-mix(in srgb,var(--agy-accent) 32%,transparent))}",
    "50%{opacity:1;filter:drop-shadow(0 0 24px color-mix(in srgb,var(--agy-accent) 72%,transparent))}}",
    ".agy-load__status{height:24px;line-height:24px;font-size:12px;font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,sans-serif;font-weight:600;letter-spacing:.06em;text-transform:uppercase;",
    "color:var(--agy-fg);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".agy-load__cursor{display:inline-block;width:8px;margin-left:2px;color:var(--agy-accent);",
    "animation:agyBlink 1s steps(1) infinite}",
    "@keyframes agyBlink{50%{opacity:0}}",
    ".agy-load__bar{position:relative;height:10px;margin:12px 0 8px;border-radius:6px;overflow:hidden;",
    "border:1px solid color-mix(in srgb,var(--agy-border) 90%,transparent);background:var(--agy-muted)}",
    ".agy-load__fill{position:absolute;inset:0 auto 0 0;width:0%;border-radius:6px;",
    "background:var(--agy-accent);transition:width .25s ease}",
    ".agy-load__fill:after{content:'';position:absolute;inset:0;opacity:.28;",
    "background:repeating-linear-gradient(45deg,var(--agy-accent-fg) 0 6px,transparent 6px 12px);",
    "animation:agyStripes 1.1s linear infinite}",
    "@keyframes agyStripes{to{background-position:24px 0}}",
    ".agy-load__row{display:flex;justify-content:flex-start;align-items:baseline;min-height:26px;gap:10px;font-size:11px;letter-spacing:.12em;",
    "color:var(--agy-muted-fg);text-transform:uppercase}",
    ".agy-load__pct{color:var(--agy-accent);font-weight:600;flex:0 0 auto}",
    ".agy-load__target{text-align:left;text-transform:none;letter-spacing:0;font-size:12px;color:var(--agy-fg);opacity:.85;flex:1 1 auto;min-width:0;word-break:break-word;line-height:1.35}",
    ".agy-load__tip{margin-top:10px;padding:10px 14px;border-radius:10px;box-sizing:border-box;",
    "border-left:2px solid var(--agy-accent);background:color-mix(in srgb,var(--agy-accent) 7%,transparent);",
    "font-size:12px;line-height:1.45;color:var(--agy-muted-fg);min-height:68px;height:auto;max-height:130px;overflow-y:auto;display:flex;",
    "flex-direction:column;justify-content:center}",
    ".agy-load__tip b{display:block;margin-bottom:3px;font-size:10px;letter-spacing:.18em;color:var(--agy-accent);font-weight:600}",
    ".agy-load__tip span{display:block;opacity:.6;transition:opacity .2s ease;word-break:break-word;line-height:1.4}.agy-load__tip.show span{opacity:1}",
    ".agy-load__foot{display:flex;justify-content:space-between;margin-top:12px;font-size:10px;letter-spacing:.18em;",
    "text-transform:uppercase;color:var(--agy-muted-fg);opacity:.75}",
    "@media (max-width:480px){",
    ".agy-load__frame{width:calc(100vw - 8px);height:calc(100vh - 12px);height:calc(100dvh - 12px);min-height:0;max-height:none;padding:18px 14px 14px;border-radius:16px}",
    ".agy-load__stage{flex:1 1 auto;min-height:150px;max-height:280px;height:auto;margin:6px 0}",
    ".agy-load__logo-wrap{width:130px;height:130px}",
    ".agy-load__tip{min-height:86px;max-height:180px;padding:12px 14px;font-size:12.5px;line-height:1.5}",
    "}",
    "@media (prefers-reduced-motion:reduce){.agy-load__scan,.agy-load__ring,.agy-load__ring--rev,",
    ".agy-load__pulse,.agy-load__fill:after,.agy-load__cursor{animation:none}}"
  ].join("");

  var TIPS = [
    T("Свои провайдеры: любые модели через OpenAI-, Claude- или Gemini-совместимые API — в «Настройки › Провайдеры».",
      "Custom providers: any model via OpenAI-, Claude- or Gemini-compatible APIs — in Settings › Providers."),
    T("Уровень рассуждений (Reasoning) для кастомных моделей настраивается прямо в селекторе моделей.",
      "The reasoning level for custom models is set right in the model selector."),
    T("Смена ядра не теряет черновик и вложения — они возвращаются в поле ввода.",
      "Switching the core keeps your draft and attachments — they come back in the composer."),
    T("Модели с окном 1M+ токенов могут разобрать всю кодовую базу проекта за один запрос.",
      "Models with a 1M+ token window can read your whole project codebase in one request."),
    T("Команда «/plan» переводит агента в режим планирования: сначала план, потом правки.",
      "The “/plan” command switches the agent to planning mode: a plan first, then edits."),
    T("«@» в поле ввода прикрепляет конкретный файл, папку или конфиг к запросу.",
      "“@” in the composer attaches a specific file, folder or config to the request."),
    T("«/» вызывает слэш-команды: терминал, поиск, браузер или режим планирования.",
      "“/” opens slash commands: terminal, search, browser or planning mode."),
    T("Пути к файлам в ответах кликабельны — тап открывает папку или запускает установку APK.",
      "File paths in answers are clickable — a tap opens the folder or starts an APK install."),
    T("Голосовой ввод понимает названия языков программирования и технические термины.",
      "Voice input understands programming language names and technical terms."),
    T("Экспорт диалога: в меню трёх точек сессия сохраняется вместе с кодом в Markdown.",
      "Export: from the three-dot menu the whole session is saved with code as Markdown."),
    T("Кнопка робота вызывает субагентов — тестировщика, ревьюера, документатора и отладчика.",
      "The robot button invokes subagents — tester, reviewer, docs writer and debugger."),
    T("Субагенты работают в изолированных фоновых потоках и не засоряют основной чат.",
      "Subagents work in isolated background streams and keep the main chat clean."),
    T("Щит в поле ввода настраивает доступ к сети, песочницу и ограничения опасных команд.",
      "The shield in the composer configures network access, sandbox and dangerous-command limits."),
    T("Генерация и фоновые скрипты продолжают работать, даже если заблокировать экран.",
      "Generation and background scripts keep running even when the screen is locked."),
    T("Демон agy-daemon следит за длительными задачами и экономит заряд в простое.",
      "The agy-daemon watches long-running tasks and saves battery while idle."),
    T("С Shizuku агент сам собирает logcat, ставит APK и проверяет разрешения — без ПК.",
      "With Shizuku the agent collects logcat, installs APKs and checks permissions — no PC needed."),
    T("В терминале доступен pkg: ставьте python, git, nodejs прямо в песочнице Android.",
      "The terminal has pkg: install python, git, nodejs right inside the Android sandbox."),
    T("Логотип (Рысь, Сова, Волк, Медведь) и акцентный цвет выбираются в «Настройки › Внешний вид».",
      "Logo (Lynx, Owl, Wolf, Bear) and accent colour are chosen in Settings › Appearance."),
    T("Самовосстановление вернёт вас в последний проект, если сессия упадёт.",
      "Self-recovery brings you back to the last project if a session crashes."),
    T("Долгий тап по кодовому блоку копирует его целиком или отправляет в буфер.",
      "Long-press a code block to copy it whole or send it to the clipboard.")
  ];

  /* ---- Логотип из пакета брендинга -------------------------------------
   * В assets/web/brand лежат четыре набора (01_owl, 02_lynx, 03_lsx,
   * 04_angular_x), у каждого есть mono-версия — один цвет, поэтому лого
   * красится токенами темы (currentColor / --primary) и подхватывает любой
   * выбранный акцент. Активный набор берём из brand/config.json.
   * Пока лого не загрузился, показываем глиф-заглушку, чтобы экран не мигал
   * пустотой. */
  /* Контуры паков вынесены в ./brand/loading_<pack>.json (чтобы не парсить
   * 308 КБ SVG синхронно в <head>). Активный пак кэшируется в localStorage
   * ("agyBrandSvgCache"), поэтому со второго запуска логотип рисуется в первом
   * кадре синхронно, без сети и без мигания. */
  /* v2: кэш v1 мог хранить битые контуры (вложенный <ns0:svg> у совы/рыси,
   * а при перезагрузке на глубоком маршруте — вообще HTML SPA вместо SVG,
   * см. loadBrand), и логотип на экране загрузки не рисовался. Старый ключ
   * просто перестаём читать. */
  var BRAND_SVG_CACHE_KEY = "agyBrandSvgCacheV2";
  function validLogoInner(v) {
    return typeof v === "string" && v.indexOf("<path") !== -1 &&
      v.indexOf("<svg") === -1 && v.indexOf("ns0:") === -1 &&
      v.indexOf("<div") === -1 && v.indexOf("<html") === -1;
  }
  function readCachedBrandSvg(pack) {
    try {
      var raw = localStorage.getItem(BRAND_SVG_CACHE_KEY);
      if (!raw) return null;
      var c = JSON.parse(raw);
      if (c && c.pack === pack && (validLogoInner(c.inner) || validLogoInner(c.colorInner))) return c;
    } catch (e) {}
    return null;
  }
  function writeCachedBrandSvg(pack, data) {
    try {
      if (!data || (!validLogoInner(data.inner) && !validLogoInner(data.colorInner))) return;
      localStorage.setItem(BRAND_SVG_CACHE_KEY, JSON.stringify({
        pack: pack,
        viewBox: data.viewBox || "0 0 760 765",
        inner: data.inner || "",
        colorInner: data.colorInner || ""
      }));
    } catch (e) {}
  }

  var BRAND = { pack: "03_lsx", color: "#a3e635", inner: "", colorInner: "", viewBox: "", recolorLogo: false, ready: false, tried: false };

  function readBrandConfig() {
    try {
      var raw = localStorage.getItem("agyBrandConfig");
      if (!raw) return null;
      var c = JSON.parse(raw);
      return (c && typeof c === "object") ? c : null;
    } catch (e) { return null; }
  }

  function initBrandSync() {
    var local = readBrandConfig();
    if (local && local.pack) BRAND.pack = String(local.pack);
    if (local && local.color) BRAND.color = String(local.color);
    if (local && local.recolorLogo !== undefined) BRAND.recolorLogo = (local.recolorLogo !== false);
    var cached = readCachedBrandSvg(BRAND.pack);
    if (cached && (cached.inner || cached.colorInner)) {
      BRAND.inner = validLogoInner(cached.inner) ? cached.inner : "";
      BRAND.colorInner = validLogoInner(cached.colorInner) ? cached.colorInner : "";
      BRAND.viewBox = cached.viewBox || "0 0 760 765";
      BRAND.ready = true;
    }
  }
  initBrandSync();

  function svgViewBox(text) {
    var m = /viewBox\s*=\s*["']([^"']+)["']/i.exec(text || "");
    return m ? m[1].trim() : "";
  }

  function normalizeSvg(text) {
    if (!text) return "";
    /* Ядро на неизвестный путь отдаёт index.html с кодом 200. Если такой
     * HTML принять за SVG, в логотип попадёт разметка страницы. Настоящий
     * mono-SVG начинается с <?xml или <svg и содержит <path. */
    var head = text.replace(/^\s+/, "");
    if (!/^(<\?xml|<([\w-]+:)?svg[\s>])/i.test(head) || !/<([\w-]+:)?path[\s>]/.test(text)) return "";
    var body = text.replace(/<\?xml[\s\S]*?\?>/i, "");
    body = body.replace(/^[\s\S]*?<(?:[\w-]+:)?svg[^>]*>/i, "")
               .replace(/<\/(?:[\w-]+:)?svg>[\s\S]*$/i, "");
    body = body.replace(/<metadata[\s\S]*?<\/metadata>/gi, "");
    body = body.replace(/(?:ns\d+|svg|inkscape|sodipodi):/g, "");
    return body.trim();
  }

  function loadBrand(done) {
    if (BRAND.ready || BRAND.tried) { if (done) done(); return; }
    BRAND.tried = true;
    var finish = function () { BRAND.ready = !!BRAND.inner; if (done) done(); };
    // Сначала выбор пользователя (пак + акцент из «Настройки › Бренд»),
    // и только если его нет — серверный brand/config.json.
    var local = readBrandConfig();
    if (local && local.pack) BRAND.pack = String(local.pack);
    if (local && local.color) BRAND.color = String(local.color);
    BRAND.recolorLogo = (local && local.recolorLogo !== undefined) ? (local.recolorLogo !== false) : true;
    // Сначала локальный кэш активного пака (0 мс, без сети).
    var cached = readCachedBrandSvg(BRAND.pack);
    if (cached && (cached.inner || cached.colorInner)) {
      BRAND.inner = validLogoInner(cached.inner) ? cached.inner : "";
      BRAND.colorInner = validLogoInner(cached.colorInner) ? cached.colorInner : "";
      BRAND.viewBox = cached.viewBox || "0 0 760 765";
      BRAND.ready = true;
      if (done) done();
      return;
    }
    try {
      var cfgP = (local && local.pack)
        ? Promise.resolve(null)
        : fetch("/brand/config.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; });
      cfgP
        .then(function (cfg) {
          if (cfg && cfg.pack && !(local && local.pack)) BRAND.pack = String(cfg.pack);
          var hit = readCachedBrandSvg(BRAND.pack);
          if (hit) return { json: hit };
          return fetch("/brand/loading_" + BRAND.pack + ".json?v=2", { cache: "no-cache" })
            .then(function (r) { return r.ok ? r.json().then(function (j) { return { json: j }; }) : null; })
            .catch(function () { return null; })
            .then(function (res) {
              if (res && res.json) return res;
              return fetch("/brand/" + BRAND.pack + "-mono.svg", { cache: "no-cache" })
                .then(function (r) { return r.ok ? r.text() : ""; })
                .then(function (svgTxt) { return { svg: svgTxt }; });
            });
        })
        .then(function (res) {
          if (res && res.json) {
            BRAND.inner = validLogoInner(res.json.inner) ? res.json.inner : "";
            BRAND.colorInner = validLogoInner(res.json.colorInner) ? res.json.colorInner : "";
            BRAND.viewBox = res.json.viewBox || "0 0 760 765";
            writeCachedBrandSvg(BRAND.pack, res.json);
          } else if (res && res.svg) {
            var mono = normalizeSvg(res.svg);
            BRAND.inner = validLogoInner(mono) ? mono : "";
            BRAND.viewBox = svgViewBox(res.svg) || "0 0 760 765";
            if (BRAND.inner) writeCachedBrandSvg(BRAND.pack, { viewBox: BRAND.viewBox, inner: BRAND.inner, colorInner: "" });
          }
          finish();
        })
        .catch(function () { finish(); });
    } catch (e) { finish(); }
  }

  function applyAccent() {
    if (!el) return;
    var color = BRAND.color;
    var savedTheme = readTheme() || {};
    var themeAccent = savedTheme.accent || "";
    var effectiveAccent = (BRAND.recolorLogo && color) ? color : (themeAccent || "");
    try {
      if (effectiveAccent) {
        el.style.setProperty("--agy-accent", effectiveAccent);
      } else {
        el.style.removeProperty("--agy-accent");
      }
    } catch (e) {}
    try {
      if (BRAND.recolorLogo && color) {
        el.removeAttribute("data-no-brand-accent");
      } else {
        el.setAttribute("data-no-brand-accent", "true");
      }
    } catch (_) {}
  }

  function brandLogoMarkup() {
    var isRecolor = BRAND.recolorLogo && BRAND.color;
    var content = isRecolor ? BRAND.inner : (BRAND.colorInner || BRAND.inner);
    if (!validLogoInner(content)) return "";
    return '<svg class="agy-load__logo" viewBox="' + (BRAND.viewBox || "0 0 760 765") +
      '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + content + '</svg>';
  }

  /* ---- Варианты анимации ------------------------------------------------
   * Логотип один (активный пак), а «загрузочных экранов» много: каждый
   * рестарт ядра берёт следующий вариант по кругу, поэтому анимация не
   * приедается. Все варианты живут на токенах темы, так что светлая, тёмная
   * и кастомная темы с любым акцентом выглядят согласованно. */
  var VARIANTS = ["pulse", "orbit", "rise", "scan", "rings", "glow"];
  var LAST_VARIANT_KEY = "__agyLoaderLastVariant";
  function nextVariant() {
    var key = "__agyLoaderVariant";
    var i = 0, v;
    try {
      i = parseInt(localStorage.getItem(key) || "0", 10);
      if (!isFinite(i) || i < 0) i = 0;
      v = VARIANTS[i % VARIANTS.length];
      localStorage.setItem(key, String((i + 1) % VARIANTS.length));
      localStorage.setItem(LAST_VARIANT_KEY, v);
    } catch (e) { v = VARIANTS[0]; }
    return v;
  }
  function lastVariant() {
    try { return localStorage.getItem(LAST_VARIANT_KEY) || VARIANTS[0]; } catch (e) { return VARIANTS[0]; }
  }

  var STEPS_SWITCH = [
    T("Остановка ядра", "Stopping the core"),
    T("Чтение конфигурации", "Reading configuration"),
    T("Запуск службы", "Starting the service"),
    T("Подключение к ядру", "Connecting to the core"),
    T("Подготовка чата", "Preparing the chat")
  ];
  var STEPS_RETURN = [
    T("Возврат в чат", "Restoring the chat"),
    T("Подключение к ядру", "Connecting to the core"),
    T("Готовлю поле ввода", "Preparing the composer")
  ];

  var THEME_KEY = "__agyLoadTheme";

  function readTheme() {
    try { return JSON.parse(localStorage.getItem(THEME_KEY) || "null"); } catch (e) { return null; }
  }

  function captureTheme() {
    var out = {};
    try {
      var cs = getComputedStyle(document.documentElement);
      var get = function (n) { return (cs.getPropertyValue(n) || "").toString().trim(); };
      // Сначала настоящие токены приложения, потом запасные имена и фолбэки.
      out.bg = get("--background") || get("--bg-main") || "#101010";
      out.fg = get("--foreground") || get("--text-primary") || "#cccccc";
      out.card = get("--card") || get("--bg-card") || "#191919";
      out.border = get("--card-border") || get("--border") || "#222222";
      out.muted = get("--muted") || "#151515";
      out.mutedFg = get("--muted-foreground") || get("--text-secondary") || "#6e6e6e";
      // Акцент: выбор пользователя (бренд) важнее сохранённого ранее (только при recolorLogo).
      var prim = get("--primary") || get("--accent") || "";
      if (BRAND && BRAND.color && BRAND.recolorLogo) out.accent = BRAND.color;
      else {
        var prevTheme = readTheme();
        out.accent = prim || (prevTheme && prevTheme.accent) || "";
      }
      try { localStorage.setItem(THEME_KEY, JSON.stringify(out)); } catch (e) {}
    } catch (e) { out = {}; }
    return out;
  }

  // Жёстко фиксируем цвета в момент показа: иначе после перезагрузки WebView
  // экран стартует на фолбэках, а когда подъедут токены темы — карточка и фон
  // скачком меняют контраст (визуально «прыжок» яркости).
  /* Стеклянные темы отдают фон/карточку с альфой (rgba(...,.75),
   * #RRGGBBAA). Для полноэкранного экрана загрузки альфа недопустима:
   * сквозь него просвечивает чат под ним. Срезаем альфу, цвет сохраняем. */
  function opaqueColor(v) {
    if (!v || typeof v !== "string") return v;
    var m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+[\d.%]+)?\s*\)$/i.exec(v.trim());
    if (m) return "rgb(" + m[1] + "," + m[2] + "," + m[3] + ")";
    m = /^#([0-9a-f]{6})[0-9a-f]{2}$/i.exec(v.trim());
    if (m) return "#" + m[1];
    if (/^transparent$/i.test(v.trim())) return "";
    return v;
  }

  function applyTheme(theme) {
    if (!el || !theme) return;
    var set = function (k, v) { if (v) { try { el.style.setProperty(k, v); } catch (e) {} } };
    set("--agy-bg", opaqueColor(theme.bg));
    set("--agy-fg", theme.fg);
    set("--agy-card", opaqueColor(theme.card));
    set("--agy-border", theme.border);
    set("--agy-muted", theme.muted);
    set("--agy-muted-fg", theme.mutedFg);
    set("--agy-accent", theme.accent);
  }

  var el = null, fillEl = null, pctEl = null, statusEl = null, tipEl = null, targetEl = null;
  var timers = { tick: 0, type: 0, tip: 0, steps: 0, guard: 0 };
  var pct = 0, tipIndex = 0;

  function styleOnce() {
    if (document.getElementById("agy-load-style")) return;
    var st = document.createElement("style");
    st.id = "agy-load-style";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function fallbackGlyph() {
    return '<svg class="agy-load__logo" viewBox="0 0 120 120" aria-hidden="true">' +
      '<polygon class="agy-load__hex" points="60,14 100,37 100,83 60,106 20,83 20,37"/>' +
      '<polygon class="agy-load__hex2" points="60,28 88,44 88,76 60,92 32,76 32,44"/>' +
      '</svg>';
  }

  function stageMarkup() {
    return '<div class="agy-load__stage">' +
      '<span class="agy-load__halo"></span>' +
      '<span class="agy-load__ring-o"></span>' +
      '<span class="agy-load__ring-o agy-load__ring-o--2"></span>' +
      '<div class="agy-load__logo-wrap">' + (brandLogoMarkup() || fallbackGlyph()) + '</div>' +
      '<span class="agy-load__sweep"></span>' +
      '</div>';
  }

  function installedVersion() {
    try { return window.Android.installedVersionName() || ""; }
    catch (_) { return ""; }
  }

  function build() {
    styleOnce();
    var box = document.createElement("div");
    box.className = "agy-load";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    box.innerHTML =
      '<div class="agy-load__scan"></div><div class="agy-load__glow"></div>' +
      '<div class="agy-load__frame">' +
        '<div class="agy-load__top"><span class="agy-load__brand">LEOSTRYX</span>' +
        '<span class="agy-load__meta">CORE // 127.0.0.1:48155</span></div>' +
        stageMarkup() +
        '<div class="agy-load__status"><span class="agy-load__text"></span>' +
        '<span class="agy-load__cursor">\u258c</span></div>' +
        '<div class="agy-load__bar"><div class="agy-load__fill"></div></div>' +
        '<div class="agy-load__row"><span class="agy-load__pct">0%</span>' +
        '<span class="agy-load__target"></span></div>' +
        '<div class="agy-load__tip"><b>' + T("Совет", "Tip") + '</b><span></span></div>' +
        '<div class="agy-load__foot"><span>' + T("Перезапуск ядра", "Core restart") + '</span>' +
        '<span class="agy-load__version"></span></div>' +
      '</div>';
    var version = installedVersion();
    if (version) box.querySelector(".agy-load__version").textContent = T("Версия", "Version") + " " + version;
    return box;
  }

  function setStatusNow(text) {
    if (!statusEl) return;
    clearInterval(timers.type);
    statusEl.textContent = text;
  }

  function setStatus(text) {
    if (!statusEl) return;
    clearInterval(timers.type);
    statusEl.textContent = text;
  }

  var TIP_PTR = "__agyTipIndex", TIP_ORDER = "__agyTipOrder";

  function shuffleTipOrder() {
    var arr = [], i, j, k, tmp;
    for (i = 0; i < TIPS.length; i++) arr.push(i);
    for (j = arr.length - 1; j > 0; j--) {
      k = Math.floor(Math.random() * (j + 1));
      tmp = arr[j]; arr[j] = arr[k]; arr[k] = tmp;
    }
    try {
      localStorage.setItem(TIP_ORDER, JSON.stringify(arr));
      localStorage.setItem(TIP_PTR, "0");
    } catch (e) {}
    return arr;
  }

  function tipOrder() {
    var arr = null;
    try { arr = JSON.parse(localStorage.getItem(TIP_ORDER) || "null"); } catch (e) {}
    if (!arr || !arr.length || arr.length !== TIPS.length) return shuffleTipOrder();
    return arr;
  }

  function tipPointer() {
    try {
      var v = parseInt(localStorage.getItem(TIP_PTR) || "0", 10);
      return isFinite(v) && v >= 0 ? v : 0;
    } catch (e) { return 0; }
  }

  // Следующий совет по глобальному указателю: внутри цикла порядок перемешан,
  // поэтому советы не повторяются, пока не пройдут все, и не идут подряд.
  function takeTip() {
    var order = tipOrder();
    var p = tipPointer();
    if (p >= order.length) { order = shuffleTipOrder(); p = 0; }
    var idx = order[p] % TIPS.length;
    try { localStorage.setItem(TIP_PTR, String(p + 1)); } catch (e) {}
    return { idx: idx, text: TIPS[idx] };
  }

  function renderTip(text) {
    if (!tipEl) return;
    var span = tipEl.querySelector("span");
    if (!span) return;
    tipEl.classList.remove("show");
    span.textContent = text;
    void tipEl.offsetWidth;
    tipEl.classList.add("show");
  }

  function nextTip() {
    renderTip(takeTip().text);
  }

  function cycleSteps(steps, instantFirst) {
    var index = 0;
    if (instantFirst) setStatusNow(steps[0]);
    else setStatus(steps[0]);
    clearInterval(timers.steps);
    timers.steps = setInterval(function () {
      if (index >= steps.length - 1) {
        // Последний шаг печатаем один раз и останавливаемся: раньше строка
        // перепечатывалась по кругу, и если главный поток в этот момент занят
        // гидратацией React, печать замирала на первой букве («Г»).
        clearInterval(timers.steps);
        setStatusNow(steps[steps.length - 1]);
        return;
      }
      index += 1;
      setStatus(steps[index]);
    }, 1400);
  }

  /* Дописываем поля в флаг рестарта, только если он ещё жив (есть ts).
   * Раньше тик прогресса read-modify-write'ом воскрешал запись {pct:98}
   * без ts уже после того, как startup_ready удалил флаг по готовности UI:
   * следующая загрузка считала её мусором, restartCtx был null, и пустой
   * экран оставался навсегда без перезагрузки и без экрана ошибки. */
  function updateRestartFlag(mutate) {
    try {
      var raw = localStorage.getItem("__agyCoreRestart");
      if (!raw) return;
      var rec = JSON.parse(raw);
      if (!rec || !rec.ts) return;
      mutate(rec);
      localStorage.setItem("__agyCoreRestart", JSON.stringify(rec));
    } catch (e) {}
  }

  function startProgress(base, cap) {
    pct = (typeof base === "number" && base > 0) ? base : 0;
    var limit = (typeof cap === "number" && cap > 0) ? cap : 92;
    clearInterval(timers.tick);
    timers.tick = setInterval(function () {
      if (pct < limit) {
        pct += pct < limit * 0.7 ? 1.1 : 0.4;
        if (pct > limit) pct = limit;
      }
      if (fillEl) fillEl.style.width = pct.toFixed(1) + "%";
      if (pctEl) pctEl.textContent = Math.round(pct) + "%";
      updateRestartFlag(function (rec) { rec.pct = Math.round(pct); });
    }, 90);
  }

  function show(opts) {
    opts = opts || {};
    var target = opts.target || "";
    if (!el) {
      el = build();
      fillEl = el.querySelector(".agy-load__fill");
      pctEl = el.querySelector(".agy-load__pct");
      statusEl = el.querySelector(".agy-load__text");
      tipEl = el.querySelector(".agy-load__tip");
      targetEl = el.querySelector(".agy-load__target");
      (document.body || document.documentElement).appendChild(el);
    }
    el.classList.remove("out");
    void el.offsetWidth;
    el.classList.add("in");

    // Каждый перезапуск — следующий вариант анимации (pulse → orbit → rise →
    // scan → rings → glow), логотип берётся из активного пакета брендинга.
    // После перезагрузки WebView берём ТОТ ЖЕ вариант, что был до неё, иначе
    // оформление скачком меняется посреди перезапуска.
    var variant = opts.variant;
    if (!variant) {
      variant = opts.mode === "return" ? lastVariant() : nextVariant();
      if (opts.mode === "switch") {
        updateRestartFlag(function (rec) { rec.variant = variant; });
      }
    }
    try { el.setAttribute("data-variant", variant); } catch (e) {}
    // Первая фаза снимает цвета с живой темы и запоминает их, вторая — берёт
    // ровно те же значения, поэтому между фазами нет скачка контраста.
    applyTheme(opts.mode === "return" ? (readTheme() || captureTheme()) : captureTheme());
    applyAccent();
    if (!BRAND.ready) {
      loadBrand(function () {
        if (!el) return;
        var wrap = el.querySelector(".agy-load__logo-wrap");
        if (wrap && BRAND.inner) wrap.innerHTML = brandLogoMarkup();
        applyAccent();
      });
    }

    // Тема могла смениться, пока шёл рестарт: --font-family и цвета читаются
    // из documentElement в момент показа, пересчитывать ничего не нужно.
    if (targetEl) {
      targetEl.textContent = target
        ? (T("Переключаю на ", "Switching to ") + target)
        : (opts.label || T("Восстанавливаю сессию", "Restoring the session"));
    }
    cycleSteps(opts.mode === "return" ? STEPS_RETURN : STEPS_SWITCH, opts.mode === "return");
    // Две фазы одного рестарта, полоса идёт строго монотонно только вперёд:
    // до перезагрузки — до 60% (никакого ложного финиша на 100%),
    // после перезагрузки — подхватываем сохранённый процент (от 60%) и плавно ведём до 98%,
    // а до 100% доводит hide()/complete(), когда UI реально отрисован.
    if (opts.mode === "return") {
      var saved = 60;
      try {
        var recP = JSON.parse(localStorage.getItem("__agyCoreRestart") || "{}") || {};
        if (typeof recP.pct === "number" && recP.pct >= 60 && recP.pct < 98) saved = recP.pct;
      } catch (e) {}
      startProgress(saved, 98);
    } else {
      startProgress(0, 60);
    }
    // Совет: при возврате после перезагрузки показываем тот же, что был до неё
    // (чтобы он не менялся посреди рестарта), иначе берём следующий по кругу.
    var firstTip = null;
    if (opts.mode === "return" && typeof opts.tip === "number" && TIPS[opts.tip]) {
      firstTip = { idx: opts.tip, text: TIPS[opts.tip] };
    } else {
      firstTip = takeTip();
    }
    renderTip(firstTip.text);
    if (opts.mode === "switch") {
      updateRestartFlag(function (rec) { rec.tip = firstTip.idx; });
    }
    clearInterval(timers.tip);
    timers.tip = setInterval(nextTip, 3400);
    clearTimeout(timers.guard);
    timers.guard = setTimeout(hide, opts.guardMs || 25000);
  }

  // Довести полосу до 100% и вызвать callback (используется перед reload)
  function complete(cb) {
    clearInterval(timers.tick);
    if (fillEl) fillEl.style.width = "100%";
    if (pctEl) pctEl.textContent = "100%";
    // не оставляем обрывок слова («Г») от печатной машинки
    setStatusNow(T("Готово", "Done"));
    setTimeout(function () { if (cb) cb(); }, 420);
  }

  function hide() {
    if (!el) return;
    clearInterval(timers.tick);
    clearInterval(timers.type);
    clearInterval(timers.tip);
    clearInterval(timers.steps);
    clearTimeout(timers.guard);
    if (fillEl) fillEl.style.width = "100%";
    if (pctEl) pctEl.textContent = "100%";
    setStatusNow(T("Готово", "Done"));
    var node = el;
    el = null;
    // даём полосе доехать до конца, и только потом растворяем экран
    setTimeout(function () {
      node.classList.remove("in");
      node.classList.add("out");
      setTimeout(function () {
        if (node && node.parentNode) node.parentNode.removeChild(node);
      }, 260);
    }, 300);
  }

  function isActive() { return !!el; }

  function maybeRestore() {
    var raw = null;
    try { raw = localStorage.getItem("__agyCoreRestart"); } catch (e) { return; }
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || !d.ts || (Date.now() - d.ts) > 300000) {
      try { localStorage.removeItem("__agyCoreRestart"); } catch (e) {}
      return;
    }
    show({ mode: "return", target: d.label || "", variant: d.variant || null, tip: (typeof d.tip === "number" ? d.tip : null), guardMs: 95000 });

    // Уходим только когда приложение реально отрисовало UI (startup_ready.js
    // шлёт 'agy-ui-ready'), плюс небольшая пауза и два кадра — иначе между
    // снятием экрана и первой отрисовкой чата мелькает пустой фон.
    var finished = false;
    function finish(delay) {
      if (finished) return;
      finished = true;
      setTimeout(function () {
        try {
          requestAnimationFrame(function () {
            requestAnimationFrame(hide);
          });
        } catch (e) { hide(); }
      }, delay || 0);
    }

    if (window.__agyUiReady) {
      finish(360);
    } else {
      document.addEventListener("agy-ui-ready", function () { finish(380); }, { once: true });
    }

    /* В режиме пользовательских моделей ядро греется дольше (шлюз +
     * discovery), и бутовые RPC React могут идти заметно дольше прежних
     * 15 с. Раньше по истечении дедлайна экран уходил безусловно
     * (finish(0) -> hide() форсит «100% Готово») и оставлял пустой тёмный
     * экран, а startup_ready перезагружал страницу по кругу, не давая
     * буту завершиться. Теперь экран держится до реальной готовности UI
     * до 90 с; если UI так и не поднялся — одна-две перезагрузки на
     * сохранённый маршрут чата с обновлённым флагом (экран покажется
     * снова), и только потом уходим, отдавая сцену экрану ошибки
     * startup_ready. */
    var deadline = Date.now() + 90000;
    var poll = setInterval(function () {
      var ready = window.__agyUiReady ||
                  document.querySelector("[data-testid='agent-input-box']") ||
                  document.querySelector(".entrance-auth-panel") ||
                  document.querySelector("[data-testid='projects-home']");
      if (ready) {
        clearInterval(poll);
        finish(360);
      } else if (Date.now() > deadline) {
        clearInterval(poll);
        var attempts = (typeof d.reloads === "number" ? d.reloads : 0);
        if (attempts < 2) {
          var dest = d.path || "/";
          try {
            var nav = JSON.parse(localStorage.getItem("__agyNavRestore") || "null");
            if (nav && nav.path) dest = nav.path;
          } catch (e) {}
          updateRestartFlag(function (rec) {
            rec.ts = Date.now();
            rec.reloads = attempts + 1;
            rec.pct = 60;
          });
          try { location.replace(dest); return; } catch (e) {}
        }
        finish(0);
      }
    }, 200);
  }

  window.__agyLoading = {
    __installed: true,
    show: show,
    hide: hide,
    complete: complete,
    isActive: isActive,
    tips: TIPS
  };

  try {
    // Скрипт стоит в самом начале <head>, поэтому запускаемся немедленно:
    // ждать DOMContentLoaded нельзя — его откладывает огромный defer-бандл
    // main.js, и экран появлялся на несколько секунд позже, оставляя пустой
    // (чёрный) промежуток после перезагрузки WebView.
    maybeRestore();
    document.addEventListener("DOMContentLoaded", function () {
      try {
        if (el && el.parentNode === document.documentElement && document.body) {
          document.body.appendChild(el);
        }
      } catch (e) {}
    }, { once: true });
  } catch (e) {}
})();
