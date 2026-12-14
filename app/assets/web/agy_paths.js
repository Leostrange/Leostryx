/* Leostryx — кликабельные пути в чате.
 *
 * Агент часто пишет пути к файлам («/sdcard/Download/app.apk», ссылки вида
 * [app.apk](file:///storage/emulated/0/...), кнопки-пилюли с data-uri или пути в code-блоках).
 * По клику на такой путь открываем карточку:
 * - «Открыть папку» (DocumentsUI сразу в нужном каталоге через AgyTools.openPath);
 * - «Установить APK» (системный установщик через AgyTools.installApk);
 * - «Копировать».
 *
 * Поддерживает:
 * - элементы React с data-uri / data-file-uri (кнопки inline-pill, чипы, карточки);
 * - прямые ссылки <a> с href="file://..." или href="/..." (с декодированием %20 и пробелов);
 * - блоки кода <code> с путями (включая пробелы в именах каталогов);
 * - элементы с data-path / title;
 * - пути в тексте в кавычках, скобках, бэктиках или с расширениями (.apk, .zip и т.д.);
 * - симлинки (/sdcard/ -> /storage/emulated/0/);
 * - пути с пробелами («/storage/emulated/0/Leostryx Projects/...»);
 * - перехват событий на ранней фазе (capture) pointerdown, touchstart и click,
 *   а также прямой хук __agyPaths.handleFileUri для защиты от всплытия окна артефактов.
 */
