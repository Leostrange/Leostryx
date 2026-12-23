/* Leostryx fix28 — Home "Needs you" attention banner & Composer Queue/Steer bar.
 * Mounts OUTSIDE the virtualized conversation-list-sidebar container so scrolling
 * and virtualization stay untouched. */
(function () {
  "use strict";
  if (window.__agyHomeUxReady) return;
  window.__agyHomeUxReady = true;

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === "function") {
        return window.__agyI18n.getLanguage() === "ru";
      }
    } catch (_) {}
    return /^ru\b/i.test((window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || "ru");
  }
  function T(ru, en) { return isRu() ? ru : en; }

  function ensureStyles() {
    if (document.getElementById("agy-home-ux-style")) return;
    var st = document.createElement("style");
    st.id = "agy-home-ux-style";
    st.textContent = [
      "#agy-needs-you-panel{flex:none;margin:6px 10px 4px;padding:10px;border-radius:12px;background:rgba(245,158,11,.10);border:1px solid rgba(245,158,11,.32);display:flex;flex-direction:column;gap:6px;}",
      "html.light #agy-needs-you-panel,body.light #agy-needs-you-panel,body.theme-light #agy-needs-you-panel{background:rgba(245,158,11,.12);border-color:rgba(217,119,6,.38);}",
      ".agy-ny-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#fbbf24;}",
      "html.light .agy-ny-hdr,body.light .agy-ny-hdr,body.theme-light .agy-ny-hdr{color:#b45309;}",
      ".agy-ny-item{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(245,158,11,.18);}",
      "html.light .agy-ny-item,body.light .agy-ny-item,body.theme-light .agy-ny-item{background:rgba(255,255,255,.8);}",
      ".agy-ny-dot{width:8px;height:8px;border-radius:999px;background:#f59e0b;flex:none;box-shadow:0 0 0 3px rgba(245,158,11,.22);}",
      ".agy-ny-meta{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}",
      ".agy-ny-title{font-size:13px;font-weight:600;color:var(--foreground,#f1f5f9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".agy-ny-detail{font-size:11.5px;color:var(--muted-foreground,#94a3b8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
      ".agy-ny-open{flex:none;min-height:32px;padding:0 11px;border-radius:8px;border:none;background:#f59e0b;color:#111827;font-size:12px;font-weight:700;cursor:pointer;}",
      "#agy-empty-chats-cta{flex:none;margin:14px 12px;padding:16px;border-radius:14px;border:1px dashed var(--border,rgba(148,163,184,.28));text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:13px;color:var(--muted-foreground,#94a3b8);}",
      "#agy-empty-chats-cta button{min-height:34px;padding:0 14px;border-radius:9px;border:none;background:#0b84ff;color:#fff;font-size:12.5px;font-weight:600;cursor:pointer;}",
      ".agy-steer-bar{display:flex;align-items:center;gap:6px;padding:4px 8px 6px;flex-wrap:wrap;}",
      ".agy-steer-lbl{font-size:11px;color:var(--muted-foreground,#94a3b8);margin-right:2px;}",
      ".agy-steer-btn{min-height:28px;padding:0 10px;border-radius:999px;border:1px solid var(--border,rgba(148,163,184,.28));background:transparent;color:var(--foreground,#e2e8f0);font-size:11.5px;font-weight:600;cursor:pointer;}",
      ".agy-steer-btn.active{background:rgba(11,132,255,.18);border-color:#0b84ff;color:#60a5fa;}",
      "html.light .agy-steer-btn.active,body.light .agy-steer-btn.active,body.theme-light .agy-steer-btn.active{color:#0369a1;background:rgba(11,132,255,.12);}",
      "[data-testid='queued-decorators']{opacity:1!important;pointer-events:auto!important;}",
      "[data-testid='queued-decorators'] button{min-width:32px!important;min-height:32px!important;opacity:1!important;}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  }

  function collectNeedsYouFallback() {
    var out = [];
    var seen = {};
    var dots = document.querySelectorAll('[data-testid="conversation-list-sidebar"] [data-testid="attention-dot"]');
    for (var i = 0; i < dots.length; i++) {
      var row = dots[i].closest("[data-sidebar-row-id]");
      if (!row) continue;
      var cid = row.getAttribute("data-sidebar-row-id") || "";
      if (!cid || seen[cid]) continue;
      seen[cid] = 1;
      var link = row.querySelector("a, [title]") || row;
      var title = (link.textContent || "").trim().slice(0, 80) || T("Диалог", "Conversation");
      out.push({
        cascadeId: cid,
        title: title,
        label: T("Требуется ответ", "Input required"),
        detail: T("Нажмите, чтобы открыть и подтвердить", "Tap to open and review")
      });
    }
    return out;
  }

  function openConversation(cascadeId) {
    try {
      if (typeof window.__agyOpenConversationById === "function") {
        window.__agyOpenConversationById(cascadeId);
        return;
      }
    } catch (_) {}
    var row = document.querySelector('[data-sidebar-row-id="' + String(cascadeId).replace(/"/g, '\\"') + '"]');
    if (row) {
      var target = row.querySelector("a, button") || row;
      target.click();
    }
  }

  function renderNeedsYou() {
    var list = document.querySelector('[data-testid="conversation-list-sidebar"]');
    if (!list || !list.parentNode) return;
    ensureStyles();

    var rawItems = Array.isArray(window.__agyNeedsYouItems) && window.__agyNeedsYouItems.length
      ? window.__agyNeedsYouItems
      : collectNeedsYouFallback();

    var panel = document.getElementById("agy-needs-you-panel");
    if (!rawItems.length) {
      if (panel) panel.remove();
    } else {
      if (!panel) {
        panel = document.createElement("section");
        panel.id = "agy-needs-you-panel";
        panel.setAttribute("aria-label", T("Ждут вашего ответа", "Needs you"));
        list.parentNode.insertBefore(panel, list);
      } else if (panel.nextSibling !== list) {
        list.parentNode.insertBefore(panel, list);
      }
      var sig = rawItems.map(function (it) { return it.cascadeId + "|" + (it.title || "") + "|" + (it.detail || ""); }).join("\n");
      if (panel.getAttribute("data-sig") !== sig) {
        panel.setAttribute("data-sig", sig);
        panel.replaceChildren();
        var hdr = document.createElement("div");
        hdr.className = "agy-ny-hdr";
        hdr.textContent = T("Ждут вашего ответа (" + rawItems.length + ")", "Needs you (" + rawItems.length + ")");
        panel.appendChild(hdr);
        rawItems.slice(0, 6).forEach(function (it) {
          var row = document.createElement("div");
          row.className = "agy-ny-item";
          var dot = document.createElement("span");
          dot.className = "agy-ny-dot";
          var meta = document.createElement("div");
          meta.className = "agy-ny-meta";
          var title = document.createElement("div");
          title.className = "agy-ny-title";
          title.textContent = it.title || T("Диалог", "Conversation");
          var detail = document.createElement("div");
          detail.className = "agy-ny-detail";
          detail.textContent = it.detail || it.label || T("Агент ждёт подтверждения", "Agent is waiting for confirmation");
          meta.appendChild(title);
          meta.appendChild(detail);
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "agy-ny-open";
          btn.textContent = T("Открыть", "Open");
          btn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openConversation(it.cascadeId);
          });
          row.appendChild(dot);
          row.appendChild(meta);
          row.appendChild(btn);
          panel.appendChild(row);
        });
      }
    }

    // Honest empty state if no conversations exist at all
    var rowsCount = list.querySelectorAll("[data-sidebar-row-id]").length;
    var emptyCta = document.getElementById("agy-empty-chats-cta");
    var hasEmptyText = /пока нет|no conversations/i.test((list.parentNode.textContent || "").slice(0, 240));
    if (rowsCount === 0 && !rawItems.length && hasEmptyText) {
      if (!emptyCta) {
        emptyCta = document.createElement("div");
        emptyCta.id = "agy-empty-chats-cta";
        var msg = document.createElement("div");
        msg.textContent = T("Пока нет диалогов. Начните новый разговор с агентом.", "No conversations yet. Start a new chat with the agent.");
        var cta = document.createElement("button");
        cta.type = "button";
        cta.textContent = T("Новый чат", "New chat");
        cta.addEventListener("click", function () {
          var newBtn = document.querySelector('[data-testid="new-conversation-button"], [aria-label*="Новый" i], [aria-label*="New chat" i]');
          if (newBtn) newBtn.click();
        });
        emptyCta.appendChild(msg);
        emptyCta.appendChild(cta);
        list.parentNode.insertBefore(emptyCta, list);
      }
    } else if (emptyCta) {
      emptyCta.remove();
    }
  }

  function renderSteerBar() {
    var box = document.querySelector('[data-testid="agent-input-box"]');
    var existing = document.querySelector(".agy-steer-bar");
    if (!box) {
      if (existing) existing.remove();
      return;
    }
    var active = !!(box.querySelector('[data-testid="stop-button"]') ||
      document.querySelector('[data-testid="queued-messages-card"]'));
    var api = window.__agyDeliveryStrategy;
    if (!active || !api || typeof api.get !== "function" || typeof api.set !== "function") {
      if (existing) existing.remove();
      return;
    }
    ensureStyles();
    if (!existing || existing.parentNode !== box) {
      if (existing) existing.remove();
      existing = document.createElement("div");
      existing.className = "agy-steer-bar";
      existing.setAttribute("data-agy-no-translate", "");
      var lbl = document.createElement("span");
      lbl.className = "agy-steer-lbl";
      lbl.textContent = T("Во время работы:", "While working:");
      var bQueue = document.createElement("button");
      bQueue.type = "button";
      bQueue.className = "agy-steer-btn";
      bQueue.setAttribute("data-mode", "WHEN_IDLE");
      bQueue.textContent = T("В очередь", "Queue");
      var bSteer = document.createElement("button");
      bSteer.type = "button";
      bSteer.className = "agy-steer-btn";
      bSteer.setAttribute("data-mode", "NEXT_INVOCATION");
      bSteer.textContent = T("Направить сразу", "Steer now");
      [bQueue, bSteer].forEach(function (b) {
        b.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          try { api.set(b.getAttribute("data-mode")); } catch (_) {}
          setTimeout(renderSteerBar, 30);
        });
      });
      existing.appendChild(lbl);
      existing.appendChild(bQueue);
      existing.appendChild(bSteer);
      box.insertBefore(existing, box.firstChild);
    }
    var cur = api.get();
    var btns = existing.querySelectorAll(".agy-steer-btn");
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-mode") === cur;
      btns[i].classList.toggle("active", on);
      btns[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  var timer = 0;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      try { renderNeedsYou(); } catch (_) {}
      try { renderSteerBar(); } catch (_) {}
    }, 150);
  }

  window.addEventListener("agy-needs-you-update", schedule);
  window.addEventListener("agy-delivery-strategy-update", schedule);

  if (typeof MutationObserver === "function") {
    var mo = new MutationObserver(schedule);
    function start() {
      if (!document.body) { setTimeout(start, 100); return; }
      mo.observe(document.body, { childList: true, subtree: true });
      schedule();
    }
    start();
  }
})();
