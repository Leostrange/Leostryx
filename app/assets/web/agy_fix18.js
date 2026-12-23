/* Leostryx fix18 п.1.1–1.4 — видимые карточки ошибок в веб-слое.
 *
 * Что реально умеет веб-слой (и только это здесь делается):
 *   1.1 пустой/немой ход и 'model output must contain either output
 *       text or tool calls' -> карточка empty_model_output с кнопками
 *       «Повторить» и «Сменить модель». Реальной кнопки повтора в DOM
 *       бандла не нашлось (проверено по data-testid/aria-label/тексту
 *       кнопок): если такая кнопка появится — кликаем её; иначе честно
 *       фокусируем композер и подставляем текст повтора (не отправляем).
 *       «Сменить модель» кликает реальный триггер селектора
 *       ([data-testid^="model-selector"] с aria-haspopup), если он есть.
 *   1.2 search_web 404 'Model unavailable for this key' -> карточка с
 *       объяснением и подсказкой exa / agy-browser. Само объявление
 *       тула search_web — ядро/сервер, из веба не чинится.
 *   1.3 'subagents stopped due to server restart' -> видимый баннер:
 *       субагенты остановлены перезапуском сервера, задачу надо
 *       перезапустить. Авто-восстановление ядра из веба недоступно.
 *   1.4 schedule 'conflicting early termination' -> понятная подсказка;
 *       бинарный файл («не поддерживается моделью», .gpg,
 *       application/octet-stream) -> карточка «файл сохранён, модель
 *       его не читает», путь — только если он реально виден в DOM.
 *
 * Детект — по тексту UI-обвязки чата (вне markdown-ответа, кода и
 * сообщений пользователя, как в agy_fun_notify.js), чтобы обсуждение
 * этих ошибок в самом ответе агента не вызывало карточку. Дедуп по
 * подписи (тип + фрагмент текста): одна и та же ошибка — одна карточка,
 * закрытая вручную повторно не всплывает в этой сессии.
 * Немой ход (без текста ошибки) ловится эвристикой: отправка -> агент
 * реально работал (Stop/agent-loading) -> замолчал, а в последнем ходе
 * нет ни текста ответа, ни шагов инструментов.
 *
 * Диагностика: __agyFix18Diag(), __agyFix18Test('empty'|'search'|
 * 'restart'|'schedule'|'binary') — показать карточку вручную.
 */
