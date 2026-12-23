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
    ".agy-load.in{opacity:1}.agy-load.out{opacity:0;pointer-events:none}",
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
    "@media (prefers-reduced-motion:reduce){.agy-load__scan,.agy-load__ring-o,.agy-load__ring-o--2,",
    ".agy-load__glow,.agy-load__fill:after,.agy-load__cursor{animation:none}}"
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
  var BRAND_SVG_CACHE_KEY = "agyBrandSvgCacheV4"; /* v4: fix4 mono = all facets, кэш v3 с абстрактным контуром не читаем */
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
        viewBox: data.viewBox || "0 0 1024 1024",
        inner: data.inner || "",
        colorInner: data.colorInner || ""
      }));
    } catch (e) {}
  }

  var EMBEDDED_MONO = {"01_owl": {"viewBox": "0 0 1024 1024", "inner": "<path d=\"M970 9640L2900 8520L2910 8490L1540 7540z M9260 9640L8700 7540L7330 8490z M5120 9160L6380 8680L5140 4900L5070 4960L3860 8670z M3210 8480L3810 8200L3840 8160L4730 5400L2720 7240L1810 7470L1870 7540z M7010 8480L8430 7480L7540 7250L5520 5410L6410 8180z M8630 7350L9280 6200L8190 6380L8080 6370L7880 6280L8270 6210L8300 6170L5460 4990L5470 5120L6770 6360L6920 6400L7730 7100z M1600 7340L2530 7090L3320 6410L3510 6330L4740 5160L4790 4990L1950 6170L1950 6200L2360 6280L2130 6380L960 6200z M1370 6200L2310 5860L2070 5450L1920 4770L2150 3960L2720 3410L3380 3240L3290 3170L2070 2570L2040 2540L2050 2350L4320 3510L4360 3500L4500 3230L4510 3190L3930 2480L3420 1170L2920 1520L2070 2280L2050 2210L2080 1760L2050 1770L1640 2400L1290 3380L990 2950L960 2960L670 4490L680 4680L810 5530z M8860 6200L9430 5530L9580 4540L9280 2950L8950 3390L8600 2380L8200 1780L8160 1760L8180 2290L7290 1490L6830 1170L6310 2490L5750 3170L5760 3260L5880 3500L5920 3510L8190 2350L8190 2560L6860 3240L7510 3400L8090 3960L8330 4740L8170 5460L7940 5860z M2600 5730L4760 4820L4590 4130L4110 3650L3500 3480L3320 3520L2840 3670L2370 4150L2200 4810L2350 5420z M7610 5730L7670 5710L7900 5410L8040 4830L7870 4140L7390 3660L6790 3480L6120 3660L5650 4140L5480 4820z M5110 4200L5490 4000L5710 3630L5130 2430L4540 3610L4750 3990z M4600 3000L5120 1990L5600 2950L5650 3000L6190 2290L6480 1530L6450 1470L5140 610L5080 620L3760 1500L4070 2310z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M5120 9130L5130 9040L5210 9020L5130 9000L5130 8830L5160 8760L5160 8670L5130 8640L5130 4960L5160 4960L5230 5150L5170 4950L5140 4930z M1380 6200L2000 5980L2040 5940L2250 5890L2290 5840L1640 5320L1610 5330L1590 5280L1380 5110L1340 5120L1320 5060L790 4620L720 4640L720 4700L760 4720L710 4740L680 4550L770 5260L810 5350L810 5530L930 5670L950 5620L1000 5650L1000 5680L950 5700z M1550 5980L1520 5920L1480 5910L1490 5880L1530 5910L1600 5900L1610 5970z M5130 4190L5210 4160L5200 4140L5130 4170L5140 2440z M8300 2120L8330 2110L8330 2030L8280 2030L8240 1970L8270 1890L8180 1880L8170 1940L8210 2040L8260 2040z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M6360 2410L6470 2350L6460 2320L6520 2300L6530 2260L6830 2030L6820 2010L6890 1970L6890 1930L6980 1860L6970 1770L6940 1760L6940 1650L6910 1620L6910 1510L6880 1510L6880 1410L6860 1420L6850 1360L6810 1380L6860 1340L6840 1230L6790 1290L6790 1380L6750 1390L6750 1460L6690 1540z M3950 1980L4040 1930L4140 1770L4170 1770L5020 700L3800 1480L3780 1540z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M9200 9510L9230 9480L9170 9340L9160 9230L9050 9220z M9070 9020L9080 8930L9040 8780L9010 8780L9020 8700L8980 8560L8940 8540L8960 8510L8930 8370L8880 8280L8890 8230L8850 8170L8860 8120L8820 8060L8770 7800L8740 7790L8750 7720L8700 7670L8590 7730L8560 7790L8460 7800L8460 7860L8560 7900L8650 7800L8630 7890L8550 7930L8520 8020L8550 8030L8550 7970L8580 7970L8550 8090L8580 8140L8640 8160L8700 8280L8680 8410L8850 8570L8890 8650L8860 8770L8940 8800L8930 8910L8990 8930L9010 8980L9060 8980z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M990 9560L1160 9290L1160 9240L1110 9250L1080 9220z M9080 9240L9150 9230L9100 9020L8930 8910L8940 8800L8860 8770L8890 8650L8820 8530L8700 8450L8700 8280L8640 8160L8560 8120L8550 8040L8580 8030L8580 7970L8550 7970L8550 8030L8520 8020L8550 7930L8630 7890L8650 7800L8560 7900L8470 7870L8450 7820L8560 7790L8590 7730L8720 7670L8710 7560L8680 7540L8310 7810L8300 7850L8800 8770L8840 8820L8860 8800L8850 8860z M2600 5730L3130 5520L3030 5320L3130 4550L3460 4210L4310 4840L4290 4880L3620 5300L4760 4810L4590 4140L4100 3650L3440 3490L2850 3670L2380 4140L2210 4820L2350 5410z M7620 5730L7900 5400L8030 4840L8030 4750L7870 4150L7390 3660L6810 3490L6130 3660L5660 4130L5490 4820L6590 5290L6570 5250L5930 4840L6780 4210L7110 4550L7220 5260L7120 5520z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M1110 9250L1190 9230L1310 9010L1310 8940L1380 8880L1940 7850L1890 7780L1560 7550L1530 7560L1470 7870L1440 7890L1280 8490L1290 8540L1190 8820L1210 8890L1190 8880L1160 8930L1100 9150z M5080 9140L5120 9130L5100 4940L3870 8660L3910 8700z M1630 7330L2520 7090L3320 6410L2410 6670L2620 6370L2620 6330L2380 6290L2100 6390z M8580 7330L8620 7310L8130 6380L7860 6290L7630 6330L7620 6360L7830 6670L6930 6410L7720 7090z M2270 5820L2260 5760L2070 5470L1910 4750L2130 4000L2730 3400L3340 3250L3360 3220L2520 2810L1380 3540L970 2960L670 4520z M7980 5800L8160 5690L9570 4530L9270 2970L8860 3540L7720 2810L6880 3220L6910 3250L7520 3400L8110 3990L8330 4770L8170 5480z M5100 4190L5110 2480L4550 3600L4750 3980z M4310 3500L4360 3490L4500 3190L3960 2510L3250 1880L3400 1190L2900 1540L2060 2280L2050 2340L2150 2400z M5890 3500L8090 2400L8200 2330L8180 2280L7310 1510L6840 1190L6990 1890L6260 2540L5750 3180z M4590 2980L4620 2980L5120 1990L5120 630L3970 2000L4070 2300z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>"}, "02_lynx": {"viewBox": "0 0 1024 1024", "inner": "<path d=\"M2100 9630L2520 9210L2630 8750L2560 8660L2530 8330L2120 9100L2130 9120L2330 8900L2340 8930z M8110 9630L8130 9620L7880 8910L7900 8900L8100 9130L8110 9110L7690 8330L7670 8650L7610 8710L7600 8780L7700 9200z M2620 8620L4190 6930L4090 5830L4470 6960L5090 7200L5210 7180L5760 6960L6140 5830L6040 6930L7610 8610L7620 8090L7800 5640L7060 6380L7010 6270L6790 6460L6760 6470L6740 6410L7540 5640L8330 5050L9030 4130L9010 4110L8280 4140L8550 3770L8890 2650L8030 3200L8170 1470L7240 3020L6570 2460L6710 3170L5950 4320L6000 4370L6670 4630L6850 5070L7370 5380L7230 5470L6550 5100L5810 4620L5680 3840L5840 4180L6520 3000L6330 2200L5800 1880L5240 2140L5220 2180L5230 2430L5650 2730L5780 3110L5620 3250L5140 3350L4610 3260L4440 3110L4570 2730L5000 2430L4990 2140L4410 1890L3890 2200L3710 3040L4390 4180L4540 3840L4420 4600L4360 4670L4000 4900L3090 5430L3000 5470L2860 5400L3380 5070L3550 4630L4270 4350L4270 4320L3510 3170L3660 2460L2980 3020L2060 1470L2190 3200L1330 2650L1670 3760L1940 4130L1190 4130L1900 5050L2660 5620L3480 6400L3470 6460L3440 6460L3210 6270L3160 6370L2430 5640z M2940 2730L3640 2230L3950 1280L3210 1910z M7260 2720L7270 2650L7010 1900L6280 1280L6590 2240z M5110 2000L5770 1700L5820 1700L6150 1890L5800 1110L5470 770L5480 930L5120 600L4740 940L4720 930L4750 780L4430 1110L4080 1860L4100 1880L4440 1690z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M2620 8610L3410 7780L3450 7690L3480 7700L3800 7360L3930 7210L3930 7170L3980 7160L4190 6930L4170 6640L4100 6670L4100 6600L4060 6630L3960 6610L3930 6530L3860 6530L3810 6440L3700 6420L3690 6320L3120 5930L3050 5970L3090 6030L3470 6400L3700 6540L3620 6610L3270 7330L3290 7360L3260 7350L2670 8530L2620 8560z M7570 8590L7600 8470L7560 8490L7460 8260L7140 7420L7110 7430L7130 7400L7000 7070L6980 7050L6980 7080L6870 7100L6910 7020L6940 7010L6970 7050L6980 7020L6770 6520L6750 6400L6670 6360L6740 6350L6760 6400L6980 6170L6850 6150L6840 6120L7230 5850L7250 5870L7180 5970L7200 5980L7520 5650L7870 5410L8310 5050L7710 5210L7250 5000L7200 4990L7190 5020L7200 4980L7110 4940L7090 4950L7130 4980L7100 4990L6980 4940L6960 4900L6760 4840L6880 5100L7380 5380L7200 5470L6590 5120L6690 5410L6730 5480L6770 5480L6780 5620L6820 5670L6800 5690L6150 5290L5810 4640L5770 4340L5730 4290L5750 4240L5700 3940L5640 3790L5510 4390L6000 6060L6010 6170L5960 6310L6150 5790L6040 6930z M7600 8330L7640 7730L7610 7760L7600 8100L7540 8090z M7450 7800L7450 7710L7480 7680L7420 7640L7420 7540L7450 7500L7430 7450L7390 7440L7420 7390L7370 7350L7380 7300L7320 7300L7320 7230L7500 6250L7450 6340L7420 6270L7430 6190L7340 6150L7330 6100L7180 6260L7200 6290L7170 6320L7140 6300L7060 6380L7060 6430z M6680 6280L6670 6250L6710 6260L6710 6220L6820 6150L6820 6220L6770 6280z M7010 4690L7070 4680L7160 4550L7020 4510L7080 4420L7020 4390L7000 4460L6960 4440L6950 4470L6860 4470L6880 4360L6780 4360L6730 4310L6750 4400L6690 4420L6840 4470L6800 4630L6990 4620z M6480 4470L6500 4420L6530 4450L6680 4430L6660 4360L6630 4360L6610 4410L6530 4360L6590 4300L6560 4250L6570 4170L6610 4220L6640 4140L6500 4130L6510 4060L6470 4060L6470 4020L6560 3980L6570 3920L6620 3910L6640 3870L6630 3810L6580 3810L6560 3750L6480 3760L6440 3810L6490 3820L6490 3850L6390 4090L6510 4170L6480 4280L6420 4300L6460 4210L6450 4160L6410 4210L6380 4210L6370 4160L6330 4160L6320 4250L6290 4270L6130 4280L6130 4330L6210 4280L6220 4330L6280 4360L6360 4350L6400 4310L6410 4360L6360 4390L6460 4410z M2850 4240L3120 4220L3070 4220L3080 4200L3040 4200L3030 4170L2890 4160L2880 4200L2690 4190L2790 4200z M7100 4240L7370 4240L8040 4150L8330 4150L8270 4120L8560 3740L8880 2720L8870 2670L7160 3790L7750 3870z M5830 4160L6310 3390L6480 3060L5920 3510L5870 3440L5790 3150L5650 3780L5680 3790L5710 3920z M6880 3610L6960 3510L6960 3470L6920 3450L6950 3420L6920 3350L6870 3360L6870 3420L6820 3470L6870 3500z M7130 2630L7150 2620L7080 2530L7050 2360L7030 2410L6960 2450L6910 2430L6910 2400L6860 2420L6870 2280L6920 2250L6910 2150L6950 2070L6920 2040L6920 1960L6780 2050L6770 1910L6720 1900L6670 1940L6670 2000L6720 2010L6710 2050L6660 2050L6670 2140L6720 2160L6720 2240L6670 2300z M6640 2280L6660 2260L6610 2230L6630 2170L6580 2170L6580 2140L6610 2120L6610 2060L6660 2050L6660 2000L6610 2010L6610 1950L6540 1950L6530 1830L6560 1800L6500 1780L6500 1810L6470 1810L6430 1700L6450 1630L6420 1600L6510 1590L6520 1550L6450 1560L6420 1490L6370 1500L6380 1470L6490 1450L6380 1360L6330 1380L6320 1340L6350 1330L6310 1300L6290 1350L6580 2220z M6100 1870L6140 1850L6050 1650L6050 1710L5930 1740L5900 1660L5860 1660L5860 1700L5810 1670L5750 1670L5730 1700L5830 1700z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M2730 8380L3670 6540L3510 6410L3480 6430L2710 8360z M2620 8230L2660 8190L2910 7290L2670 5890L2440 5670z M4120 6620L4150 6620L4150 6560L4070 5780L4100 5800L4190 6100L4220 6100L4700 4400L4580 3810L4540 3870L4430 4620L4040 5320L3430 5690L3410 5660L3640 5130L3010 5480L2850 5400L3370 5060L3550 4620L4260 4330L3500 3170L3620 2650L3630 2490L3000 3030L3610 4090L3600 4140L3040 4490L3270 4880L2530 5210L2000 5060L1970 5060L1970 5090L2780 5720z M6890 4850L6930 4850L6910 4810L6970 4840L6980 4780L7020 4770L7070 4680L7010 4690L6990 4620L6800 4630L6840 4470L6690 4410L6750 4400L6730 4310L6780 4360L6880 4360L6860 4470L6950 4470L6960 4440L7000 4460L7020 4380L6830 4260L6800 4270L6830 4300L6780 4310L6770 4270L6820 4250L6740 4230L6650 4140L6620 4150L6610 4220L6570 4170L6560 4250L6590 4300L6530 4360L6560 4360L6580 4410L6660 4360L6670 4440L6530 4450L6500 4420L6480 4470L6460 4410L6360 4390L6410 4360L6400 4310L6360 4350L6280 4360L6180 4280L6170 4320L6130 4330L6140 4270L6310 4260L6330 4160L6370 4160L6380 4210L6450 4160L6460 4210L6420 4300L6480 4280L6510 4170L6390 4100L6420 3970L6470 3930L6460 3870L6490 3850L6490 3820L6440 3810L6520 3750L6560 3750L6580 3810L6630 3810L6630 3900L6580 3910L6560 3980L6510 4020L6470 4020L6470 4060L6510 4060L6500 4130L6590 4140L6630 4080L6580 4060L6570 4020L6620 3950L6720 3930L6770 3840L6750 3720L6830 3710L6900 3620L6860 3480L6820 3490L6870 3420L6870 3360L6940 3370L6950 3420L6920 3450L6970 3500L6980 3410L7020 3410L7030 3330L7070 3320L7080 3250L7140 3200L7130 3160L7150 3180L7210 3080L7180 2990L6970 2840L6950 2790L6720 2590L6660 2600L6590 2500L6720 3130L6710 3220L6650 3270L5970 4330L6600 4570L6620 4600L6650 4590L6690 4620L6710 4710L6780 4760L6770 4800z M6680 4560L6560 4540L6530 4470L6560 4470L6580 4520L6710 4520L6720 4550z M2860 4200L2890 4160L3010 4160L2800 4040L2770 4050L2780 4030L2700 4010L2690 3980L2650 4000L2620 3940L2480 3850L3070 3790L3030 3800L3040 3770L2770 3590L2730 3610L2740 3570L2680 3570L2710 3550L2630 3530L2590 3470L2510 3450L2270 3260L2120 3200L2060 3130L1350 2680L1400 2840L1440 2850L1440 2990L1500 3100L1510 3220L1600 3430L1680 3750L1890 4040L1950 4070L1950 4110L2040 4140z M4380 4150L4440 4080L4560 3770L4440 3210L4410 3200L4330 3500L4300 3510L3800 3090L3740 3070z M6680 3670L6660 3560L6750 3630L6730 3670z M6940 3180L6920 3110L6960 3100L6970 3050L7020 3060L7030 3110L6980 3120z M2960 2700L3620 2240L3920 1330L3790 1410L3710 1510L3220 1920z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>\n<path d=\"M2670 8420L3460 6490L3210 6280L2660 8180z M7510 8330L7570 8250L7560 8170L7050 6370L7000 6280L6770 6490z M5070 7190L5110 7190L5110 3370L4620 3270L4440 3120L4570 2730L4990 2430L4990 2150L4420 1890L3890 2210L3710 3020L4300 3500L4440 3150L4710 4400L4210 6170L4470 6960z M3430 5670L4060 5290L4380 4660L3660 5110z M6770 5660L6780 5610L6570 5110L5840 4660L6160 5280z M2470 5200L2580 5180L3260 4880L3030 4490L3600 4130L3600 4090L2530 2240L2060 1490L2200 3210L3080 3790L3080 3820L2550 3850L2500 3880L3050 4170L3140 4250L2280 4250L2770 4550L2780 4580L2720 4580L1930 4500L1240 4140L1220 4160L1890 5030z M7700 5200L8340 5030L9010 4160L8990 4140L8300 4500L7520 4580L7440 4580L7450 4550L7930 4280L7940 4250L7080 4250L7140 4190L7720 3880L7670 3850L7140 3800L8030 3210L8160 1500L7820 2030L6620 4100L6640 4140L7200 4490L6960 4870z M5900 3490L5950 3480L6470 3060L6510 2980L6330 2210L5780 1890L5250 2140L5230 2420L5660 2730z M5090 1990L5590 1780L5110 1340L5110 620L4940 740L4750 940L4720 940L4750 800L4720 810L4450 1090L4090 1850L4110 1870L4170 1840L4400 1690L4690 1800L4710 1780L4650 1780L4650 1750L5010 1420L5090 1380L5110 1840L5030 1950z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>"}, "03_lsx": {"viewBox": "0 0 1024 1024", "inner": "<path d=\"M2146 9508 c-3 -7 -7 -58 -11 -113 -11 -172 -195 -2558 -214 -2775\n-5 -57 -8 -107 -5 -111 2 -4 70 42 151 103 81 60 160 116 176 125 16 8 73 47\n126 87 53 40 114 85 136 99 22 15 72 52 110 82 39 31 107 81 152 112 45 30 84\n61 87 69 3 7 -13 53 -36 101 -49 104 -109 234 -131 283 -17 39 -65 143 -124\n270 -52 111 -81 175 -105 230 -11 25 -37 81 -58 125 l-39 80 22 240 c21 225\n29 261 49 223 13 -23 270 -539 311 -623 21 -44 54 -109 72 -145 18 -36 65\n-130 104 -210 39 -80 75 -152 80 -160 43 -71 222 -444 218 -454 -5 -13 -106\n-91 -221 -171 -32 -22 -75 -53 -97 -70 -21 -16 -64 -48 -94 -70 -31 -22 -87\n-63 -124 -91 -38 -29 -122 -89 -187 -135 -66 -45 -132 -95 -149 -110 -35 -31\n-132 -99 -141 -99 -14 0 -114 -92 -114 -104 0 -7 30 -32 68 -56 37 -23 78 -50\n92 -59 14 -10 32 -20 40 -24 20 -9 325 -209 375 -246 22 -16 52 -36 65 -43 14\n-7 39 -23 57 -35 51 -37 57 -35 223 102 96 79 128 105 327 268 174 143 330\n273 412 342 25 22 113 94 194 160 l149 120 -6 42 c-5 38 -60 237 -121 438 -14\n44 -43 147 -65 229 -23 82 -44 154 -47 160 -16 26 -359 403 -497 546 -63 65\n-579 620 -716 770 -52 57 -129 140 -171 184 -42 45 -124 133 -184 196 -116\n124 -133 139 -139 118z M8063 9503 c-26 -22 -156 -162 -382 -408 -211 -230\n-383 -415 -511 -550 -52 -55 -169 -181 -260 -279 -91 -99 -181 -196 -200 -216\n-19 -20 -73 -79 -120 -130 -47 -52 -113 -124 -147 -161 -43 -47 -65 -80 -73\n-110 -6 -24 -18 -69 -27 -99 -9 -30 -19 -68 -23 -85 -26 -98 -131 -467 -144\n-503 -9 -24 -18 -64 -22 -90 l-6 -47 89 -72 c48 -39 143 -116 211 -171 67 -55\n151 -124 185 -154 34 -29 95 -80 136 -113 41 -32 96 -77 122 -99 46 -40 87\n-74 180 -152 25 -22 82 -67 126 -101 44 -35 87 -70 94 -79 8 -9 31 -28 53 -43\n21 -14 45 -30 52 -35 9 -7 31 3 72 32 33 23 64 42 70 42 5 0 17 9 27 20 10 11\n22 20 26 20 5 0 28 13 51 29 24 15 117 77 208 136 278 182 300 197 307 208 7\n12 -67 81 -112 102 -16 9 -59 38 -95 65 -36 28 -123 93 -195 145 -71 52 -155\n114 -187 137 -265 200 -400 298 -491 360 l-49 32 6 28 c3 16 72 160 152 321\n81 160 153 306 161 322 8 17 19 39 25 50 6 11 42 83 80 160 38 77 73 147 78\n155 5 8 74 144 152 303 79 158 146 287 149 287 4 0 10 -42 13 -92 4 -51 14\n-162 22 -246 l14 -154 -20 -28 c-11 -15 -20 -33 -20 -39 0 -6 -4 -19 -10 -29\n-5 -9 -26 -53 -46 -97 -53 -118 -92 -202 -129 -280 -18 -38 -41 -88 -50 -110\n-39 -89 -68 -154 -106 -231 -21 -44 -39 -84 -39 -87 0 -4 -16 -41 -35 -83 -19\n-41 -35 -81 -35 -89 0 -15 87 -95 103 -95 6 0 52 -31 101 -68 50 -37 132 -97\n181 -132 50 -35 122 -89 162 -120 39 -30 92 -68 117 -83 25 -16 93 -64 151\n-108 124 -94 129 -95 121 -31 -4 26 -20 227 -36 447 -17 220 -41 535 -55 700\n-13 165 -49 638 -81 1050 -31 413 -60 754 -64 758 -4 4 -16 0 -27 -10z M5070\n7919 c-19 -4 -231 -49 -470 -98 -239 -50 -445 -93 -457 -96 -33 -8 -33 -6 71\n-370 51 -182 126 -445 165 -585 86 -302 267 -943 356 -1260 35 -124 84 -299\n109 -390 l46 -164 0 -398 c0 -244 -4 -398 -9 -398 -9 0 -66 36 -328 206 -73\n48 -78 49 -100 17 -11 -15 -76 -129 -145 -253 -154 -277 -491 -875 -539 -958\nl-19 -33 19 -107 c96 -527 153 -830 159 -844 4 -10 53 -60 108 -110 56 -51\n154 -142 217 -201 l115 -108 289 77 c334 89 323 84 323 127 l0 33 -209 158\nc-115 87 -217 166 -225 175 -24 27 -137 503 -123 517 11 10 290 95 589 179\nl97 27 103 -27 c145 -38 148 -39 298 -83 164 -49 281 -83 298 -88 19 -5 15\n-45 -18 -183 -17 -69 -42 -174 -57 -233 l-26 -108 -96 -70 c-53 -39 -150 -112\n-216 -163 l-120 -92 -3 -36 c-4 -46 6 -53 103 -77 44 -11 174 -45 288 -76\nl208 -57 34 28 c18 15 119 108 223 206 l190 177 7 48 c7 45 86 476 142 766\nl26 140 -18 30 c-10 17 -30 54 -45 82 -15 28 -46 82 -67 120 -22 38 -93 164\n-158 279 -65 116 -155 275 -200 355 -45 80 -114 205 -154 278 -40 72 -77 132\n-82 132 -5 0 -41 -21 -80 -46 -40 -25 -79 -48 -87 -52 -27 -10 -145 -83 -184\n-114 -21 -16 -43 -28 -49 -26 -19 6 -12 775 7 845 8 29 21 78 29 108 8 30 21\n79 29 108 7 28 27 97 44 152 17 55 45 152 62 215 18 63 40 144 50 180 10 36\n37 130 59 210 22 80 48 174 59 210 11 36 32 110 47 165 15 55 47 168 70 250\n103 358 159 556 181 640 12 50 36 131 52 180 54 168 78 273 65 286 -6 6 -53\n19 -105 29 -51 10 -127 25 -168 34 -41 9 -109 23 -150 31 -41 7 -129 26 -195\n40 -66 14 -154 32 -195 40 -41 8 -91 19 -110 25 -40 12 -80 12 -130 -1z M4019\n6437 c-293 -244 -806 -666 -881 -724 -32 -24 -58 -50 -58 -56 1 -14 82 -68\n1363 -904 95 -62 175 -113 180 -113 4 0 7 66 7 148 l-1 147 -44 160 c-25 88\n-63 223 -84 300 -38 132 -122 433 -261 930 -33 121 -64 223 -68 227 -4 4 -73\n-48 -153 -115z M5986 6273 c-42 -153 -86 -307 -96 -343 -18 -60 -112 -398\n-231 -822 l-49 -177 0 -146 c0 -117 3 -146 13 -143 8 2 127 77 265 168 139 91\n311 203 382 250 71 47 301 197 510 334 209 136 380 254 380 260 0 7 -30 37\n-67 67 -37 30 -162 132 -278 228 -115 95 -304 251 -420 346 -115 95 -232 191\n-260 214 -27 22 -55 41 -60 41 -6 0 -46 -125 -89 -277z M1862 6108 c-5 -7 -25\n-44 -44 -83 -76 -155 -607 -1208 -651 -1290 -6 -11 -23 -47 -39 -80 -16 -33\n-33 -68 -38 -77 -11 -19 -38 -73 -115 -229 -26 -53 -44 -102 -41 -108 8 -13\n49 12 101 60 17 15 60 52 97 81 110 87 331 270 361 300 16 16 56 49 90 75 34\n26 89 71 122 101 33 30 70 58 83 63 12 5 22 12 22 17 0 5 38 39 85 76 47 37\n139 113 204 169 65 56 146 125 181 152 34 28 108 88 164 135 55 47 118 98 139\n114 50 38 47 58 -10 92 -27 15 -114 72 -195 126 -80 54 -148 98 -151 98 -3 0\n-79 50 -170 110 -173 115 -178 118 -195 98z M8320 6098 c-19 -12 -127 -82\n-240 -156 -113 -75 -245 -161 -295 -193 -140 -91 -165 -108 -165 -117 0 -5 39\n-42 87 -83 83 -70 127 -107 261 -216 113 -92 378 -313 428 -357 28 -25 89 -75\n135 -112 46 -37 111 -90 144 -119 88 -77 239 -203 310 -260 116 -93 197 -160\n246 -202 46 -39 79 -54 79 -35 0 13 -233 485 -515 1042 -29 58 -85 170 -125\n250 -40 80 -76 152 -80 160 -5 8 -15 29 -23 45 -32 68 -180 351 -189 363 -14\n16 -17 15 -58 -10z M2845 5468 c-3 -7 -4 -256 -3 -553 l3 -540 62 -40 c58 -39\n507 -314 744 -456 60 -36 115 -71 121 -77 23 -23 46 -12 73 36 268 476 376\n675 369 682 -5 4 -162 38 -349 75 -187 36 -350 71 -362 75 -17 7 -62 87 -168\n300 l-146 291 -157 103 c-86 56 -163 106 -170 110 -7 4 -14 2 -17 -6z M7221\n5371 l-164 -108 -141 -275 c-160 -311 -170 -328 -194 -328 -28 0 -686 -132\n-695 -140 -4 -3 52 -114 126 -246 222 -400 272 -484 284 -484 6 0 49 23 95 52\n46 28 173 106 283 173 110 67 254 154 319 195 66 40 129 78 140 85 12 6 45 26\n74 45 l52 33 0 548 c0 301 -3 550 -8 553 -4 2 -81 -44 -171 -103z M7665 5239\nc-3 -8 -6 -241 -8 -519 l-2 -505 -145 -88 c-234 -144 -664 -404 -807 -490 -73\n-43 -133 -83 -133 -88 0 -5 43 -87 96 -182 53 -95 97 -183 97 -197 0 -14 -17\n-113 -37 -220 -20 -107 -43 -233 -52 -280 -8 -47 -21 -107 -29 -135 -7 -27\n-20 -95 -29 -150 -9 -55 -31 -172 -47 -260 -17 -88 -37 -198 -46 -245 -8 -47\n-26 -135 -40 -197 -37 -167 -17 -178 75 -40 66 100 140 200 170 232 11 11 27\n36 37 55 9 19 34 58 55 85 55 75 148 203 210 290 30 42 82 112 115 155 33 44\n68 90 77 103 17 25 36 32 198 78 140 39 234 67 450 132 118 36 276 84 350 105\n349 103 390 116 390 122 0 4 -80 42 -177 85 -388 170 -402 178 -346 191 15 4\n44 14 63 24 78 37 151 71 260 121 63 28 152 69 198 91 46 21 104 47 130 57 26\n11 92 40 147 66 55 26 156 72 225 102 153 68 217 100 225 112 3 5 -90 89 -207\n186 -117 97 -260 216 -318 265 -196 164 -735 613 -840 699 -57 47 -140 117\n-185 155 -44 38 -88 76 -97 84 l-18 15 -5 -14z M2408 5113 c-189 -158 -237\n-197 -297 -248 -154 -129 -480 -400 -626 -520 -370 -303 -585 -487 -579 -496\n6 -11 162 -87 243 -119 28 -11 93 -40 144 -64 208 -98 268 -126 273 -126 3 0\n51 -21 107 -46 56 -25 120 -54 142 -64 105 -47 166 -75 235 -109 42 -21 88\n-41 103 -45 15 -3 27 -10 27 -15 0 -9 -90 -54 -190 -96 -36 -15 -87 -37 -115\n-50 -27 -12 -88 -39 -135 -60 -87 -38 -108 -51 -99 -60 3 -2 151 -48 330 -101\n418 -124 445 -132 502 -149 122 -38 159 -49 262 -76 220 -58 305 -92 305 -122\n0 -5 26 -44 58 -86 32 -42 79 -109 106 -148 26 -40 52 -75 57 -79 6 -3 26 -29\n45 -58 18 -28 46 -68 61 -88 16 -21 69 -95 118 -164 50 -69 108 -149 131 -178\n22 -28 43 -56 45 -62 2 -6 24 -38 49 -72 66 -91 87 -79 55 31 -8 29 -23 108\n-34 177 -25 156 -72 408 -112 605 -17 83 -42 209 -55 280 -13 72 -38 199 -54\n283 -39 198 -39 189 27 306 31 56 73 132 95 169 21 38 38 75 38 82 0 8 -87 66\n-192 130 -106 65 -352 214 -545 332 l-353 215 0 509 c0 298 -4 509 -9 509 -5\n0 -78 -57 -163 -127z M2307 2523 c-6 -9 14 -77 24 -87 2 -3 47 -90 98 -193 51\n-103 99 -199 107 -213 16 -29 136 -273 153 -310 28 -63 87 -164 97 -167 6 -2\n47 30 90 72 43 41 85 75 92 75 8 0 48 -23 90 -52 462 -312 582 -387 582 -362\n0 9 -82 127 -122 175 -21 25 -38 49 -38 54 0 5 -9 18 -20 30 -12 12 -35 45\n-53 73 -18 28 -71 102 -118 164 -47 62 -99 133 -114 158 -15 25 -40 59 -54 76\n-31 37 -117 156 -171 239 -63 97 -89 121 -150 138 -30 8 -134 40 -231 70 -189\n59 -254 74 -262 60z M7855 2515 c-22 -7 -96 -29 -165 -49 -333 -95 -310 -83\n-397 -216 -31 -47 -75 -107 -98 -135 -22 -27 -54 -70 -70 -94 -91 -134 -138\n-198 -205 -287 -41 -54 -78 -107 -82 -117 -4 -10 -38 -56 -75 -103 -198 -250\n-205 -285 -34 -170 117 78 111 73 261 170 47 30 108 71 135 91 28 19 74 52\n104 72 l54 36 80 -82 c43 -45 84 -80 90 -78 10 3 77 116 98 167 6 14 20 43 31\n65 11 22 43 84 70 137 27 54 54 100 59 104 5 3 9 15 9 28 0 12 4 26 9 32 11\n11 221 426 221 437 0 11 -50 7 -95 -8z M6076 1614 c-108 -98 -153 -133 -165\n-128 -9 4 -124 35 -257 69 -133 34 -266 70 -298 79 -230 67 -212 66 -411 11\n-263 -73 -587 -157 -620 -162 l-30 -4 -110 106 c-120 115 -173 160 -180 153\n-6 -6 113 -668 125 -695 7 -17 140 -88 504 -270 l495 -247 238 117 c131 65\n256 128 278 139 22 12 138 70 257 130 173 86 219 113 222 131 3 12 12 63 20\n112 9 50 20 115 26 145 6 30 24 132 40 225 16 94 32 182 34 198 9 46 -13 32\n-168 -109z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>"}, "04_angular_x": {"viewBox": "0 0 1024 1024", "inner": "<path d=\"M2020 9307 c-14 -6 -72 -32 -128 -59 -57 -26 -107 -48 -111 -48 -4 0\n-27 -10 -52 -21 -238 -114 -357 -169 -365 -169 -3 0 -56 -25 -119 -55 -62 -30\n-117 -55 -123 -55 -16 0 -34 -28 -43 -68 -4 -20 -24 -95 -43 -167 -20 -71 -45\n-168 -56 -215 -24 -98 -32 -129 -59 -225 -10 -38 -31 -118 -46 -176 l-27 -106\n105 -214 c58 -118 159 -322 224 -454 65 -132 123 -240 130 -240 13 0 166 132\n173 150 3 7 31 36 63 65 68 62 69 70 17 170 -22 41 -49 95 -60 120 -11 25 -24\n52 -30 60 -5 8 -19 35 -31 60 -11 25 -25 52 -30 60 -5 8 -30 58 -56 110 -63\n130 -63 124 14 415 13 50 31 115 40 145 8 30 21 80 27 110 l12 55 44 22 c60\n29 138 63 146 63 4 0 36 14 71 30 34 17 69 30 76 30 7 0 17 4 22 9 13 11 146\n61 164 61 7 0 46 -28 86 -62 39 -35 136 -117 215 -183 79 -66 178 -150 219\n-188 51 -45 83 -66 97 -65 23 3 394 344 394 363 0 6 -19 25 -42 42 -59 44 -91\n68 -258 194 -80 60 -167 125 -195 144 -27 19 -92 67 -142 107 -51 40 -107 83\n-125 96 -18 12 -58 40 -88 62 -58 42 -70 45 -110 27z M8120 9288 c-25 -18 -55\n-40 -67 -48 -12 -8 -56 -42 -99 -75 -42 -33 -109 -83 -148 -112 -105 -77 -185\n-136 -332 -248 -73 -55 -151 -113 -173 -129 -51 -37 -51 -45 2 -91 23 -21 108\n-100 189 -177 80 -76 154 -138 164 -138 17 0 60 33 149 114 28 25 55 45 60 46\n6 0 21 13 35 29 27 31 317 277 354 300 l24 15 53 -21 c83 -32 348 -142 405\n-168 l50 -23 17 -59 c45 -156 58 -206 81 -298 13 -55 32 -125 41 -155 26 -83\n18 -105 -139 -420 -80 -161 -146 -299 -146 -308 0 -17 273 -292 290 -292 11 0\n53 63 73 111 24 59 71 153 82 169 7 8 18 31 25 50 8 19 29 61 47 93 18 33 33\n63 33 68 0 5 46 100 101 212 l102 202 -20 85 c-11 47 -46 184 -78 305 -31 121\n-75 292 -97 380 -37 144 -57 195 -78 195 -4 0 -59 24 -121 54 -119 56 -138 64\n-309 141 -58 26 -121 55 -140 65 -19 9 -46 22 -60 28 -14 7 -81 37 -150 68\n-162 73 -165 73 -220 32z M3875 8635 c-27 -7 -75 -19 -105 -28 -84 -24 -155\n-43 -270 -72 -58 -15 -141 -38 -185 -51 l-80 -24 -70 -67 c-38 -37 -106 -101\n-151 -143 -44 -41 -145 -136 -225 -211 -79 -75 -171 -160 -204 -189 -33 -30\n-114 -106 -180 -170 -66 -65 -158 -153 -205 -196 -47 -43 -155 -146 -240 -229\n-390 -379 -551 -536 -630 -615 l-85 -85 -43 -125 c-24 -69 -47 -138 -52 -155\n-4 -16 -25 -75 -45 -130 -20 -55 -45 -129 -55 -165 -10 -36 -80 -247 -155\n-470 -75 -223 -177 -524 -227 -670 l-89 -265 19 -50 c21 -51 141 -370 322\n-850 157 -418 290 -770 401 -1062 56 -148 123 -324 148 -392 l46 -123 60 -32\nc33 -18 112 -60 175 -93 211 -112 845 -449 865 -461 17 -10 607 -322 1165\n-617 102 -53 196 -104 210 -113 14 -9 43 -26 65 -38 22 -11 85 -46 141 -76 55\n-31 164 -89 243 -129 139 -73 236 -123 436 -228 165 -87 179 -95 195 -107 26\n-19 65 -24 86 -10 17 12 182 100 406 216 91 48 202 106 333 176 44 24 109 57\n145 75 36 18 71 37 79 43 22 18 105 63 536 292 226 119 433 229 460 244 70 38\n186 99 605 320 201 106 466 247 590 313 124 66 263 140 310 165 47 24 91 50\n98 56 11 11 87 200 152 381 16 44 70 188 120 320 50 132 163 429 250 660 87\n231 174 461 193 510 19 50 79 207 133 350 l97 260 -78 230 c-105 310 -396\n1181 -428 1280 -14 44 -54 159 -88 255 -33 96 -63 185 -66 197 -3 12 -107 120\n-231 240 -320 309 -517 500 -577 558 -28 28 -138 133 -245 235 -107 102 -213\n203 -235 225 -22 22 -70 67 -106 100 -36 33 -122 114 -190 180 -364 352 -414\n394 -495 414 -22 6 -66 17 -99 26 -33 9 -78 20 -100 25 -22 5 -71 18 -110 29\n-256 75 -346 92 -383 71 -15 -8 -364 -110 -502 -146 -30 -8 -102 -29 -160 -46\n-58 -16 -114 -32 -125 -35 -34 -8 -197 -54 -262 -75 l-62 -19 -163 46 c-90 26\n-192 55 -228 66 -36 10 -135 39 -220 63 -85 24 -202 58 -260 76 -280 83 -296\n86 -375 65z m-1080 -2313 c77 -27 340 -123 585 -212 245 -89 533 -194 640\n-233 107 -38 199 -74 205 -78 19 -18 75 -9 117 20 24 16 76 46 116 67 187 99\n218 116 232 128 13 12 56 35 255 140 33 18 82 45 108 60 54 32 103 31 141 -2\n12 -10 37 -25 56 -35 93 -45 310 -163 347 -188 23 -16 44 -29 47 -29 9 0 251\n-133 275 -152 40 -30 50 -28 361 89 52 19 149 55 215 78 118 42 232 83 630\n230 110 40 241 87 290 105 50 17 112 40 139 51 27 10 55 19 62 19 16 0 19 -21\n5 -36 -5 -5 -37 -76 -71 -159 -34 -82 -85 -204 -114 -270 -29 -66 -62 -140\n-72 -164 l-19 -43 -229 -112 c-437 -212 -610 -301 -620 -318 -11 -18 -2 -64\n36 -188 10 -36 30 -112 43 -170 13 -58 30 -130 39 -160 9 -30 32 -122 52 -205\n20 -82 49 -195 64 -250 15 -55 40 -149 54 -210 29 -124 60 -245 81 -320 7 -27\n36 -144 64 -260 28 -115 58 -232 66 -260 8 -27 19 -75 26 -105 6 -30 18 -74\n26 -97 l14 -42 -36 -93 c-20 -51 -79 -208 -131 -348 -53 -140 -123 -327 -156\n-415 -34 -88 -69 -182 -78 -210 -21 -61 -29 -63 -122 -30 -80 29 -80 29 -453\n155 -143 48 -352 120 -465 160 -113 39 -271 95 -352 123 l-148 51 -77 -27\nc-43 -14 -130 -45 -193 -68 -63 -22 -205 -72 -315 -111 -110 -38 -238 -83\n-285 -99 -47 -17 -105 -36 -130 -44 -25 -7 -82 -27 -128 -44 -46 -17 -91 -31\n-100 -31 -9 0 -54 -15 -99 -34 -83 -34 -180 -62 -189 -54 -4 5 -137 352 -169\n443 -8 22 -31 83 -51 135 -37 98 -98 261 -160 433 l-36 99 47 196 c26 109 51\n213 57 232 5 19 16 60 23 90 30 126 128 519 141 565 33 117 78 290 123 470 16\n66 44 174 61 240 17 66 40 158 51 205 11 47 31 127 46 178 l26 93 -22 23 c-12\n13 -34 26 -49 29 -15 3 -53 22 -86 41 -32 20 -62 36 -66 36 -5 0 -44 17 -87\n39 -238 118 -452 221 -459 221 -18 1 -97 61 -108 82 -7 13 -23 50 -36 83 -13\n33 -41 95 -62 137 -21 43 -38 81 -38 84 0 3 -6 20 -14 37 -8 18 -29 66 -46\n107 -17 41 -40 94 -51 117 -24 54 -25 77 -1 70 9 -3 80 -28 157 -55z M5075\n5900 c-16 -10 -93 -54 -170 -96 -77 -43 -158 -88 -180 -100 -22 -13 -89 -50\n-150 -83 -60 -32 -186 -102 -280 -155 -93 -52 -182 -101 -196 -109 l-26 -15\n-46 -183 c-25 -101 -90 -362 -145 -579 -56 -217 -142 -557 -192 -755 -50 -198\n-116 -457 -146 -576 l-54 -216 33 -89 c19 -49 83 -219 142 -379 59 -159 113\n-296 120 -303 l12 -13 184 66 c101 37 261 93 354 126 164 58 523 186 595 212\nl35 13 3 196 2 196 -142 84 c-375 223 -548 331 -548 341 0 7 -11 133 -25 281\n-14 148 -21 274 -16 280 43 56 281 344 292 353 8 6 137 20 300 33 l287 22 293\n-22 c162 -12 297 -24 300 -28 46 -48 299 -367 299 -375 -1 -48 -50 -536 -55\n-549 -6 -14 -54 -45 -247 -159 -225 -133 -417 -251 -427 -263 -8 -9 -11 -71\n-9 -201 l3 -188 165 -58 c91 -31 293 -103 450 -159 564 -202 558 -200 568\n-187 5 7 28 64 52 127 23 63 64 171 91 240 26 69 71 187 99 263 l52 138 -15\n62 c-8 34 -58 233 -111 442 -53 209 -177 699 -276 1089 -98 390 -184 714 -192\n721 -7 7 -105 64 -218 126 -113 61 -261 143 -330 182 -69 38 -161 89 -205 112\n-44 24 -125 68 -180 99 -112 62 -109 62 -150 36z\" fill=\"currentColor\" transform=\"translate(0,1024) scale(0.1,-0.1)\"/>"}};
  var BRAND = { pack: "02_lynx", color: "#0b84ff", inner: "", colorInner: "", viewBox: "", recolorLogo: true, ready: false, tried: false };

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
      BRAND.viewBox = cached.viewBox || "0 0 1024 1024";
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
      BRAND.viewBox = cached.viewBox || "0 0 1024 1024";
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
          return fetch("/brand/loading_" + BRAND.pack + ".json?v=3", { cache: "no-cache" })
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
            BRAND.viewBox = res.json.viewBox || "0 0 1024 1024";
            writeCachedBrandSvg(BRAND.pack, res.json);
          } else if (res && res.svg) {
            var mono = normalizeSvg(res.svg);
            BRAND.inner = validLogoInner(mono) ? mono : "";
            BRAND.viewBox = svgViewBox(res.svg) || "0 0 1024 1024";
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

  /* fix4: при перекраске логотип рисуется НЕ плоским моно-контуром
   * (у рыси/совы он был только самой тёмной гранью — абстрактный знак),
   * а цветовыми гранями, перекрашенными в оттенки акцента по тем же
   * порогам яркости, что brand_logo.js recolorFill(). Так рысь читается
   * рысью в любом выбранном цвете. Моно остаётся фолбэком, пока
   * colorInner не подгрузился. */
  function recolorInner(inner, accent) {
    var safeAccent = /^#[0-9a-fA-F]{3,8}$|^rgba?\([\d.,\s%\/]+\)$/.test(String(accent || "").trim()) ? String(accent).trim() : "#0b84ff";
    return String(inner).replace(/fill="(#[0-9a-fA-F]{6})"/g, function (_m, hex) {
      var r = parseInt(hex.slice(1, 3), 16);
      var g = parseInt(hex.slice(3, 5), 16);
      var b = parseInt(hex.slice(5, 7), 16);
      var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      var mix = lum < 0.16 ? "color-mix(in srgb," + safeAccent + " 25%,#000)"
        : lum > 0.68 ? "color-mix(in srgb," + safeAccent + " 28%,#fff)"
        : lum < 0.42 ? "color-mix(in srgb," + safeAccent + " 65%,#000)"
        : safeAccent;
      return 'style="fill:' + mix + '"';
    });
  }

  function brandLogoMarkup() {
    var isRecolor = BRAND.recolorLogo && BRAND.color;
    var content;
    if (isRecolor && validLogoInner(BRAND.colorInner)) {
      content = recolorInner(BRAND.colorInner, BRAND.color);
    } else if (!isRecolor && validLogoInner(BRAND.colorInner)) {
      content = BRAND.colorInner;
    } else {
      content = BRAND.inner;
    }
    if (!validLogoInner(content)) return "";
    return '<svg class="agy-load__logo" viewBox="' + (BRAND.viewBox || "0 0 1024 1024") +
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
    /* Первый кадр до загрузки JSON/кэша: моно-контур ВЫБРАННОГО пака,
     * вшитый синхронно выше. Старый шестиугольник Antigravity здесь
     * мелькал при запуске и смене ядра, пока fetch не подтягивал логотип. */
    var emb = EMBEDDED_MONO[BRAND.pack] || EMBEDDED_MONO["02_lynx"];
    return '<svg class="agy-load__logo" viewBox="' + emb.viewBox +
      '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + emb.inner + '</svg>';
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
        '<span class="agy-load__meta">CORE // 127.0.0.1:48175</span></div>' +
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
  var _lastRestartWrite = 0;
  function updateRestartFlag(mutate, force) {
    var now = Date.now();
    if (!force && now - _lastRestartWrite < 500) return;
    _lastRestartWrite = now;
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
    clearInterval(timers.steps);
    clearInterval(timers.tip);
    clearTimeout(timers.guard);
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

  /* Прогрев кэша активного пака сразу при загрузке скрипта (не дожидаясь
   * show()): к моменту смены ядра контур уже в localStorage. При смене
   * логотипа в настройках — перечитать пак и обновить видимый экран. */
  try { loadBrand(); } catch (e) {}
  try {
    window.addEventListener("agy:brand-changed", function (ev) {
      var d = (ev && ev.detail) || {};
      if (d.pack && d.pack !== BRAND.pack) {
        BRAND.pack = String(d.pack);
        BRAND.inner = ""; BRAND.colorInner = ""; BRAND.ready = false; BRAND.tried = false;
        var cached = readCachedBrandSvg(BRAND.pack);
        if (cached && (cached.inner || cached.colorInner)) {
          BRAND.inner = validLogoInner(cached.inner) ? cached.inner : "";
          BRAND.colorInner = validLogoInner(cached.colorInner) ? cached.colorInner : "";
          BRAND.viewBox = cached.viewBox || "0 0 1024 1024";
          BRAND.ready = true;
        }
      }
      if (d.color) BRAND.color = String(d.color);
      if (d.recolorLogo !== undefined) BRAND.recolorLogo = d.recolorLogo !== false;
      if (!BRAND.ready) loadBrand();
      if (el) {
        var wrap = el.querySelector(".agy-load__logo-wrap");
        if (wrap) wrap.innerHTML = brandLogoMarkup() || fallbackGlyph();
        applyAccent();
      }
    });
  } catch (e) {}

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
