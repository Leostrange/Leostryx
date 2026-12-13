/* Leostryx — бейдж фактической модели субагента (вдохновлено AntiGravity-SKVOZA-UI).
 *
 * Показывает реальную модель генерации субагента по данным
 * LanguageServerService/GetCascadeTrajectoryGeneratorMetadata (responseModelFull /
 * responseModel / modelDisplayName), без патчинга минифицированного main.js.
 * Индикаторы:
 *   ≠ — семейство модели субагента отличается от родительского чата;
 *   ↻ — модель менялась между шагами генерации субагента.
 */
(function () {
  "use strict";
  if (window.__agySubagentBadgeReady) return;
  window.__agySubagentBadgeReady = true;

  var UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  var RPC_PATH = "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectoryGeneratorMetadata";
  var CACHE_TTL_MS = 12000;
  var cache = new Map(); // cascadeId -> { ts, data, inflight }

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (_) {}
    return /^ru\b/i.test(navigator.language || "");
  }
  function T(r, e) { return isRu() ? r : e; }

  function styleOnce() {
    if (document.getElementById("agy-subagent-badge-style")) return;
    var st = document.createElement("style");
    st.id = "agy-subagent-badge-style";
    st.textContent = [
      ".agy-sub-model-badge{display:inline-flex;align-items:center;gap:3px;max-width:170px;",
      "padding:1px 6px;margin-left:6px;border-radius:999px;font-size:11px;font-weight:500;line-height:1.35;",
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;vertical-align:middle;flex-shrink:0;",
      "background:var(--secondary, rgba(148,163,184,0.16));color:var(--secondary-foreground, #cbd5e1);",
      "border:1px solid var(--border, rgba(148,163,184,0.22));}",
      ".agy-sub-model-badge.is-diff{border-color:color-mix(in srgb, var(--primary, #38bdf8) 55%, transparent);",
      "color:var(--primary, #38bdf8);}",
      ".agy-sub-model-badge .agy-sub-flag{opacity:.85;font-weight:700;}"
    ].join("");
    (document.head || document.documentElement).appendChild(st);
  }

  function modelFamily(name) {
    var s = String(name || "").toLowerCase();
    if (!s) return "";
    if (/claude/.test(s)) return "claude";
    if (/gemini/.test(s)) return "gemini";
    if (/(?:gpt|openai|\bo[1-9])/.test(s)) return "openai";
    if (/(?:qwen|alibaba)/.test(s)) return "qwen";
    if (/minimax/.test(s)) return "minimax";
    if (/glm|zhipu/.test(s)) return "glm";
    if (/grok|xai/.test(s)) return "grok";
    if (/deepseek/.test(s)) return "deepseek";
    if (/llama|meta/.test(s)) return "meta";
    return s.split(/[\s\-_/]+/)[0] || "";
  }

  function cleanModelName(raw) {
    var s = String(raw || "").trim();
    if (!s || /^(UNSPECIFIED|inherit|flash|auto|MODEL_UNSPECIFIED)$/i.test(s)) return "";
    if (/^PLACEHOLDER[ _]|^\d+$/i.test(s)) return "";
    return s.replace(/^MODEL_/i, "").replace(/_/g, " ");
  }

  function extractModelFromRecord(row) {
    if (!row || typeof row !== "object") return "";
    var chat = row.chatModel || (row.metadata && (row.metadata.chatModel || (row.metadata.case === "chatModel" && row.metadata.value))) || null;
    if (chat) {
      var providerName = cleanModelName(chat.responseModelFull || chat.responseModel);
      var display = cleanModelName(chat.modelDisplayName);
      var pf = modelFamily(providerName), df = modelFamily(display);
      var picked = (display && (!pf || pf === df)) ? display : (providerName || display);
      if (picked) return picked;
      var enumM = cleanModelName(chat.model);
      if (enumM) return enumM;
    }
    return cleanModelName(row.model || row.generatorModel || (row.modelInfo && row.modelInfo.modelId));
  }

  function getCsrfToken() {
    try {
      if (window.__APP_CONFIG__ && window.__APP_CONFIG__.csrfToken) return window.__APP_CONFIG__.csrfToken;
      if (window.__AG_CSRF__) return window.__AG_CSRF__;
    } catch (_) {}
    return "";
  }

  function fetchGeneratorModels(cascadeId) {
    if (!cascadeId) return Promise.resolve(null);
    var now = Date.now();
    var entry = cache.get(cascadeId);
    if (entry && entry.inflight) return entry.inflight;
    if (entry && entry.data && (now - entry.ts) < CACHE_TTL_MS) return Promise.resolve(entry.data);

    var headers = { "Content-Type": "application/json" };
    var csrf = getCsrfToken();
    if (csrf) headers["x-codeium-csrf-token"] = csrf;

    var p = fetch(RPC_PATH, {
      method: "POST",
      headers: headers,
      body: JSON.stringify({ cascadeId: cascadeId, generatorMetadataOffset: 0, includeMessages: false })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (json) {
        var recs = (json && Array.isArray(json.generatorMetadata)) ? json.generatorMetadata : [];
        var timeline = [];
        for (var i = 0; i < recs.length; i++) {
          var m = extractModelFromRecord(recs[i]);
          if (m && timeline[timeline.length - 1] !== m) timeline.push(m);
        }
        var latest = timeline.length ? timeline[timeline.length - 1] : "";
        var data = {
          model: latest,
          family: modelFamily(latest),
          changed: timeline.length > 1,
          timeline: timeline
        };
        cache.set(cascadeId, { ts: Date.now(), data: data, inflight: null });
        return data;
      })
      .catch(function () {
        cache.set(cascadeId, { ts: Date.now(), data: null, inflight: null });
        return null;
      });

    cache.set(cascadeId, { ts: now, data: entry ? entry.data : null, inflight: p });
    return p;
  }

  function parentCascadeId() {
    try {
      var m = UUID_RE.exec(location.pathname + " " + location.search + " " + location.hash);
      return m ? m[0] : "";
    } catch (_) { return ""; }
  }

  function findCascadeIdFromFiber(el) {
    if (!el) return "";
    try {
      var href = el.getAttribute && el.getAttribute("href");
      if (href && /^conversation:\/\//i.test(href)) {
        var hm = UUID_RE.exec(href);
        if (hm) return hm[0];
      }
      var attrId = (el.getAttribute && (el.getAttribute("data-cascade-id") || el.getAttribute("data-conversation-id"))) || "";
      if (UUID_RE.test(attrId)) return attrId.match(UUID_RE)[0];

      var fiberKey = null;
      for (var k in el) {
        if (k.indexOf("__reactFiber$") === 0 || k.indexOf("__reactInternalInstance$") === 0) {
          fiberKey = k;
          break;
        }
      }
      if (!fiberKey) return "";
      var fiber = el[fiberKey];
      for (var depth = 0; fiber && depth < 14; depth++, fiber = fiber.return) {
        var props = fiber.memoizedProps;
        if (!props || typeof props !== "object") continue;
        var cand = props.childCascadeId || props.subagentCascadeId || props.conversationId ||
          (props.tab && props.tab.childCascadeId) ||
          (props.content && props.content.subagentView && props.content.subagentView.childCascadeId) ||
          (props.subagent && props.subagent.cascadeId);
        if (typeof cand === "string" && UUID_RE.test(cand)) return cand.match(UUID_RE)[0];
      }
    } catch (_) {}
    return "";
  }

  function renderBadge(anchor, cascadeId, info, parentInfo) {
    if (!anchor || !anchor.isConnected) return;
    styleOnce();
    var host = anchor.parentElement || anchor;
    var badge = host.querySelector(':scope > .agy-sub-model-badge[data-cid="' + cascadeId + '"]');
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "agy-sub-model-badge";
      badge.setAttribute("data-cid", cascadeId);
      badge.setAttribute("data-agy-no-translate", "");
      if (anchor.nextSibling) host.insertBefore(badge, anchor.nextSibling);
      else host.appendChild(badge);
    }

    if (!info || !info.model) {
      badge.textContent = T("Модель не указана", "Model unknown");
      badge.classList.remove("is-diff");
      badge.title = T("Данные генерации субагента ещё не получены", "No subagent generation metadata yet");
      return;
    }

    var diff = !!(parentInfo && parentInfo.family && info.family && parentInfo.family !== info.family);
    badge.classList.toggle("is-diff", diff);
    var flags = (diff ? " ≠" : "") + (info.changed ? " ↻" : "");
    badge.textContent = info.model + flags;

    var tipParts = [T("Фактическая модель: ", "Actual model: ") + info.model];
    if (diff) tipParts.push(T("≠ отличается от модели родительского чата (" + parentInfo.model + ")", "≠ differs from parent chat model (" + parentInfo.model + ")"));
    if (info.changed) tipParts.push(T("↻ смена модели по шагам: ", "↻ model timeline: ") + info.timeline.join(" → "));
    badge.title = tipParts.join("\n");
  }

  function isBootingOrSwitching() {
    try {
      var ld = document.getElementById("agy-loading");
      if (ld && !ld.classList.contains("is-gone") && ld.style.display !== "none") return true;
      var raw = localStorage.getItem("__agyCoreRestart");
      if (raw) {
        var rec = JSON.parse(raw);
        if (rec && rec.ts && (Date.now() - rec.ts) < 120000) return true;
      }
    } catch (_) {}
    return false;
  }

  function scan() {
    if (document.hidden || isBootingOrSwitching()) return;
    var anchors = [];
    try {
      var list = document.querySelectorAll(
        '[data-testid="subagent-tab-header-title"], [data-testid="coordinator-card-title"], a[href^="conversation://"]'
      );
      for (var i = 0; i < list.length; i++) anchors.push(list[i]);
    } catch (_) {}
    if (!anchors.length) return;

    var pid = parentCascadeId();
    var parentPromise = pid ? fetchGeneratorModels(pid) : Promise.resolve(null);

    for (var j = 0; j < anchors.length; j++) {
      (function (el) {
        var cid = el.dataset.agySubCid || findCascadeIdFromFiber(el);
        if (!cid || cid === pid) return;
        el.dataset.agySubCid = cid;
        Promise.all([fetchGeneratorModels(cid), parentPromise]).then(function (res) {
          renderBadge(el, cid, res[0], res[1]);
        });
      })(anchors[j]);
    }
  }

  if (window.__agyDomBus) {
    window.__agyDomBus.onChildFrame(scan);
  } else if (typeof MutationObserver !== "undefined") {
    var raf = 0;
    new MutationObserver(function () {
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; scan(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan, { once: true });
  } else {
    scan();
  }

  window.__agySubagentBadge = { scan: scan, fetch: fetchGeneratorModels };
})();
