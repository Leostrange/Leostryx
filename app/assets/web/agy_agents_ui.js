/* Leostryx — единое хранилище и быстрый редактор глобальных инструкций AGENTS.md.
 *
 * Решает сразу три задачи:
 * 1. Чанковое чтение (12 КБ) и чанковая атомарная запись (24 КБ) ~/.gemini/config/AGENTS.md
 *    через AgyTools — обходит лимиты AgyTools.read() (24 КБ tail) и AgyTools.start() (64 КБ arg),
 *    честно проверяет rc === "0", защищает файл от 0-байтного сброса OnboardingSeeder'ом
 *    и синхронизирует изменения между всеми экранами независимо от ядра (Gemini / кастомные).
 * 2. Загрузка инструкций из документа (.md, .txt, .docx и др. текстовых файлов).
 * 3. Быстрый полноэкранный редактор AGENTS.md по кнопке в Артефактах (слева от CodeMirror),
 *    полностью синхронизированный с разделом «Настройки пользователя → Инструкции (AGENTS.md)».
 */
(function () {
  "use strict";
  if (window.__agyAgentsStore && window.__agyAgentsEditor) return;

  function isRu() {
    try { return window.__agyI18n ? window.__agyI18n.getLanguage() === "ru" : /^ru\b/i.test(navigator.language || ""); }
    catch (_) { return true; }
  }
  function T(ru, en) { return isRu() ? ru : en; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function bridge() {
    try {
      return (window.AgyTools && typeof window.AgyTools.start === "function" && typeof window.AgyTools.read === "function")
        ? window.AgyTools : null;
    } catch (_) { return null; }
  }

  function bytesToB64(bytes) {
    var bin = "";
    var step = 8192;
    for (var i = 0; i < bytes.length; i += step) {
      var sub = bytes.subarray(i, Math.min(i + step, bytes.length));
      bin += String.fromCharCode.apply(null, sub);
    }
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    if (!b64) return new Uint8Array(0);
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8Encode(str) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
    var bin = unescape(encodeURIComponent(str));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function utf8Decode(bytes) {
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    try { return decodeURIComponent(escape(bin)); } catch (_) { return bin; }
  }

  function concatBytes(chunks) {
    var total = 0;
    for (var i = 0; i < chunks.length; i++) total += chunks[i].length;
    var out = new Uint8Array(total);
    var pos = 0;
    for (var j = 0; j < chunks.length; j++) {
      out.set(chunks[j], pos);
      pos += chunks[j].length;
    }
    return out;
  }

  function runCustJob(subcmd, arg, cb) {
    var b = bridge();
    if (!b) { cb("AgyTools bridge unavailable", null); return; }
    var fullArg = arg ? (subcmd + " " + arg) : subcmd;
    var id = "";
    try { id = b.start("customizations", fullArg); }
    catch (e) { cb(String(e), null); return; }
    if (!id || /^ERR/.test(String(id))) {
      cb(String(id || "ERR:start"), null);
      return;
    }
    var tries = 0;
    (function poll() {
      var r = {};
      try { r = JSON.parse(b.read(id) || "{}"); } catch (_) {}
      if (r.rc !== undefined && r.rc !== "") {
        var rcStr = String(r.rc).trim();
        if (rcStr !== "0") {
          var em = /^@@error (.+)$/m.exec(r.log || "") || /^ERR.*$/m.exec(r.log || "");
          cb(em ? (em[1] || em[0]).trim() : ("rc=" + rcStr), r);
        } else {
          cb(null, r);
        }
        return;
      }
      if (++tries > 200) { cb("Timeout", null); return; }
      setTimeout(poll, 70);
    })();
  }

  /* ------------------------------------------------------------ Shared Store */
  var cachedText = "";
  var hasLoaded = false;

  function notifyUpdated(text, source) {
    cachedText = text;
    hasLoaded = true;
    try {
      window.dispatchEvent(new CustomEvent("agy:agents-updated", {
        detail: { text: text, source: source || "store" }
      }));
    } catch (_) {}
  }

  function readChunked(chunkCmd, cb) {
    var chunks = [];
    var offset = 0;
    var LIMIT = 12000;
    function next() {
      runCustJob(chunkCmd, offset + "|" + LIMIT, function (err, res) {
        if (err) { cb(err, ""); return; }
        var log = (res && res.log) || "";
        var mMeta = /^@@instr-meta (\d+) (\d+) (\d+) ([01])$/m.exec(log);
        var mB64 = /^@@instr-b64 (.*)$/m.exec(log);
        if (!mMeta) { cb("Malformed chunk response", ""); return; }
        var chunkLen = parseInt(mMeta[3], 10) || 0;
        var hasMore = mMeta[4] === "1";
        if (mB64 && mB64[1]) {
          try { chunks.push(b64ToBytes(mB64[1].trim())); }
          catch (e) { cb("Base64 decode failed", ""); return; }
        }
        offset += chunkLen;
        if (hasMore && chunkLen > 0) {
          next();
        } else {
          cb(null, utf8Decode(concatBytes(chunks)));
        }
      });
    }
    next();
  }

  function loadInstructions(cb) {
    readChunked("read-instructions-chunk", function (err, text) {
      if (err) {
        if (cb) cb(err, cachedText);
        return;
      }
      cachedText = text;
      hasLoaded = true;
      if (cb) cb(null, text);
    });
  }

  function saveInstructions(text, cb) {
    var str = String(text == null ? "" : text);
    var bytes = utf8Encode(str);
    var tok = "t" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
    var CHUNK_BYTES = 24000; // ~32 KB base64 — safely under AgyTools.start 65536-byte cap

    runCustJob("save-instructions-begin", tok, function (err) {
      if (err) { if (cb) cb(err); return; }
      var pos = 0;
      function sendNext() {
        if (pos >= bytes.length) {
          runCustJob("save-instructions-commit", tok, function (err2, res2) {
            if (err2) { if (cb) cb(err2); return; }
            var log = (res2 && res2.log) || "";
            if (!/^@@instr-saved /m.test(log)) {
              if (cb) cb("Save verification failed");
              return;
            }
            notifyUpdated(str, "save");
            if (cb) cb(null, str);
          });
          return;
        }
        var slice = bytes.subarray(pos, Math.min(pos + CHUNK_BYTES, bytes.length));
        pos += slice.length;
        var b64 = bytesToB64(slice);
        runCustJob("save-instructions-chunk", tok + "|" + b64, function (err3) {
          if (err3) { if (cb) cb(err3); return; }
          sendNext();
        });
      }
      sendNext();
    });
  }

  function resetInstructions(cb) {
    runCustJob("reset-instructions", "", function (err) {
      if (err) { if (cb) cb(err, cachedText); return; }
      loadInstructions(function (err2, text) {
        if (!err2) notifyUpdated(text, "reset");
        if (cb) cb(err2, text);
      });
    });
  }

  function formatBytes(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
    return n + " B";
  }

  function pickDocument(onResult) {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.setAttribute("data-agy-agents-import", "1");
    inp.accept = ".md,.markdown,.txt,.text,.docx,.prompt,.json,.yaml,.yml,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*";
    inp.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;";
    document.body.appendChild(inp);

    function cleanup() {
      try { if (inp.parentNode) inp.parentNode.removeChild(inp); } catch (_) {}
    }

    inp.addEventListener("change", function () {
      var file = inp.files && inp.files[0];
      cleanup();
      if (!file) return;
      var name = file.name || "document";
      var size = file.size || 0;
      if (size > 2 * 1024 * 1024) {
        onResult(T("Файл слишком большой для инструкций (> 2 МБ).", "File is too large for instructions (> 2 MB)."), null);
        return;
      }

      if (/\.docx$/i.test(name)) {
        var proj = "";
        try { proj = localStorage.getItem("agyProjectPath") || ""; } catch (_) {}
        var arg = bytesToB64(utf8Encode(proj)) + "|" + bytesToB64(utf8Encode(name)) + "|" + String(size);
        runCustJob("read-docx", arg, function (err) {
          if (err) {
            onResult(T("Не удалось прочитать .docx: ", "Failed to read .docx: ") + err, null);
            return;
          }
          readChunked("read-docx-chunk", function (err2, text) {
            if (err2) {
              onResult(T("Ошибка чтения текста .docx: ", "Failed to extract .docx text: ") + err2, null);
              return;
            }
            onResult(null, { name: name, size: size, text: text });
          });
        });
        return;
      }

      var reader = new FileReader();
      reader.onload = function () {
        try {
          var buf = new Uint8Array(reader.result);
          var checkLen = Math.min(buf.length, 4096);
          for (var i = 0; i < checkLen; i++) {
            if (buf[i] === 0) {
              onResult(T("Выбран бинарный файл. Поддерживаются текстовые файлы (.md, .txt) и .docx.", "Binary file selected. Supported formats: .md, .txt and .docx."), null);
              return;
            }
          }
          var text = utf8Decode(buf);
          onResult(null, { name: name, size: size, text: text });
        } catch (e) {
          onResult(String(e), null);
        }
      };
      reader.onerror = function () {
        onResult(T("Не удалось прочитать файл.", "Failed to read file."), null);
      };
      reader.readAsArrayBuffer(file);
    });

    inp.click();
  }

  window.__agyAgentsStore = {
    load: loadInstructions,
    save: saveInstructions,
    reset: resetInstructions,
    pickDocument: pickDocument,
    getCached: function () { return cachedText; },
    isLoaded: function () { return hasLoaded; },
    formatBytes: formatBytes
  };

  /* ------------------------------------------------------------ Quick Modal Editor */
  var modalEl = null;
  var dirty = false;
  var busy = false;
  var pendingDoc = null; // { name, size, text }

  function injectStyles() {
    if (document.getElementById("agy-agents-ui-css")) return;
    var st = document.createElement("style");
    st.id = "agy-agents-ui-css";
    st.textContent = [
      "#agy-agents-modal{position:fixed;inset:0;z-index:2147483560;display:flex;flex-direction:column;",
      "background:var(--background,#12141a);color:var(--foreground,#e6eaf2);font-family:system-ui,-apple-system,sans-serif;}",
      ".agy-ag-hdr{flex:none;display:flex;align-items:center;gap:8px;padding:max(10px,env(safe-area-inset-top)) 12px 10px;",
      "border-bottom:1px solid var(--border,rgba(148,163,184,0.22));background:var(--card,var(--background,#161922));}",
      ".agy-ag-titlebox{flex:1;min-width:0;display:flex;flex-direction:column;}",
      ".agy-ag-title{font-size:15px;font-weight:700;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".agy-ag-sub{font-size:11px;color:var(--muted-foreground,#94a3b8);font-family:ui-monospace,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".agy-ag-dot{width:8px;height:8px;border-radius:999px;background:#f59e0b;display:none;flex:none;}",
      ".agy-ag-dot.on{display:inline-block;}",
      ".agy-ag-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:34px;padding:0 12px;border-radius:9px;",
      "border:1px solid var(--border,rgba(148,163,184,0.26));background:var(--secondary,rgba(148,163,184,0.14));",
      "color:var(--foreground,#e6eaf2);font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;flex:none;}",
      ".agy-ag-btn.primary{background:var(--primary,#0b84ff);border-color:transparent;color:var(--primary-foreground,#fff);}",
      ".agy-ag-btn.icon{width:34px;padding:0;font-size:16px;}",
      ".agy-ag-btn:disabled{opacity:.45;cursor:default;}",
      ".agy-ag-presets{flex:none;display:flex;align-items:center;gap:6px;padding:8px 12px;overflow-x:auto;scrollbar-width:none;",
      "border-bottom:1px solid var(--border,rgba(148,163,184,0.14));}",
      ".agy-ag-presets::-webkit-scrollbar{display:none;}",
      ".agy-ag-pill{flex:none;height:28px;padding:0 10px;border-radius:999px;font-size:11.5px;font-weight:500;cursor:pointer;",
      "border:1px solid var(--border,rgba(148,163,184,0.26));background:var(--secondary,rgba(148,163,184,0.12));",
      "color:var(--foreground,#e6eaf2);white-space:nowrap;}",
      ".agy-ag-import-bar{flex:none;display:none;flex-wrap:wrap;align-items:center;gap:8px;padding:9px 12px;",
      "background:color-mix(in srgb,var(--primary,#0b84ff) 14%, var(--card,#161922));",
      "border-bottom:1px solid color-mix(in srgb,var(--primary,#0b84ff) 40%, transparent);font-size:12px;}",
      ".agy-ag-import-bar.open{display:flex;}",
      ".agy-ag-body{flex:1;min-height:0;display:flex;flex-direction:column;padding:10px 12px 6px;}",
      ".agy-ag-ta{flex:1;width:100%;box-sizing:border-box;resize:none;border-radius:10px;padding:12px;",
      "border:1px solid var(--border,rgba(148,163,184,0.24));background:var(--card,rgba(0,0,0,0.16));",
      "color:var(--foreground,#e6eaf2);font-family:ui-monospace,'JetBrains Mono',monospace;font-size:12.5px;line-height:1.5;outline:none;}",
      ".agy-ag-ta:focus{border-color:var(--primary,#0b84ff);}",
      ".agy-ag-meta{flex:none;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 2px 2px;",
      "font-size:11px;color:var(--muted-foreground,#94a3b8);}",
      ".agy-ag-foot{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px max(10px,env(safe-area-inset-bottom));",
      "border-top:1px solid var(--border,rgba(148,163,184,0.2));background:var(--card,var(--background,#161922));}",
      ".agy-ag-status{font-size:11.5px;color:var(--muted-foreground,#94a3b8);margin-left:auto;}"
    ].join("");
    (document.head || document.documentElement).appendChild(st);
  }

  function presetText(kind) {
    if (kind === "concise") {
      return T(
        "\n\n## Правило краткости\n- Отвечай предельно лаконично, структурированно и сразу по существу вопроса.\n- Не повторяй формулировку вопроса и избегай шаблонных вводных фраз.\n",
        "\n\n## Brevity rule\n- Answer as concisely as possible, well structured and straight to the point.\n- Do not restate the question and avoid boilerplate lead-in phrases.\n"
      );
    }
    if (kind === "strict") {
      return T(
        "\n\n## Строгая разработка\n- Всегда используй строгую типизацию, проверку ошибок и пиши готовый к продакшну код.\n- Сохраняй целостность документации и существующих комментариев.\n",
        "\n\n## Strict engineering\n- Always use strict typing, error handling and ship production-ready code.\n- Preserve documentation integrity and all existing comments.\n"
      );
    }
    return T(
      "\n\n## Язык общения\n- Всегда общайся, объясняй и комментируй код на русском языке, кроме стандартных системных идентификаторов.\n",
      "\n\n## Communication language\n- Always communicate, explain and comment code in English, except for standard system identifiers.\n"
    );
  }

  function setStatus(msg, isError) {
    if (!modalEl) return;
    var el = modalEl.querySelector("[data-ag-status]");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = isError ? "#f87171" : "";
  }

  function updateStats() {
    if (!modalEl) return;
    var ta = modalEl.querySelector("[data-ag-ta]");
    var st = modalEl.querySelector("[data-ag-stats]");
    var dot = modalEl.querySelector("[data-ag-dot]");
    var saveBtn = modalEl.querySelector('[data-ag-act="save"]');
    var val = ta ? ta.value : "";
    var lines = val ? val.split("\n").length : 0;
    if (st) st.textContent = T("Символов: " + val.length + " | Строк: " + lines, "Chars: " + val.length + " | Lines: " + lines);
    if (dot) dot.classList.toggle("on", dirty);
    if (saveBtn) saveBtn.disabled = busy;
    var buttons = modalEl.querySelectorAll("button[data-ag-act]");
    for (var i = 0; i < buttons.length; i++) {
      var a = buttons[i].getAttribute("data-ag-act");
      if (a !== "close") buttons[i].disabled = busy;
    }
  }

  function renderImportBar() {
    if (!modalEl) return;
    var bar = modalEl.querySelector("[data-ag-import-bar]");
    if (!bar) return;
    if (!pendingDoc) {
      bar.classList.remove("open");
      bar.innerHTML = "";
      return;
    }
    bar.classList.add("open");
    bar.innerHTML =
      '<span style="flex:1;min-width:140px;">' +
        esc(T("Документ «" + pendingDoc.name + "» (" + formatBytes(pendingDoc.size) + "):", "Document \"" + pendingDoc.name + "\" (" + formatBytes(pendingDoc.size) + "):")) +
      '</span>' +
      '<button type="button" class="agy-ag-btn primary" data-ag-act="imp-replace">' + esc(T("Заменить", "Replace")) + '</button>' +
      '<button type="button" class="agy-ag-btn" data-ag-act="imp-append">' + esc(T("В конец", "Append")) + '</button>' +
      '<button type="button" class="agy-ag-btn" data-ag-act="imp-cancel">' + esc(T("Отмена", "Cancel")) + '</button>';
  }

  function closeEditor() {
    if (!modalEl) return false;
    try { modalEl.remove(); } catch (_) {}
    modalEl = null;
    pendingDoc = null;
    dirty = false;
    busy = false;
    return true;
  }

  function openEditor() {
    injectStyles();
    if (modalEl) {
      modalEl.style.display = "flex";
      return;
    }
    dirty = false;
    busy = true;
    pendingDoc = null;

    var el = document.createElement("div");
    el.id = "agy-agents-modal";
    el.setAttribute("data-agy-no-translate", "");
    el.innerHTML =
      '<div class="agy-ag-hdr">' +
        '<div class="agy-ag-titlebox">' +
          '<div class="agy-ag-title">' +
            '<span class="agy-ag-dot" data-ag-dot></span>' +
            '<span>' + esc(T("Инструкции (AGENTS.md)", "Instructions (AGENTS.md)")) + '</span>' +
          '</div>' +
          '<div class="agy-ag-sub">~/.gemini/config/AGENTS.md</div>' +
        '</div>' +
        '<button type="button" class="agy-ag-btn primary" data-ag-act="save">' + esc(T("Сохранить", "Save")) + '</button>' +
        '<button type="button" class="agy-ag-btn icon" data-ag-act="close" aria-label="' + esc(T("Закрыть", "Close")) + '">✕</button>' +
      '</div>' +
      '<div class="agy-ag-presets">' +
        '<button type="button" class="agy-ag-pill" data-ag-preset="concise">+ ' + esc(T("Краткие ответы", "Concise")) + '</button>' +
        '<button type="button" class="agy-ag-pill" data-ag-preset="strict">+ ' + esc(T("Строгий код", "Strict code")) + '</button>' +
        '<button type="button" class="agy-ag-pill" data-ag-preset="russian">+ ' + esc(T("Русский язык", "Language rule")) + '</button>' +
      '</div>' +
      '<div class="agy-ag-import-bar" data-ag-import-bar></div>' +
      '<div class="agy-ag-body">' +
        '<textarea class="agy-ag-ta" data-ag-ta spellcheck="false" placeholder="' + esc(T("Загрузка AGENTS.md…", "Loading AGENTS.md…")) + '"></textarea>' +
        '<div class="agy-ag-meta">' +
          '<span data-ag-stats></span>' +
          '<span>' + esc(T("Общие для Gemini и своих моделей", "Shared by Gemini & custom models")) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="agy-ag-foot">' +
        '<button type="button" class="agy-ag-btn" data-ag-act="import">' + esc(T("Загрузить документ", "Load document")) + '</button>' +
        '<button type="button" class="agy-ag-btn" data-ag-act="reload">' + esc(T("Обновить", "Reload")) + '</button>' +
        '<button type="button" class="agy-ag-btn" data-ag-act="reset">' + esc(T("Сбросить", "Reset")) + '</button>' +
        '<span class="agy-ag-status" data-ag-status></span>' +
      '</div>';

    var ta = el.querySelector("[data-ag-ta]");
    ta.addEventListener("input", function () {
      dirty = true;
      setStatus(T("Есть несохранённые изменения", "Unsaved changes"), false);
      updateStats();
    });

    el.addEventListener("click", function (ev) {
      var presetBtn = ev.target && ev.target.closest ? ev.target.closest("[data-ag-preset]") : null;
      if (presetBtn && !busy) {
        ta.value = (ta.value || "") + presetText(presetBtn.getAttribute("data-ag-preset"));
        dirty = true;
        setStatus(T("Правило добавлено — нажмите «Сохранить»", "Rule appended — tap Save"), false);
        updateStats();
        return;
      }

      var btn = ev.target && ev.target.closest ? ev.target.closest("button[data-ag-act]") : null;
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute("data-ag-act");

      if (act === "close") {
        if (dirty && typeof window.__agyConfirm === "function") {
          window.__agyConfirm(T("Закрыть без сохранения изменений в AGENTS.md?", "Close without saving AGENTS.md changes?"), function () {
            closeEditor();
          });
        } else {
          closeEditor();
        }
        return;
      }

      if (act === "save") {
        busy = true;
        setStatus(T("Сохранение…", "Saving…"), false);
        updateStats();
        saveInstructions(ta.value, function (err) {
          busy = false;
          if (err) {
            setStatus(T("Ошибка сохранения: ", "Save failed: ") + err, true);
          } else {
            dirty = false;
            setStatus(T("Сохранено в AGENTS.md", "Saved to AGENTS.md"), false);
          }
          updateStats();
        });
        return;
      }

      if (act === "reload") {
        busy = true;
        setStatus(T("Чтение с диска…", "Reloading…"), false);
        updateStats();
        loadInstructions(function (err, text) {
          busy = false;
          if (err) {
            setStatus(T("Ошибка чтения: ", "Read failed: ") + err, true);
          } else {
            ta.value = text;
            dirty = false;
            setStatus(T("Обновлено из файла", "Reloaded from disk"), false);
          }
          updateStats();
        });
        return;
      }

      if (act === "reset") {
        var doReset = function () {
          busy = true;
          setStatus(T("Восстановление…", "Restoring…"), false);
          updateStats();
          resetInstructions(function (err, text) {
            busy = false;
            if (err) {
              setStatus(T("Ошибка сброса: ", "Reset failed: ") + err, true);
            } else {
              ta.value = text;
              dirty = false;
              setStatus(T("Восстановлены стандартные правила", "Default rules restored"), false);
            }
            updateStats();
          });
        };
        if (typeof window.__agyConfirm === "function") {
          window.__agyConfirm(T("Восстановить AGENTS.md к стандартным правилам Android Antigravity?", "Restore AGENTS.md to default Android rules?"), doReset);
        } else if (confirm(T("Восстановить AGENTS.md к стандартным правилам?", "Restore AGENTS.md to defaults?"))) {
          doReset();
        }
        return;
      }

      if (act === "import") {
        pickDocument(function (err, doc) {
          if (err) {
            setStatus(err, true);
            return;
          }
          if (!doc) return;
          if (!ta.value || !ta.value.trim()) {
            ta.value = doc.text;
            dirty = true;
            setStatus(T("Загружен документ «" + doc.name + "» — нажмите «Сохранить»", "Loaded \"" + doc.name + "\" — tap Save"), false);
            updateStats();
          } else {
            pendingDoc = doc;
            renderImportBar();
          }
        });
        return;
      }

      if (act === "imp-replace" && pendingDoc) {
        var repName = pendingDoc.name;
        ta.value = pendingDoc.text;
        pendingDoc = null;
        dirty = true;
        renderImportBar();
        setStatus(T("Заменено из «" + repName + "» — нажмите «Сохранить»", "Replaced from \"" + repName + "\" — tap Save"), false);
        updateStats();
        return;
      }

      if (act === "imp-append" && pendingDoc) {
        var appName = pendingDoc.name;
        var sep = ta.value && !ta.value.endsWith("\n") ? "\n\n" : "\n";
        ta.value = ta.value + sep + pendingDoc.text;
        pendingDoc = null;
        dirty = true;
        renderImportBar();
        setStatus(T("Добавлено из «" + appName + "» — нажмите «Сохранить»", "Appended from \"" + appName + "\" — tap Save"), false);
        updateStats();
        return;
      }

      if (act === "imp-cancel") {
        pendingDoc = null;
        renderImportBar();
        return;
      }
    });

    document.body.appendChild(el);
    modalEl = el;
    updateStats();
    setStatus(T("Загрузка…", "Loading…"), false);

    loadInstructions(function (err, text) {
      if (!modalEl) return;
      busy = false;
      if (err) {
        if (hasLoaded) ta.value = cachedText;
        setStatus(T("Ошибка чтения: ", "Read failed: ") + err, true);
      } else {
        ta.value = text;
        dirty = false;
        setStatus(T("Загружено", "Loaded"), false);
      }
      updateStats();
    });
  }

  window.addEventListener("agy:agents-updated", function (ev) {
    if (!modalEl || dirty) return;
    var text = ev && ev.detail && typeof ev.detail.text === "string" ? ev.detail.text : cachedText;
    var ta = modalEl.querySelector("[data-ag-ta]");
    if (ta && ta.value !== text) {
      ta.value = text;
      updateStats();
    }
  });

  window.__agyAgentsEditor = {
    open: openEditor,
    close: closeEditor,
    isOpen: function () { return !!modalEl; }
  };
})();
