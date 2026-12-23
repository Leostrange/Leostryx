/* Leostryx — fun completion overlay.
 *
 * Когда агент завершает задачу, показываем гифку и играем звук:
 *   - приложение на экране, тот же чат  -> гифка прямо в переписке;
 *   - приложение на экране, другой чат  -> оверлей (в чужую переписку не лезем);
 *   - приложение в фоне                 -> завершение запоминается (15 мин)
 *                                          и отдаётся при возврате в приложение.
 * Раньше фон и чужой чат просто выбрасывались (`done:background -> skip`),
 * а системного уведомления на завершение хода нет — длинная сборка или
 * установка заканчивалась полной тишиной.
 *
 * Как определяется завершение (см. блок «ТРИГГЕР» ниже):
 *   1. взвод ТОЛЬКО по реальной отправке сообщения (кнопка отправки,
 *      Enter с опустевшим полем, RPC SendUserCascadeMessage);
 *   2. затем агент должен реально поработать (Stop-кнопка композера /
 *      agent-loading / GetTurnDiff) и замолчать на SETTLE_MS;
 *   3. гифка показывается только в том каскаде (data-cascade-id), в котором
 *      отправляли, — открытие старой переписки её не вызывает.
 * Таймеры в фоне Android замораживает, поэтому при возврате в приложение
 * взвод «доседывается» через GRACE_MS, если индикатор занятости уже исчез.
 *
 * Звук: WebView требует жеста пользователя (setMediaPlaybackRequiresUserGesture),
 * поэтому первый `play()` без жеста отклоняется с NotAllowedError. Общий
 * элемент Audio разблокируется первым касанием беззвучным прогоном, а
 * заблокированное воспроизведение встаёт в очередь и повторяется на следующем
 * жесте — вместо того чтобы потеряться в пустом .catch().
 *
 * Настройка (в «Оформление» приложения или напрямую):
 *   localStorage.setItem('agy.funDoneGif', 'https://.../funny.gif')  — своя гифка/картинка
 *   localStorage.setItem('agy.funDoneEnabled', '1' | '0')            — вкл/выкл
 *   localStorage.setItem('agy.funDonePreset', 'michael'|'nice'|...)
 *   localStorage.setItem('agy.funDoneInChat', '0')                   — оверлей вместо чата
 * Отключить показ: agy.funDoneEnabled = '0'
 *
 * Диагностика в консоли WebView:
 *   __agyFunDiag()  — состояние (enabled, inChat, gif, sound, audioUnlocked,
 *                     soundQueued, visible, armed, seenBusy, pending, log);
 *   __agyFunFire()  — принудительно показать гифку и проиграть звук.
 */
