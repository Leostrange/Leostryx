(function(){
/**
 * patches/theme_sync/config.js - host theme, state and guard.
 *
 * First fragment: if the patch already installed, exit the whole IIFE.
 */
'use strict';

if (window.__agThemeSync && window.__agThemeSync.__installed) {
  return;
}

var doc = window.document;
var hostTheme = 'system';
try {
  var params = new URLSearchParams(window.location.search);
  hostTheme = params.get('hostTheme') || window.__AG_HOST_THEME__ || 'system';
} catch (e) {
  hostTheme = window.__AG_HOST_THEME__ || 'system';
}
if (hostTheme !== 'light' && hostTheme !== 'dark') {
  hostTheme = 'system';
}

var state = {
  installed: false,
  last: null,
  notifications: 0,
  observer: null,
  storageBound: false,
  hasAndroid: false
};

/**
 * patches/theme_sync/resolve.js - theme resolution (classList > storage > host).
 */
function fromClassList() {
  try {
    var body = doc && doc.body;
    var root = doc && doc.documentElement;
    if (body && body.classList) {
      if (body.classList.contains('theme-oled')) return 'oled';
      if (body.classList.contains('theme-light')) return 'light';
      if (body.classList.contains('theme-dark')) return 'dark';
    }
    if (root && root.classList) {
      if (root.classList.contains('theme-oled')) return 'oled';
      if (root.classList.contains('theme-light')) return 'light';
      if (root.classList.contains('theme-dark')) return 'dark';
    }
  } catch (e) { /* ignore */ }
  return null;
}

function resolveTheme() {
  var cl = fromClassList();
  if (cl) return cl;
  if (hostTheme === 'light') return 'light';
  if (hostTheme === 'dark') return 'dark';
  if (typeof window !== 'undefined' && window.Android && typeof window.Android.getTheme === 'function') {
    try {
      var t = window.Android.getTheme();
      if (t === 'dark' || t === 'light') return t;
    } catch (e) {}
  }
  if (typeof window !== 'undefined' && window.__AG_RESOLVED_THEME__) {
    return window.__AG_RESOLVED_THEME__;
  }
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

/**
 * patches/theme_sync/notify.js - push the resolved theme to native Android.
 */
function applyThemeDirect(theme) {
  if (!theme) theme = resolveTheme();
  var isDark = (theme === 'dark' || theme === 'oled');
  var resolvedTheme = isDark ? (theme === 'oled' ? 'oled' : 'dark') : 'light';
  var nativeTheme = isDark ? 'dark' : 'light';

  state.last = resolvedTheme;
  state.notifications++;

  try {
    var root = doc && doc.documentElement;
    var body = doc && doc.body;

    if (root) root.classList.add('theme-transition-lock');
    if (body) body.classList.add('theme-transition-lock');

    if (root) {
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      root.classList.toggle('theme-dark', isDark);
      root.classList.toggle('theme-light', !isDark);
      if (theme === 'oled') {
        root.classList.add('theme-oled');
      } else {
        root.classList.remove('theme-oled');
      }
      root.style.colorScheme = isDark ? 'dark' : 'light';
    }

    if (body) {
      body.classList.toggle('dark', isDark);
      body.classList.toggle('dark-theme', isDark);
      body.classList.toggle('theme-dark', isDark);
      body.classList.toggle('theme-light', !isDark);
      if (theme === 'oled') {
        body.classList.add('theme-oled');
      } else {
        body.classList.remove('theme-oled');
      }
    }
  } catch (e) { /* ignore */ }

  try {
    if (typeof window.__agyUpdateGlassTheme === 'function') {
      window.__agyUpdateGlassTheme();
    }
  } catch (e) { /* ignore */ }

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        try {
          var root = doc && doc.documentElement;
          var body = doc && doc.body;
          if (root) root.classList.remove('theme-transition-lock');
          if (body) body.classList.remove('theme-transition-lock');
        } catch (_) {}
      });
    });
  }

  return resolvedTheme;
}