(function () {
  "use strict";
  if (window.__agyPaths && window.__agyPaths.__installed) return;

  var T = function (ru, en) {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru" ? ru : en;
      }
    } catch (e) {}
    return ru;
  };

  var TRAILING = /[,.;:!?]+$/;
  var KNOWN_EXTS = "\\.(?:apk|idsig|zip|tar|gz|txt|log|sh|py|md|json|dex|so|png|jpg|jpeg|webp|mp4|mov|mkv|webm|aar|jar)\\b";

  var CSS = [
    ".agy-path-sheet{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;",
    "justify-content:center;background:color-mix(in srgb,#000 48%,transparent);",
    "opacity:0;transition:opacity .16s ease;",
    "--agy-card:var(--card,#191919);--agy-fg:var(--foreground,#cccccc);",
    "--agy-border:var(--card-border,var(--border,#222222));",
    "--agy-accent:var(--primary,#007acc);--agy-accent-fg:var(--primary-foreground,#ffffff);",
    "--agy-muted:var(--muted,#151515);--agy-muted-fg:var(--muted-foreground,#6e6e6e);",
    "--agy-secondary:var(--secondary,#272727)}",
    ".agy-path-sheet.in{opacity:1}.agy-path-sheet.out{opacity:0}",
    ".agy-path-card{width:min(680px,94vw);margin:0 0 84px;padding:16px;border-radius:16px;",
    "background:var(--agy-card);color:var(--agy-fg);border:1px solid var(--agy-border);",
    "box-shadow:0 24px 70px rgba(0,0,0,.42);font-family:var(--font-family,system-ui,-apple-system,sans-serif)}",
    ".agy-path-label{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--agy-accent);margin-bottom:8px}",
    ".agy-path-value{font-family:'JetBrains Mono','SFMono-Regular',ui-monospace,Menlo,Consolas,monospace;",
    "font-size:12.5px;line-height:1.45;word-break:break-all;color:var(--agy-fg);background:var(--agy-muted);",
    "border:1px solid var(--agy-border);border-radius:10px;padding:10px 12px;margin-bottom:12px}",
    ".agy-path-row{display:flex;flex-wrap:wrap;gap:8px}",
    ".agy-path-btn{flex:1 1 140px;padding:10px 14px;border-radius:10px;cursor:pointer;font:inherit;",
    "font-size:13px;border:1px solid var(--agy-border);background:var(--agy-secondary);color:var(--agy-fg);",
    "transition:filter .15s ease,background .15s ease}",
    ".agy-path-btn:hover{filter:brightness(1.08)}",
    ".agy-path-btn--primary{background:var(--agy-accent);color:var(--agy-accent-fg);border-color:transparent}",
    ".agy-path-btn--ghost{flex:0 1 auto;background:transparent;color:var(--agy-muted-fg)}",
    ".agy-path-hint{margin-top:9px;font-size:11px;line-height:1.45;color:var(--agy-muted-fg)}",
    ".agy-path-flash{position:fixed;left:50%;bottom:120px;transform:translateX(-50%);z-index:2147483001;",
    "max-width:86vw;padding:10px 14px;border-radius:12px;background:var(--card,#191919);",
    "color:var(--foreground,#cccccc);border:1px solid var(--card-border,var(--border,#222222));",
    "box-shadow:0 12px 40px rgba(0,0,0,.4);font-family:var(--font-family,system-ui,sans-serif);font-size:13px;line-height:1.4}",
    ".agy-err-code{max-height:42vh;overflow:auto;margin:0 0 12px;padding:8px 0;border-radius:10px;",
    "background:var(--agy-muted);border:1px solid var(--agy-border);font-family:'JetBrains Mono','SFMono-Regular',ui-monospace,Menlo,Consolas,monospace;font-size:12px;line-height:1.45}",
    ".agy-err-line{display:flex;gap:10px;padding:1px 10px;white-space:pre}",
    ".agy-err-line.hit{background:color-mix(in srgb,var(--agy-accent) 22%,transparent);font-weight:600}",
    ".agy-err-num{min-width:36px;text-align:right;opacity:.55;user-select:none;flex:none}"
  ].join("");

  var sheet = null;

  function styleOnce() {
    if (document.getElementById("agy-path-style")) return;
    var st = document.createElement("style");
    st.id = "agy-path-style";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function clean(path) {
    if (!path) return "";
    var p = String(path).trim();

    // Извлечение пути из markdown-ссылок: [label](file://...) или [label](/storage/...)
    var md = p.match(/\((file:\/\/[^)]+|\/(?:sdcard|storage|data|root|mnt|system)[^)]+)\)/i);
    if (md) p = md[1];

    p = p.replace(/^[`"'«(\[{]+/, "").replace(/[`"'»)\].}]+$/, "");
    p = p.replace(TRAILING, "");
    // Удаляем zero-width / невидимые символы
    p = p.replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, "");
    p = p.trim();

    if (/^file:\/\//i.test(p)) {
      p = p.replace(/^file:\/\/(?:localhost)?\/?/i, "/");
      p = p.split(/[?#]/)[0];
      try { p = decodeURIComponent(p); } catch (e) { try { p = decodeURI(p); } catch (e2) {} }
    } else {
      p = p.split(/[?#]/)[0];
    }

    if (/%[0-9a-fA-F]{2}/.test(p)) {
      try { p = decodeURIComponent(p); } catch (e) {}
    }

    p = p.replace(/^[`"'«(\[{]+/, "").replace(/[`"'»)\].}]+$/, "");
    p = p.replace(TRAILING, "");
    p = p.trim();

    // Гарантируем начальный слэш для известных корней файловой системы Android
    if (/^(?:sdcard|storage|data|root|mnt|system)\b/i.test(p)) {
      p = "/" + p;
    }
    return p;
  }

  function isApk(path) {
    if (!path) return false;
    var p = clean(path);
    return /\.apk($|[?#])/i.test(p);
  }

  function isLikelyPath(str) {
    if (!str) return false;
    return isApk(str);
  }

  function isInternalBrainArtifact(path) {
    if (!path) return false;
    var p = clean(path);
    // APK никогда не является внутренним артефактом IDE
    if (isApk(p)) return false;
    // Внутренние артефакты диалога (отчёты, планы) живут в brain/ и должны открываться в просмотрщике IDE
    if (/\/brain\/[^\/]+\/[^\/]+\.(?:md|json|txt|html)$/i.test(p) || /\/static\/artifacts\//i.test(p)) {
      return true;
    }
    return false;
  }

  function normalizeSymlink(path) {
    var p = clean(path);
    // /sdcard/ on Android is a symlink to /storage/emulated/0/
    if (/^\/sdcard\b/i.test(p)) {
      return "/storage/emulated/0" + p.slice(7);
    }
    return p;
  }

  function resolveAbsolutePath(path) {
    if (!path) return "";
    var p = clean(path);
    if (!p) return "";
    p = normalizeSymlink(p);
    // Если путь уже абсолютный к известному корню Android
    if (/^\/(?:storage|sdcard|data|root|mnt|system)\b/i.test(p)) {
      return p;
    }
    // Если путь относительный (например dist/signed/Leostryx-3.1.14-bypass.apk)
    var cleanRel = p.replace(/^\.?\//, "");
    var proj = "";
    try { proj = (localStorage.getItem("agyProjectPath") || "").replace(/\/+$/, ""); } catch (_) {}
    var baseRepo = proj || "/storage/emulated/0/Leostryx Projects/Leostryx-repo";
    return baseRepo + "/" + cleanRel;
  }

  function isAllowedChatTarget(target) {
    if (!target) return false;
    // 1. Исключаем саму всплывающую карточку
    if (target.closest && target.closest(".agy-path-sheet")) return false;

    // 2. Исключаем вкладки, кнопки закрытия вкладок, панель артефактов/файлов, навигацию и диалоги
    var excluded = target.closest && target.closest(
      '[role="tab"], [role="tablist"], [data-testid*="tab"], .tab, ' +
      'button[aria-label*="close" i], button[aria-label*="Close" i], button[title*="close" i], button[title*="Close" i], ' +
      '[data-aux-pane-open], [data-testid="aux-pane"], [class*="aux-pane"], [class*="auxPane"], [class*="artifact-view"], ' +
      'header, nav, [role="dialog"], [role="menu"]'
    );
    if (excluded) return false;

    // 3. Разрешаем строго внутри области сообщений чата
    var inChat = target.closest && target.closest(
      '[data-testid="conversation-view"], [data-turn-content], [data-testid="virtuoso-scroller"], ' +
      '[data-testid="virtuoso-item-list"], [data-testid="conversation-turn"], .conversation-view, [class*="conversation-view"]'
    );
    return !!inChat;
  }

  function extractFromElement(el) {
    if (!el) return "";
    var target = el.nodeType === 3 ? el.parentElement : el;
    if (!target || !isAllowedChatTarget(target)) return "";

    // Всплывающее окно предназначено ТОЛЬКО для APK-файлов (открытие папки с APK и установка APK).
    // Все остальные файлы (исходники, логи, тексты, markdown) должны открываться
    // во встроенном просмотрщике файлов / IDE, как обычно.

    // 1. Поиск элементов с data-uri / data-file-uri / data-path
    var pill = target.closest ? target.closest("[data-uri], [data-file-uri], [data-path]") : null;
    if (pill) {
      var val = pill.getAttribute("data-uri") ||
                pill.getAttribute("data-file-uri") ||
                pill.getAttribute("data-path") || "";
      var cVal = clean(val);
      if (cVal && isApk(cVal)) return cVal;
    }

    // 2. Ближайшая ссылка a[href]
    var a = target.closest ? target.closest("a[href]") : null;
    if (a) {
      var href = a.getAttribute("href") || "";
      var cHref = clean(href);
      if (cHref && isApk(cHref)) return cHref;
      var aText = clean(a.textContent || "");
      if (aText && isApk(aText)) return aText;
    }

    // 3. Ближайший элемент с title (часто хранит полный путь к файлу)
    var titled = target.closest ? target.closest("[title]") : null;
    if (titled) {
      var t = titled.getAttribute("title") || "";
      var cT = clean(t);
      if (cT && isApk(cT)) return cT;
    }

    // 4. Ближайший блок <code>
    var code = target.closest ? target.closest("code") : null;
    if (code) {
      var codeText = clean(code.textContent || "");
      if (codeText && isApk(codeText)) return codeText;
    }

    // 5. Ближайшая кнопка-пилюля или контекстный элемент
    var mention = target.closest ? target.closest(".inline-pill, .context-scope-mention, [data-quotable-inline]") : null;
    if (mention) {
      var mUri = mention.getAttribute("data-uri") || mention.getAttribute("data-file-uri") || mention.getAttribute("title") || "";
      var cmUri = clean(mUri);
      if (cmUri && isApk(cmUri)) return cmUri;
      var mText = clean(mention.textContent || "");
      if (mText && isApk(mText)) return mText;
    }

    return "";
  }

  function extractFromTextNode(node, offset) {
    if (!node || node.nodeType !== 3) return "";
    var text = node.nodeValue || "";
    if (!text || !/\.apk\b/i.test(text)) return "";

    // 1. Пути к APK в кавычках, скобках или бэктиках
    var quoteRe = /[`"'«(\[{](\/(?:sdcard|storage|data|root|mnt|system)\/[^`"'»)\].\n\r]+?\.apk)[`"'»)\].}]/gi;
    var m;
    while ((m = quoteRe.exec(text))) {
      var qStart = m.index, qEnd = m.index + m[0].length;
      if (offset >= qStart && offset <= qEnd) {
        return clean(m[1]);
      }
    }

    // 2. Любой абсолютный путь к APK
    var apkRe = /\/(?:sdcard|storage|data|root|mnt|system)\/[^\n\r"';<>()[\]{}*?]+?\.apk\b/gi;
    while ((m = apkRe.exec(text))) {
      var aStart = m.index, aEnd = m.index + m[0].length;
      if (offset >= aStart && offset <= aEnd) {
        return clean(m[0]);
      }
    }

    return "";
  }

  function pathAtPoint(x, y, target) {
    // Приоритет 1: проверка целевого элемента или элемента под координатами
    var el = target || (document.elementFromPoint ? document.elementFromPoint(x, y) : null);
    if (!isAllowedChatTarget(el)) return "";
    var fromEl = extractFromElement(el);
    if (fromEl) return fromEl;

    // Приоритет 2: каретка и текстовый узел под пальцем/курсором
    var node = null, offset = 0;
    try {
      if (document.caretRangeFromPoint) {
        var r = document.caretRangeFromPoint(x, y);
        if (r) { node = r.startContainer; offset = r.startOffset; }
      } else if (document.caretPositionFromPoint) {
        var p = document.caretPositionFromPoint(x, y);
        if (p) { node = p.offsetNode; offset = p.offset; }
      }
    } catch (e) {}

    if (node) {
      if (node.nodeType === 3) {
        if (node.parentElement) {
          var pEl = extractFromElement(node.parentElement);
          if (pEl) return pEl;
        }
        var fromText = extractFromTextNode(node, offset);
        if (fromText) return fromText;
      } else if (node.nodeType === 1) {
        var fromNode = extractFromElement(node);
        if (fromNode) return fromNode;
      }
    }

    // Приоритет 3: fallback на elementFromPoint
    if (document.elementFromPoint) {
      var el2 = document.elementFromPoint(x, y);
      if (el2 && el2 !== el) {
        var fromEl2 = extractFromElement(el2);
        if (fromEl2) return fromEl2;
      }
    }

    return "";
  }

  function copy(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function closeSheet() {
    if (!sheet) return;
    var s = sheet;
    sheet = null;
    if (typeof s.__agyDestroy === "function") { try { s.__agyDestroy(); } catch (_) {} }
    s.classList.add("out");
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 180);
  }

  function bridge(name) {
    try { return window.AgyTools && typeof window.AgyTools[name] === "function" ? window.AgyTools : null; } catch (e) { return null; }
  }

  function runTerm(cmd) {
    try {
      if (window.AgyTools && typeof window.AgyTools.start === "function") {
        window.AgyTools.start("termrun", utf8ToB64(cmd));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function openPath(path) {
    var rawPath = clean(path);
    var normPath = resolveAbsolutePath(rawPath);
    flash(T("Открываю папку в проводнике…", "Opening folder in file manager…"));

    // 1. Попытка через нативный мост AgyTools
    var b = bridge("openPath");
    if (b) {
      try { b.openPath(normPath); } catch (_) {}
    }

    // 2. Резервный запуск DocumentsUI через termrun (am start) с автопоиском пути
    var pyCmd = [
      'python3 -c "',
      'import os, urllib.parse, subprocess;',
      'raw = \'\'\'' + normPath.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + '\'\'\';',
      'p = raw;',
      'if not os.path.exists(p):',
      '    for root in [\'/storage/emulated/0/Leostryx Projects/Leostryx-repo\', \'/storage/emulated/0/Documents\', \'/storage/emulated/0/Download\', \'/storage/emulated/0\']:',
      '        cand = os.path.join(root, raw.lstrip(\'/\'));',
      '        if os.path.exists(cand): p = cand; break;',
      'if os.path.isfile(p): p = os.path.dirname(p);',
      'p = os.path.realpath(p);',
      'rel = p;',
      'if rel.startswith(\'/storage/emulated/0/\'): rel = rel[20:];',
      'elif rel.startswith(\'/storage/emulated/0\'): rel = \'\';',
      'doc_id = \'primary:\' + rel if rel else \'primary:\';',
      'enc = urllib.parse.quote(doc_id);',
      'cmd = \'am start -a android.intent.action.VIEW -d \"content://com.android.externalstorage.documents/document/\' + enc + \'\" -t \"vnd.android.document/directory\" -f 0x10000000\';',
      'try: subprocess.run([\'rish\', \'-c\', cmd], timeout=5);',
      'except Exception: pass;',
      '"'
    ].join("");
    runTerm(pyCmd);

    closeSheet();
  }

  function installApk(path) {
    var rawPath = clean(path);
    var normPath = resolveAbsolutePath(rawPath);
    var b = bridge("installApk");
    var st = bridge("start");
    var savedProj = "";
    try { savedProj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}

    if (!b) {
      flash(T("Нативный установщик недоступен в этой сборке.", "Native installer is unavailable in this build."));
      closeSheet();
      return;
    }

    flash(T("Открываю установщик APK…", "Opening APK installer…"));
    closeSheet();

    var launch = function (finalPath) {
      try {
        b.installApk(finalPath);
      } catch (e) {
        flash(T("Не удалось запустить установщик APK.", "Failed to launch APK installer."));
      }
    };

    if (!st) {
      launch(normPath);
      return;
    }

    var jobId = st.start("apkresolve", savedProj + "|" + rawPath);
    if (!jobId || /^ERR/.test(jobId)) {
      launch(normPath);
      return;
    }
    pollFileLine(jobId, function (res) {
      var found = "";
      String((res && res.log) || "").split("\n").forEach(function (l) {
        var m = /^@@apk-resolved (.+)$/.exec(l);
        if (m) found = m[1].trim();
      });
      if (found) {
        launch(found);
      } else {
        flash(T("APK-файл не найден: ", "APK file not found: ") + rawPath);
      }
    }, 0);
  }

  function flash(text) {
    styleOnce();
    var el = document.createElement("div");
    el.className = "agy-path-flash";
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }

  function relativeToProject(absPath) {
    try {
      var proj = (localStorage.getItem("agyProjectPath") || "").replace(/\/+$/, "");
      if (!proj || !absPath) return "";
      var norm = String(absPath);
      if (norm === proj) return ".";
      if (norm.indexOf(proj + "/") === 0) return norm.slice(proj.length + 1);
    } catch (_) {}
    return "";
  }

  function openInSystemApp(path) {
    var rawPath = clean(path);
    var resolved = resolveAbsolutePath(rawPath);
    if (!resolved) return;
    closeSheet();
    var st = bridge("start");
    if (!st) {
      flash(T("Мост AgyTools недоступен.", "AgyTools bridge unavailable."));
      return;
    }
    var proj = "";
    try { proj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}
    flash(T("Открываю файл в приложении…", "Opening file in app…"));
    var jobId = st.start("openfile", proj + "|" + resolved);
    if (!jobId || /^ERR/.test(jobId)) {
      flash(T("Не удалось запустить открытие файла.", "Failed to open file."));
      return;
    }
    pollFileLine(jobId, function (res) {
      var log = String((res && res.log) || "");
      if (/^@@file-opened /m.test(log)) return;
      var em = /^@@error (.+)$/m.exec(log);
      var msg = em ? em[1].trim() : "";
      if (/not running|rish not found/i.test(msg)) {
        flash(T("Для открытия файла в приложении нужен запущенный Shizuku.", "Start Shizuku to open files in external apps."));
      } else if (/sandbox file/i.test(msg)) {
        flash(T("Файл внутри песочницы — используйте «В редактор».", "File is inside app sandbox — use “Open in editor”."));
      } else if (msg) {
        flash(T("Не удалось открыть файл: ", "Could not open file: ") + msg);
      }
    }, 0);
  }

  function openSheet(path) {
    styleOnce();
    closeSheet();
    var cleaned = clean(path);
    var resolved = resolveAbsolutePath(cleaned);
    var fullPath = resolved || cleaned;
    var relPath = relativeToProject(fullPath);
    var apk = isApk(cleaned) || isApk(resolved);
    var box = document.createElement("div");
    box.className = "agy-path-sheet";
    box.innerHTML =
      '<div class="agy-path-card">' +
        '<div class="agy-path-label">' + (apk ? T("APK-файл", "APK file") : T("Файл / путь", "File / path")) + '</div>' +
        '<div class="agy-path-value" data-path></div>' +
        '<div class="agy-path-row">' +
          (apk
            ? '<button class="agy-path-btn agy-path-btn--primary" data-act="install">' + T("Установить APK", "Install APK") + '</button>'
            : '<button class="agy-path-btn agy-path-btn--primary" data-act="editor">' + T("В редактор", "Open in editor") + '</button>' +
              '<button class="agy-path-btn" data-act="sysopen">' + T("Открыть в приложении", "Open in app") + '</button>') +
          '<button class="agy-path-btn" data-act="open">' + T("Открыть папку", "Open folder") + '</button>' +
          '<button class="agy-path-btn agy-path-btn--ghost" data-act="copy">' + T("Копировать путь", "Copy path") + '</button>' +
          (relPath ? '<button class="agy-path-btn agy-path-btn--ghost" data-act="copyrel">' + T("Копировать отн. путь", "Copy relative") + '</button>' : '') +
          '<button class="agy-path-btn agy-path-btn--ghost" data-act="close">' + T("Закрыть", "Close") + '</button>' +
        '</div>' +
        (apk ? '<div class="agy-path-hint">' +
          T("Для установки система может запросить разрешение «Установка неизвестных приложений» для Leostryx.",
            "The system may ask for “Install unknown apps” permission for Leostryx.") + '</div>' : '') +
      '</div>';

    box.querySelector("[data-path]").textContent = fullPath;
    box.addEventListener("pointerdown", function (e) {
      if (e.target === box) closeSheet();
    });
    box.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button[data-act]") : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var act = b.getAttribute("data-act");
      if (act === "open") openPath(fullPath);
      else if (act === "sysopen") openInSystemApp(fullPath);
      else if (act === "editor") { closeSheet(); openInEditor(fullPath, 1, 0); }
      else if (act === "install") installApk(fullPath);
      else if (act === "copy") { flash(copy(fullPath) ? T("Путь скопирован.", "Path copied.") : T("Не удалось скопировать.", "Copy failed.")); }
      else if (act === "copyrel") { flash(copy(relPath) ? T("Относительный путь скопирован.", "Relative path copied.") : T("Не удалось скопировать.", "Copy failed.")); }
      else closeSheet();
    }, true);

    document.body.appendChild(box);
    sheet = box;
    void box.offsetWidth;
    box.classList.add("in");
  }

  var ERR_EXTS = "(?:kt|kts|java|py|js|mjs|cjs|ts|tsx|jsx|c|cc|cpp|cxx|h|hpp|rs|go|dart|sh|xml|gradle|json|ya?ml|toml|css|html|md|smali)";
  var PY_TRACE_RE = /File\s+["']([^"'\n\r]+)["'],\s*line\s+(\d+)/g;
  var FILE_LINE_RE = new RegExp("((?:\\/(?:storage|sdcard|data|root|mnt|system)\\/[^\\s:\"'<>()\\[\\]{}*?]+|[A-Za-z0-9_./-]+\\." + ERR_EXTS + ")):(\\d+)(?::(\\d+))?", "g");

  function parseErrorRef(text, offset) {
    if (!text) return null;
    var str = String(text);
    var hasOffset = typeof offset === "number" && offset >= 0;
    var m;

    PY_TRACE_RE.lastIndex = 0;
    while ((m = PY_TRACE_RE.exec(str))) {
      var ps = m.index, pe = m.index + m[0].length;
      if (!hasOffset || (offset >= ps && offset <= pe)) {
        return { path: m[1].trim(), line: parseInt(m[2], 10) || 1, col: 0 };
      }
    }

    FILE_LINE_RE.lastIndex = 0;
    while ((m = FILE_LINE_RE.exec(str))) {
      var fs = m.index, fe = m.index + m[0].length;
      if (!hasOffset || (offset >= fs && offset <= fe)) {
        var rawPath = m[1].trim();
        if (/^https?:\/\//i.test(rawPath)) continue;
        return { path: rawPath, line: parseInt(m[2], 10) || 1, col: m[3] ? (parseInt(m[3], 10) || 0) : 0 };
      }
    }
    return null;
  }

  function isErrorJumpContainer(el) {
    if (!el || !el.closest) return false;
    if (el.closest(".agy-path-sheet") || el.closest("a[href]")) return false;
    if (el.closest(".agy-t-log")) return true;
    return isAllowedChatTarget(el) && !!el.closest("pre, code");
  }

  function errorRefAtPoint(x, y, target) {
    var el = target || (document.elementFromPoint ? document.elementFromPoint(x, y) : null);
    if (!isErrorJumpContainer(el)) return null;

    var node = null, offset = -1;
    try {
      if (document.caretRangeFromPoint) {
        var r = document.caretRangeFromPoint(x, y);
        if (r) { node = r.startContainer; offset = r.startOffset; }
      } else if (document.caretPositionFromPoint) {
        var p = document.caretPositionFromPoint(x, y);
        if (p) { node = p.offsetNode; offset = p.offset; }
      }
    } catch (_) {}

    if (node && node.nodeType === 3) {
      var fromCaret = parseErrorRef(node.nodeValue || "", offset);
      if (fromCaret) return fromCaret;
    }
    var code = el.closest("code");
    if (code && (code.textContent || "").length <= 260) {
      return parseErrorRef(code.textContent || "", -1);
    }
    return null;
  }

  function pollFileLine(id, onDone, tries) {
    var b = bridge("read");
    if (!b) { onDone({ rc: "1", log: "" }); return; }
    var r = {};
    try { r = JSON.parse(b.read(id) || "{}"); } catch (_) {}
    if (r.rc !== undefined && r.rc !== "") { onDone(r); return; }
    if (tries > 120) { onDone({ rc: "1", log: "Timeout" }); return; }
    setTimeout(function () { pollFileLine(id, onDone, tries + 1); }, 80);
  }

  function b64ToUtf8(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8").decode(bytes) : decodeURIComponent(escape(bin));
  }

  function utf8ToB64(str) {
    var bytes = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(str) : null;
    if (!bytes) return btoa(unescape(encodeURIComponent(str)));
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function jumpTextareaToLine(ta, line) {
    if (!ta) return;
    var text = ta.value || "";
    var target = Math.max(1, parseInt(line, 10) || 1);
    var lines = text.split("\n");
    var idx = Math.min(target - 1, Math.max(0, lines.length - 1));
    var start = 0;
    for (var i = 0; i < idx; i++) start += lines[i].length + 1;
    var end = start + (lines[idx] ? lines[idx].length : 0);
    try {
      ta.focus();
      ta.setSelectionRange(start, end);
      var ratio = lines.length > 1 ? idx / lines.length : 0;
      ta.scrollTop = Math.max(0, Math.round(ta.scrollHeight * ratio - ta.clientHeight * 0.35));
    } catch (_) {}
  }

  var ideLoading = null;
  function loadIdeEditor(cb) {
    if (window.__agyIdeEditor && typeof window.__agyIdeEditor.open === "function") {
      cb(window.__agyIdeEditor);
      return;
    }
    if (ideLoading) { ideLoading.push(cb); return; }
    ideLoading = [cb];
    var done = function (api) {
      var list = ideLoading || [];
      ideLoading = null;
      list.forEach(function (fn) { try { fn(api); } catch (_) {} });
    };
    try {
      var sc = document.createElement("script");
      var isHttp = typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:");
      sc.src = (isHttp ? "/agy_code_editor.js" : "./agy_code_editor.js") + "?v=leostryx-3.2.3";
      sc.async = true;
      sc.onload = function () {
        done(window.__agyIdeEditor && typeof window.__agyIdeEditor.open === "function" ? window.__agyIdeEditor : null);
      };
      sc.onerror = function () { done(null); };
      (document.head || document.documentElement || document.body).appendChild(sc);
    } catch (_) { done(null); }
  }

  function openInEditor(absPath, line, col) {
    closeSheet();
    loadIdeEditor(function (ide) {
      if (ide) {
        ide.open({ path: absPath, line: line || 1, col: col || 1, markError: !!line });
      } else {
        flash(T("Не удалось загрузить редактор кода.", "Could not load code editor."));
      }
    });
  }

  function openCodeEditorPicker(initialDir) {
    closeSheet();
    loadIdeEditor(function (ide) {
      if (ide) {
        ide.open({ dir: initialDir || "", showDrawer: true });
      } else {
        flash(T("Не удалось загрузить редактор кода.", "Could not load code editor."));
      }
    });
  }

  function openErrorJump(ref) {
    if (!ref || !ref.path) return;
    styleOnce();
    closeSheet();
    var line = Math.max(1, parseInt(ref.line, 10) || 1);
    var resolvedPath = ref.path;
    var savedProj = "";
    try { savedProj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}

    var box = document.createElement("div");
    box.className = "agy-path-sheet";
    box.innerHTML =
      '<div class="agy-path-card">' +
        '<div class="agy-path-label">' + T("Переход к ошибке", "Jump to error") + '</div>' +
        '<div class="agy-path-value" data-path></div>' +
        '<div class="agy-err-code" data-code><div class="agy-err-line">' + T("Загрузка строки…", "Loading line…") + '</div></div>' +
        '<div class="agy-path-row">' +
          '<button class="agy-path-btn agy-path-btn--primary" data-act="editor">' + T("Открыть в редакторе", "Open in editor") + '</button>' +
          '<button class="agy-path-btn" data-act="open">' + T("Открыть папку", "Open folder") + '</button>' +
          '<button class="agy-path-btn agy-path-btn--ghost" data-act="copy">' + T("Копировать", "Copy") + '</button>' +
          '<button class="agy-path-btn agy-path-btn--ghost" data-act="close">' + T("Закрыть", "Close") + '</button>' +
        '</div>' +
      '</div>';

    var pathEl = box.querySelector("[data-path]");
    var codeEl = box.querySelector("[data-code]");
    pathEl.textContent = ref.path + ":" + line + (ref.col ? ":" + ref.col : "");

    box.addEventListener("pointerdown", function (e) {
      if (e.target === box) closeSheet();
    });
    box.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("button[data-act]") : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var act = b.getAttribute("data-act");
      if (act === "editor") openInEditor(resolvedPath, line, ref.col);
      else if (act === "open") openPath(resolvedPath);
      else if (act === "copy") {
        var loc = resolvedPath + ":" + line + (ref.col ? ":" + ref.col : "");
        flash(copy(loc) ? T("Путь скопирован.", "Path copied.") : T("Не удалось скопировать.", "Copy failed."));
      } else closeSheet();
    }, true);

    document.body.appendChild(box);
    sheet = box;
    void box.offsetWidth;
    box.classList.add("in");

    var st = bridge("start");
    if (!st) {
      codeEl.textContent = T("Нативный мост недоступен.", "Native bridge unavailable.");
      return;
    }
    var jobId = st.start("fileline", line + "|" + savedProj + "|" + ref.path);
    if (!jobId || /^ERR/.test(jobId)) {
      codeEl.textContent = T("Не удалось прочитать файл.", "Could not read file.");
      return;
    }
    pollFileLine(jobId, function (res) {
      if (sheet !== box) return;
      var lines = [];
      var err = "";
      String(res.log || "").split("\n").forEach(function (l) {
        var m;
        if ((m = /^@@file-resolved (.+)$/.exec(l))) resolvedPath = m[1].trim();
        else if ((m = /^@@file-ctx (\d+) (.*)$/.exec(l))) lines.push({ n: parseInt(m[1], 10), t: m[2] });
        else if ((m = /^@@error (.+)$/.exec(l))) err = m[1].trim();
      });
      pathEl.textContent = resolvedPath + ":" + line + (ref.col ? ":" + ref.col : "");
      codeEl.textContent = "";
      if (err || !lines.length) {
        var msg = document.createElement("div");
        msg.className = "agy-err-line";
        msg.textContent = err || T("Файл не найден.", "File not found.");
        codeEl.appendChild(msg);
        return;
      }
      var hitEl = null;
      lines.forEach(function (item) {
        var row = document.createElement("div");
        row.className = "agy-err-line" + (item.n === line ? " hit" : "");
        var num = document.createElement("span");
        num.className = "agy-err-num";
        num.textContent = String(item.n);
        var txt = document.createElement("span");
        txt.textContent = item.t;
        row.appendChild(num);
        row.appendChild(txt);
        codeEl.appendChild(row);
        if (item.n === line) hitEl = row;
      });
      if (hitEl && hitEl.scrollIntoView) {
        try { hitEl.scrollIntoView({ block: "center" }); } catch (_) {}
      }
    }, 0);
  }

  var lastClickAt = 0, lastMissLog = 0, pendingTap = 0;

  function tryIntercept(e, source) {
    if (sheet) return false;
    var target = e.target;
    var x = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
    var y = e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0);

    if (isAllowedChatTarget(target)) {
      var path = pathAtPoint(x, y, target);
      if (path && isApk(path)) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === "function") {
          e.stopImmediatePropagation();
        }
        lastClickAt = Date.now();
        try { console.info("[agy_paths] intercepted APK via " + source + ": " + path); } catch (_) {}
        openSheet(path);
        return true;
      }
    }

    if (source === "click") {
      try {
        var sel = window.getSelection ? String(window.getSelection() || "").trim() : "";
        if (sel) return false;
      } catch (_) {}
      var ref = errorRefAtPoint(x, y, target);
      if (ref) {
        e.preventDefault();
        e.stopPropagation();
        lastClickAt = Date.now();
        openErrorJump(ref);
        return true;
      }
    }
    return false;
  }

  // 1. Ранний перехват pointerdown в фазе capture (предотвращает срабатывание встроенных обработчиков IDE для APK)
  document.addEventListener("pointerdown", function (e) {
    if (e.button !== undefined && e.button > 0) return;
    tryIntercept(e, "pointerdown");
  }, true);

  // 2. Ранний перехват touchstart для мобильных тач-событий
  document.addEventListener("touchstart", function (e) {
    tryIntercept(e, "touchstart");
  }, { capture: true, passive: false });

  // 3. Основной перехват click в фазе capture
  document.addEventListener("click", function (e) {
    if (e.button !== undefined && e.button > 0) return;
    lastClickAt = Date.now();
    tryIntercept(e, "click");
  }, true);

  // 4. Резервный перехват pointerup на случай, если часть тач-контейнеров поглощает click
  document.addEventListener("pointerup", function (e) {
    if (sheet) return;
    if (e.button !== undefined && e.button > 0) return;
    if (e.clientX === undefined) return;
    var x = e.clientX, y = e.clientY, target = e.target;
    clearTimeout(pendingTap);
    pendingTap = setTimeout(function () {
      if (Date.now() - lastClickAt < 400) return;
      if (!isAllowedChatTarget(target)) return;
      var path = pathAtPoint(x, y, target);
      if (path && isApk(path)) {
        try { console.info("[agy_paths] open APK " + path + " via pointerup fallback"); } catch (_) {}
        openSheet(path);
      }
    }, 260);
  }, true);

  // 5. Долгое нажатие (тач 350мс) и ПКМ (contextmenu) на любой путь файла в чате (включая относительные в <code> и ссылки file://)
  var REL_FILE_RE = /^[A-Za-z0-9_.@\-]+(?:\/[A-Za-z0-9_.@\-]+)*\/?$|[A-Za-z0-9_.@\-/]+\.(?:kt|kts|java|py|js|mjs|cjs|ts|tsx|jsx|c|cc|cpp|h|hpp|rs|go|dart|sh|xml|gradle|json|ya?ml|toml|css|html|md|txt|apk|zip|tar|gz|png|jpg|jpeg|webp|gif|mp3|mp4|so|dex|smali|p12|keystore|db|sql)$/i;

  function anyPathAtPoint(x, y, rawTarget) {
    var target = (rawTarget && rawTarget.nodeType === 3) ? rawTarget.parentElement : rawTarget;
    if (!target || !isAllowedChatTarget(target)) return "";

    // 1. Сначала атрибуты file://, data-uri, data-file-uri, data-path (для ЛЮБЫХ файлов, не только APK)
    var attrEl = target.closest ? target.closest("a[href], [data-uri], [data-file-uri], [data-path]") : null;
    if (attrEl) {
      var cand = attrEl.getAttribute("data-uri") || attrEl.getAttribute("data-file-uri") ||
                 attrEl.getAttribute("data-path") || attrEl.getAttribute("href") || "";
      if (cand && (/^file:\/\//i.test(cand) || cand.charAt(0) === "/")) {
        var c = clean(cand);
        if (c) return c;
      }
    }

    // 2. Затем абсолютные пути через pathAtPoint
    var abs = pathAtPoint(x, y, target);
    if (abs) return abs;

    // 3. Относительные пути внутри <code> или <a> (например tools/build_beta.py, rebuild.py, CHANGELOG.md)
    var el = target.closest ? target.closest("code, a, [data-uri], [data-file-uri]") : null;
    if (!el) return "";
    var raw = (el.textContent || "").trim().replace(/^["'`(<[]+|["'`>),.\];:]+$/g, "");
    raw = raw.replace(/:\d+(?::\d+)?$/, "");
    if (!raw || raw.length > 260 || /\s/.test(raw) || /^https?:\/\//i.test(raw)) return "";
    var looksRel = (raw.indexOf("/") !== -1 || /\.[A-Za-z0-9]{1,8}$/.test(raw)) && REL_FILE_RE.test(raw);
    if (!looksRel) return "";
    if (raw.charAt(0) === "/") return raw;
    try {
      var proj = (localStorage.getItem("agyProjectPath") || "").replace(/\/+$/, "");
      if (proj) return proj + "/" + raw.replace(/^\.\//, "");
    } catch (_) {}
    return raw;
  }

  document.addEventListener("contextmenu", function (e) {
    if (sheet) return;
    var path = anyPathAtPoint(e.clientX || 0, e.clientY || 0, e.target);
    if (!path) return;
    e.preventDefault();
    e.stopPropagation();
    openSheet(path);
  }, true);

  var lpTimer = 0, lpX = 0, lpY = 0, lpFiredAt = 0;
  function clearLp() { if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; } }
  document.addEventListener("touchstart", function (e) {
    clearLp();
    if (sheet || !e.touches || e.touches.length !== 1) return;
    var t = e.touches[0], target = e.target;
    var path = anyPathAtPoint(t.clientX, t.clientY, target);
    if (!path) return;
    lpX = t.clientX; lpY = t.clientY;
    lpTimer = setTimeout(function () {
      lpTimer = 0;
      if (sheet) return;
      lpFiredAt = Date.now();
      try { if (window.getSelection) window.getSelection().removeAllRanges(); } catch (_) {}
      openSheet(path);
    }, 350);
  }, { capture: true, passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!lpTimer || !e.touches || !e.touches[0]) return;
    var dx = Math.abs(e.touches[0].clientX - lpX);
    var dy = Math.abs(e.touches[0].clientY - lpY);
    if (dx > 12 || dy > 12) clearLp();
  }, { capture: true, passive: true });
  document.addEventListener("touchend", clearLp, { capture: true, passive: true });
  // После срабатывания лонгпресса подавляем случайный синтетический click
  document.addEventListener("click", function (e) {
    if (lpFiredAt && Date.now() - lpFiredAt < 450) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
    }
  }, true);

  // 6. Перехват тяжёлых вложений в <input type="file"> чата: вместо ошибки лимита вставляем ссылку на локальный путь
  var LARGE_FILE_LIMIT = 20 * 1024 * 1024;
  var DOC_TEXT_LIMIT = 10 * 1024 * 1024;
  var DOC_TEXT_EXT_RE = /\.(?:pdf|docx?|xlsx?|pptx?|odt|rtf|txt|md|log|csv|json|xml|ya?ml|toml|ini|html?|css|js|mjs|cjs|ts|tsx|jsx|py|java|kt|kts|gradle|c|cc|cpp|h|hpp|rs|go|sh|sql)$/i;
  function isOverAttachmentLimit(file) {
    if (!file || !file.size) return false;
    var mime = String(file.type || "").toLowerCase();
    var name = String(file.name || "");
    if (mime === "application/pdf" || mime.indexOf("text/") === 0 || DOC_TEXT_EXT_RE.test(name)) {
      return file.size > DOC_TEXT_LIMIT;
    }
    return file.size >= LARGE_FILE_LIMIT;
  }
  function isChatAttachmentInput(inp) {
    if (!inp || inp.tagName !== "INPUT" || inp.type !== "file") return false;
    if (inp.webkitdirectory) return false;
    if (inp.hasAttribute("data-agy-agents-import")) return false;
    if (inp.getAttribute("data-testid") === "upload-project-files-input") return false;
    if (inp.closest && inp.closest(
      "#agy-loading, .agy-load, #agy-agents-modal, .agy-providers, .agy-cust, .agy-mcp, .agy-tools, .agy-backup, .agy-about, .agy-fun-modal, [data-testid^='settings-']"
    )) return false;
    // FileUploadInput рендерится внутри области чата / agent-input-box
    return !!(inp.closest && inp.closest("[data-testid='agent-input-box'], [data-testid='conversation-view'], main, #root"));
  }
  function formatFileSize(bytes) {
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + " GB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }
  function insertTextIntoComposer(text) {
    try {
      if (typeof window.__agyInsertIntoChat === "function") {
        window.__agyInsertIntoChat(text, false);
        return true;
      }
    } catch (_) {}
    var ed = document.querySelector("[data-testid='agent-input-box'] [contenteditable='true'], [data-testid='agent-input-box'] textarea");
    if (!ed) return false;
    try {
      ed.focus();
      if (ed.tagName === "TEXTAREA") {
        var s = ed.selectionStart || ed.value.length;
        ed.value = ed.value.slice(0, s) + text + ed.value.slice(ed.selectionEnd || s);
        ed.dispatchEvent(new Event("input", { bubbles: true }));
      } else {
        document.execCommand("insertText", false, text);
      }
      return true;
    } catch (_) { return false; }
  }
  function attachLargeAsLink(file) {
    var name = file.name || "file";
    var sizeStr = formatFileSize(file.size || 0);
    var st = bridge("start");
    var proj = "";
    try { proj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}
    var doneInsert = function (resolvedPath) {
      var ref = resolvedPath
        ? "[" + name + " · " + sizeStr + "](file://" + encodeURI(resolvedPath) + ") "
        : "`" + name + " (" + sizeStr + ")` ";
      insertTextIntoComposer(ref);
      flash(T("Тяжёлый файл добавлен ссылкой: " + name, "Large file linked: " + name));
    };
    if (!st) { doneInsert(""); return; }
    var jobId = st.start("fileresolve", proj + "|" + name + "|" + String(file.size || 0));
    if (!jobId || /^ERR/.test(jobId)) { doneInsert(""); return; }
    pollFileLine(jobId, function (res) {
      var log = (res && res.log) || "";
      var m = /^@@file-resolved (.+)$/m.exec(log);
      doneInsert(m ? m[1].trim() : "");
    }, 0);
  }
  document.addEventListener("change", function (e) {
    var inp = e.target;
    if (!isChatAttachmentInput(inp) || !inp.files || !inp.files.length) return;
    var large = [], small = [];
    for (var i = 0; i < inp.files.length; i++) {
      var f = inp.files[i];
      if (isOverAttachmentLimit(f)) large.push(f);
      else small.push(f);
    }
    if (!large.length) return;
    if (!small.length) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === "function") e.stopImmediatePropagation();
      try { inp.value = ""; } catch (_) {}
    } else if (typeof DataTransfer !== "undefined") {
      try {
        var dt = new DataTransfer();
        for (var j = 0; j < small.length; j++) dt.items.add(small[j]);
        inp.files = dt.files;
      } catch (_) {}
    }
    for (var k = 0; k < large.length; k++) attachLargeAsLink(large[k]);
  }, true);

  // Автоматическое закрытие ошибочно открытых вкладок с APK в панели артефактов/редактора
  function autoCloseApkTabs() {
    try {
      var tabs = document.querySelectorAll('[role="tab"], [data-testid*="tab"], .tab');
      for (var i = 0; i < tabs.length; i++) {
        var t = tabs[i];
        // Avoid reading text from entire tab panels: some contain the whole
        // conversation and terminal, and this scan runs in the UI thread.
        var closeBtn = t.querySelector('button[aria-label*="close" i], button[aria-label*="Close" i], [data-testid*="close"]');
        if (!closeBtn || t.querySelector('[data-testid="conversation-view"], [data-testid="terminal-surface"], [data-testid="terminal-tab-surface"]')) continue;
        var text = (t.textContent || "") + " " + (t.getAttribute("title") || "");
        if (/\.apk\b/i.test(text)) {
          if (closeBtn) {
            try { console.info("[agy_paths] auto-closing stuck APK tab: " + text); } catch (_) {}
            closeBtn.click();
          }
        }
      }
    } catch (_) {}
  }

  // Freeze only the current artifacts drawer while its plus menu is opening.
  // Android WebView can report a transient shorter layout for a single frame.
  (function () {
    var sheet = null, timer = null;
    function release() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!sheet) return;
      sheet.classList.remove("agy-aux-plus-opening");
      sheet.style.removeProperty("--agy-aux-plus-height");
      sheet = null;
    }
    document.addEventListener("pointerdown", function (e) {
      var trigger = e.target && e.target.closest && e.target.closest('[data-testid="aux-panel-plus-dropdown-trigger"]');
      if (!trigger) return;
      var drawer = trigger.closest('[data-testid="bottom-sheet"].aux-drawer-popup');
      if (!drawer || drawer.hasAttribute("data-starting-style") || drawer.hasAttribute("data-ending-style")) return;
      var height = drawer.getBoundingClientRect().height;
      if (!isFinite(height) || height < 1) return;
      release();
      sheet = drawer;
      sheet.style.setProperty("--agy-aux-plus-height", height + "px");
      sheet.classList.add("agy-aux-plus-opening");
      timer = setTimeout(release, 1500);
    }, true);
    window.addEventListener("resize", release, {passive: true});
  })();

  function mountWorkspaceEditorButton() {
    try {
      var bars = document.querySelectorAll("[data-aux-pane-open] [data-active-tab-id]");
      for (var i = 0; i < bars.length; i++) {
        var bar = bars[i];
        if (!bar.hasAttribute("data-base-ui-swipe-ignore")) {
          bar.setAttribute("data-base-ui-swipe-ignore", "");
        }
        var codeBtn = bar.querySelector("[data-agy-code-editor-btn]");
        if (!codeBtn) {
          codeBtn = document.createElement("button");
          codeBtn.type = "button";
          codeBtn.setAttribute("data-agy-code-editor-btn", "1");
          codeBtn.setAttribute("aria-label", T("Редактор кода", "Code editor"));
          codeBtn.setAttribute("title", T("Редактор кода", "Code editor"));
          codeBtn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;border:none;background:transparent;color:var(--muted-foreground,#9ca3af);cursor:pointer;flex:none;padding:0;margin:0 2px;";
          codeBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>';
          codeBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openCodeEditorPicker("");
          });
          var plusBtn = bar.querySelector('[data-testid="aux-panel-plus-dropdown-trigger"]');
          if (plusBtn && plusBtn.parentElement === bar) {
            bar.insertBefore(codeBtn, plusBtn);
          } else {
            bar.appendChild(codeBtn);
          }
        }
        if (!bar.querySelector("[data-agy-agents-btn]")) {
          var agBtn = document.createElement("button");
          agBtn.type = "button";
          agBtn.setAttribute("data-agy-agents-btn", "1");
          agBtn.setAttribute("aria-label", T("Инструкции (AGENTS.md)", "Instructions (AGENTS.md)"));
          agBtn.setAttribute("title", T("Инструкции (AGENTS.md)", "Instructions (AGENTS.md)"));
          agBtn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;border:none;background:transparent;color:var(--muted-foreground,#9ca3af);cursor:pointer;flex:none;padding:0;margin:0 2px;";
          agBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="14" y2="17"></line></svg>';
          agBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            if (window.__agyAgentsEditor && typeof window.__agyAgentsEditor.open === "function") {
              window.__agyAgentsEditor.open();
            }
          });
          if (codeBtn && codeBtn.parentElement === bar) {
            bar.insertBefore(agBtn, codeBtn);
          } else {
            bar.appendChild(agBtn);
          }
        }
      }
    } catch (_) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(autoCloseApkTabs, 300);
      setTimeout(autoCloseApkTabs, 1200);
      setTimeout(mountWorkspaceEditorButton, 400);
    });
  } else {
    setTimeout(autoCloseApkTabs, 300);
    setTimeout(autoCloseApkTabs, 1200);
    setTimeout(mountWorkspaceEditorButton, 400);
  }
  // Mount the editor control as soon as the toolbar is inserted, rather than
  // waiting for the periodic scan. Batch DOM changes to a single frame.
  var workspaceButtonRaf = 0;
  function scheduleWorkspaceButton() {
    if (workspaceButtonRaf) return;
    workspaceButtonRaf = requestAnimationFrame(function () {
      workspaceButtonRaf = 0;
      mountWorkspaceEditorButton();
    });
  }
  if (window.__agyDomBus) {
    window.__agyDomBus.onChildFrame(mountWorkspaceEditorButton);
  } else {
    new MutationObserver(scheduleWorkspaceButton).observe(document.documentElement, {childList:true, subtree:true});
  }
  scheduleWorkspaceButton();
  setInterval(autoCloseApkTabs, 2500);

  try { console.info("[agy_paths] installed, hash=" + (location.hash || "")); } catch (e) {}

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (window.__agyAgentsEditor && window.__agyAgentsEditor.isOpen()) {
        window.__agyAgentsEditor.close();
      } else if (window.__agyIdeEditor && window.__agyIdeEditor.isOpen()) {
        window.__agyIdeEditor.close();
      } else if (sheet) {
        closeSheet();
      }
    }
  }, true);

  window.__agyPathsClose = function () {
    if (window.__agyAgentsEditor && window.__agyAgentsEditor.isOpen()) {
      return window.__agyAgentsEditor.close();
    }
    if (window.__agyIdeEditor && window.__agyIdeEditor.isOpen()) {
      return window.__agyIdeEditor.close();
    }
    if (!sheet) return false;
    closeSheet();
    return true;
  };

  window.__agyPaths = {
    __installed: true,
    openSheet: openSheet,
    openErrorJump: openErrorJump,
    openInEditor: openInEditor,
    openCodeEditor: openCodeEditorPicker,
    parseErrorRef: parseErrorRef,
    pathAtPoint: pathAtPoint,
    close: closeSheet,
    clean: clean,
    handleFileUri: function (uri) {
      if (!uri) return false;
      var p = clean(uri);
      if (!p) return false;
      // Всплывающее окно карточки предназначено ТОЛЬКО для APK-файлов (открытие папки и установка).
      // Любые другие файлы (исходники, логи, тексты, markdown) отдаём штатному
      // просмотрщику файлов IDE (openFile / openArtifact).
      if (isApk(p)) {
        try { console.info("[agy_paths] handleFileUri caught APK: " + p); } catch (_) {}
        openSheet(p);
        return true;
      }
      return false;
    }
  };
})();