(function () {
  "use strict";
  function get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }

  /* Модуль рисует свои элементы поверх бандла, поэтому нужен локальный
     выбор строки RU/EN по общему источнику языка. */
  function ruT() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (e) {}
    return /^ru\b/i.test(navigator.language || "");
  }
  function T(r, e) { return ruT() ? r : e; }
  /* --- АВАРИЙНЫЙ KILL-SWITCH ---
     Если в localStorage agyFunSafeMode=1 — скрипт полностью отключён:
     никаких перехватов fetch/Audio/WebSocket, никакого DOM-демона.
     Включить обратно: localStorage.setItem('agyFunSafeMode','0') */
  var SAFE = false;
  try { SAFE = localStorage.getItem("agyFunSafeMode") === "1"; } catch (e) {}
  // Также проверяем deep-link leostryx://disable-fun — можно выключить без захода в приложение
  try {
    var q = (location.search || "").toLowerCase();
    if (q.indexOf("agysafe=1") !== -1) { SAFE = true; try { localStorage.setItem("agyFunSafeMode", "1"); } catch (e) {} }
  } catch (e) {}
  function notificationsEnabled() {
    return !SAFE && get("agy.funDoneEnabled", "1") !== "0";
  }

  /* --- Миграция «залипшего» выключения ------------------------------------
     До этой версии блок настроек писал только `agy.funDoneEnabled`, поэтому
     отличить осознанное «выключил» от случайного/сброшенного значения было
     нельзя, и модуль мог годами молчать при выбранных пресете и звуке.
     Теперь выключение помечается вторым ключом. Если отметки нет, а флаг
     равен «0» — это наследие старой сборки, возвращаем показ включённым. */
  (function migrateDisabledFlag() {
    try {
      if (get("agy.funDoneEnabled", "1") !== "1" &&
          get("agy.funDoneDisabledByUser", "0") !== "1") {
        localStorage.setItem("agy.funDoneEnabled", "1");
        dbg("migrate:flag-reenabled");
      }
    } catch (e) {}
  })();

  /* Строка состояния в блоке настроек должна обновляться не только по
     действию пользователя, но и когда триггер взводится сам. Держим список
     активных обновляторов: смонтированный блок регистрирует свой. */
  var statusUpdaters = [];
  function refreshAllStatus() {
    for (var i = 0; i < statusUpdaters.length; i++) {
      try { statusUpdaters[i](); } catch (e) {}
    }
  }

  var PRESETS = {
    michael:  "/gifs/fun_michael.gif",   // Michael Rosen "Nice"
    nice:     "/gifs/fun_nice.gif",      // DiCaprio clap "NICE"
    bateman:  "/gifs/fun_bateman.gif",   // Patrick Bateman "NICE"
    deadpool: "/gifs/fun_deadpool.gif",  // Deadpool "VERY NICE!!"
    jeremiah: "/gifs/fun_jeremiah.gif"   // Jeremiah Johnson nod
  };

  var DURATION_MS = 4000;

  /* Пресеты короткого звука. app-done — штатный звук приложения,
     chime/pop — собственные mp3, лежащие прямо в assets/web (раньше тянулись
     с CDN jsDelivr: без сети звук молчал, а сам запрос уходил наружу).
     Ключи chime/pop оставлены прежними, чтобы уже сохранённый в localStorage
     выбор пользователя продолжал работать; изменились только подписи и файлы. */
  var SOUNDS = {
    "app-done": "/antigravityCascadeDone.mp3", // встроенный звук приложения
    chime:      "/leostryx_portal.mp3",        // Portal — «портальный» гул
    pop:        "/leostryx_bell.mp3",          // Bell — короткий колокольчик
    excellent:  "/leostryx_excellent.mp3"      // Excellent!
  };

  var ERR_PRESETS = {
    facepalm: "/gifs/fail_facepalm.gif",
    gosling:  "/gifs/fail_gosling.gif",
    misha:    "/gifs/fail_misha.gif",
    dunk:     "/gifs/fail_dunk.gif"
  };

  var ERR_SOUNDS = {
    terminated: "/leostryx_fail_terminated.mp3",
    winxp:      "/leostryx_fail_winxp.mp3",
    mgs:        "/leostryx_fail_mgs.mp3",
    spongebob:  "/leostryx_fail_spongebob.mp3"
  };

  var customGifDataUrl = "";
  var customSoundDataUrl = "";
  var customErrGifDataUrl = "";
  var customErrSoundDataUrl = "";

  function openMediaDb(cb) {
    try {
      if (typeof indexedDB === "undefined") { cb(null); return; }
      var req = indexedDB.open("agyFunMedia", 1);
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore("files"); } catch (_) {}
      };
      req.onsuccess = function () { cb(req.result); };
      req.onerror = function () { cb(null); };
    } catch (_) { cb(null); }
  }
  function mediaSave(key, val, cb) {
    openMediaDb(function (db) {
      if (!db) { if (cb) cb(false); return; }
      try {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").put(val, key);
        tx.oncomplete = function () { if (cb) cb(true); };
        tx.onerror = function () { if (cb) cb(false); };
      } catch (_) { if (cb) cb(false); }
    });
  }
  function mediaLoad(key, cb) {
    openMediaDb(function (db) {
      if (!db) { cb(null); return; }
      try {
        var tx = db.transaction("files", "readonly");
        var req = tx.objectStore("files").get(key);
        req.onsuccess = function () { cb(req.result || null); };
        req.onerror = function () { cb(null); };
      } catch (_) { cb(null); }
    });
  }
  function mediaDelete(key, cb) {
    openMediaDb(function (db) {
      if (!db) { if (cb) cb(); return; }
      try {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").delete(key);
        tx.oncomplete = function () { if (cb) cb(); };
        tx.onerror = function () { if (cb) cb(); };
      } catch (_) { if (cb) cb(); }
    });
  }

  // Warm up saved custom media from IndexedDB on load
  mediaLoad("gif", function (rec) { if (rec && rec.dataUrl) { customGifDataUrl = rec.dataUrl; refreshAllStatus(); } });
  mediaLoad("sound", function (rec) { if (rec && rec.dataUrl) { customSoundDataUrl = rec.dataUrl; refreshAllStatus(); } });
  mediaLoad("err_gif", function (rec) { if (rec && rec.dataUrl) { customErrGifDataUrl = rec.dataUrl; refreshAllStatus(); } });
  mediaLoad("err_sound", function (rec) { if (rec && rec.dataUrl) { customErrSoundDataUrl = rec.dataUrl; refreshAllStatus(); } });

  function soundSrc(isErr) {
    if (isErr) {
      var ep = get("agy.funErrSound", "terminated");
      if (ep === "custom" && customErrSoundDataUrl) return customErrSoundDataUrl;
      if (ERR_SOUNDS[ep]) return ERR_SOUNDS[ep];
      var eu = get("agy.funErrSoundUrl", "");
      if (eu && /^(https?:|data:audio|blob:)/.test(eu)) return eu;
      return ERR_SOUNDS.terminated;
    }
    var p = get("agy.funDoneSound", "app-done");
    if (p === "custom" && customSoundDataUrl) return customSoundDataUrl;
    if (SOUNDS[p]) return SOUNDS[p];
    var u = get("agy.funDoneSoundUrl", "");
    if (u && /^(https?:|data:audio|blob:)/.test(u)) return u;
    return SOUNDS["app-done"];
  }

  function gifSrc(isErr) {
    if (isErr) {
      var ep = get("agy.funErrPreset", "facepalm");
      if (ep === "custom" && customErrGifDataUrl) return customErrGifDataUrl;
      if (ep && ERR_PRESETS[ep]) return ERR_PRESETS[ep];
      var eu = get("agy.funErrGif", "");
      if (eu && /^(https?:|data:image|blob:|\.?\/)/.test(eu)) return eu;
      return ERR_PRESETS.facepalm;
    }
    var preset = get("agy.funDonePreset", "");
    if (preset === "custom" && customGifDataUrl) return customGifDataUrl;
    if (preset && PRESETS[preset]) return PRESETS[preset];
    var u = get("agy.funDoneGif", "");
    if (u && /^(https?:|data:image|blob:|\.?\/)/.test(u)) return u;
    return PRESETS.michael;
  }

  /* Загружаем GIF через fetch → FileReader → data URI
     data: URL работает в любом WebView без SSL/CORS ограничений */
  var GIF_CACHE = {};
  function loadGifDataUrl(src, callback) {
    if (src && /^(data:|blob:)/.test(src)) { callback(src); return; }
    if (GIF_CACHE[src]) { callback(GIF_CACHE[src]); return; }
    var origin = "";
    try { origin = window.location.origin; } catch(e) {}
    var absSrc = src;
    if (src && src[0] === "/" && origin) absSrc = origin + src;
    else if (src && src[0] === "." && origin) absSrc = origin + "/" + src.replace(/^\.\//,"");
    dbg("gifLoad:src=" + absSrc.slice(0,70));
    try {
      fetch(absSrc).then(function(r) {
        dbg("gifLoad:status=" + r.status);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.blob();
      }).then(function(b) {
        var reader = new FileReader();
        reader.onloadend = function() {
          var dataUrl = reader.result;
          GIF_CACHE[src] = dataUrl;
          dbg("gifLoad:ok len=" + (dataUrl ? dataUrl.length : 0));
          callback(dataUrl);
        };
        reader.onerror = function() {
          dbg("gifLoad:reader-err");
          callback(absSrc);
        };
        reader.readAsDataURL(b);
      }).catch(function(e) {
        dbg("gifLoad:fetch-err=" + String(e).slice(0,50));
        callback(absSrc);
      });
    } catch(e) {
      dbg("gifLoad:ex=" + String(e).slice(0,50));
      callback(src);
    }
  }
  var loadGifBlob = loadGifDataUrl;

  // Предзагрузка активных гифок (успех и ошибка) в память сразу при запуске
  setTimeout(function() {
    try { loadGifDataUrl(gifSrc(false), function() { dbg("preload:ok-ready"); }); } catch(e) {}
    try { loadGifDataUrl(gifSrc(true), function() { dbg("preload:err-ready"); }); } catch(e) {}
  }, 1000);

  var overlay = null, hideTimer = null;

  function buildOverlay(blobSrc, isErr) {
    var el = document.createElement("div");
    el.id = "agy-fun-done";
    el.setAttribute("style",
      "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;flex-direction:column;" +
      "background:rgba(0,0,0,.6);opacity:0;transition:opacity .25s ease;backdrop-filter:blur(2px);");
    var img = document.createElement("img");
    img.src = blobSrc || gifSrc(isErr);
    img.alt = isErr ? T("Ошибка выполнения!", "Task failed!") : T("Задача выполнена!", "Task done!");
    img.setAttribute("style",
      "max-width:76vw;max-height:60vh;border-radius:18px;box-shadow:0 12px 48px rgba(0,0,0,.8);" +
      "transform:scale(.85);transition:transform .25s cubic-bezier(.2,1.4,.4,1);background:#1a1a1a;");
    var label = document.createElement("div");
    label.textContent = isErr ? T("Ошибка выполнения ❌", "Task failed ❌") : T("Задача завершена! 🎉", "Task complete! 🎉");
    label.setAttribute("style",
      "margin-top:20px;color:#fff;" +
      "font:600 20px/1.3 system-ui,sans-serif;text-shadow:0 2px 8px rgba(0,0,0,.8);pointer-events:none;");
    el.appendChild(img); el.appendChild(label);
    el.addEventListener("click", hide);
    return el;
  }

  function show(isErr) {
    if (overlay) {
      clearTimeout(hideTimer);
      try { overlay.remove(); } catch (_) {}
      overlay = null;
    }
    loadGifDataUrl(gifSrc(isErr), function (dataSrc) {
      overlay = buildOverlay(dataSrc, isErr);
      (document.body || document.documentElement).appendChild(overlay);
      void overlay.offsetWidth;
      overlay.style.opacity = "1";
      var img = overlay.querySelector("img");
      if (img) img.style.transform = "scale(1)";
      hideTimer = setTimeout(hide, DURATION_MS);
    });
  }

  function hide() {
    if (!overlay) return;
    clearTimeout(hideTimer);
    var el = overlay; overlay = null;
    el.style.opacity = "0";
    setTimeout(function () { try { el.remove(); } catch(e) {} }, 300);
  }

  /* --- In-chat mode: вставляем гифку прямо в переписку --- */

  var CONVO_SEL = '[data-testid="conversation-view"]';
  var VIEWPORT_SEL = '[data-testid="autoscroll-viewport"]';

  function convoEl() {
    try { return document.querySelector(CONVO_SEL); } catch (e) { return null; }
  }
  /* Каскад, открытый на экране. Именно этот id привязывает гифку к чату:
     задачи в других чатах (и просто открытая история) её не показывают. */
  function convoId() {
    var el = convoEl();
    try { return (el && el.getAttribute("data-cascade-id")) || ""; } catch (e) { return ""; }
  }

  /* Возвращает {host, scroller}:
     host     — куда вставлять гифку (внутрь последнего хода агента),
     scroller — что прокручивать (только он, не страница). */
  function findChatContainer() {
    var vp = null;
    try { vp = document.querySelector(VIEWPORT_SEL); } catch (e) {}
    if (vp) return { host: vp.firstElementChild || vp, scroller: vp };

    var convo = convoEl();
    if (convo) return { host: convo, scroller: convo };

    var alt = document.querySelector('[class*="conversation-view"], [class*="conversation"], main [role="log"]');
    if (alt) return { host: alt, scroller: alt };
    return null;
  }

  /* Последний ход агента растянут на всю высоту ленты: в бандле внешний
     контейнер хода получает `min-height: calc(100cqh - 50px)` (у вьюпорта
     `container-type: size`). Поэтому всё, что вставлено ПОСЛЕ списка
     сообщений, оказывалось у самого низа экрана — гифка «отрывалась» от
     текста на пол-экрана. Внутренний `[data-turn-content]` — обычный
     flex-столбец по высоте содержимого, поэтому гифка встаёт вплотную
     под последним ответом. */
  var TURN_SEL = "[data-turn-content]";
  function lastTurnContent() {
    var list;
    try { list = document.querySelectorAll(TURN_SEL); } catch (e) { return null; }
    if (!list || !list.length) return null;
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].getAttribute("data-turn-content") === "latest") return list[i];
    }
    return list[list.length - 1];
  }

  function insertGifToElement(chat, dataUrl, isErr) {
    if (!chat || !chat.host) return false;
    var host = chat.host, scroller = chat.scroller || host;
    // Убираем предыдущую гифку (где бы она ни лежала)
    var stale;
    try { stale = document.querySelectorAll(".agy-fun-chat"); } catch (e) { stale = []; }
    for (var s = 0; s < stale.length; s++) {
      try { if (stale[s]._agyKeep) clearInterval(stale[s]._agyKeep); } catch (e) {}
      try { stale[s].remove(); } catch (e) {}
    }

    var wrap = document.createElement("div");
    wrap.className = "agy-fun-chat";
    wrap.setAttribute("style",
      "display:flex;flex-direction:column;align-items:center;margin:8px auto 4px;padding:8px 12px 10px;" +
      "background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:16px;" +
      "box-shadow:0 4px 20px rgba(0,0,0,0.35);max-width:280px;box-sizing:border-box;pointer-events:auto;");

    var img = document.createElement("img");
    img.src = dataUrl;
    img.alt = isErr ? T("Ошибка выполнения!", "Task failed!") : T("Задача выполнена!", "Task done!");
    img.setAttribute("style",
      "max-width:260px;max-height:190px;border-radius:12px;object-fit:cover;display:block;background:#18181b;");

    var caption = document.createElement("div");
    caption.textContent = isErr ? T("Ошибка выполнения ❌", "Task failed ❌") : T("Задача выполнена 🎉", "Task done 🎉");
    caption.setAttribute("style",
      "margin-top:6px;font:500 12px/1.3 system-ui,sans-serif;color:var(--text-secondary,#94a3b8);text-align:center;");

    wrap.appendChild(img);
    wrap.appendChild(caption);

    /* Вставка в последний ход агента. Узел живёт в дереве, которым владеет
       React: любой его re-render (финализация хода, приход статуса
       инструментов) выбрасывает наши элементы, и гифка исчезает через
       мгновение. Поэтому тот же самый узел возвращается на место, пока не
       истечёт его 35-секундный срок. */
    function place() {
      var turn = lastTurnContent();
      if (turn) {
        turn.appendChild(wrap);
        return true;
      }
      var inputRow = null;
      try {
        inputRow = host.querySelector('[class*="px-4 pb-2"], [class*="composer"], form, textarea')?.closest('div[class*="items-center"]');
      } catch (e) {}
      if (inputRow && inputRow.parentElement === host) {
        host.insertBefore(wrap, inputRow);
        return true;
      }
      if (host) { host.appendChild(wrap); return true; }
      return false;
    }

    if (!place()) return false;

    dbg("chatInsert:inserted ok");
    // Только мгновенный скролл списка сообщений. smooth-скролл во время
    // анимации клавиатуры WebView применял ко всей странице — чат «отрывался»
    // от контейнера. Страницу не трогаем вообще.
    try { scroller.scrollTop = scroller.scrollHeight; } catch (e) {}

    // Авто-удаление через 35 секунд; до этого — удержание узла в дереве.
    // Возвращать узел можно только в тот же каскад: иначе при переходе в
    // другую переписку гифка «прилипала» к чужому последнему ходу.
    var born = Date.now(), replaced = 0, atId = convoId();
    wrap._agyKeep = setInterval(function () {
      try {
        if (Date.now() - born > 35000) {
          clearInterval(wrap._agyKeep); wrap._agyKeep = null;
          try { wrap.remove(); } catch (e) {}
          return;
        }
        if (atId && convoId() && convoId() !== atId) {
          clearInterval(wrap._agyKeep); wrap._agyKeep = null;
          try { wrap.remove(); } catch (e) {}
          dbg("chatInsert:left-chat -> drop");
          return;
        }
        var inDoc = false;
        try { inDoc = document.contains(wrap); } catch (e) { inDoc = !!wrap.parentNode; }
        if (inDoc) return;
        if (replaced >= 10) { clearInterval(wrap._agyKeep); wrap._agyKeep = null; return; }
        replaced++;
        place();
        dbg("chatInsert:restored " + replaced);
      } catch (e) {}
    }, 800);
    return true;
  }

  /* done(placed) вызывается всегда: true — гифка в чате, false — ставить
     некуда (открыт не чат или другой каскад). Тогда funShow покажет
     обычный оверлей вместо молчания. */
  function chatInsert(expectedCascadeId, done, isErr) {
    done = done || function () {};
    var chat = findChatContainer();
    if (!chat) {
      dbg("chatInsert:not-on-chat-screen -> overlay");
      done(false);
      return;
    }
    var cur = convoId();
    if (expectedCascadeId && cur && cur !== expectedCascadeId) {
      dbg("chatInsert:other-chat -> overlay");
      done(false);
      return;
    }
    loadGifDataUrl(gifSrc(isErr), function (dataUrl) {
      done(!!insertGifToElement(chat, dataUrl, isErr));
    });
  }

  var lastShow = 0;
  var scriptStart = Date.now();
  try { dbg("init:origin=" + window.location.origin); } catch(e) {}
  function dbg(s) {
    try { window.__agyFunDebug = (window.__agyFunDebug || []).concat([s]).slice(-40); } catch (e) {}
  }
  function funShow(expectedCascadeId, opts) {
    opts = opts || {};
    var isErr = !!opts.isErr;
    var now = Date.now();
    if (!opts.force) {
      if (now - scriptStart < 8000) { dbg("skip:warmup"); return; }
      if (now - lastShow < 2000) { dbg("skip:dup"); return; }
    }
    lastShow = now;
    var inChat = get("agy.funDoneInChat", "1") !== "0";
    dbg("fire:inChat=" + inChat + " err=" + isErr + (opts.force ? " force" : ""));
    var triggerSound = !opts.noSound;
    if (!inChat || opts.overlay) {
      show(isErr);
      if (triggerSound) playSound(isErr);
      return;
    }
    chatInsert(expectedCascadeId, function (placed) {
      if (!placed) { dbg("fallback:skip-overlay-in-chat"); }
      if (triggerSound) playSound(isErr);
    }, isErr);
  }

  var AUDIO = null, audioUnlocked = false, soundQueued = false, soundQueuedErr = false;

  function audioEl() {
    if (AUDIO) return AUDIO;
    try {
      AUDIO = new Audio();
      try { AUDIO.preload = "auto"; } catch (e) {}
    } catch (e) { AUDIO = null; }
    return AUDIO;
  }

  function unlockAudio() {
    if (audioUnlocked) return;
    var a = audioEl();
    if (!a) return;
    try {
      a.muted = true;
      if (a.getAttribute("src") !== soundSrc(false)) a.setAttribute("src", soundSrc(false));
      var p = a.play();
      if (p && typeof p.then === "function") {
        p.then(function () {
          try { a.pause(); a.currentTime = 0; } catch (e) {}
          try { a.muted = false; } catch (e) {}
          audioUnlocked = true;
          dbg("audio:unlocked");
          refreshAllStatus();
          if (soundQueued) { var qErr = soundQueuedErr; soundQueued = false; soundQueuedErr = false; playSound(qErr); }
        }).catch(function (e) {
          try { a.muted = false; } catch (e2) {}
          dbg("audio:unlock-err=" + ((e && e.name) || "err"));
        });
      }
    } catch (e) { dbg("audio:unlock-ex"); }
  }

  function onGesture() {
    if (!notificationsEnabled()) return;
    if (audioUnlocked) {
      if (soundQueued) { var qErr = soundQueuedErr; soundQueued = false; soundQueuedErr = false; playSound(qErr); }
      return;
    }
    unlockAudio();
  }

  ["pointerdown", "touchstart", "keydown"].forEach(function (ev) {
    try { document.addEventListener(ev, onGesture, { capture: true, passive: true }); }
    catch (e) { try { document.addEventListener(ev, onGesture, true); } catch (e2) {} }
  });

  function playSound(isErr) {
    var a = audioEl();
    if (!a) { dbg("audio:none"); return; }
    try {
      var src = soundSrc(isErr);
      if (a.getAttribute("src") !== src) a.setAttribute("src", src);
      try { a.currentTime = 0; } catch (e) {}
      a.muted = false;
      try { a.volume = 1; } catch (e) {}
      var p = a.play();
      if (p && typeof p.then === "function") {
        p.then(function () { audioUnlocked = true; dbg("audio:ok err=" + !!isErr); })
         .catch(function (e) {
           var n = (e && e.name) || "err";
           if (n === "NotAllowedError") { soundQueued = true; soundQueuedErr = !!isErr; dbg("audio:blocked -> queued"); }
           else dbg("audio:err=" + n);
         });
      }
    } catch (e) { dbg("audio:ex"); }
  }

  function isForeground() {
    try { return document.visibilityState === "visible"; }
    catch (e) { return true; }
  }

  /* ═══════════════════════════════════════════════════════════════
     ТРИГГЕР: завершение задачи, которую отправил пользователь
     ───────────────────────────────────────────────────────────────
     Взводится ТОЛЬКО реальной отправкой сообщения:
       • клик по кнопке отправки внутри блока ввода (send-button),
       • Enter в поле ввода — и только если поле действительно опустело,
       • RPC SendUserCascadeMessage (если fetch его видит).
     Потом ждём, пока агент реально поработает (Stop-кнопка композера /
     agent-loading / GetTurnDiff) и замолчит на SETTLE_MS.
     Гифка показывается только в том же каскаде (data-cascade-id),
     поэтому простое открытие старой переписки её не вызывает.
     ═══════════════════════════════════════════════════════════════ */
  var SETTLE_MS = 4200;                 // столько тишины = задача завершена
  var ARM_TTL_MS = 4 * 3600 * 1000;     // страховка от «вечного» взвода
  var arm = null;                       // { at, cascadeId, seenBusy, lastActivity }
  var armTicker = null;

  /* Агент работает? Композер на время работы показывает кнопку Cancel
     (data-tooltip-id="input-send-button-cancel-tooltip"), в переписке —
     индикатор agent-loading. Ни тот, ни другой не появляется при
     открытии истории. */
  function isAgentBusy() {
    try {
      return !!document.querySelector(
        '[data-tooltip-id="input-send-button-cancel-tooltip"],' +
        '[data-testid="input-cancel-button"],' +
        '[data-testid="send-button-pending"],' +
        '[data-testid="send-button-loading"],' +
        '[data-testid="agent-loading"]');
    } catch (e) { return false; }
  }

  function readComposer(el) {
    try {
      var v = (el.value !== undefined ? el.value : el.textContent) || "";
      return v.replace(/\s+/g, " ").trim();
    } catch (e) { return ""; }
  }

  var PROSE_OR_CODE = '[data-markdown-root], .prose, pre, code, [data-testid="user-message"], .agy-fun-chat, textarea, input';
  var ERR_NODE_SEL = '[data-testid*="error" i], [role="alert"], [class*="error-banner" i], [class*="ErrorBanner"], .text-error, .text-vscode-errorForeground';
  var GLOBAL_ERR_SEL =
    '[data-testid="input-box-notification-card"][data-agy-error-card="1"],' +
    '[data-testid="input-box-notification-card"],' +
    '[data-agy-fix18-kind],' +
    '#agy-empty-output-banner,' +
    '[data-testid="chat-composer-error"],' +
    '[data-testid="chat-composer-media-error"],' +
    '[data-testid="chat-composer-dictation-error"],' +
    '[data-testid="sidecar-error-banner"],' +
    '[data-testid="credentials-error-banner"],' +
    '[data-testid="pending-coordinator-error"],' +
    '[data-testid*="error" i]:not(.agy-fun-chat),' +
    '[role="alert"]:not(.agy-fun-chat)';
  var ERR_TEXT_RE = /(?:Agent (?:execution )?terminated due to error|Agent execution failed|The agent has encountered an internal error|Something went wrong|Error ID:\s*\S+|Error:\s*request failed|Request failed\s*\(code|Rate limit|Quota exceeded|Resource exhausted|Your quota for .{0,80}has been reached|You have exhausted your (?:capacity|quota)|Our servers are experiencing high traffic|model output must contain either output text or tool calls|empty_model_output|Failed to fetch|NetworkError|Network error|Connection (?:lost|failed|refused|reset)|Service unavailable|Timed out|Internal server error|HTTP\s*(?:400|401|403|404|408|429|500|502|503|504)|loop detected|request_loop_detected|Выполнение агента завершилось с ошибкой|Агент остановлен из-за ошибки|Произошла внутренняя ошибка агента|Что-то пошло не так|Идентификатор ошибки:\s*\S+|Ваша квота для .{0,80}исчерпана|Квота для этой модели исчерпана|Ресурс исчерпан|Превышен лимит|Исчерпан лимит|Превышен срок ожидания|Доступ запрещ[её]н|Ошибка запроса|Ошибка сети|Нет соединения|Потеряно соединение|Сервер недоступен|пустой (?:ответ|вывод) модели|модель вернула пустой)/i;

  var engineFinishTimer = null;
  var recentEngineError = null;
  var lastErrDetected = false;

  function isVisibleEl(el) {
    if (!el) return false;
    if (el.isConnected === false) return false;
    try {
      if (el.style) {
        if (el.style.display === "none" || el.style.visibility === "hidden" || el.style.opacity === "0") return false;
      }
      if (typeof window.getComputedStyle === "function") {
        var cs = window.getComputedStyle(el);
        if (cs && (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0")) return false;
      }
      if (el.getBoundingClientRect) {
        var r = el.getBoundingClientRect();
        if (r && r.height === 0 && r.width === 0) return false;
        if (r && r.height === 0) return false;
      }
    } catch (_) {}
    return true;
  }

  function nodeSig(el) {
    if (!el) return "";
    try {
      var id = el.id || "";
      var tid = (el.getAttribute && el.getAttribute("data-testid")) || "";
      var txt = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140);
      return (el.tagName || "") + "|" + id + "|" + tid + "|" + txt;
    } catch (_) { return ""; }
  }

  function nonProseText(root) {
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
    } catch (_) {}
    return out.slice(-1500);
  }

  function snapshotErrorState() {
    var nodes = typeof WeakSet !== "undefined" ? new WeakSet() : null;
    var sigs = typeof Set !== "undefined" ? new Set() : null;
    try {
      var latest = lastTurnContent();
      if (latest) {
        var ln = latest.querySelectorAll(ERR_NODE_SEL);
        for (var i = 0; i < ln.length; i++) {
          if (isVisibleEl(ln[i])) {
            if (nodes) nodes.add(ln[i]);
            if (sigs) sigs.add(nodeSig(ln[i]));
          }
        }
      }
      var gn = document.querySelectorAll(GLOBAL_ERR_SEL);
      for (var g = 0; g < gn.length; g++) {
        if (isVisibleEl(gn[g])) {
          if (nodes) nodes.add(gn[g]);
          if (sigs) sigs.add(nodeSig(gn[g]));
        }
      }
    } catch (_) {}
    var startTurn = lastTurnContent();
    return {
      nodes: nodes,
      sigs: sigs,
      startTurnEl: startTurn,
      startTurnTextLen: nonProseText(startTurn).length
    };
  }

  function isPreExisting(el, armRef) {
    if (!armRef || !el) return false;
    try {
      if (armRef.preExistingNodes && armRef.preExistingNodes.has(el)) return true;
      if (armRef.preExistingSigs && armRef.preExistingSigs.has(nodeSig(el))) return true;
    } catch (_) {}
    return false;
  }

  function prunePreExisting(armRef) {
    if (!armRef || !armRef.preExistingSigs || !armRef.preExistingSigs.size) return;
    try {
      var liveSigs = new Set();
      var gn = document.querySelectorAll(GLOBAL_ERR_SEL);
      for (var g = 0; g < gn.length; g++) {
        if (isVisibleEl(gn[g])) liveSigs.add(nodeSig(gn[g]));
      }
      var latest = lastTurnContent();
      if (latest) {
        var ln = latest.querySelectorAll(ERR_NODE_SEL);
        for (var i = 0; i < ln.length; i++) {
          if (isVisibleEl(ln[i])) liveSigs.add(nodeSig(ln[i]));
        }
      }
      armRef.preExistingSigs.forEach(function (sig) {
        if (!liveSigs.has(sig)) armRef.preExistingSigs.delete(sig);
      });
    } catch (_) {}
  }

  function armTrigger(source) {
    if (!notificationsEnabled()) return;
    if (engineFinishTimer) { clearTimeout(engineFinishTimer); engineFinishTimer = null; }
    var now = Date.now();
    var id = convoId();
    var snap = snapshotErrorState();
    recentEngineError = null;
    arm = {
      at: now,
      cascadeId: (id && id !== "conversation") ? id : "",
      seenBusy: false,
      failed: false,
      lastActivity: now,
      preExistingNodes: snap.nodes,
      preExistingSigs: snap.sigs,
      startTurnEl: snap.startTurnEl,
      startTurnTextLen: snap.startTurnTextLen
    };
    dbg("arm:" + source + " id=" + (arm.cascadeId || "?"));
    if (!armTicker) armTicker = setInterval(armTick, 700);
    refreshAllStatus();
  }

  function disarm(reason) {
    if (!arm) return;
    arm = null;
    if (armTicker) { clearInterval(armTicker); armTicker = null; }
    dbg("disarm:" + reason);
    refreshAllStatus();
  }

  function detectTurnError(armRef) {
    try {
      // 1. Проверяем ТОЛЬКО последний ход (lastTurnContent берёт последний узел),
      // пропуская старый ход до начала работы агента по новому запросу.
      var latest = lastTurnContent();
      var skipLatest = !!(armRef && latest && latest === armRef.startTurnEl && !armRef.seenBusy);
      if (latest && !skipLatest) {
        var errNodes = latest.querySelectorAll(ERR_NODE_SEL);
        for (var i = 0; i < errNodes.length; i++) {
          var en = errNodes[i];
          if (!en || (en.closest && en.closest(PROSE_OR_CODE))) continue;
          if (!isVisibleEl(en) || isPreExisting(en, armRef)) continue;
          if ((en.textContent || "").trim()) {
            lastErrDetected = true;
            return true;
          }
        }

        // Проверяем текст только в UI-обвязке хода (вне markdown-ответа и кода),
        // чтобы упоминания ошибок в обычном ответе агента не вызывали гифку ошибки.
        var uiTxt = nonProseText(latest);
        if (armRef && latest === armRef.startTurnEl && armRef.startTurnTextLen > 0) {
          uiTxt = uiTxt.slice(armRef.startTurnTextLen);
        }
        if (uiTxt && ERR_TEXT_RE.test(uiTxt)) {
          lastErrDetected = true;
          return true;
        }
      }

      // 2. Глобальные карточки и баннеры ошибок вне последнего хода
      // (включая input-box-notification-card, chat-composer-error, fix18, empty-output-banner).
      var globals = document.querySelectorAll(GLOBAL_ERR_SEL);
      for (var g = 0; g < globals.length; g++) {
        var gn = globals[g];
        if (!gn || (gn.closest && gn.closest(PROSE_OR_CODE))) continue;
        if (!isVisibleEl(gn) || isPreExisting(gn, armRef)) continue;
        var gt = (gn.textContent || "").trim();
        if (!gt) continue;
        if (gn.getAttribute("data-agy-error-card") === "1" ||
            gn.hasAttribute("data-agy-fix18-kind") ||
            gn.id === "agy-empty-output-banner") {
          lastErrDetected = true;
          return true;
        }
        if (gn.getAttribute("data-testid") === "input-box-notification-card") {
          if (ERR_TEXT_RE.test(gt)) {
            lastErrDetected = true;
            return true;
          }
          continue;
        }
        if (ERR_TEXT_RE.test(gt) || /error|ошибка|сбой|failed|unavailable|timeout|empty_model_output/i.test(gt)) {
          lastErrDetected = true;
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  var PENDING_TTL_MS = 15 * 60 * 1000;
  var pendingDone = null;

  function announce(cascadeId, opts) {
    if (!notificationsEnabled()) return;
    opts = opts || {};
    var isErr = !!opts.isErr;
    if (!isForeground()) {
      pendingDone = { at: Date.now(), cascadeId: cascadeId || "", soundPlayed: true, isErr: isErr };
      dbg("announce:background err=" + isErr + " -> playSound & pending");
      if (!opts.silent) playSound(isErr);
      return;
    }
    var cur = convoId();
    if (cascadeId && cur !== cascadeId) {
      var inChat = get("agy.funDoneInChat", "1") !== "0";
      if (inChat) {
        dbg("announce:other-screen -> sound only (in-chat mode)");
        if (!opts.silent) playSound(isErr);
        return;
      }
      dbg("announce:other-chat -> overlay");
      funShow("", { force: true, overlay: true, noSound: opts.silent, isErr: isErr });
      return;
    }
    funShow(cascadeId, { force: opts.force, noSound: opts.silent, isErr: isErr });
  }

  function flushPending() {
    if (!pendingDone) return;
    var p = pendingDone;
    pendingDone = null;
    if (Date.now() - p.at > PENDING_TTL_MS) { dbg("pending:expired"); return; }
    dbg("pending:deliver");
    announce(p.cascadeId, { silent: !!p.soundPlayed, isErr: !!p.isErr });
  }

  function armTick() {
    if (!notificationsEnabled()) { disarm("disabled"); return; }
    if (!arm) { disarm("idle"); return; }
    var now = Date.now();
    if (now - arm.at > ARM_TTL_MS) { disarm("ttl"); return; }

    if (!arm.cascadeId) {
      var id = convoId();
      if (id && id !== "conversation") arm.cascadeId = id;
    }
    /* Ошибка могла появиться в DOM раньше отклика RPC (или RPC вообще
       шёл не через fetch — WebSocket). Поэтому ошибку ищем всегда, а не
       только после того, как агент «поработал». */
    if (!arm.failed && detectTurnError(arm)) {
      arm.failed = true;
      arm.seenBusy = true;
      arm.lastActivity = now;
      dbg("tick:error-detected");
    }
    if (isAgentBusy()) {
      arm.seenBusy = true;
      prunePreExisting(arm);
      if (!arm.failed) arm.lastActivity = now;
      if (arm.failed && now - arm.at > 30000) {
        /* Ошибка уже видна, но индикатор занятости не гаснет: показываем
           гифку, не дожидаясь, пока он исчезнет сам. */
        dbg("trigger:err-override-busy");
        var doneE = arm;
        disarm("completed");
        announce(doneE.cascadeId, { isErr: true });
        return;
      }
      return;
    }
    if (!arm.seenBusy && !arm.failed) return;
    if (!arm.failed && now - arm.lastActivity < SETTLE_MS) return;
    /* При ошибке не ждём полной тишины SETTLE_MS: баннер мог появиться
       мгновенно (400), а индикатор занятости — не погаснуть. */
    if (arm.failed && now - arm.lastActivity < 1200) return;

    var done = arm;
    disarm("completed");
    var isErr = !!(done.failed || detectTurnError(done));
    dbg("trigger:task-completed err=" + isErr);
    announce(done.cascadeId, { isErr: isErr });
  }

  function markActivity() {
    if (!arm) return;
    arm.lastActivity = Date.now();
    arm.seenBusy = true;
  }

  /* Авторитативные события от ядра UI (generated/main.js: wEd / Bmb)
     и от agy_resilient.js (agy:empty-model-output). */
  try {
    window.addEventListener("agy:empty-model-output", function () {
      recentEngineError = { at: Date.now(), cascadeId: convoId() };
      if (arm) {
        arm.failed = true;
        arm.seenBusy = true;
        arm.lastActivity = Date.now();
      }
      dbg("ev:empty-model-output");
    });

    window.addEventListener("agy:turn-finished", function (ev) {
      if (!notificationsEnabled()) { disarm("disabled"); return; }
      var d = (ev && ev.detail) || {};
      var cid = d.cascadeId || "";
      if (d.isCanceled) {
        if (engineFinishTimer) { clearTimeout(engineFinishTimer); engineFinishTimer = null; }
        disarm("user-canceled");
        dbg("ev:turn-canceled");
        return;
      }
      if (arm && arm.cascadeId && cid && arm.cascadeId !== cid) return;
      var recentErr = !!(recentEngineError && Date.now() - recentEngineError.at < 15000 &&
        (!cid || !recentEngineError.cascadeId || recentEngineError.cascadeId === cid));
      var engineErr = !!(d.isErr || (arm && arm.failed) || recentErr);
      var snapArm = arm;
      var targetCid = cid || (snapArm && snapArm.cascadeId) || convoId();
      disarm("engine-turn-finished");
      if (engineFinishTimer) { clearTimeout(engineFinishTimer); engineFinishTimer = null; }
      dbg("ev:turn-finished err=" + engineErr + " reason=" + d.reason);
      engineFinishTimer = setTimeout(function () {
        engineFinishTimer = null;
        if (!notificationsEnabled()) return;
        var stillRecent = !!(recentEngineError && Date.now() - recentEngineError.at < 15000);
        var finalErr = !!(engineErr || stillRecent || detectTurnError(snapArm));
        recentEngineError = null;
        dbg("trigger:engine-turn err=" + finalErr);
        announce(targetCid, { isErr: finalErr });
      }, engineErr ? 120 : 450);
    });

    window.addEventListener("agy:cascade-finished", function (ev) {
      if (!notificationsEnabled() || !arm) return;
      var d = (ev && ev.detail) || {};
      var cid = d.cascadeId || "";
      if (arm.cascadeId && cid && arm.cascadeId !== cid) return;
      // В активном чате на экране сработает agy:turn-finished (wEd);
      // этот хук страхует фон и переключение на другой экран/чат.
      if (isForeground() && (!cid || cid === convoId())) return;
      if (d.isCanceled) {
        disarm("cascade-canceled");
        return;
      }
      var isErr = !!(d.isErr || arm.failed);
      var targetCid = cid || arm.cascadeId;
      disarm("cascade-finished");
      dbg("trigger:cascade-finished err=" + isErr);
      announce(targetCid, { isErr: isErr });
    });
  } catch (e) {}

  var GRACE_MS = 1500;
  try {
    document.addEventListener("visibilitychange", function () {
      if (!isForeground()) return;
      dbg("visible");
      onGesture();
      if (arm && !arm.seenBusy && !isAgentBusy()) {
        setTimeout(function () {
          if (arm && !arm.seenBusy && !isAgentBusy()) {
            dbg("visible:settle-armed");
            arm.seenBusy = true;
            arm.lastActivity = Date.now();
          }
        }, GRACE_MS);
      }
      setTimeout(flushPending, 600);
    }, false);
  } catch (e) {}

  try {
    var origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = function (input) {
        var low = "";
        try {
          var url = typeof input === "string" ? input : (input && input.url) || "";
          if (url) {
            low = url.toLowerCase();
            if (low.indexOf("sendusercascademessage") !== -1) armTrigger("rpc");
            else if (low.indexOf("getturndiff") !== -1) markActivity();
          }
        } catch (e) {}
        var resP = origFetch.apply(this, arguments);
        if (low && (low.indexOf("sendusercascademessage") !== -1 || low.indexOf("streamagentstateupdates") !== -1) && resP && typeof resP.then === "function") {
          resP.then(function (resp) {
            if (resp && resp.status >= 400 && arm) {
              arm.failed = true;
              arm.seenBusy = true;
              arm.lastActivity = Date.now();
              dbg("rpc:http-err=" + resp.status);
            }
          }, function () {
            if (arm) {
              arm.failed = true;
              arm.seenBusy = true;
              arm.lastActivity = Date.now();
              dbg("rpc:net-err");
            }
          });
        }
        return resP;
      };
    }
  } catch (e) {}

  /* Кнопка отправки — самый надёжный сигнал на телефоне. */
  document.addEventListener("click", function (e) {
    try {
      var retryBtn = e.target && e.target.closest && e.target.closest('[data-testid="chat-composer-retry"]');
      if (retryBtn && !retryBtn.disabled) { armTrigger("retry"); return; }
      var b = e.target && e.target.closest && e.target.closest('[data-testid="send-button"]');
      if (!b || b.disabled) return;
      if (!b.closest('[data-testid="agent-input-box"]')) return;
      armTrigger("send-button");
    } catch (err) {}
  }, true);

  /* Enter в композере: взводим только если сообщение реально ушло (поле
     опустело). Раньше Enter в ЛЮБОМ поле (поиск, переименование) взводил
     триггер и не снимал его — из-за этого гифка выскакивала при открытии
     старой переписки. */
  document.addEventListener("keydown", function (e) {
    try {
      if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
      var tg = e.target;
      if (!tg || !tg.closest || !tg.closest('[data-testid="agent-input-box"]')) return;
      if (!(tg.tagName === "TEXTAREA" || tg.isContentEditable || tg.getAttribute("role") === "textbox")) return;
      if (!readComposer(tg)) return;      // пустой Enter — не отправка
      setTimeout(function () {
        try { if (!tg.isConnected) return; } catch (err) {}
        if (readComposer(tg) === "") armTrigger("enter");
        else { try { dbg("skip:enter-not-sent"); } catch (err2) {} }
      }, 450);
    } catch (err) {}
  }, true);

  /* --- Блок настроек в «Оформление» (Appearance) ---
     Использует mount-хост div.agy-fun-done-host, вставленный в экран Appearance
     (как у brand/customizations), плюс polling-fallback на заголовок. */
  function buildSettingsBox() {
    var box = document.createElement("div");
    box.id = "agy-fun-done-settings";
    box.setAttribute("style",
      "margin:16px 0;padding:16px;border:1px solid var(--border,#333);border-radius:12px;" +
      "background:var(--background,transparent);color:var(--foreground,#eee);font:14px system-ui,sans-serif;");

    var okGifLabels = { michael: "😐 Nice", nice: "👏 DiCaprio", bateman: "😏 Bateman", deadpool: "🗡 Deadpool", jeremiah: "🤠 Jeremiah" };
    var okSndLabels = { "app-done": "🔔 " + T("Стандартный", "Default"), chime: "🌀 Portal", pop: "🛎 Bell", excellent: "🏆 Excellent" };
    var errGifLabels = { facepalm: "🤦 Facepalm", gosling: "❄️ Gosling", misha: "😐 " + T("Миша", "Misha"), dunk: "🏀 Dunk" };
    var errSndLabels = { terminated: "🤖 Terminated", winxp: "🪟 WinXP", mgs: "❗ MGS", spongebob: "🎺 SpongeBob" };

    function gifGrid(map, labels, attr) {
      return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        Object.keys(map).map(function (k) {
          return '<button type="button" ' + attr + '="' + k + '" style="padding:4px;display:flex;flex-direction:column;align-items:center;gap:4px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#222);color:inherit;cursor:pointer;font-size:12px">' +
            '<img src="' + map[k] + '" style="width:80px;height:50px;object-fit:cover;border-radius:6px">' +
            (labels[k] || k) + '</button>';
        }).join("") + '</div>';
    }
    function soundGrid(map, labels, attr) {
      return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        Object.keys(map).map(function (k) {
          return '<button type="button" ' + attr + '="' + k + '" style="padding:6px 12px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#222);color:inherit;cursor:pointer;font-size:13px">' +
            (labels[k] || k) + '</button>';
        }).join("") + '</div>';
    }
    function pickerRow(idPrefix, accept, labelText) {
      return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
        '<label for="' + idPrefix + '-file" id="' + idPrefix + '-pick" style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#222);color:inherit;cursor:pointer;font-size:13px">📂 ' + labelText + '</label>' +
        '<input id="' + idPrefix + '-file" type="file" accept="' + accept + '" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">' +
        '<span id="' + idPrefix + '-badge" style="display:none;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font-size:12px;background:rgba(79,124,255,.15);border:1px solid var(--primary,#4f7cff)">' +
          '<span id="' + idPrefix + '-name" style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>' +
          '<button type="button" id="' + idPrefix + '-clear" style="background:none;border:none;color:inherit;cursor:pointer;padding:0 2px;font-size:13px" title="' + T("Удалить", "Remove") + '">✕</button>' +
        '</span></div>';
    }

    box.innerHTML =
      '<div style="font-weight:600;margin-bottom:8px">🎉 ' + T("Гифка и звук при завершении задачи", "GIF & sound on task completion") + '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-bottom:10px">' +
      '<input type="checkbox" id="agy-fd-on"> ' + T("Показывать гифку, когда приложение на экране", "Show the GIF while the app is on screen") + '</label>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-bottom:12px">' +
      '<input type="checkbox" id="agy-fd-chat"> ' + T("Показывать гифку в чате (в переписке, а не на весь экран)", "Show the GIF inline in the chat (instead of full screen)") + '</label>' +
      '<div style="display:flex;gap:6px;margin-bottom:12px;padding:3px;border-radius:10px;background:var(--secondary,#222);border:1px solid var(--border,#444)">' +
        '<button type="button" data-fun-tab="ok" style="flex:1;padding:7px 10px;border-radius:8px;border:none;cursor:pointer;font-size:13px;font-weight:600">✅ ' + T("При успехе", "On success") + '</button>' +
        '<button type="button" data-fun-tab="err" style="flex:1;padding:7px 10px;border-radius:8px;border:none;cursor:pointer;font-size:13px;font-weight:600">❌ ' + T("При ошибке", "On error") + '</button>' +
      '</div>' +
      '<div data-fun-pane="ok">' +
        gifGrid(PRESETS, okGifLabels, "data-preset") +
        pickerRow("agy-fd-gif", "image/gif,image/webp,image/png,image/jpeg", T("Выбрать гифку с устройства", "Choose GIF from device")) +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
        '<input id="agy-fd-url" placeholder="' + T("Ссылка на свою гифку (https://...)", "Link to your own GIF (https://...)") + '" style="flex:1;padding:8px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#1a1a1a);color:inherit">' +
        '<button type="button" id="agy-fd-apply" style="padding:8px 14px;border-radius:8px;border:none;background:var(--primary,#4f7cff);color:#fff;cursor:pointer">' + T("ОК", "OK") + '</button></div>' +
        '<div style="font-weight:600;margin:10px 0 8px">🔊 ' + T("Звук при успехе", "Success sound") + '</div>' +
        soundGrid(SOUNDS, okSndLabels, "data-sound") +
        pickerRow("agy-fd-sound", "audio/*,.mp3,.wav,.ogg,.m4a", T("Выбрать звук с устройства", "Choose sound from device")) +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
        '<input id="agy-fd-sound-url" placeholder="' + T("Ссылка на свой звук (https://...mp3)", "Link to your own sound (https://...mp3)") + '" style="flex:1;padding:8px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#1a1a1a);color:inherit">' +
        '<button type="button" id="agy-fd-sound-apply" style="padding:8px 14px;border-radius:8px;border:none;background:var(--primary,#4f7cff);color:#fff;cursor:pointer">' + T("ОК", "OK") + '</button></div>' +
        '<button type="button" id="agy-fd-test" style="padding:6px 12px;border-radius:8px;border:1px solid var(--border,#444);background:transparent;color:inherit;cursor:pointer">▶ ' + T("Показать пример (успех)", "Preview (success)") + '</button>' +
      '</div>' +
      '<div data-fun-pane="err" style="display:none">' +
        gifGrid(ERR_PRESETS, errGifLabels, "data-err-preset") +
        pickerRow("agy-fe-gif", "image/gif,image/webp,image/png,image/jpeg", T("Выбрать гифку ошибки с устройства", "Choose error GIF from device")) +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
        '<input id="agy-fe-url" placeholder="' + T("Ссылка на гифку ошибки (https://...)", "Link to error GIF (https://...)") + '" style="flex:1;padding:8px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#1a1a1a);color:inherit">' +
        '<button type="button" id="agy-fe-apply" style="padding:8px 14px;border-radius:8px;border:none;background:var(--primary,#4f7cff);color:#fff;cursor:pointer">' + T("ОК", "OK") + '</button></div>' +
        '<div style="font-weight:600;margin:10px 0 8px">🔊 ' + T("Звук при ошибке", "Error sound") + '</div>' +
        soundGrid(ERR_SOUNDS, errSndLabels, "data-err-sound") +
        pickerRow("agy-fe-sound", "audio/*,.mp3,.wav,.ogg,.m4a", T("Выбрать звук ошибки с устройства", "Choose error sound from device")) +
        '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
        '<input id="agy-fe-sound-url" placeholder="' + T("Ссылка на звук ошибки (https://...mp3)", "Link to error sound (https://...mp3)") + '" style="flex:1;padding:8px;border-radius:8px;border:1px solid var(--border,#444);background:var(--secondary,#1a1a1a);color:inherit">' +
        '<button type="button" id="agy-fe-sound-apply" style="padding:8px 14px;border-radius:8px;border:none;background:var(--primary,#4f7cff);color:#fff;cursor:pointer">' + T("ОК", "OK") + '</button></div>' +
        '<button type="button" id="agy-fe-test" style="padding:6px 12px;border-radius:8px;border:1px solid var(--border,#444);background:transparent;color:inherit;cursor:pointer">▶ ' + T("Показать пример (ошибка)", "Preview (error)") + '</button>' +
      '</div>' +
      '<div id="agy-fd-status" style="margin-top:10px;font-size:12px;color:var(--muted-foreground,#888)"></div>';

    var activeTab = "ok";
    function switchTab(t) {
      activeTab = t === "err" ? "err" : "ok";
      box.querySelectorAll("[data-fun-pane]").forEach(function (p) {
        p.style.display = p.getAttribute("data-fun-pane") === activeTab ? "" : "none";
      });
      box.querySelectorAll("[data-fun-tab]").forEach(function (b) {
        var on = b.getAttribute("data-fun-tab") === activeTab;
        b.style.background = on ? "var(--primary,#4f7cff)" : "transparent";
        b.style.color = on ? "#fff" : "inherit";
        b.style.opacity = on ? "1" : "0.75";
      });
    }
    box.querySelectorAll("[data-fun-tab]").forEach(function (b) {
      b.addEventListener("click", function () { switchTab(b.getAttribute("data-fun-tab")); });
    });
    switchTab("ok");

    var on = box.querySelector("#agy-fd-on");
    on.checked = get("agy.funDoneEnabled", "1") !== "0";
    on.addEventListener("change", function () {
      try {
        localStorage.setItem("agy.funDoneEnabled", on.checked ? "1" : "0");
        localStorage.setItem("agy.funDoneDisabledByUser", on.checked ? "0" : "1");
      } catch (e) {}
      refreshStatus();
    });
    function refreshStatus() {
      var el = box.querySelector("#agy-fd-status");
      if (!el) return;
      var enabled = notificationsEnabled();
      var unlocked = audioUnlocked;
      var parts = [];
      parts.push(enabled ? T("показ включён", "enabled") : T("показ выключен", "disabled"));
      parts.push(unlocked ? T("звук разблокирован", "sound unlocked")
                          : T("звук ждёт касания", "sound waits for a tap"));
      if (arm) parts.push(T("триггер взведён", "trigger armed"));
      el.textContent = parts.join(" · ");
      el.style.color = enabled ? "var(--muted-foreground,#888)" : "var(--primary,#4f7cff)";
    }
    if (statusUpdaters.indexOf(refreshStatus) < 0) statusUpdaters.push(refreshStatus);
    refreshStatus();

    var chat = box.querySelector("#agy-fd-chat");
    chat.checked = get("agy.funDoneInChat", "1") !== "0";
    chat.addEventListener("change", function () {
      try { localStorage.setItem("agy.funDoneInChat", chat.checked ? "1" : "0"); } catch (e) {}
    });

    function wireFilePicker(prefix, dbKey, lsKey, lsNameKey, lsUrlKey, fallbackVal, setter) {
      var inp = box.querySelector("#" + prefix + "-file");
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          var dataUrl = String(fr.result || "");
          if (!dataUrl) return;
          setter(dataUrl);
          mediaSave(dbKey, { name: f.name, dataUrl: dataUrl });
          try {
            localStorage.setItem(lsKey, "custom");
            localStorage.setItem(lsNameKey, f.name);
            if (lsUrlKey) localStorage.removeItem(lsUrlKey);
          } catch (e) {}
          refreshSelection(box, false);
        };
        fr.readAsDataURL(f);
      });
      box.querySelector("#" + prefix + "-clear").addEventListener("click", function () {
        setter("");
        mediaDelete(dbKey);
        try {
          localStorage.removeItem(lsNameKey);
          if (get(lsKey, "") === "custom") localStorage.setItem(lsKey, fallbackVal);
        } catch (e) {}
        inp.value = "";
        refreshSelection(box, false);
      });
    }

    // Success controls
    box.querySelectorAll("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem("agy.funDonePreset", b.getAttribute("data-preset")); localStorage.removeItem("agy.funDoneGif"); } catch (e) {}
        refreshSelection(box);
      });
    });
    wireFilePicker("agy-fd-gif", "gif", "agy.funDonePreset", "agy.funDoneGifName", "agy.funDoneGif", "michael", function (v) { customGifDataUrl = v; });
    var url = box.querySelector("#agy-fd-url");
    url.value = get("agy.funDoneGif", "");
    box.querySelector("#agy-fd-apply").addEventListener("click", function () {
      try { localStorage.setItem("agy.funDoneGif", url.value.trim()); localStorage.removeItem("agy.funDonePreset"); } catch (e) {}
      refreshSelection(box);
    });
    box.querySelectorAll("[data-sound]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem("agy.funDoneSound", b.getAttribute("data-sound")); } catch (e) {}
        refreshSelection(box, false);
      });
    });
    wireFilePicker("agy-fd-sound", "sound", "agy.funDoneSound", "agy.funDoneSoundName", null, "app-done", function (v) { customSoundDataUrl = v; });
    var surl = box.querySelector("#agy-fd-sound-url");
    surl.value = get("agy.funDoneSoundUrl", "");
    box.querySelector("#agy-fd-sound-apply").addEventListener("click", function () {
      var v = surl.value.trim();
      try { localStorage.setItem("agy.funDoneSoundUrl", v); if (v) localStorage.setItem("agy.funDoneSound", "url"); } catch (e) {}
      refreshSelection(box, false);
    });
    box.querySelector("#agy-fd-test").addEventListener("click", function () {
      if (SAFE) return;
      lastShow = 0;
      show(false);
      playSound(false);
    });

    // Error controls
    box.querySelectorAll("[data-err-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem("agy.funErrPreset", b.getAttribute("data-err-preset")); localStorage.removeItem("agy.funErrGif"); } catch (e) {}
        refreshSelection(box);
      });
    });
    wireFilePicker("agy-fe-gif", "err_gif", "agy.funErrPreset", "agy.funErrGifName", "agy.funErrGif", "facepalm", function (v) { customErrGifDataUrl = v; });
    var eurl = box.querySelector("#agy-fe-url");
    eurl.value = get("agy.funErrGif", "");
    box.querySelector("#agy-fe-apply").addEventListener("click", function () {
      try { localStorage.setItem("agy.funErrGif", eurl.value.trim()); localStorage.removeItem("agy.funErrPreset"); } catch (e) {}
      refreshSelection(box);
    });
    box.querySelectorAll("[data-err-sound]").forEach(function (b) {
      b.addEventListener("click", function () {
        try { localStorage.setItem("agy.funErrSound", b.getAttribute("data-err-sound")); } catch (e) {}
        refreshSelection(box, false);
      });
    });
    wireFilePicker("agy-fe-sound", "err_sound", "agy.funErrSound", "agy.funErrSoundName", null, "terminated", function (v) { customErrSoundDataUrl = v; });
    var esurl = box.querySelector("#agy-fe-sound-url");
    esurl.value = get("agy.funErrSoundUrl", "");
    box.querySelector("#agy-fe-sound-apply").addEventListener("click", function () {
      var v = esurl.value.trim();
      try { localStorage.setItem("agy.funErrSoundUrl", v); if (v) localStorage.setItem("agy.funErrSound", "url"); } catch (e) {}
      refreshSelection(box, false);
    });
    box.querySelector("#agy-fe-test").addEventListener("click", function () {
      if (SAFE) return;
      lastShow = 0;
      show(true);
      playSound(true);
    });
    return box;
  }

  function refreshSelection(box, preload) {
    if (preload !== false) {
      try { loadGifDataUrl(gifSrc(false), function(){}); } catch(e) {}
      try { loadGifDataUrl(gifSrc(true), function(){}); } catch(e) {}
    }
    function syncGroup(selAttr, curVal, blocked) {
      box.querySelectorAll("[" + selAttr + "]").forEach(function (b) {
        var sel = !blocked && b.getAttribute(selAttr) === curVal;
        b.style.borderColor = sel ? "var(--primary,#4f7cff)" : "var(--border,#444)";
        b.style.boxShadow = sel ? "0 0 0 2px var(--primary,#4f7cff)" : "none";
      });
    }
    function syncBadge(prefix, isCustom, name) {
      var badge = box.querySelector("#" + prefix + "-badge");
      var pick = box.querySelector("#" + prefix + "-pick");
      if (!badge || !pick) return;
      badge.style.display = (isCustom && !!name) ? "inline-flex" : "none";
      var nm = box.querySelector("#" + prefix + "-name");
      if (nm) nm.textContent = name || "";
      pick.style.borderColor = (isCustom && !!name) ? "var(--primary,#4f7cff)" : "var(--border,#444)";
    }

    var curP = get("agy.funDonePreset", ""), curU = get("agy.funDoneGif", "");
    var curS = get("agy.funDoneSound", "app-done");
    syncGroup("data-preset", curP, !!curU);
    syncBadge("agy-fd-gif", curP === "custom", get("agy.funDoneGifName", ""));
    syncGroup("data-sound", curS, false);
    syncBadge("agy-fd-sound", curS === "custom", get("agy.funDoneSoundName", ""));

    var errP = get("agy.funErrPreset", "facepalm"), errU = get("agy.funErrGif", "");
    var errS = get("agy.funErrSound", "terminated");
    syncGroup("data-err-preset", errP, !!errU);
    syncBadge("agy-fe-gif", errP === "custom", get("agy.funErrGifName", ""));
    syncGroup("data-err-sound", errS, false);
    syncBadge("agy-fe-sound", errS === "custom", get("agy.funErrSoundName", ""));
  }

  window.__agyFunDoneMount = function (el) {
    if (!el) return;
    var existing = el.querySelector("#agy-fun-done-settings");
    if (existing) return;      // React перемонтировал тот же хост — блок уже внутри
    el.style.cssText = "padding:4px 4px 24px;max-width:620px;box-sizing:border-box";
    var box = buildSettingsBox();
    refreshSelection(box, false);
    el.appendChild(box);
  };

  /* Диагностика для проверки на устройстве:
       __agyFunDiag()  — текущее состояние и последние 20 шагов;
       __agyFunFire()  — принудительный показ (как при завершении задачи). */
  try {
    window.__agyFunDiag = function () {
      return {
        enabled: get("agy.funDoneEnabled", "1") !== "0",
        inChat: get("agy.funDoneInChat", "1") !== "0",
        gif: gifSrc(false),
        sound: soundSrc(false),
        errGif: gifSrc(true),
        errSound: soundSrc(true),
        lastErrDetected: lastErrDetected,
        audioUnlocked: audioUnlocked,
        soundQueued: soundQueued,
        visible: isForeground(),
        armed: !!arm,
        seenBusy: arm ? !!arm.seenBusy : false,
        pending: pendingDone ? { ageMs: Date.now() - pendingDone.at } : null,
        log: (window.__agyFunDebug || []).slice(-20)
      };
    };
    window.__agyFunFire = function (opts) {
      lastShow = 0;
      scriptStart = 0;
      announce(convoId(), Object.assign({ force: true }, opts));
      return true;
    };
  } catch (e) {}

  // React's ref may run before this deferred script has loaded.
  // Mount on the dedicated Appearance host once it becomes available.
  function mountAppearanceSettings() {
    /* fix14: host lives in General > Notifications (agy_fix14_settings.js);
       no Appearance fallback, or the gif block returns to Appearance. */
    var host = document.querySelector(".agy-fun-done-host");
    if (!host) return;
    window.__agyFunDoneMount(host);
  }

  mountAppearanceSettings();
  if (window.__agyDomBus) {
    window.__agyDomBus.onChildFrame(mountAppearanceSettings);
  } else {
    new MutationObserver(mountAppearanceSettings).observe(document.documentElement, {
      childList: true, subtree: true
    });
  }
})();
