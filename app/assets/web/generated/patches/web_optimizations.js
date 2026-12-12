(function(){
/**
 * patches/web_optimizations/taps.js - kill the 300ms double-tap delay.
 */
'use strict';

function installTaps(doc) {
  try {
    var style = doc.createElement('style');
    style.setAttribute('data-agy', 'web-optimizations');
    style.textContent =
      'button,a,[role="button"],input,select,textarea{touch-action:manipulation;}';
    (doc.head || doc.documentElement).appendChild(style);
  } catch (e) {}
}

/**
 * patches/web_optimizations/viewport.js - keep --agy-vvh honest while the
 * soft keyboard opens.
 */
function installViewport(global, doc) {
  try {
    if (global.visualViewport) {
      function syncVv() {
        var vv = global.visualViewport;
        if (vv && vv.height && doc.documentElement) {
          doc.documentElement.style.setProperty(
            '--agy-vvh', Math.round(vv.height) + 'px');
        }
      }
      global.visualViewport.addEventListener('resize', syncVv, { passive: true });
      global.visualViewport.addEventListener('scroll', syncVv, { passive: true });
      syncVv();
    }
  } catch (e) {}
}

/**
 * patches/web_optimizations/scroll_guard.js - the app shell is a fixed-height
 * `h-[100dvh]` flex layout, so the document must never scroll. When the IME
 * opens, Android pans the visual viewport to reveal the focused field; if the
 * document (or #root) is scrollable at that moment the pan moves the whole
 * conversation, which looks like the chat detaching from its container.
 * Anything that scrolls the document is undone immediately.
 */
function installScrollGuard(global, doc) {
  try {
    function resetDoc() {
      var de = doc.documentElement, b = doc.body;
      if (de && (de.scrollTop || de.scrollLeft)) { de.scrollTop = 0; de.scrollLeft = 0; }
      if (b && (b.scrollTop || b.scrollLeft)) { b.scrollTop = 0; b.scrollLeft = 0; }
      if (global.scrollX || global.scrollY) {
        try { global.scrollTo(0, 0); } catch (e) {}
      }
    }
    global.addEventListener('scroll', function (e) {
      var t = e.target;
      if (!t || t === doc || t === doc.documentElement || t === doc.body) resetDoc();
    }, { capture: true, passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('scroll', resetDoc, { passive: true });
      global.visualViewport.addEventListener('resize', resetDoc, { passive: true });
    }
  } catch (e) {}
}

/**
 * patches/web_optimizations/gpu.js - GPU-accelerate scroll/animation surfaces
 * and isolate layout for lists.
 */
function installGpu(doc) {
  try {
    if (!doc.querySelector('style[data-agy="gpu-acceleration"]')) {
      var gpu = doc.createElement('style');
      gpu.setAttribute('data-agy', 'gpu-acceleration');
      // Scope touch/overscroll rules to real chat scroll containers, isolate turn layout,
      // and disable full-viewport mask-image & frosted greeting blur passes on mobile GPUs.
      gpu.textContent =
        '[data-testid="autoscroll-viewport"], [data-testid="conversation-view"], [data-step-list],' +
        ' [data-testid="chat-container"], .scrollable {' +
        ' -webkit-overflow-scrolling: touch;' +
        ' overscroll-behavior-y: contain;' +
        ' touch-action: pan-y pinch-zoom; }' +
        '[data-testid="autoscroll-viewport"] {' +
        ' -webkit-mask-image: none !important;' +
        ' mask-image: none !important; }' +
        '[data-turn-content], [data-testid="agent-response"], [data-testid="user-message"], .artifact-viewer {' +
        ' contain: layout style; }' +
        '*{ -webkit-tap-highlight-color: transparent; }' +
        '@media (max-width: 768px), (pointer: coarse) {' +
        ' .home-greeting-title.home-greeting-frosted,' +
        ' .dark .home-greeting-title.home-greeting-frosted {' +
        '   -webkit-backdrop-filter: none !important;' +
        '   backdrop-filter: none !important; }' +
        '}';
      (doc.head || doc.documentElement).appendChild(gpu);
    }
  } catch (e) {}
}

/**
 * patches/web_optimizations/public-api.js - install and expose.
 */
var global = window;

if (global.__AG_WEB_OPTIMIZATIONS__) return;
global.__AG_WEB_OPTIMIZATIONS__ = true;

var doc = global.document;
if (!doc) return;

installTaps(doc);
installViewport(global, doc);
installScrollGuard(global, doc);
installGpu(doc);

global.__agWebOptimizations = { installed: true };

/**
 * AgyShade bridge for Android shade notifications + action buttons.
 */
try {
  var _shadeClickCbs = [];
  global.nativeNotifications = {
    send: function(opts) {
      try {
        if (!opts) return Promise.resolve();
        // Never disturb the user while the app is open in the foreground:
        // the prompt is already visible in-app. Shade notifications are only
        // for backgrounded sessions.
        if (typeof document !== "undefined" && !document.hidden) return Promise.resolve();
        var cascadeId = (opts.payload && opts.payload.cascadeId) || opts.id || "";
        var title = opts.title || "Leostryx";
        var body = opts.body || "";
        var id = String(opts.id || "");
        var isFinished = id.indexOf("agent-finished-") === 0;
        // Only genuine permission/attention requests need action buttons.
        // "agent-finished-*" events are passive status messages — never put
        // confirmation buttons on them.
        var needsAction = !isFinished && !!opts.payload &&
          (opts.payload.needsAction === true || opts.payload.type === "request_action");
        if (window.AgyShade && typeof window.AgyShade.notify === "function") {
          window.AgyShade.notify(cascadeId, title, body, !!needsAction);
        }
      } catch(e) {
        console.warn("[AgyShade] send failed", e);
      }
      return Promise.resolve();
    },
    onClicked: function(cb) {
      if (typeof cb === "function") _shadeClickCbs.push(cb);
    },
    openSystemPreferences: function() {
      try {
        if (window.AgyShade && typeof window.AgyShade.openSystemPreferences === "function") {
          window.AgyShade.openSystemPreferences();
        }
      } catch(e) {}
      return Promise.resolve();
    },
    clearNotifications: function() {
      try {
        if (window.AgyShade && typeof window.AgyShade.cancelAll === "function") {
          window.AgyShade.cancelAll();
        }
      } catch(e) {}
      return Promise.resolve();
    }
  };
  global.__agyTriggerNotificationClick = function(cascadeId) {
    for (var i = 0; i < _shadeClickCbs.length; i++) {
      try { _shadeClickCbs[i]({ cascadeId: cascadeId }); } catch(e) {}
    }
  };
} catch(e) {}

})();