// Only a settings action may persist a preference. During boot the DOM
// can report a temporary theme while the core restores its palette.
var selectionFrame = 0;
function commitSelection(mode) {
  var visible = mode === 'system' ? document.documentElement.style.colorScheme : mode;
  applyThemeDirect(visible);
  cancelAnimationFrame(selectionFrame);
  selectionFrame = requestAnimationFrame(function () {
    var bridge = window.Android;
    if (bridge && typeof bridge.setThemeByUser === 'function') bridge.setThemeByUser(mode);
    else if (bridge && typeof bridge.setTheme === 'function') bridge.setTheme(mode);
  });
}

var paletteTransition;
var selectionId = 0;
function transitionSelection(update) {
  var id = ++selectionId;
  if (paletteTransition) paletteTransition.skipTransition();
  var root = doc.documentElement;
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  root.classList.add('agy-palette-transition');
  try {
    paletteTransition = doc.startViewTransition(function () {
      if (id === selectionId) update();
    });
    paletteTransition.ready.catch(function () {});
    paletteTransition.finished.finally(function () {
      if (id === selectionId) {
        paletteTransition = null;
        root.classList.remove('agy-palette-transition');
      }
    });
  } catch (_) {
    paletteTransition = null;
    root.classList.remove('agy-palette-transition');
    update();
  }
}

function notify() {
  var theme = resolveTheme();
  if (theme === state.last) return theme;
  return applyThemeDirect(theme);
}

/**
 * patches/theme_sync/install.js - observe class/storage changes.
 */
function install() {
  if (state.installed) return;
  state.installed = true;

  if (window.MutationObserver && doc.documentElement) {
    try {
      state.observer = new MutationObserver(function () { notify(); });
      state.observer.observe(doc.documentElement, {
        attributes: true, attributeFilter: ['class']
      });
      if (doc.body) {
        state.observer.observe(doc.body, {
          attributes: true, attributeFilter: ['class']
        });
      } else if (doc.addEventListener) {
        doc.addEventListener('DOMContentLoaded', function () {
          if (doc.body && state.observer) {
            try {
              state.observer.observe(doc.body, {
                attributes: true, attributeFilter: ['class']
              });
            } catch (e) { /* ignore */ }
            notify();
          }
        });
      }
    } catch (e) { /* ignore */ }
  }

  try {
    if (!state.storageBound) {
      window.addEventListener('storage', function () { notify(); }, false);
      state.storageBound = true;
    }
    if (window.matchMedia) {
      var mql = window.matchMedia('(prefers-color-scheme: dark)');
      if (mql.addEventListener) {
        mql.addEventListener('change', function () { notify(); });
      }
    }
  } catch (e) { /* ignore */ }

  notify();
}

/**
 * patches/theme_sync/public-api.js - expose probe and start.
 */
window.__agThemeSync = {
  __installed: true,
  getTheme: resolveTheme,
  sync: notify,
  applyTheme: applyThemeDirect,
  commitSelection: commitSelection,
  transitionSelection: transitionSelection,
  probe: function () {
    return {
      installed: state.installed,
      theme: resolveTheme(),
      last: state.last,
      notifications: state.notifications,
      hostTheme: hostTheme,
      hasAndroid: state.hasAndroid,
      observers: state.observer ? 1 : 0
    };
  }
};

try {
  if (doc && !doc.getElementById('agy-theme-lock-style')) {
    var style = doc.createElement('style');
    style.id = 'agy-theme-lock-style';
    style.textContent = '.theme-transition-lock, .theme-transition-lock * { transition: none !important; }';
    style.textContent +=
      '@keyframes agyPaletteIn{from{opacity:0}to{opacity:1}}' +
      'html.agy-palette-transition::view-transition-old(root){animation:none;opacity:1;mix-blend-mode:normal}' +
      'html.agy-palette-transition::view-transition-new(root){animation:agyPaletteIn 240ms ease-in-out both;mix-blend-mode:normal}';
    (doc.head || doc.documentElement).appendChild(style);
  }
} catch (_) {}

if (doc && doc.readyState === 'loading') {
  doc.addEventListener('DOMContentLoaded', install);
} else {
  install();
}


})();
