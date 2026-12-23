/* Leostryx voice recorder: record voice message as audio file.
   Also tags native mic button with data-agy-chat-mic so dictation
   level ring (agy_ru.css) works in provider mode. */
(function () {
  "use strict";
  var MAX_MS = 10 * 60 * 1000;
  function b64(str) { return btoa(unescape(encodeURIComponent(str))); }
  function runTerm(cmd) {
    try {
      if (window.AgyTools && typeof window.AgyTools.start === "function") {
        window.AgyTools.start("termrun", b64(cmd));
        return true;
      }
    } catch (e) {}
    return false;
  }
  function fmt(ms) {
    var s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  var rec = null, chunks = [], stream = null, startedAt = 0, pausedMs = 0, pauseAt = 0;
  var panel = null, timerEl = null, levelEl = null, audioCtx = null, raf = 0;

  function closePanel() {
    if (panel) panel.remove();
    panel = null;
    cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; rec = null;
  }
  function elapsed() {
    return (pauseAt || Date.now()) - startedAt - pausedMs;
  }
  function tick() {
    if (!panel) return;
    if (timerEl) timerEl.textContent = fmt(elapsed());
    if (elapsed() >= MAX_MS && rec && rec.state !== "inactive") rec.stop();
    raf = requestAnimationFrame(tick);
  }
  function makePanel() {
    panel = document.createElement("div");
    panel.dataset.testid = "leostryx-voice-recorder";
    panel.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:60;" +
      "background:var(--agy-glass-surface,rgba(20,22,30,.88));border:1px solid var(--agy-glass-border,rgba(255,255,255,.14));" +
      "border-radius:16px;padding:12px;display:flex;align-items:center;gap:10px;backdrop-filter:none;color:inherit;";
    var dot = document.createElement("span");
    dot.textContent = "●"; dot.style.color = "#e5484d";
    timerEl = document.createElement("strong"); timerEl.textContent = "00:00";
    levelEl = document.createElement("div");
    levelEl.style.cssText = "flex:1;height:6px;border-radius:3px;background:rgba(127,127,127,.3);overflow:hidden;";
    var bar = document.createElement("div");
    bar.style.cssText = "height:100%;width:0%;background:#3ddc84;transition:width 80ms;";
    levelEl.appendChild(bar); levelEl._bar = bar;
    panel.append(dot, timerEl, levelEl);
    document.body.appendChild(panel);
    return panel;
  }
  function btn(label, fn) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.style.cssText = "padding:8px 12px;border-radius:10px;border:1px solid var(--agy-glass-border,rgba(255,255,255,.14));background:transparent;color:inherit;cursor:pointer;";
    b.onclick = fn;
    return b;
  }
  function saveAndInsert(blob, name) {
    var reader = new FileReader();
    reader.onload = function () {
      var data = String(reader.result).split(",")[1] || "";
      var dir = "$HOME/files/voice";
      var path = "files/voice/" + name;
      var cmds = ["mkdir -p " + dir + " /storage/emulated/0/Download/Leostryx 2>/dev/null; : > " + dir + "/" + name + ".b64"];
      for (var i = 0; i < data.length; i += 180000) {
        cmds.push("printf %s '" + data.slice(i, i + 180000) + "' >> " + dir + "/" + name + ".b64");
      }
      cmds.push("base64 -d " + dir + "/" + name + ".b64 > " + dir + "/" + name +
        " && rm -f " + dir + "/" + name + ".b64" +
        " && cp " + dir + "/" + name + " /storage/emulated/0/Download/Leostryx/" + name + " 2>/dev/null; true");
      var ok = cmds.every(runTerm);
      var text = ok ? ("Голосовое сообщение: " + path + " (копия в Download/Leostryx/" + name + ")")
                    : ("Голосовое сообщение записано: " + name);
      var editor = document.querySelector('[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea');
      if (editor) {
        editor.focus();
        document.execCommand("insertText", false, text + " ");
      }
    };
    reader.readAsDataURL(blob);
  }
  function preview(blob) {
    closePanel();
    makePanel();
    var url = URL.createObjectURL(blob);
    var audio = document.createElement("audio");
    audio.controls = true; audio.src = url; audio.style.flex = "1";
    var name = "voice_" + new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15) + ".webm";
    panel.replaceChildren(audio,
      btn("Отправить", function () { saveAndInsert(blob, name); closePanel(); }),
      btn("Удалить", closePanel));
  }
  function start() {
    if (rec) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      alert("Запись голоса недоступна в этой сборке.");
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
      stream = s; chunks = [];
      var mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      rec = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
      rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        var blob = new Blob(chunks, { type: mime || "audio/webm" });
        if (blob.size > 0) preview(blob); else closePanel();
      };
      makePanel();
      var pauseBtn = btn("Пауза", function () {
        if (!rec) return;
        if (rec.state === "recording") { rec.pause(); pauseAt = Date.now(); pauseBtn.textContent = "Продолжить"; }
        else if (rec.state === "paused") { pausedMs += Date.now() - pauseAt; pauseAt = 0; rec.resume(); pauseBtn.textContent = "Пауза"; }
      });
      panel.append(pauseBtn,
        btn("Отмена", function () { chunks = []; if (rec) { rec.onstop = closePanel; rec.stop(); } else closePanel(); }),
        btn("Стоп", function () { if (rec && rec.state !== "inactive") rec.stop(); }));
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        var src = audioCtx.createMediaStreamSource(s);
        var an = audioCtx.createAnalyser(); an.fftSize = 256;
        src.connect(an);
        var buf = new Uint8Array(an.frequencyBinCount);
        (function level() {
          if (!panel || !levelEl) return;
          an.getByteTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
          var rms = Math.sqrt(sum / buf.length);
          if (levelEl._bar) levelEl._bar.style.width = Math.min(100, rms * 300) + "%";
          requestAnimationFrame(level);
        })();
      } catch (e) {}
      startedAt = Date.now(); pausedMs = 0; pauseAt = 0;
      rec.start(1000);
      tick();
    }).catch(function () { alert("Нет доступа к микрофону."); });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && rec && rec.state === "recording") rec.stop();
  });

  function ensure() {
    document.querySelectorAll('[data-testid="chat-composer-mic"], [data-testid="aux-pane-floating-composer-mic"]').forEach(function (mic) {
      mic.setAttribute("data-agy-chat-mic", "");
      if (mic.parentElement && !mic.parentElement.querySelector('[data-testid="leostryx-voice-record"]')) {
        var b = document.createElement("button");
        b.type = "button";
        b.dataset.testid = "leostryx-voice-record";
        b.setAttribute("aria-label", "Записать голосовое сообщение");
        b.title = "Голосовое сообщение";
        b.className = mic.className;
        b.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4"/></svg>';
        b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); start(); };
        mic.after(b);
      }
    });
  }
  new MutationObserver(ensure).observe(document.documentElement, { childList: true, subtree: true });
  ensure();
})();
