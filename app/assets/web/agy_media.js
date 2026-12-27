/* Leostryx — медиа-вложения: бейджи для видео в поле ввода и в истории сообщений чата.
 *
 * В Android WebView canvas-миниатюра для локального видео не генерируется
 * («Failed to load video»), поэтому чип вложения остаётся без превью. В
 * бандле для категории video нет ни цвета, ни иконки — в истории сообщений чата
 * <img> с data:video/... или локальным URL падает с ошибкой декодирования,
 * отображая битую картинку и текст «User uploaded media».
 * Здесь гарантированно отображаем красивый бейдж с иконкой видеокамеры
 * и форматом (MP4, MOV и т.д.) как в строке ввода, так и в пузырях сообщений чата,
 * скрывая битый <img> через CSS и DOM-декоратор.
 */
(function () {
  "use strict";
  if (window.__agyMedia && window.__agyMedia.__cleanup) {
    try { window.__agyMedia.__cleanup(); } catch (e) {}
  }

  var CSS = [
    '/* Скрытие битых картинок видео-вложений в поле ввода и в сообщениях чата */',
    '[data-testid="input-attachment"] img[alt*="video" i],',
    '[data-testid="input-attachment"] img[alt*="Video" i],',
    '[data-testid="input-attachment-open"][aria-label*="video" i] img,',
    '[data-testid="input-attachment-open"][aria-label*=".mp4" i] img,',
    '[data-testid="input-attachment-open"][aria-label*=".mov" i] img,',
    '[data-testid="input-attachment-open"][aria-label*=".webm" i] img,',
    '[data-testid="input-attachment-open"][aria-label*=".mkv" i] img,',
    'button[aria-label*="video" i] img,',
    'button[aria-label*="Video" i] img,',
    'button[aria-label*=".mp4" i] img,',
    'button[aria-label*=".mov" i] img,',
    'button[aria-label*=".webm" i] img,',
    'button[aria-label*=".mkv" i] img,',
    'button[aria-label*=".avi" i] img,',
    'img[src^="data:video/"],',
    'img[src*="data:video/"] {',
    '  display: none !important;',
    '}',
    'button[aria-label*="video" i] > span.text-center,',
    'button[aria-label*="Video" i] > span.text-center {',
    '  display: none !important;',
    '}',
    '.agy-media-badge {',
    '  display: flex !important;',
    '  flex-direction: column !important;',
    '  align-items: center !important;',
    '  justify-content: center !important;',
    '  gap: 3px !important;',
    '  box-sizing: border-box !important;',
    '  padding: 0 4px !important;',
    '  background: color-mix(in srgb, var(--primary, #007acc) 14%, rgba(0,0,0,0.28)) !important;',
    '  color: var(--primary, #38bdf8) !important;',
    '  font-size: 11px !important;',
    '  font-weight: 700 !important;',
    '  letter-spacing: .05em !important;',
    '  cursor: pointer !important;',
    '  user-select: none !important;',
    '}',
    '[data-testid="input-attachment"] {',
    '  overflow: hidden !important;',
    '}',
    '[data-testid="input-attachment"] .agy-media-badge {',
    '  width: 100% !important;',
    '  height: 100% !important;',
    '  min-height: 32px !important;',
    '  max-height: 72px !important;',
    '  border-radius: 6px !important;',
    '  border: none !important;',
    '}',
    '[data-testid="input-attachment"] .agy-media-badge svg {',
    '  width: 18px !important;',
    '  height: 18px !important;',
    '}',
    'button:not([data-testid="input-attachment-open"]) .agy-media-badge,',
    '.agy-media-badge--msg {',
    '  width: 64px !important;',
    '  height: 64px !important;',
    '  min-width: 64px !important;',
    '  min-height: 64px !important;',
    '  max-width: 64px !important;',
    '  max-height: 64px !important;',
    '  border-radius: 6px !important;',
    '  border: 1px solid rgba(56, 189, 248, 0.28) !important;',
    '  pointer-events: none !important;',
    '}',
    '.agy-media-badge svg {',
    '  width: 24px !important;',
    '  height: 24px !important;',
    '  flex-shrink: 0 !important;',
    '}'
  ].join("\n");

  try {
    var oldStyle = document.getElementById("agy-media-style");
    if (oldStyle && oldStyle.parentNode) oldStyle.parentNode.removeChild(oldStyle);
    var st = document.createElement("style");
    st.id = "agy-media-style";
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}

  var ICON =
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2.5" y="6" width="13" height="12" rx="2.5"></rect>' +
    '<path d="M15.5 11.2 21 8.2v7.6l-5.5-3"></path></svg>';

  var VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|m4v|3gp|flv|wmv)\b/i;

  function isVideoElement(el) {
    if (!el) return false;
    var label = (el.getAttribute && el.getAttribute("aria-label")) || "";
    var img = el.querySelector ? el.querySelector("img") : null;
    if (!img && el.tagName === "IMG") img = el;
    var imgAlt = (img && img.getAttribute("alt")) || "";
    var imgSrc = (img && img.getAttribute("src")) || "";
    var tip = (el.getAttribute && el.getAttribute("data-tooltip-id")) || "";
    var text = el.textContent || "";
    var combined = (label + " " + imgAlt + " " + imgSrc.slice(0, 150) + " " + tip + " " + text).toLowerCase();
    if (/(?:^|[^a-z])video(?:[^a-z]|$)|video\//i.test(combined)) return true;
    return VIDEO_EXT_RE.test(combined);
  }

  function extensionOfElement(el) {
    if (!el) return "MP4";
    var label = (el.getAttribute && el.getAttribute("aria-label")) || "";
    var img = el.querySelector ? el.querySelector("img") : null;
    if (!img && el.tagName === "IMG") img = el;
    var imgAlt = (img && img.getAttribute("alt")) || "";
    var imgSrc = (img && img.getAttribute("src")) || "";
    var text = el.textContent || "";
    var combined = label + " " + imgAlt + " " + imgSrc.slice(0, 150) + " " + text;
    var m = VIDEO_EXT_RE.exec(combined);
    if (m) return m[1].toUpperCase();
    if (/webm/i.test(combined)) return "WEBM";
    if (/mov/i.test(combined)) return "MOV";
    if (/mkv/i.test(combined)) return "MKV";
    return "MP4";
  }

  function makeBadge(el, isMsg) {
    var badge = document.createElement("span");
    badge.className = "agy-media-badge" + (isMsg ? " agy-media-badge--msg" : "");
    badge.innerHTML = ICON + "<span>" + extensionOfElement(el) + "</span>";
    return badge;
  }

  var SEL_CHIP = '[data-testid="input-attachment"]';
  var SEL_OPEN = '[data-testid="input-attachment-open"]';

  function decorateChip(chip) {
    if (!isVideoElement(chip)) return;
    var existing = chip.querySelectorAll(".agy-media-badge");
    if (existing.length === 1) return;
    if (existing.length > 1) {
      for (var i = 1; i < existing.length; i++) existing[i].remove();
      return;
    }

    var open = chip.querySelector(SEL_OPEN) || chip;
    var img = open.querySelector("img") || chip.querySelector("img");
    if (img) img.style.display = "none";

    var badge = makeBadge(chip, false);
    if (img && img.parentNode) {
      img.parentNode.insertBefore(badge, img);
    } else {
      open.appendChild(badge);
    }
  }

  function decorateButton(btn) {
    if (!btn || !btn.closest('[data-testid="conversation-view"]') || !isVideoElement(btn)) return;
    if (btn.closest(SEL_CHIP)) return;
    if (btn.querySelector(".agy-media-badge")) return;

    var img = btn.querySelector("img");
    if (img) img.style.display = "none";

    var span = btn.querySelector("span.text-center");
    if (span) span.style.display = "none";

    var badge = makeBadge(btn, true);
    if (img && img.parentNode) {
      img.parentNode.insertBefore(badge, img);
    } else {
      btn.appendChild(badge);
    }
  }

  var SEL_BTNS = [
    'button[aria-label*="video" i]',
    'button[aria-label*="Video" i]',
    'button[aria-label*=".mp4" i]',
    'button[aria-label*=".mov" i]',
    'button[aria-label*=".webm" i]',
    'button[aria-label*=".mkv" i]',
    'button[aria-label*=".avi" i]'
  ].join(", ");

  function decorate() {
    // 1. Поле ввода (вложения перед отправкой)
    var chips = document.querySelectorAll(SEL_CHIP);
    for (var i = 0; i < chips.length; i++) {
      try { decorateChip(chips[i]); } catch (e) {}
    }

    // 2. Кнопки медиа-вложений в истории чата (только вне поля ввода)
    var btns = document.querySelectorAll(SEL_BTNS);
    for (var j = 0; j < btns.length; j++) {
      if (btns[j].closest(SEL_CHIP)) continue;
      try { decorateButton(btns[j]); } catch (e) {}
    }

    // 3. Картинки медиа (поиск родительской кнопки для data:video/ или альтов вне поля ввода)
    var mediaImgs = document.querySelectorAll('img[alt^="User uploaded media"], img[src^="data:video/"], img[src*="video/"]');
    for (var k = 0; k < mediaImgs.length; k++) {
      try {
        var p = mediaImgs[k].closest("button") || mediaImgs[k].parentElement;
        if (p && !p.closest(SEL_CHIP)) decorateButton(p);
      } catch (e) {}
    }
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    var run = function () { queued = false; try { decorate(); } catch (e) {} };
    if (window.requestAnimationFrame) requestAnimationFrame(run); else setTimeout(run, 16);
  }

  var mo = null;
  var timer = null;
  if (window.__agyDomBus) {
    window.__agyDomBus.onChildFrame(decorate);
  } else {
    try {
      mo = new MutationObserver(schedule);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      try { timer = setInterval(schedule, 1500); } catch (_) {}
    }
  }
  document.addEventListener("DOMContentLoaded", schedule, { once: true });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) schedule(); });
  schedule();

  /* ---- Интерактивный Lightbox для изображений (pinch-zoom, double-tap, pan) ---- */
  var lbEl = null;
  var lbBlobUrl = "";
  function closeLightbox() {
    if (lbBlobUrl) {
      try { URL.revokeObjectURL(lbBlobUrl); } catch (_) {}
      lbBlobUrl = "";
    }
    if (!lbEl) return false;
    try { lbEl.remove(); } catch (_) {}
    lbEl = null;
    return true;
  }
  window.__agyLightboxClose = closeLightbox;

  function resolveMediaFromFiber(el) {
    var out = { src: "", isBlob: false, originalFilePath: "", mimeType: "" };
    if (!el) return out;
    try {
      var fiberKey = null;
      for (var k in el) {
        if (k.indexOf("__reactFiber$") === 0 || k.indexOf("__reactInternalInstance$") === 0) {
          fiberKey = k;
          break;
        }
      }
      if (!fiberKey) return out;
      var fiber = el[fiberKey];
      for (var depth = 0; fiber && depth < 16; depth++, fiber = fiber.return) {
        var props = fiber.memoizedProps;
        if (!props || typeof props !== "object") continue;
        if (!out.originalFilePath && typeof props.originalFilePath === "string" && props.originalFilePath) {
          out.originalFilePath = props.originalFilePath;
        }
        if (!out.src && typeof props.src === "function" && ("originalFilePath" in props || "disabled" in props || "mediaType" in props)) {
          try {
            var full = props.src();
            if (typeof full === "string" && full.length > 0) out.src = full;
          } catch (_) {}
        } else if (!out.src && typeof props.src === "string" && props.src.length > 0 && ("originalFilePath" in props || "mediaType" in props)) {
          out.src = props.src;
        }
        var m = props.media || props.mediaItem || props.attachment;
        if (m && typeof m === "object") {
          if (!out.mimeType && m.mimeType) out.mimeType = String(m.mimeType);
          if (!out.originalFilePath && typeof m.uri === "string" && m.uri) out.originalFilePath = m.uri;
          if (!out.src && m.payload && m.payload.case === "inlineData" && m.payload.value && m.payload.value.length > 0) {
            var blob = new Blob([m.payload.value], { type: m.mimeType || "application/octet-stream" });
            out.src = URL.createObjectURL(blob);
            out.isBlob = true;
          }
        }
      }
    } catch (_) {}
    return out;
  }

  function resolveFullImageSrc(imgEl) {
    var fallback = (imgEl && (imgEl.currentSrc || imgEl.src)) || "";
    var info = resolveMediaFromFiber(imgEl);
    if (info.src && info.src.indexOf("data:video/") !== 0) {
      return { src: info.src, isBlob: info.isBlob, originalFilePath: info.originalFilePath };
    }
    return { src: fallback, isBlob: false, originalFilePath: info.originalFilePath };
  }

  function openVideoPlayer(src, title, isBlob) {
    if (!src) return;
    closeLightbox();
    if (isBlob) lbBlobUrl = src;
    var overlay = document.createElement("div");
    overlay.id = "agy-img-lightbox";
    overlay.setAttribute("data-agy-no-translate", "");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483600;background:rgba(8,10,16,0.95);" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
      "padding:56px 12px 24px;box-sizing:border-box;overflow:hidden;";

    var bar = document.createElement("div");
    bar.style.cssText =
      "position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:2;" +
      "display:flex;align-items:center;justify-content:space-between;gap:8px;";
    var label = document.createElement("span");
    label.style.cssText =
      "padding:5px 10px;border-radius:999px;font:600 12px/1.2 system-ui,sans-serif;" +
      "background:rgba(24,24,27,0.78);color:#e2e8f0;border:1px solid rgba(255,255,255,0.14);" +
      "max-width:72vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
    label.textContent = title || "Video";
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.style.cssText =
      "min-width:34px;height:34px;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);" +
      "background:rgba(24,24,27,0.82);color:#f1f5f9;font:600 14px/1 system-ui,sans-serif;cursor:pointer;";
    closeBtn.addEventListener("click", function (ev) { ev.stopPropagation(); closeLightbox(); });
    bar.appendChild(label);
    bar.appendChild(closeBtn);

    var video = document.createElement("video");
    video.src = src;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.style.cssText = "max-width:96vw;max-height:82vh;border-radius:10px;background:#000;";
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) closeLightbox();
    });
    overlay.appendChild(bar);
    overlay.appendChild(video);
    document.body.appendChild(overlay);
    lbEl = overlay;
  }

  function openLightbox(src, alt, isBlob) {
    if (!src) return;
    closeLightbox();
    if (isBlob) lbBlobUrl = src;
    var scale = 1, tx = 0, ty = 0;
    var overlay = document.createElement("div");
    overlay.id = "agy-img-lightbox";
    overlay.setAttribute("data-agy-no-translate", "");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483600;background:rgba(8,10,16,0.94);" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;" +
      "touch-action:none;user-select:none;-webkit-user-select:none;overflow:hidden;";

    var bar = document.createElement("div");
    bar.style.cssText =
      "position:fixed;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;z-index:2;" +
      "display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none;";

    var zoomBadge = document.createElement("span");
    zoomBadge.style.cssText =
      "pointer-events:auto;padding:5px 10px;border-radius:999px;font:600 12px/1 system-ui,sans-serif;" +
      "background:rgba(24,24,27,0.78);color:#e2e8f0;border:1px solid rgba(255,255,255,0.14);";
    zoomBadge.textContent = "100%";

    var btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:6px;pointer-events:auto;";
    function mkBtn(label, onClick) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText =
        "min-width:34px;height:34px;padding:0 10px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);" +
        "background:rgba(24,24,27,0.82);color:#f1f5f9;font:600 14px/1 system-ui,sans-serif;cursor:pointer;";
      b.addEventListener("click", function (ev) { ev.stopPropagation(); onClick(); });
      return b;
    }

    var img = document.createElement("img");
    img.src = src;
    img.alt = alt || "";
    img.draggable = false;
    img.style.cssText =
      "max-width:96vw;max-height:88vh;object-fit:contain;transform-origin:center center;" +
      "transition:none;border-radius:6px;";

    var baseW = 0, baseH = 0, settledScale = 1, rafPending = false;
    function measureBase() {
      if (baseW && baseH) return;
      var nw = img.naturalWidth || 0, nh = img.naturalHeight || 0;
      var vw = window.innerWidth * 0.96, vh = window.innerHeight * 0.88;
      if (nw > 0 && nh > 0) {
        var r = Math.min(vw / nw, vh / nh, 1);
        baseW = Math.max(64, Math.round(nw * r));
        baseH = Math.max(64, Math.round(nh * r));
      } else {
        var rc = img.getBoundingClientRect();
        if (rc.width > 10 && rc.height > 10) { baseW = rc.width; baseH = rc.height; }
      }
    }
    img.addEventListener("load", measureBase, { once: true });

    function clampPan() {
      if (scale <= 1.01) { scale = 1; tx = 0; ty = 0; return; }
      var maxX = Math.max(window.innerWidth * 0.5, (window.innerWidth * (scale - 1)) * 0.7);
      var maxY = Math.max(window.innerHeight * 0.5, (window.innerHeight * (scale - 1)) * 0.7);
      tx = Math.max(-maxX, Math.min(maxX, tx));
      ty = Math.max(-maxY, Math.min(maxY, ty));
    }

    function commitCrisp() {
      measureBase();
      if (!baseW || !baseH) return;
      settledScale = scale;
      if (scale <= 1.01) {
        img.style.width = "";
        img.style.height = "";
        img.style.maxWidth = "96vw";
        img.style.maxHeight = "88vh";
        img.style.transform = "translate3d(0,0,0)";
      } else {
        img.style.maxWidth = "none";
        img.style.maxHeight = "none";
        img.style.width = Math.round(baseW * scale) + "px";
        img.style.height = Math.round(baseH * scale) + "px";
        img.style.transform = "translate3d(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px,0)";
      }
      zoomBadge.textContent = Math.round(scale * 100) + "%";
    }

    function applyTransform(instant) {
      scale = Math.max(1, Math.min(5, scale));
      clampPan();
      if (!instant) {
        img.style.transition = "none";
        commitCrisp();
        return;
      }
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(function () {
          rafPending = false;
          var rel = settledScale > 0 ? (scale / settledScale) : scale;
          img.style.transition = "none";
          img.style.transform = "translate3d(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px,0) scale(" + rel.toFixed(3) + ")";
          zoomBadge.textContent = Math.round(scale * 100) + "%";
        });
      }
    }

    btns.appendChild(mkBtn("−", function () { scale = Math.max(1, scale - 0.5); applyTransform(false); }));
    btns.appendChild(mkBtn("1:1", function () { scale = 1; tx = 0; ty = 0; applyTransform(false); }));
    btns.appendChild(mkBtn("+", function () { scale = Math.min(5, scale + 0.5); applyTransform(false); }));
    btns.appendChild(mkBtn("✕", closeLightbox));
    bar.appendChild(zoomBadge);
    bar.appendChild(btns);

    // Touch gestures: pinch-to-zoom (2 fingers), fast pan (1 finger), double-tap, swipe-down to close
    var pinchDist0 = 0, pinchScale0 = 1, pinchMid0 = null, pinchTx0 = 0, pinchTy0 = 0;
    var dragStart = null, swipeY0 = 0, lastTapAt = 0;
    function dist(t0, t1) {
      var dx = t0.clientX - t1.clientX, dy = t0.clientY - t1.clientY;
      return Math.sqrt(dx * dx + dy * dy) || 1;
    }
    function mid(t0, t1) {
      return { x: (t0.clientX + t1.clientX) * 0.5, y: (t0.clientY + t1.clientY) * 0.5 };
    }

    overlay.addEventListener("touchstart", function (ev) {
      if (ev.target && ev.target.closest && ev.target.closest("button")) return;
      ev.preventDefault();
      measureBase();
      if (ev.touches.length >= 2) {
        pinchDist0 = dist(ev.touches[0], ev.touches[1]);
        pinchScale0 = scale;
        pinchMid0 = mid(ev.touches[0], ev.touches[1]);
        pinchTx0 = tx;
        pinchTy0 = ty;
        dragStart = null;
        lastTapAt = 0;
      } else if (ev.touches.length === 1) {
        var now = Date.now();
        if (now - lastTapAt < 280) {
          lastTapAt = 0;
          scale = scale > 1.2 ? 1 : 2.5;
          tx = 0; ty = 0;
          applyTransform(false);
          return;
        }
        lastTapAt = now;
        dragStart = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, tx: tx, ty: ty };
        swipeY0 = ev.touches[0].clientY;
      }
    }, { passive: false });

    overlay.addEventListener("touchmove", function (ev) {
      if (ev.touches.length >= 2 && pinchDist0 > 0) {
        ev.preventDefault();
        var curDist = dist(ev.touches[0], ev.touches[1]);
        scale = Math.max(1, Math.min(5, pinchScale0 * (curDist / pinchDist0)));
        if (pinchMid0) {
          var m = mid(ev.touches[0], ev.touches[1]);
          tx = pinchTx0 + (m.x - pinchMid0.x);
          ty = pinchTy0 + (m.y - pinchMid0.y);
        }
        applyTransform(true);
      } else if (ev.touches.length === 1 && dragStart) {
        ev.preventDefault();
        var dx = ev.touches[0].clientX - dragStart.x;
        var dy = ev.touches[0].clientY - dragStart.y;
        if (scale > 1.02) {
          tx = dragStart.tx + dx * 1.5;
          ty = dragStart.ty + dy * 1.5;
          applyTransform(true);
        } else if (dy > 10) {
          img.style.transition = "none";
          img.style.transform = "translate3d(0," + Math.round(dy) + "px,0)";
        }
      }
    }, { passive: false });

    overlay.addEventListener("touchend", function (ev) {
      if (ev.touches.length === 1 && pinchDist0 > 0) {
        pinchDist0 = 0;
        pinchMid0 = null;
        commitCrisp();
        dragStart = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, tx: tx, ty: ty };
        return;
      }
      if (ev.touches.length < 2) { pinchDist0 = 0; pinchMid0 = null; }
      if (ev.touches.length === 0 && dragStart) {
        var endY = (ev.changedTouches && ev.changedTouches[0]) ? ev.changedTouches[0].clientY : swipeY0;
        if (scale <= 1.02 && (endY - swipeY0) > 100) {
          closeLightbox();
        } else {
          applyTransform(false);
        }
        dragStart = null;
      } else if (ev.touches.length === 0) {
        applyTransform(false);
      }
    }, { passive: true });

    overlay.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      scale += (ev.deltaY < 0 ? 0.35 : -0.35);
      applyTransform(false);
    }, { passive: false });

    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay && scale <= 1.02) closeLightbox();
    });

    overlay.appendChild(bar);
    overlay.appendChild(img);
    document.body.appendChild(overlay);
    lbEl = overlay;
  }

  document.addEventListener("click", function (ev) {
    if (lbEl) return;
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest(".agy-fun-chat, #agy-img-lightbox, #agy-loading, .agy-load, .agy-providers, [data-testid^='settings-'], .agy-path-sheet")) return;
    // В поле ввода разрешаем превью прикреплённой картинки ([data-testid="input-attachment-open"]),
    // но не трогаем кнопку удаления (×) и остальные кнопки композера.
    var inComposer = t.closest("[data-testid='agent-input-box']");
    // 1. Видео-вложения в чате и поле ввода (бейдж .agy-media-badge или video-кнопка)
    var videoBtn = t.closest("button");
    if (videoBtn && (isVideoElement(videoBtn) || videoBtn.querySelector(".agy-media-badge"))) {
      var inScope = inComposer ? !!t.closest("[data-testid='input-attachment-open']") : !!videoBtn.closest('[data-testid="conversation-view"], [data-markdown-root], .prose, [data-testid="aux-full-window"]');
      if (inScope) {
        var vInfo = resolveMediaFromFiber(videoBtn.querySelector("img") || videoBtn);
        if (vInfo.originalFilePath && typeof window.__agyOpenFile === "function") {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
          window.__agyOpenFile(vInfo.originalFilePath, "").then(function (r) {
            if ((!r || !r.ok) && vInfo.src) openVideoPlayer(vInfo.src, videoBtn.getAttribute("aria-label") || "Video", vInfo.isBlob);
          });
          return;
        }
        if (vInfo.src) {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
          openVideoPlayer(vInfo.src, videoBtn.getAttribute("aria-label") || "Video", vInfo.isBlob);
          return;
        }
      }
    }

    var imgEl = null;
    if (inComposer) {
      var attOpen = t.closest("[data-testid='input-attachment-open']");
      if (!attOpen) return;
      imgEl = attOpen.querySelector("img");
    } else {
      imgEl = (t.tagName === "IMG") ? t : null;
      if (!imgEl) {
        var btn = t.closest("button");
        if (btn) imgEl = btn.querySelector("img");
      }
    }
    if (!imgEl) {
      var docBtn = inComposer ? t.closest("[data-testid='input-attachment-open']") : t.closest("button");
      if (docBtn && (inComposer || docBtn.closest('[data-testid="conversation-view"]'))) {
        var docInfo = resolveMediaFromFiber(docBtn);
        if (docInfo.originalFilePath && typeof window.__agyOpenFile === "function") {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
          window.__agyOpenFile(docInfo.originalFilePath, "");
        }
      }
      return;
    }
    if (isVideoElement(imgEl) || (imgEl.parentElement && isVideoElement(imgEl.parentElement))) return;
    if (!inComposer) {
      var inChat = imgEl.closest('[data-testid="conversation-view"], [data-markdown-root], .prose, [data-testid="aux-full-window"]');
      if (!inChat) return;
      var rect = imgEl.getBoundingClientRect ? imgEl.getBoundingClientRect() : null;
      if (rect && rect.width < 44 && rect.height < 44) return;
    }
    var resolved = resolveFullImageSrc(imgEl);
    var src = resolved.src || "";
    if ((!src || imgEl.naturalWidth === 0) && resolved.originalFilePath && typeof window.__agyReadFileBase64 === "function") {
      ev.preventDefault();
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
      window.__agyReadFileBase64(resolved.originalFilePath, "", 8 * 1024 * 1024).then(function (r) {
        if (r && r.ok && r.data) {
          var bin = atob(r.data);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          var blobUrl = URL.createObjectURL(new Blob([bytes], { type: r.mime || "image/png" }));
          openLightbox(blobUrl, imgEl.alt, true);
        } else if (typeof window.__agyOpenFile === "function") {
          window.__agyOpenFile(resolved.originalFilePath, "");
        }
      });
      return;
    }
    if (!src || src.indexOf("data:video/") === 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
    openLightbox(src, imgEl.alt, resolved.isBlob);
  }, true);

  window.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && lbEl) {
      ev.preventDefault();
      closeLightbox();
    }
  });

  window.__agyMedia = {
    __installed: true,
    decorate: decorate,
    openLightbox: openLightbox,
    closeLightbox: closeLightbox,
    __cleanup: function () {
      closeLightbox();
      if (mo) { try { mo.disconnect(); } catch (e) {} }
      if (timer) { try { clearInterval(timer); } catch (e) {} }
    }
  };
})();