(function () {
  "use strict";
  if (window.__agyFix18) return;
  window.__agyFix18 = true;

  /* Язык: тот же источник истины, что у остальных модулей
     (__agyI18n / agy_locale_override), затем lang документа. */
  function ru() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function")
        return window.__agyI18n.getLanguage() === "ru";
    } catch (e) {}
    try {
      var ov = localStorage.getItem("agy_locale_override");
      if (ov === "ru") return true;
      if (ov === "en") return false;
    } catch (e) {}
    try {
      var lang = document.documentElement.getAttribute("lang") || "";
      if (/^ru\b/i.test(lang)) return true;
      if (/^en\b/i.test(lang)) return false;
    } catch (e) {}
    return true; /* канон приложения — русский по умолчанию (как fix15) */
  }
  function T(r, e) { return ru() ? r : e; }

  var CONVO_SEL = '[data-testid="conversation-view"]';
  var TURN_SEL = "[data-turn-content]";
  var PROSE_OR_CODE = '[data-markdown-root], .prose, pre, code, kbd, ' +
    '[data-testid="user-message"], [data-testid="user-input-step"], ' +
    'textarea, input, [contenteditable="true"], .agy-fix18-stack';

  function convoEl() {
    try { return document.querySelector(CONVO_SEL); } catch (e) { return null; }
  }
  function convoId() {
    var el = convoEl();
    try { return (el && el.getAttribute("data-cascade-id")) || ""; }
    catch (e) { return ""; }
  }
  function lastTurn() {
    var list;
    try { list = document.querySelectorAll(TURN_SEL); } catch (e) { return null; }
    if (!list || !list.length) return null;
    for (var i = list.length - 1; i >= 0; i--)
      if (list[i].getAttribute("data-turn-content") === "latest") return list[i];
    return list[list.length - 1];
  }

  /* Текст UI-обвязки узла: вне markdown/кода/сообщений пользователя. */
  function uiText(root) {
    if (!root) return "";
    var out = "";
    try {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var n;
      while ((n = w.nextNode())) {
        var el = n.parentElement;
        if (!el || (el.closest && el.closest(PROSE_OR_CODE))) continue;
        var s = (n.nodeValue || "").trim();
        if (s) out += " " + s;
      }
    } catch (e) {}
    return out;
  }

  /* ---------------- паттерны ошибок ---------------- */
  var PATTERNS = [
    { kind: "empty", re: /model output must contain either output text or tool calls|empty[_\s-]?model[_\s-]?output|model (?:returned|produced) an? empty (?:response|output)|пустой (?:ответ|вывод) модели|модель вернула пустой/i },
    { kind: "search", re: /model unavailable for this key|search_web[^\n]{0,80}(?:404|unavailable)|(?:404|unavailable)[^\n]{0,80}search_web/i },
    { kind: "restart", re: /subagents? (?:were |was )?stopped due to (?:a )?server restart|server restart[^\n]{0,60}subagents?|субагент[^\n]{0,60}перезапуск|перезапуск[^\n]{0,60}субагент/i },
    { kind: "schedule", re: /conflicting early termination|early termination[^\n]{0,60}conflict|конфликт[^\n]{0,40}досрочн[^\n]{0,30}заверш/i },
    { kind: "binary", re: /(?:not supported by (?:the )?model|unsupported (?:file|attachment|media)(?: type)?|не поддерживается моделью|модель не поддерживает)[^\n]{0,80}|application\/octet-stream[^\n]{0,60}(?:not supported|unsupported|не поддержива)|(?:not supported|unsupported|не поддержива)[^\n]{0,60}(?:application\/octet-stream|\.gpg\b)/i }
  ];

  function extractPath(text) {
    if (!text) return "";
    var m = text.match(/(?:\/[^\s"'<>()[\]]+|[A-Za-z]:\\[^\s"'<>()[\]]+)/);
    if (m && /\.[A-Za-z0-9]{1,8}$/.test(m[0].replace(/[.,;:]+$/, "")))
      return m[0].replace(/[.,;:]+$/, "");
    var f = text.match(/[\w.\-]+\.(?:gpg|pgp|bin|zip|tar|gz|7z|rar|exe|apk|key|pem|der)\b/i);
    return f ? f[0] : "";
  }

  /* ---------------- карточки ---------------- */
  var seen = {};       /* подпись -> true (показана или закрыта) */
  var diag = { shown: 0, kinds: {}, lastKind: "", silentTurns: 0 };
  var MAX_CARDS = 3;

  function signature(kind, snippet) {
    var s = (snippet || "").toLowerCase().replace(/\s+/g, " ").slice(0, 160);
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return kind + ":" + convoId() + ":" + h;
  }

  function stackEl() {
    var st = document.getElementById("agy-fix18-stack");
    if (st) return st;
    if (!document.body) return null;
    st = document.createElement("div");
    st.id = "agy-fix18-stack";
    st.className = "agy-fix18-stack";
    st.setAttribute("data-agy-no-translate", "");
    document.body.appendChild(st);
    return st;
  }

  function composerEl() {
    try {
      return document.querySelector(
        '[data-testid="agent-input-box"] [contenteditable="true"], ' +
        '[data-testid="agent-input-box"] textarea');
    } catch (e) { return null; }
  }
  function composerText(el) {
    try {
      return ((el.value !== undefined ? el.value : el.textContent) || "")
        .replace(/\s+/g, " ").trim();
    } catch (e) { return ""; }
  }
  /* Фокус композера + подстановка текста, только если поле пустое.
     Ничего не отправляем — отправка остаётся за пользователем. */
  function focusComposer(prefill) {
    var el = composerEl();
    if (!el) return false;
    try { el.scrollIntoView({ block: "nearest" }); } catch (e) {}
    try { el.focus(); } catch (e) {}
    if (prefill && !composerText(el)) {
      var done = false;
      try { done = document.execCommand("insertText", false, prefill); } catch (e) {}
      if (!done && el.tagName === "TEXTAREA") {
        try {
          el.value = prefill;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          done = true;
        } catch (e) {}
      }
      return done ? "prefilled" : "focused";
    }
    return "focused";
  }

  function visible(el) {
    if (!el || el.disabled) return false;
    try {
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }

  /* Реальная кнопка повтора, если бандл её когда-нибудь покажет. */
  function findRetryButton() {
    var cands;
    try {
      cands = document.querySelectorAll(
        'button[data-testid*="retry" i], button[data-testid*="regenerate" i], ' +
        '[role="button"][data-testid*="retry" i], button[aria-label*="retry" i], ' +
        'button[aria-label*="regenerate" i], button[title*="retry" i]');
    } catch (e) { cands = []; }
    for (var i = 0; i < cands.length; i++)
      if (visible(cands[i]) && !cands[i].closest(".agy-fix18-stack")) return cands[i];
    try {
      var btns = document.querySelectorAll(CONVO_SEL + " button");
      for (var j = 0; j < btns.length; j++) {
        var t = (btns[j].textContent || "").trim();
        if (/^(retry|regenerate|try again|повторить|повторить генерацию)$/i.test(t) &&
            visible(btns[j]) && !btns[j].closest(".agy-fix18-stack"))
          return btns[j];
      }
    } catch (e) {}
    return null;
  }

  /* Реальный триггер селектора модели (не меню и не пункты меню). */
  function findModelTrigger() {
    var cands;
    try {
      cands = document.querySelectorAll(
        '[data-testid="model-selector-orchestrator"][aria-haspopup], ' +
        '[data-testid^="model-selector"][aria-haspopup]');
    } catch (e) { cands = []; }
    for (var i = 0; i < cands.length; i++) {
      var id = cands[i].getAttribute("data-testid") || "";
      if (/menu|item|option|submenu|effort/i.test(id)) continue;
      if (visible(cands[i])) return cands[i];
    }
    return null;
  }

  function cardContent(kind, ctx) {
    ctx = ctx || {};
    switch (kind) {
      case "empty": return {
        title: T("Модель вернула пустой ответ", "The model returned an empty response"),
        body: T("Ход завершился без текста и без вызовов инструментов (empty_model_output). Это сбой на стороне модели, а не вашей задачи. Повторите запрос или смените модель.",
                "The turn ended with no text and no tool calls (empty_model_output). This is a model-side failure, not your task. Retry the request or switch the model."),
        actions: ["retry", "model"]
      };
      case "search": return {
        title: T("Поиск search_web недоступен для этого ключа", "search_web is unavailable for this key"),
        body: T("Сервер ответил 404 «Model unavailable for this key»: модель поиска не подключена к вашему ключу/тарифу. Само объявление тула чинится в ядре/на сервере, из приложения — никак. Обход: попросите агента искать через exa или agy-browser.",
                "The server replied 404 “Model unavailable for this key”: the search model is not enabled for your key/plan. The tool declaration itself is fixed in the core/server, not from the app. Workaround: ask the agent to search via exa or agy-browser."),
        actions: ["exa", "model"]
      };
      case "restart": return {
        title: T("Субагенты остановлены перезапуском сервера", "Subagents stopped due to a server restart"),
        body: T("Сервер перезапустился, и все запущенные субагенты были остановлены. Их работа не продолжится сама — авто-восстановление из приложения недоступно. Перезапустите задачу: агент подхватит контекст чата, но субагентов запустит заново.",
                "The server restarted and all running subagents were stopped. Their work will not resume on its own — auto-recovery is not available from the app. Restart the task: the agent keeps the chat context but will spawn subagents anew."),
        actions: ["restartTask"]
      };
      case "schedule": return {
        title: T("Конфликт досрочного завершения расписания", "Schedule early-termination conflict"),
        body: T("«Conflicting early termination»: задача расписания уже завершена или её досрочная остановка конфликтует с текущим состоянием. Не создавайте дубль — попросите агента проверить список расписаний и статус этой задачи, затем отменить или пересоздать её осознанно.",
                "“Conflicting early termination”: the scheduled task has already finished, or stopping it early conflicts with its current state. Do not create a duplicate — ask the agent to check the schedule list and this task's status, then cancel or recreate it deliberately."),
        actions: ["scheduleCheck"]
      };
      case "binary": return {
        title: T("Файл сохранён, но модель его не читает", "File saved, but the model cannot read it"),
        body: (ctx.path
          ? T("Бинарный файл не поддерживается моделью напрямую — она не видит его содержимое. Файл на месте: ", "A binary file is not supported by the model directly — it cannot see its contents. The file is here: ") + ctx.path + ". " +
            T("Попросите агента обработать его инструментами (терминал, расшифровка, распаковка), а не вложением в чат.", "Ask the agent to process it with tools (terminal, decryption, unpacking) instead of as a chat attachment.")
          : T("Бинарный файл не поддерживается моделью напрямую — она не видит его содержимое. Путь файла в интерфейсе не виден; проверьте папку загрузок/вложений. Попросите агента обработать файл инструментами (терминал, расшифровка, распаковка), а не вложением в чат.",
              "A binary file is not supported by the model directly — it cannot see its contents. The file path is not visible in the UI; check your downloads/attachments folder. Ask the agent to process it with tools (terminal, decryption, unpacking) instead of as a chat attachment.")),
        actions: ctx.path ? ["copyPath", "binaryAsk"] : ["binaryAsk"]
      };
    }
    return null;
  }

  var ACTION_LABEL = {
    retry: function () { return T("Повторить", "Retry"); },
    model: function () { return T("Сменить модель", "Switch model"); },
    exa: function () { return T("Попросить через exa", "Ask via exa"); },
    restartTask: function () { return T("Перезапустить задачу", "Restart the task"); },
    scheduleCheck: function () { return T("Проверить расписания", "Check schedules"); },
    copyPath: function () { return T("Скопировать путь", "Copy path"); },
    binaryAsk: function () { return T("Попросить обработать файл", "Ask to process the file"); }
  };

  function runAction(action, card, hintEl, ctx) {
    function hint(msg) { if (hintEl) { hintEl.textContent = msg; hintEl.style.display = ""; } }
    if (action === "retry") {
      var btn = findRetryButton();
      if (btn) { btn.click(); dismiss(card); return; }
      var r = focusComposer(T("Продолжи с того места, где остановился. Предыдущий ответ был пустым.",
                              "Continue from where you stopped. The previous response was empty."));
      hint(r === "prefilled"
        ? T("Кнопки повтора в интерфейсе нет — текст подставлен в поле ввода, нажмите отправку.",
            "There is no retry button in the UI — the text is in the input box, press send.")
        : T("Кнопки повтора в интерфейсе нет — отправьте сообщение ещё раз из поля ввода.",
            "There is no retry button in the UI — send the message again from the input box."));
      return;
    }
    if (action === "model") {
      var trig = findModelTrigger();
      if (trig) { trig.click(); return; }
      hint(T("Селектор модели сейчас не виден на экране — откройте его в поле ввода чата.",
             "The model selector is not visible on screen right now — open it in the chat input area."));
      return;
    }
    if (action === "exa") {
      var r2 = focusComposer(T("Не используй search_web (он недоступен для этого ключа) — ищи через exa или agy-browser и продолжи задачу.",
                               "Do not use search_web (unavailable for this key) — search via exa or agy-browser and continue the task."));
      hint(r2 === "prefilled"
        ? T("Текст подставлен в поле ввода — нажмите отправку.", "The text is in the input box — press send.")
        : T("Напишите агенту в поле ввода, чтобы искал через exa / agy-browser.",
            "Tell the agent in the input box to search via exa / agy-browser."));
      return;
    }
    if (action === "restartTask") {
      var r3 = focusComposer(T("Сервер перезапускался и субагенты были остановлены. Перезапусти задачу с текущего места: проверь, что уже сделано, и продолжи.",
                               "The server restarted and subagents were stopped. Restart the task from the current point: check what is already done and continue."));
      hint(r3 === "prefilled"
        ? T("Текст подставлен в поле ввода — нажмите отправку.", "The text is in the input box — press send.")
        : T("Напишите агенту в поле ввода, чтобы перезапустил задачу.",
            "Tell the agent in the input box to restart the task."));
      return;
    }
    if (action === "scheduleCheck") {
      var r4 = focusComposer(T("Проверь список расписаний и статус задачи, по которой был конфликт досрочного завершения (conflicting early termination). Дубль не создавай — сначала покажи, что с ней сейчас.",
                               "Check the schedule list and the status of the task that hit the conflicting early termination. Do not create a duplicate — first show its current state."));
      hint(r4 === "prefilled"
        ? T("Текст подставлен в поле ввода — нажмите отправку.", "The text is in the input box — press send.")
        : T("Напишите агенту в поле ввода, чтобы проверил расписания.",
            "Tell the agent in the input box to check the schedules."));
      return;
    }
    if (action === "copyPath" && ctx && ctx.path) {
      var ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(ctx.path);
          ok = true;
        }
      } catch (e) {}
      if (!ok) {
        try {
          var ta = document.createElement("textarea");
          ta.value = ctx.path;
          ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand("copy");
          ta.remove();
        } catch (e) {}
      }
      hint(ok ? T("Путь скопирован.", "Path copied.")
              : T("Не удалось скопировать — путь указан в тексте карточки.",
                  "Copy failed — the path is in the card text."));
      return;
    }
    if (action === "binaryAsk") {
      var p = ctx && ctx.path ? " " + ctx.path : "";
      var r5 = focusComposer(T("Обработай бинарный файл инструментами (терминал/расшифровка/распаковка), модель его напрямую не читает:" + p,
                               "Process the binary file with tools (terminal/decryption/unpacking); the model cannot read it directly:" + p));
      hint(r5 === "prefilled"
        ? T("Текст подставлен в поле ввода — нажмите отправку.", "The text is in the input box — press send.")
        : T("Напишите агенту в поле ввода, чтобы обработал файл инструментами.",
            "Tell the agent in the input box to process the file with tools."));
    }
  }

  function dismiss(card) {
    try { card.remove(); } catch (e) {}
  }

  function showCard(kind, snippet, ctx) {
    var content = cardContent(kind, ctx);
    if (!content) return false;
    var sig = signature(kind, snippet || kind);
    if (seen[sig]) return false;
    seen[sig] = true;
    var st = stackEl();
    if (!st) return false;
    while (st.children.length >= MAX_CARDS) st.removeChild(st.firstChild);

    var card = document.createElement("div");
    card.className = "agy-fix18-card agy-fix18-" + kind +
      (kind === "restart" ? " agy-fix18-banner" : "");
    card.setAttribute("role", "alert");
    card.setAttribute("data-agy-fix18-kind", kind);

    var head = document.createElement("div");
    head.className = "agy-fix18-head";
    var dot = document.createElement("span");
    dot.className = "agy-fix18-dot";
    var title = document.createElement("span");
    title.className = "agy-fix18-title";
    title.textContent = content.title;
    var close = document.createElement("button");
    close.type = "button";
    close.className = "agy-fix18-close";
    close.textContent = "✕";
    close.setAttribute("aria-label", T("Закрыть", "Close"));
    close.addEventListener("click", function () { dismiss(card); });
    head.appendChild(dot); head.appendChild(title); head.appendChild(close);

    var body = document.createElement("div");
    body.className = "agy-fix18-body";
    body.textContent = content.body;

    var hintEl = document.createElement("div");
    hintEl.className = "agy-fix18-hint";
    hintEl.style.display = "none";

    var actions = document.createElement("div");
    actions.className = "agy-fix18-actions";
    content.actions.forEach(function (action, idx) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "agy-fix18-btn" + (idx === 0 ? " agy-fix18-btn-primary" : "");
      b.textContent = ACTION_LABEL[action]();
      b.addEventListener("click", function () { runAction(action, card, hintEl, ctx); });
      actions.appendChild(b);
    });

    card.appendChild(head);
    card.appendChild(body);
    card.appendChild(hintEl);
    card.appendChild(actions);
    st.appendChild(card);

    diag.shown++;
    diag.kinds[kind] = (diag.kinds[kind] || 0) + 1;
    diag.lastKind = kind;
    return true;
  }

  /* ---------------- сканирование DOM ---------------- */
  function scanText(text) {
    if (!text) return;
    for (var i = 0; i < PATTERNS.length; i++) {
      var p = PATTERNS[i];
      var m = text.match(p.re);
      if (!m) continue;
      var at = Math.max(0, (m.index || 0) - 120);
      var snippet = text.slice(at, (m.index || 0) + 240);
      var ctx = p.kind === "binary" ? { path: extractPath(snippet) || extractPath(text) } : {};
      showCard(p.kind, snippet, ctx);
    }
  }

  function scan() {
    try {
      /* Only scan real error/alert/toast elements — never normal chat message prose
         (mentioning "empty_model_output" in text used to trigger false cards over input). */
      var nodes = document.querySelectorAll(
        '[role="alert"]:not(.agy-fix18-card), [data-testid*="error" i]:not(.agy-fix18-card), [data-testid*="toast" i], [class*="toast" i]');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el || el.closest && el.closest(".agy-fix18-card")) continue;
        scanText(el.textContent || "");
      }
    } catch (e) {}
  }

  var scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(function () { scanTimer = 0; scan(); }, 400);
  }
  try {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var t = muts[i].target;
        if (t && t.closest && t.closest(".agy-fix18-stack")) continue;
        scheduleScan();
        return;
      }
    }).observe(document.documentElement,
      { childList: true, subtree: true, characterData: true });
  } catch (e) {}

  /* ---------------- 1.1: немой ход без текста ошибки ----------------
     Взвод только по реальной отправке (как agy_fun_notify): кнопка
     отправки или Enter с опустевшим полем. Агент должен реально
     поработать и замолчать; в последнем ходе при этом нет ни текста
     ответа, ни шагов инструментов, ни ошибки (ошибку покажет скан). */
  var SETTLE_MS = 3000;
  var arm = null;
  var armTicker = null;

  function isAgentBusy() {
    try {
      return !!document.querySelector(
        '[data-tooltip-id="input-send-button-cancel-tooltip"],' +
        '[data-testid="send-button-pending"],' +
        '[data-testid="agent-loading"]');
    } catch (e) { return false; }
  }

  function armSilentWatch() {
    arm = { at: Date.now(), cascadeId: convoId(), seenBusy: false, lastBusy: Date.now() };
    if (!armTicker) armTicker = setInterval(armTick, 700);
  }
  function disarm() {
    arm = null;
    if (armTicker) { clearInterval(armTicker); armTicker = null; }
  }

  function turnHasContent(turn) {
    if (!turn) return false;
    try {
      if (turn.querySelector(
        '[data-markdown-root], [data-testid*="tool" i], [data-testid*="step" i], ' +
        '[data-testid*="error" i], [role="alert"], pre, img'))
        return true;
    } catch (e) {}
    var txt = uiText(turn).replace(/\s+/g, " ").trim();
    /* служебные подписи хода (время, кнопки) не считаем ответом */
    txt = txt.replace(/\b(?:copy|копировать|retry|повторить)\b/gi, "").trim();
    return txt.length >= 2;
  }

  function armTick() {
    if (!arm) { disarm(); return; }
    var now = Date.now();
    if (now - arm.at > 4 * 3600 * 1000) { disarm(); return; }
    if (!arm.cascadeId) arm.cascadeId = convoId();
    if (isAgentBusy()) { arm.seenBusy = true; arm.lastBusy = now; return; }
    if (!arm.seenBusy) return;
    if (now - arm.lastBusy < SETTLE_MS) return;
    var done = arm;
    disarm();
    if (done.cascadeId && convoId() && convoId() !== done.cascadeId) return;
    var turn = lastTurn();
    if (!turn || turnHasContent(turn)) return;
    diag.silentTurns++;
    showCard("empty", "silent-turn:" + done.cascadeId + ":" + done.at, {});
  }

  document.addEventListener("click", function (e) {
    try {
      var b = e.target && e.target.closest &&
        e.target.closest('[data-testid="send-button"]');
      if (!b || b.disabled) return;
      if (!b.closest('[data-testid="agent-input-box"]')) return;
      armSilentWatch();
    } catch (err) {}
  }, true);

  document.addEventListener("keydown", function (e) {
    try {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      var tg = e.target;
      if (!tg || !tg.closest || !tg.closest('[data-testid="agent-input-box"]')) return;
      if (!(tg.tagName === "TEXTAREA" || tg.isContentEditable ||
            tg.getAttribute("role") === "textbox")) return;
      if (!composerText(tg)) return;
      setTimeout(function () {
        try { if (tg.isConnected && composerText(tg) === "") armSilentWatch(); }
        catch (err) {}
      }, 450);
    } catch (err) {}
  }, true);

  window.__agyFix18Diag = function () {
    return {
      shown: diag.shown, kinds: diag.kinds, lastKind: diag.lastKind,
      silentTurns: diag.silentTurns, seen: Object.keys(seen).length,
      retryButton: !!findRetryButton(), modelTrigger: !!findModelTrigger(),
      composer: !!composerEl(), lang: ru() ? "ru" : "en"
    };
  };
  window.__agyFix18Test = function (kind) {
    return showCard(kind, "manual-test:" + kind + ":" + Date.now(),
      kind === "binary" ? { path: "/storage/emulated/0/Download/example.gpg" } : {});
  };

  scheduleScan();
})();
