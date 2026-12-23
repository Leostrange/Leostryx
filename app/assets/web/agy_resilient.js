/* Leostryx — Resilient Network & Auto-Resume Module (agy_resilient.js)
 *
 * Provides transparent auto-reconnection and seamless resumption for
 * agent execution during network interruptions, cellular/Wi-Fi handovers,
 * and mobile sleep states.
 *
 * Features:
 * 1. Network interruption detector (online/offline events, socket resets, timeouts)
 * 2. Exponential backoff auto-reconnect loop with user status banner
 * 3. Idempotent tool execution checkpointing (prevents duplicate command/write side-effects)
 * 4. Seamless request retry preserving active trajectory context
 */
(function (root, factory) {
  if (typeof module === "object" && typeof module.exports === "object") {
    module.exports = factory();
  } else {
    var exp = factory();
    if (typeof window !== "undefined") {
      window.AgyResilient = exp;
    }
    if (typeof root !== "undefined") {
      root.AgyResilient = exp;
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var isBrowser = typeof window !== "undefined" && typeof document !== "undefined";
  var MAX_RECONNECT_ATTEMPTS = 12;
  var INITIAL_BACKOFF_MS = 1500;
  var MAX_BACKOFF_MS = 12000;
  var TOOL_CHECKPOINT_PREFIX = "agy_tool_cp_";

  var state = {
    isOnline: isBrowser ? (navigator.onLine !== false) : true,
    isReconnecting: false,
    activeAttempt: 0,
    bannerEl: null,
    pendingRetries: []
  };

  function T(ru, en) {
    if (typeof window !== "undefined" && window.__agyLang === "en") return en;
    return ru;
  }

  /* ------------------------------------------------ Network Error Detection */
  function isNetworkError(err) {
    if (!err) return false;
    var msg = (err.message || String(err)).toLowerCase();
    var name = (err.name || "").toLowerCase();
    return (
      name === "networkerror" ||
      name === "aborterror" ||
      name === "timeouterror" ||
      msg.indexOf("failed to fetch") >= 0 ||
      msg.indexOf("network error") >= 0 ||
      msg.indexOf("networkerror") >= 0 ||
      msg.indexOf("econnreset") >= 0 ||
      msg.indexOf("econnrefused") >= 0 ||
      msg.indexOf("etimedout") >= 0 ||
      msg.indexOf("sockettimeout") >= 0 ||
      msg.indexOf("err_internet_disconnected") >= 0 ||
      msg.indexOf("err_network_changed") >= 0 ||
      msg.indexOf("err_connection_reset") >= 0 ||
      msg.indexOf("load failed") >= 0
    );
  }

  /* ---------------------------------------------------- UI Banner Feedback */
  var bannerDismissed = false;
  var bannerShown = false;
  var restoredTimer;
  function broadcastNetState(online) {
    if (!isBrowser) return;
    window.__agyNativeOnline = !!online;
    try {
      window.dispatchEvent(new CustomEvent("agy:net-state", { detail: { online: !!online } }));
    } catch (e) {}
  }
  function hideBanner() {
    bannerShown = false;
    var b = state.bannerEl;
    if (!b) return;
    b.style.opacity = "0";
    b.style.transform = "translateX(-50%) translateY(-100px)";
    b.style.pointerEvents = "none";
  }
  function ensureBanner() {
    if (!isBrowser || state.bannerEl) return state.bannerEl;
    var b = document.getElementById("agy-network-resume-banner");
    if (!b) {
      b = document.createElement("div");
      b.id = "agy-network-resume-banner";
      b.setAttribute("data-agy-no-translate", "");
      b.style.cssText =
        "position:fixed;top:10px;left:50%;transform:translateX(-50%) translateY(-100px);" +
        "z-index:999999;padding:8px 16px;border-radius:24px;font-size:12px;font-weight:600;" +
        "display:flex;align-items:center;gap:8px;box-shadow:0 8px 30px rgba(0,0,0,0.5);" +
        "transition:transform .3s cubic-bezier(0.16,1,0.3,1), opacity .3s ease;opacity:0;" +
        "pointer-events:none;font-family:system-ui,-apple-system,sans-serif;";
      b.addEventListener("click", function () { bannerDismissed = true; hideBanner(); });
      document.body.appendChild(b);
    }
    state.bannerEl = b;
    return b;
  }

  function showReconnectingBanner(attempt, maxAttempts) {
    clearTimeout(restoredTimer);
    if (bannerDismissed) return;
    var b = ensureBanner();
    if (!b) return;
    bannerShown = true;
    b.style.background = "linear-gradient(135deg, rgba(245,158,11,0.95), rgba(217,119,6,0.95))";
    b.style.color = "#ffffff";
    b.style.border = "1px solid rgba(255,255,255,0.3)";
    b.innerHTML =
      '<span style="display:inline-block;animation:agyPulse 1s infinite;">⚡</span> ' +
      '<span>' + T("Связь прервана. Авто-переподключение...", "Connection lost. Auto-reconnecting...") +
      ' (' + attempt + '/' + maxAttempts + ')</span>';
    b.style.pointerEvents = "auto";
    b.style.opacity = "1";
    b.style.transform = "translateX(-50%) translateY(0)";
  }

  function showRestoredBanner() {
    clearTimeout(restoredTimer);
    if (bannerDismissed) { bannerDismissed = false; hideBanner(); return; }
    var b = ensureBanner();
    if (!b) return;
    bannerShown = false;
    b.style.background = "linear-gradient(135deg, rgba(34,197,94,0.95), rgba(21,128,61,0.95))";
    b.style.color = "#ffffff";
    b.style.border = "1px solid rgba(255,255,255,0.3)";
    b.innerHTML =
      '<span>✓</span> ' +
      '<span>' + T("Связь восстановлена! Агент продолжает выполнение.", "Connection restored! Agent resuming...") + '</span>';
    b.style.pointerEvents = "auto";
    b.style.opacity = "1";
    b.style.transform = "translateX(-50%) translateY(0)";

    restoredTimer = setTimeout(hideBanner, 3200);
  }

  function handleOnline(fromNative) {
    var shouldAnnounce = bannerShown || state.isReconnecting;
    state.isOnline = true;
    state.isReconnecting = false;
    if (!fromNative) broadcastNetState(true);
    if (shouldAnnounce) {
      showRestoredBanner();
    } else {
      hideBanner();
    }
  }

  function handleOffline(fromNative) {
    var wasOnline = state.isOnline;
    state.isOnline = false;
    if (!fromNative) broadcastNetState(false);
    if (wasOnline || !bannerDismissed) {
      bannerDismissed = false;
      showReconnectingBanner(1, MAX_RECONNECT_ATTEMPTS);
    }
  }

  /* ---------------------------------------------------- Backoff & Auto-Resume */
  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function waitForOnline() {
    if (!isBrowser) return Promise.resolve();
    if (typeof window.__agyNativeOnline === "boolean" ? window.__agyNativeOnline : navigator.onLine) return Promise.resolve();
    return new Promise(function (resolve) {
      function cleanup() {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("agy:net-state", onNetState);
      }
      function onOnline() {
        cleanup();
        resolve();
      }
      function onNetState(e) {
        if (e && e.detail && e.detail.online === true) {
          cleanup();
          resolve();
        }
      }
      window.addEventListener("online", onOnline);
      window.addEventListener("agy:net-state", onNetState);
    });
  }

  /**
   * Transparently executes an asynchronous fetch operation with auto-reconnection
   * upon network drops. Preserves request payload and streams smoothly.
   */
  function resilientFetch(fetchFn, options) {
    options = options || {};
    var maxAttempts = options.maxAttempts || MAX_RECONNECT_ATTEMPTS;
    var attempt = 0;

    function execute() {
      attempt++;
      return Promise.resolve()
        .then(function () {
          return fetchFn();
        })
        .then(function (result) {
          if (state.isReconnecting || !state.isOnline) {
            handleOnline(false);
          }
          return result;
        })
        .catch(function (err) {
          if (isNetworkError(err) && attempt < maxAttempts) {
            state.isReconnecting = true;
            showReconnectingBanner(attempt, maxAttempts);

            var backoff = Math.min(MAX_BACKOFF_MS, INITIAL_BACKOFF_MS * Math.pow(1.5, attempt - 1));
            return Promise.race([
              wait(backoff),
              waitForOnline()
            ]).then(function () {
              return execute();
            });
          }
          if (state.isReconnecting) {
            state.isReconnecting = false;
            hideBanner();
          }
          throw err;
        });
    }

    return execute();
  }

  /* ---------------------------------- Idempotent Tool Execution Checkpointing */
  function getStorage() {
    try {
      if (typeof localStorage !== "undefined") return localStorage;
    } catch (e) {}
    return null;
  }

  function recordToolExecution(callId, toolName, result) {
    if (!callId) return;
    var store = getStorage();
    if (!store) return;
    try {
      var record = {
        toolName: toolName || "unknown",
        result: result,
        timestamp: Date.now()
      };
      store.setItem(TOOL_CHECKPOINT_PREFIX + callId, JSON.stringify(record));
    } catch (e) {}
  }

  function getCachedToolResult(callId) {
    if (!callId) return null;
    var store = getStorage();
    if (!store) return null;
    try {
      var raw = store.getItem(TOOL_CHECKPOINT_PREFIX + callId);
      if (raw) {
        var parsed = JSON.parse(raw);
        return parsed ? parsed.result : null;
      }
    } catch (e) {}
    return null;
  }

  function clearToolCheckpoint(callId) {
    if (!callId) return;
    var store = getStorage();
    if (!store) return;
    try {
      store.removeItem(TOOL_CHECKPOINT_PREFIX + callId);
    } catch (e) {}
  }

  /* --------------------------------------- Agent-state stream watchdog
   * fix14 п.12: chat "thinks" for hours, answer appears only after app
   * restart (Gemini and custom models alike).
   *
   * Root cause found in the bundle (consumeAgentStateStream, Rda):
   * an AGY_STREAM_WD watchdog aborts the SESSION AbortController when
   * no agent_state_update arrives for __agyStreamIdleMs (default 60 s)
   * while visible. The consume loop treats controller-abort as final
   * (`if (d.signal.aborted) break`), the session is never recreated,
   * and the UI stays in the running state forever — a long tool call
   * or model think with >60 s of silence kills the chat view. The
   * watchdog interval also accumulates one copy per reconnect.
   *
   * Fix, two parts:
   * 1. Disable that watchdog (__agyStreamIdleMs = max; it is read on
   *    every interval tick, so setting it here works even though this
   *    script loads after main.js).
   * 2. Replace it with a fetch-level watchdog scoped to
   *    StreamAgentStateUpdates only: track chunk arrival; if the
   *    stream is silent >90 s while visible (or >30 s when returning
   *    to foreground / back online), abort ONLY that fetch. The
   *    bundle's own reconnect loop then resubscribes with backoff
   *    (1 s..30 s) and rehydrates from the last slice — the designed
   *    recovery path for a dropped stream. Every other fetch,
   *    including MCP/InstaBox, passes through untouched. */
  var STREAM_IDLE_MS = 90000;
  var STREAM_RESUME_IDLE_MS = 30000;
  var streamRecords = typeof Set !== "undefined" ? new Set() : null;
  var streamDiag = { aborts: 0, lastAbortAt: 0, lastAbortWhy: "",
    emptyModelOutput: 0, lastEmptyModelOutputAt: 0 };

  /* ------------------------------------------------ Empty model output
   * fix18 п.1.1: reasoning-only ответ провайдера (gpt-6.2/6.3-astra:
   * reasoning без content и без tool_calls) превращается в пустой
   * PLANNER_RESPONSE, и ядро отклоняет его с "model output must
   * contain either output text or tool calls". Сам адаптер
   * leostryx-chatgpt-* живёт НЕ в веб-слое: веб только публикует
   * route (agy_ssh.js publishLocal) и specs (agy_providers.js
   * buildSpecs), конфиг читает нативный LLM-gateway ядра, стрим
   * провайдера через WebView не проходит. Подставить текст-заглушку
   * вместо пустого шага из веба нельзя — шаг уже создан ядром, а
   * переписывать protobuf-кадры StreamAgentStateUpdates на лету
   * опасно (length-prefix framing).
   * Максимум веба — явная причина вместо молчаливого пустого шага:
   * read-only скан чанков того же стрима на литерал ошибки ядра
   * (байты проходят без изменений), счётчик/диагностика, событие
   * agy:empty-model-output и баннер с причиной и следующим шагом.
   * Настоящий фикс — в адаптере ядра: reasoning-only/пустой стрим
   * не должен уходить пустым (заглушка empty_model_output или
   * ошибка с причиной до создания PLANNER_RESPONSE). */
  var EMPTY_OUTPUT_NEEDLE = (function () {
    var s = "model output must contain either output text or tool calls";
    var b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  })();
  var emptyBannerEl = null, emptyBannerTimer = 0;
  var emptyBannerLastAt = 0, emptyBannerDismissedUntil = 0;

  function showEmptyOutputBanner() {
    if (!isBrowser || !document.body) return;
    var now = Date.now();
    if (now < emptyBannerDismissedUntil) return;
    if (now - emptyBannerLastAt < 30000) return;
    emptyBannerLastAt = now;
    if (!emptyBannerEl) {
      emptyBannerEl = document.getElementById("agy-empty-output-banner");
    }
    if (!emptyBannerEl) {
      emptyBannerEl = document.createElement("div");
      emptyBannerEl.id = "agy-empty-output-banner";
      emptyBannerEl.setAttribute("data-agy-no-translate", "");
      emptyBannerEl.style.cssText =
        "position:fixed;top:56px;left:50%;transform:translateX(-50%) translateY(-100px);" +
        "z-index:999999;max-width:min(92vw,560px);padding:10px 16px;border-radius:16px;" +
        "font-size:12px;font-weight:600;line-height:1.45;text-align:center;" +
        "box-shadow:0 8px 30px rgba(0,0,0,0.5);transition:transform .3s cubic-bezier(0.16,1,0.3,1), opacity .3s ease;" +
        "opacity:0;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;" +
        "background:linear-gradient(135deg, rgba(220,38,38,0.96), rgba(153,27,27,0.96));" +
        "color:#ffffff;border:1px solid rgba(255,255,255,0.3);";
      emptyBannerEl.addEventListener("click", function () {
        emptyBannerDismissedUntil = Date.now() + 300000;
        hideEmptyOutputBanner();
      });
      document.body.appendChild(emptyBannerEl);
    }
    emptyBannerEl.textContent = T(
      "empty_model_output: модель вернула только reasoning без текста и tool_calls — ядро отклонило пустой ответ. Повтори запрос или смени effort/модель.",
      "empty_model_output: the model returned reasoning only, with no text and no tool_calls — the core rejected the empty response. Retry, or change effort/model.");
    emptyBannerEl.style.pointerEvents = "auto";
    emptyBannerEl.style.opacity = "1";
    emptyBannerEl.style.transform = "translateX(-50%) translateY(0)";
    clearTimeout(emptyBannerTimer);
    emptyBannerTimer = setTimeout(hideEmptyOutputBanner, 12000);
  }

  function hideEmptyOutputBanner() {
    clearTimeout(emptyBannerTimer);
    if (!emptyBannerEl) return;
    emptyBannerEl.style.opacity = "0";
    emptyBannerEl.style.transform = "translateX(-50%) translateY(-100px)";
    emptyBannerEl.style.pointerEvents = "none";
  }

  function noteEmptyModelOutput() {
    streamDiag.emptyModelOutput++;
    streamDiag.lastEmptyModelOutputAt = Date.now();
    try {
      window.__agyEmptyModelOutput = {
        count: streamDiag.emptyModelOutput,
        lastAt: streamDiag.lastEmptyModelOutputAt,
        reason: "empty_model_output: reasoning-only provider response " +
          "(no content, no tool_calls) rejected by core as empty PLANNER_RESPONSE"
      };
      console.warn("[agy resilient] empty_model_output: " +
        window.__agyEmptyModelOutput.reason +
        " (total " + streamDiag.emptyModelOutput + ")");
      window.dispatchEvent(new CustomEvent("agy:empty-model-output", {
        detail: window.__agyEmptyModelOutput
      }));
    } catch (e) {}
    showEmptyOutputBanner();
  }

  /* Byte-substring scan with chunk-boundary overlap. Read-only:
   * the chunk itself is enqueued untouched by the caller. The same
   * historical error step may be replayed on resubscribe, so the
   * counter counts detections, not distinct failed turns. */
  function scanEmptyModelOutput(rec, chunk) {
    try {
      var bytes = chunk instanceof Uint8Array ? chunk
        : (chunk && chunk.buffer ? new Uint8Array(chunk.buffer,
            chunk.byteOffset || 0, chunk.byteLength || 0) : null);
      if (!bytes || !bytes.length) return;
      var tail = rec.scanTail || null;
      var buf = bytes;
      if (tail && tail.length) {
        buf = new Uint8Array(tail.length + bytes.length);
        buf.set(tail, 0);
        buf.set(bytes, tail.length);
      }
      var needle = EMPTY_OUTPUT_NEEDLE;
      var from = 0, idx;
      while ((idx = buf.indexOf(needle[0], from)) >= 0 &&
             idx + needle.length <= buf.length) {
        var hit = true;
        for (var i = 1; i < needle.length; i++) {
          if (buf[idx + i] !== needle[i]) { hit = false; break; }
        }
        if (hit) {
          /* Only count a hit that reaches into the fresh chunk, so
           * the overlap tail alone never double-counts. */
          if (idx + needle.length > (tail ? tail.length : 0)) {
            noteEmptyModelOutput();
          }
          from = idx + needle.length;
        } else {
          from = idx + 1;
        }
      }
      var keep = Math.min(needle.length - 1, buf.length);
      rec.scanTail = buf.slice(buf.length - keep);
    } catch (e) {}
  }

  function abortStaleStream(rec, why) {
    if (rec.done) return;
    rec.done = true;
    if (streamRecords) streamRecords.delete(rec);
    streamDiag.aborts++;
    streamDiag.lastAbortAt = Date.now();
    streamDiag.lastAbortWhy = why;
    try {
      console.warn("[agy resilient] stale agent-state stream (" + why +
        ", silent " + Math.round((Date.now() - rec.lastChunkAt) / 1000) +
        "s); aborting fetch to force resubscribe");
    } catch (e) {}
    try { rec.ctrl.abort(new Error("agy-stale-stream")); }
    catch (e) { try { rec.ctrl.abort(); } catch (_) {} }
  }

  function checkStreamsOnResume() {
    if (!isBrowser || !streamRecords || document.hidden) return;
    var now = Date.now();
    streamRecords.forEach(function (rec) {
      if (!rec.done && now - rec.lastChunkAt > STREAM_RESUME_IDLE_MS) {
        abortStaleStream(rec, "resume");
      }
    });
  }

  function installStreamWatchdog() {
    if (!isBrowser) return;
    try { window.__agyStreamIdleMs = 2147483647; } catch (e) {}
    if (!streamRecords || window.__agyStreamWatchdogInstalled) return;
    var origFetch = window.fetch;
    if (typeof origFetch !== "function" ||
        typeof AbortController === "undefined") return;
    window.__agyStreamWatchdogInstalled = true;
    try {
      window.__agyStreamWatchdog = {
        diag: streamDiag,
        active: function () { return streamRecords.size; }
      };
    } catch (e) {}

    window.fetch = function (input, init) {
      var url = "";
      try {
        url = typeof input === "string" ? input : (input && input.url) || "";
      } catch (e) {}
      if (!url || url.toLowerCase().indexOf("streamagentstateupdates") < 0) {
        return origFetch.apply(this, arguments);
      }
      var ctrl = new AbortController();
      var upstream = (init && init.signal) || (input && input.signal) || null;
      if (upstream) {
        if (upstream.aborted) {
          try { ctrl.abort(upstream.reason); } catch (e) { ctrl.abort(); }
        } else if (typeof upstream.addEventListener === "function") {
          upstream.addEventListener("abort", function () {
            try { ctrl.abort(upstream.reason); }
            catch (e) { try { ctrl.abort(); } catch (_) {} }
          }, { once: true });
        }
      }
      var rec = { ctrl: ctrl, lastChunkAt: Date.now(), done: false };
      streamRecords.add(rec);
      var args;
      try {
        if (typeof input === "string" ||
            (typeof URL !== "undefined" && input instanceof URL)) {
          args = [input, Object.assign({}, init, { signal: ctrl.signal })];
        } else {
          args = [new Request(input,
            Object.assign({}, init, { signal: ctrl.signal }))];
        }
      } catch (e) {
        streamRecords.delete(rec);
        return origFetch.apply(this, arguments);
      }
      return origFetch.apply(this, args).then(function (resp) {
        try {
          if (resp && resp.body &&
              typeof TransformStream !== "undefined" &&
              typeof Response !== "undefined") {
            var ts = new TransformStream({
              transform: function (chunk, controller) {
                rec.lastChunkAt = Date.now();
                controller.enqueue(chunk);
                scanEmptyModelOutput(rec, chunk);
              },
              flush: function () {
                rec.done = true;
                streamRecords.delete(rec);
              }
            });
            return new Response(resp.body.pipeThrough(ts), {
              status: resp.status,
              statusText: resp.statusText,
              headers: resp.headers
            });
          }
        } catch (e) {}
        return resp;
      }, function (err) {
        rec.done = true;
        streamRecords.delete(rec);
        throw err;
      });
    };

    setInterval(function () {
      if (!streamRecords.size || document.hidden) return;
      var now = Date.now();
      streamRecords.forEach(function (rec) {
        if (rec.done || rec.ctrl.signal.aborted) {
          streamRecords.delete(rec);
          return;
        }
        if (now - rec.lastChunkAt > STREAM_IDLE_MS) {
          abortStaleStream(rec, "idle");
        }
      });
    }, 5000);

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") checkStreamsOnResume();
    });
    window.addEventListener("focus", checkStreamsOnResume);
    window.addEventListener("pageshow", checkStreamsOnResume);
    window.addEventListener("online", checkStreamsOnResume);
    window.addEventListener("agy:host-resume", checkStreamsOnResume);
  }

  /* ------------------------------------------------ Lifecycle Listeners */
  if (isBrowser) {
    if (typeof window.__agyNativeOnline === "boolean") {
      state.isOnline = window.__agyNativeOnline;
    }
    window.addEventListener("online", function () {
      handleOnline(false);
    });

    window.addEventListener("offline", function () {
      handleOffline(false);
    });

    window.addEventListener("agy:net-state", function (e) {
      var online = e && e.detail && e.detail.online;
      if (online === true) {
        handleOnline(true);
      } else if (online === false) {
        handleOffline(true);
      }
    });

    function verifyIfOffline() {
      if ((!state.isOnline || navigator.onLine === false) && typeof window.__agyCheckNetStatus === "function") {
        window.__agyCheckNetStatus();
      }
    }
    window.addEventListener("focus", verifyIfOffline);
    window.addEventListener("agy:host-resume", verifyIfOffline);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") verifyIfOffline();
    });
    installStreamWatchdog();
  }

  return {
    isNetworkError: isNetworkError,
    resilientFetch: resilientFetch,
    recordToolExecution: recordToolExecution,
    getCachedToolResult: getCachedToolResult,
    clearToolCheckpoint: clearToolCheckpoint,
    showReconnectingBanner: showReconnectingBanner,
    showRestoredBanner: showRestoredBanner,
    streamDiag: streamDiag,
    isOnline: function () { return state.isOnline; }
  };
});
