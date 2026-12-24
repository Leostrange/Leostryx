/*
 * Leostryx Web Action (agy_web_action.js) — fix5
 * Replaces "Браузер" / "/browser" in popup menus with the built-in visible agy-browser MCP dialog.
 * fix5: bilingual RU/EN, strict agent-input-box Lexical composer integration,
 * strict isUrl() excluding common filenames, theme CSS variables + light/dark fallback,
 * z-index above all portals + safe-area-inset-bottom, uses shared window.__agyDomBus,
 * narrow menu selectors, and aligned with agy_2412_popups.js SLASH_DESC_RU["browser"].
 */
(function () {
  'use strict';
  if (window.__agyWebActionInstalled === 'fix5') return;
  window.__agyWebActionInstalled = 'fix5';

  var oldFab = document.getElementById('agy-web-fab');
  if (oldFab) oldFab.remove();

  var FILE_EXT_RE = /\.(md|json|js|mjs|cjs|ts|tsx|jsx|py|sh|css|html|htm|txt|xml|yml|yaml|java|kt|smali|apk|zip|tar|gz|log|png|jpg|jpeg|gif|svg|webp|mp3|wav|pdf|docx|so|dex|lock|toml|ini|cfg|env)$/i;
  var MENU_ITEM_SELECTOR = '[role="menu"] [role="menuitem"], [role="listbox"] [role="option"], [data-radix-popper-content-wrapper] [role="menuitem"], [data-radix-popper-content-wrapper] button';

  function isRu() {
    try {
      if (window.__agyI18n && typeof window.__agyI18n.getLanguage === 'function') {
        return window.__agyI18n.getLanguage() === 'ru';
      }
      var ov = localStorage.getItem('agy_locale_override');
      if (ov === 'en') return false;
      if (ov === 'ru') return true;
      var loc = (window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || 'ru';
      return String(loc).toLowerCase().indexOf('ru') === 0;
    } catch (e) {
      return true;
    }
  }

  function T(ru, en) {
    return isRu() ? ru : en;
  }

  function isUrl(raw) {
    var q = String(raw || '').trim();
    if (!q || /\s/.test(q)) return false;
    if (/^https?:\/\//i.test(q)) return true;
    if (q.charAt(0) === '/' || q.charAt(0) === '.') return false;
    if (q.indexOf('.') === -1) return false;
    var hostPath = q.split(/[?#]/, 1)[0];
    if (hostPath.indexOf('/') === -1 && FILE_EXT_RE.test(hostPath)) return false;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(hostPath);
  }

  function sanitizeInline(s) {
    return String(s || '').replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ').trim();
  }

  function buildPrompt(raw, mode) {
    var q = sanitizeInline(raw);
    if (!q) return '';
    if (mode === 'url' || (mode !== 'search' && isUrl(q))) {
      var u = /^https?:\/\//i.test(q) ? q : ('https://' + q);
      return T(
        'Открой ' + u + ' через call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_open", Arguments: {"url": "' + u + '"}), прочитай заголовок и основное содержимое через call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_read") и кратко перескажи. Если agy-browser не сработает, используй call_mcp_tool (ServerName: "exa", ToolName: "web_fetch_exa").',
        'Open ' + u + ' via call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_open", Arguments: {"url": "' + u + '"}), read the title and main content via call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_read"), and summarize briefly. If agy-browser fails, fall back to call_mcp_tool (ServerName: "exa", ToolName: "web_fetch_exa").'
      );
    }
    return T(
      'Найди в интернете "' + q + '" через call_mcp_tool (ServerName: "exa", ToolName: "web_search_exa", Arguments: {"query": "' + q + '"}) или search_web, затем открой наиболее подходящую страницу через call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_open"), прочитай заголовок и основное содержимое (ToolName: "browser_read") и кратко ответь.',
      'Search the web for "' + q + '" via call_mcp_tool (ServerName: "exa", ToolName: "web_search_exa", Arguments: {"query": "' + q + '"}) or search_web, then open the best matching page via call_mcp_tool (ServerName: "agy-browser", ToolName: "browser_open"), read its title and main content (ToolName: "browser_read"), and answer briefly.'
    );
  }

  function findComposer() {
    return document.querySelector(
      '[data-testid="agent-input-box"] [contenteditable="true"], [data-testid="agent-input-box"] textarea'
    );
  }

  function getComposerText(el) {
    if (!el) return '';
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el.value || '';
    return el.textContent || '';
  }

  function setComposerText(el, text) {
    if (!el) return false;
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value');
      if (setter && setter.set) {
        setter.set.call(el, text);
      } else {
        el.value = text;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    // contenteditable / Lexical editor: clear existing selection first, then use native hook
    try {
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
    } catch (e) {}
    try {
      if (typeof window.__agyInsertIntoLexical === 'function') {
        window.__agyInsertIntoLexical(text);
        return true;
      }
    } catch (e) {}
    try {
      if (typeof window.__agyInsertIntoChat === 'function') {
        window.__agyInsertIntoChat(text, false);
        return true;
      }
    } catch (e) {}
    try {
      document.execCommand('insertText', false, text);
      return true;
    } catch (e) {
      return false;
    }
  }

  function isInsidePopupMenu(el) {
    if (!el) return false;
    if (el.closest('[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [data-slot*="menu"], .popover')) {
      return true;
    }
    var cur = el;
    for (var i = 0; i < 6 && cur && cur !== document.body; i++, cur = cur.parentElement) {
      var t = cur.textContent || '';
      if (t.length < 400 && (t.indexOf('Добавить контекст') !== -1 || t.indexOf('Add Context') !== -1 || t.indexOf('Add context') !== -1)) {
        return true;
      }
    }
    return false;
  }

  function isBrowserMenuText(txt) {
    if (!txt || txt.length > 160) return false;
    var low = txt.trim().toLowerCase();
    if (low === 'браузер' || low === 'browser' || low === '/browser' || low === '/web') return true;
    if (low.indexOf('веб-агент для браузера') !== -1) return true;
    if (low.indexOf('работа с веб-страницами') !== -1) return true;
    if (low.indexOf('встроенный браузер') !== -1) return true;
    if (low.indexOf('invoke a browser agent for web tasks') !== -1) return true;
    if (low.indexOf('/browser') !== -1 && (low.indexOf('браузер') !== -1 || low.indexOf('browser') !== -1 || low.indexOf('web') !== -1)) return true;
    return false;
  }

  function findBrowserMenuItem(node) {
    var cur = node;
    for (var depth = 0; depth < 6 && cur && cur !== document.body; depth++, cur = cur.parentElement) {
      if (cur.nodeType !== 1) continue;
      var tag = cur.tagName;
      if (tag === 'PRE' || tag === 'CODE' || tag === 'ARTICLE') return null;
      var role = cur.getAttribute('role') || '';
      var isItem = (
        role === 'menuitem' ||
        role === 'option' ||
        tag === 'BUTTON' ||
        cur.hasAttribute('data-radix-collection-item') ||
        cur.getAttribute('data-agy-web-replaced') === '1'
      );
      if (!isItem) continue;
      var txt = (cur.textContent || '').trim();
      if (isBrowserMenuText(txt) && (isInsidePopupMenu(cur) || cur.getAttribute('data-agy-web-replaced') === '1')) {
        return cur;
      }
    }
    return null;
  }

  function closeMenus() {
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    } catch (e) {}
  }

  function relabelBrowserMenuItems() {
    var items = document.querySelectorAll(MENU_ITEM_SELECTOR);
    if (!items.length) return;
    var label = T('Встроенный браузер (agy-browser)', 'Built-in browser (agy-browser)');
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el.getAttribute('data-agy-web-replaced') === '1') continue;
      var txt = (el.textContent || '').trim();
      if (!isBrowserMenuText(txt) || !isInsidePopupMenu(el)) continue;
      el.setAttribute('data-agy-web-replaced', '1');
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      var tn;
      while ((tn = walker.nextNode())) {
        var v = tn.nodeValue;
        if (!v) continue;
        if (
          /веб-агент для браузера\.?/i.test(v) ||
          /работа с веб-страницами[^.]*\.?/i.test(v) ||
          /invoke a browser agent for web tasks\.?/i.test(v)
        ) {
          tn.nodeValue = label;
        } else if (v.trim() === '/browser' || v.trim() === 'browser') {
          tn.nodeValue = v.replace(/\/?browser/i, '/web');
        }
      }
    }
  }

  document.addEventListener('click', function (ev) {
    var item = findBrowserMenuItem(ev.target);
    if (!item) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
    closeMenus();
    setTimeout(openSheet, 40);
  }, true);

  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
    var el = findComposer();
    if (!el || (document.activeElement !== el && !el.contains(document.activeElement))) return;
    var txt = getComposerText(el).trim();
    var m = /^\/web\s+(.+)/i.exec(txt);
    if (!m) return;
    var q = m[1].trim();
    if (!q) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
    setComposerText(el, buildPrompt(q, 'auto'));
  }, true);

  function injectStyles() {
    if (document.getElementById('agy-web-action-css')) return;
    var st = document.createElement('style');
    st.id = 'agy-web-action-css';
    st.textContent = [
      '#agy-web-sheet-bg{position:fixed;inset:0;z-index:2147483050;background:rgba(0,0,0,.48);display:flex;align-items:flex-end;justify-content:center;',
      'padding:12px 12px calc(12px + env(safe-area-inset-bottom,0px)) 12px;}',
      '#agy-web-sheet{width:100%;max-width:440px;background:var(--popover,var(--background,#111827));color:var(--popover-foreground,var(--foreground,#f9fafb));',
      'border:1px solid var(--border,rgba(148,163,184,.28));border-radius:16px;padding:14px;box-shadow:0 12px 32px rgba(0,0,0,.38);}',
      '#agy-web-sheet h4{margin:0 0 8px 0;font-size:14px;font-weight:600;color:var(--primary,#60a5fa);}',
      '#agy-web-sheet p{margin:0 0 10px 0;font-size:11px;color:var(--muted-foreground,#9ca3af);line-height:1.35;}',
      '#agy-web-input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid var(--border,rgba(148,163,184,.35));',
      'background:var(--input,rgba(127,127,127,.12));color:var(--foreground,#f9fafb);font-size:14px;outline:none;}',
      '#agy-web-input:focus{border-color:var(--primary,#60a5fa);}',
      '.agy-web-row{display:flex;gap:8px;margin-top:10px;}',
      '.agy-web-btn{flex:1;padding:9px 10px;border-radius:10px;border:none;font-size:13px;font-weight:600;cursor:pointer;}',
      '.agy-web-btn-primary{background:var(--primary,#2563eb);color:var(--primary-foreground,#ffffff);}',
      '.agy-web-btn-sec{background:var(--secondary,rgba(127,127,127,.18));color:var(--secondary-foreground,var(--foreground,#e5e7eb));border:1px solid var(--border,rgba(148,163,184,.28));}',
      '@media (prefers-color-scheme: light){',
      '  #agy-web-sheet{background:var(--popover,var(--background,#ffffff));color:var(--popover-foreground,var(--foreground,#111827));border-color:var(--border,#d1d5db);}',
      '  #agy-web-sheet p{color:var(--muted-foreground,#4b5563);}',
      '  #agy-web-input{background:var(--input,#f3f4f6);color:var(--foreground,#111827);border-color:var(--border,#d1d5db);}',
      '  .agy-web-btn-sec{background:var(--secondary,#f3f4f6);color:var(--secondary-foreground,#111827);border-color:var(--border,#d1d5db);}',
      '}',
      'html.light #agy-web-sheet,html[data-theme="light"] #agy-web-sheet{background:var(--popover,var(--background,#ffffff));color:var(--popover-foreground,var(--foreground,#111827));border-color:var(--border,#d1d5db);}',
      'html.light #agy-web-sheet p,html[data-theme="light"] #agy-web-sheet p{color:var(--muted-foreground,#4b5563);}',
      'html.light #agy-web-input,html[data-theme="light"] #agy-web-input{background:var(--input,#f3f4f6);color:var(--foreground,#111827);border-color:var(--border,#d1d5db);}',
      'html.light .agy-web-btn-sec,html[data-theme="light"] .agy-web-btn-sec{background:var(--secondary,#f3f4f6);color:var(--secondary-foreground,#111827);border-color:var(--border,#d1d5db);}'
    ].join('');
    document.head.appendChild(st);
  }

  function closeSheet() {
    var bg = document.getElementById('agy-web-sheet-bg');
    if (bg) bg.remove();
  }

  function openSheet() {
    injectStyles();
    if (document.getElementById('agy-web-sheet-bg')) return;
    var bg = document.createElement('div');
    bg.id = 'agy-web-sheet-bg';

    var sheet = document.createElement('div');
    sheet.id = 'agy-web-sheet';

    var h = document.createElement('h4');
    h.textContent = T('Браузер (agy-browser)', 'Browser (agy-browser)');

    var p = document.createElement('p');
    p.textContent = T(
      'Введите запрос или ссылку — команда подставится в чат автоматически. Если agy-browser недоступен, агент использует поиск exa/search_web. Также работает /web запрос.',
      'Enter a query or URL — the prompt is inserted into chat automatically. If agy-browser is unavailable, the agent falls back to exa/search_web. /web query also works.'
    );

    var inp = document.createElement('input');
    inp.id = 'agy-web-input';
    inp.type = 'text';
    inp.autocomplete = 'off';
    inp.placeholder = T('Например: Slipknot или https://antigravity.google', 'e.g. Slipknot or https://antigravity.google');

    var row = document.createElement('div');
    row.className = 'agy-web-row';

    var bSearch = document.createElement('button');
    bSearch.type = 'button';
    bSearch.className = 'agy-web-btn agy-web-btn-primary';
    bSearch.textContent = T('Найти', 'Search');

    var bUrl = document.createElement('button');
    bUrl.type = 'button';
    bUrl.className = 'agy-web-btn agy-web-btn-sec';
    bUrl.textContent = T('Открыть URL', 'Open URL');

    var bCancel = document.createElement('button');
    bCancel.type = 'button';
    bCancel.className = 'agy-web-btn agy-web-btn-sec';
    bCancel.style.flex = '0 0 auto';
    bCancel.textContent = '✕';

    row.appendChild(bSearch);
    row.appendChild(bUrl);
    row.appendChild(bCancel);
    sheet.appendChild(h);
    sheet.appendChild(p);
    sheet.appendChild(inp);
    sheet.appendChild(row);
    bg.appendChild(sheet);

    bg.addEventListener('click', function (e) { if (e.target === bg) closeSheet(); });
    document.body.appendChild(bg);

    setTimeout(function () { if (inp) inp.focus(); }, 30);

    function apply(mode) {
      var v = inp ? inp.value.trim() : '';
      if (!v) return;
      var prompt = buildPrompt(v, mode);
      closeSheet();
      setComposerText(findComposer(), prompt);
    }

    bSearch.onclick = function () { apply('search'); };
    bUrl.onclick = function () { apply('url'); };
    bCancel.onclick = closeSheet;
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); apply('auto'); }
      if (e.key === 'Escape') closeSheet();
    });
  }

  window.__agyOpenWebAction = openSheet;

  function init() {
    injectStyles();
    relabelBrowserMenuItems();
    if (window.__agyDomBus && typeof window.__agyDomBus.onChildFrame === 'function') {
      window.__agyDomBus.onChildFrame(relabelBrowserMenuItems);
    } else if (typeof MutationObserver !== 'undefined') {
      var timer = null;
      new MutationObserver(function () {
        if (timer) return;
        timer = setTimeout(function () { timer = null; relabelBrowserMenuItems(); }, 80);
      }).observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
