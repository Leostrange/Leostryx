(function () {
  'use strict';

  // Patch: Group provider models by provider name in the model selector
  // This modifies the Custom section to show provider separators.
  //
  // v3.2.0: Uses the shared revision-cached provider index from agy_providers.js
  // (zero per-row bridge reads / JSON.parse), and guards fix14Labels /
  // fix14ThinkingHeader behind the panel signature + revision check.

  if (window.__agyProviderModelGroupsPatch) return;
  window.__agyProviderModelGroupsPatch = true;

  function applySeparators(panel) {
    if (!panel || panel.querySelector('.agy-provider-flat-hdr')) return;
    if (typeof window.__agyGetProviderName !== 'function') return;
    var items = Array.prototype.slice.call(panel.querySelectorAll('[data-testid="model-selector-item"], .group.relative'));
    var seen = new Set();
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var label = item.getAttribute('data-model-label');
      if (!label) {
        var tr = item.querySelector('.truncate');
        if (tr) label = (tr.textContent || '').trim();
      }
      if (!label) continue;
      var provider = window.__agyGetProviderName(label, '');
      if (!provider || seen.has(provider)) continue;
      seen.add(provider);

      var targetRow = item.classList && item.classList.contains('relative') ? item : (item.closest('.group.relative') || item);
      if (!targetRow || !targetRow.parentNode) continue;

      var sep = document.createElement('div');
      sep.setAttribute('data-agy-provider-sep', '1');
      sep.className = 'agy-provider-separator';
      sep.style.cssText = 'padding: 8px 12px 4px; font-size: 10.5px; font-weight: 700; color: var(--muted-foreground, #8e8e93); text-transform: uppercase; letter-spacing: 0.06em; border-top: 1px solid rgba(255, 255, 255, 0.08); margin-top: 6px; margin-bottom: 2px; user-select: none; pointer-events: none;';
      sep.textContent = provider;
      targetRow.parentNode.insertBefore(sep, targetRow);
    }
  }

  function panelSignature(panel) {
    var items = panel.querySelectorAll('[data-testid="model-selector-item"], .group.relative');
    var parts = [];
    for (var i = 0; i < items.length; i++) {
      var l = items[i].getAttribute('data-model-label');
      if (!l) {
        var tr = items[i].querySelector('.truncate');
        if (tr) l = (tr.textContent || '').trim();
      }
      if (l) parts.push(l);
    }
    return parts.join('|');
  }

  var THINKING_TEXTS = {
    'Режим мышления': 1, 'Уровень рассуждений': 1,
    'Reasoning effort': 1, 'Thinking': 1, 'Thinking mode': 1
  };

  var namesCache = null, namesCacheRev = -1;
  function providerNames(panel) {
    var rev = typeof window.__agyProviderModelsRevision === 'function' ? window.__agyProviderModelsRevision() : -1;
    if (!namesCache || rev !== namesCacheRev) {
      var fresh = new Set();
      try {
        var specs = typeof window.__agyProviderSpecsForEffort === 'function'
          ? window.__agyProviderSpecsForEffort() : [];
        for (var i = 0; i < specs.length; i++) {
          if (specs[i].provider) fresh.add(specs[i].provider);
          if (specs[i].providerName) fresh.add(specs[i].providerName);
        }
      } catch (_) {}
      namesCache = fresh;
      namesCacheRev = rev;
    }
    var names = new Set(namesCache);
    if (panel) {
      var hdrs = panel.querySelectorAll('.agy-provider-group-name');
      for (var j = 0; j < hdrs.length; j++) {
        var t = (hdrs[j].textContent || '').trim();
        if (t) names.add(t);
      }
    }
    return names;
  }

  function stripProvider(text, names) {
    var idx = text.indexOf(' \u00b7 ');
    if (idx <= 0) return text;
    var head = text.slice(0, idx), tail = text.slice(idx + 3);
    if (names.has(tail)) return head;
    if (names.has(head)) return tail;
    return text;
  }

  function stripLeaf(el, names) {
    if (!el || el.children.length) return;
    var text = el.textContent || '';
    if (text.indexOf(' \u00b7 ') < 0) return;
    var next = stripProvider(text.trim(), names);
    if (next !== text.trim()) el.textContent = next;
  }

  function fix14Labels(panel) {
    var trig = document.querySelector('[data-testid="model-selector-trigger-label"]');
    var trigText = (trig && trig.firstChild && trig.firstChild.nodeType === 3)
      ? (trig.firstChild.nodeValue || '') : '';
    var leaves = panel ? panel.querySelectorAll(
      '[data-testid="model-selector-row-label"] span, ' +
      '[data-testid="model-selector-picker-row"] span, ' +
      '[data-testid="model-selector-custom-item"] span, ' +
      '[data-testid="model-selector-item"] span') : [];
    var need = trigText.indexOf(' \u00b7 ') >= 0;
    for (var i = 0; !need && i < leaves.length; i++) {
      if (!leaves[i].children.length &&
          (leaves[i].textContent || '').indexOf(' \u00b7 ') >= 0) need = true;
    }
    if (!need) return;
    var names = providerNames(panel);
    if (!names.size) return;
    if (trigText) {
      var next = stripProvider(trigText.trim(), names);
      if (next !== trigText.trim()) trig.firstChild.nodeValue = next;
    }
    for (var j = 0; j < leaves.length; j++) stripLeaf(leaves[j], names);
  }

  function fix14ThinkingHeader() {
    var sheet = document.querySelector('[data-testid="bottom-sheet"]');
    if (!sheet) return;
    if (!sheet.querySelector('div.sticky.top-0.z-10 > button')) return;
    if (!sheet.querySelector('[data-testid^="model-selector"]')) return;
    var inners = sheet.querySelectorAll('[data-testid="model-selector-effort-header"]');
    var candidates = [];
    for (var i = 0; i < inners.length; i++) candidates.push(inners[i]);
    if (!candidates.length) {
      var divs = sheet.querySelectorAll('div.px-2.py-1');
      for (var j = 0; j < divs.length; j++) {
        if (!divs[j].children.length &&
            THINKING_TEXTS[(divs[j].textContent || '').trim()]) {
          candidates.push(divs[j]);
        }
      }
    }
    for (var k = 0; k < candidates.length; k++) {
      var inner = candidates[k];
      var header = null, node = inner;
      while (node && node !== sheet) {
        var prev = node.previousElementSibling;
        if (prev && prev.classList && prev.classList.contains('sticky') &&
            prev.querySelector('button')) { header = prev; break; }
        node = node.parentElement;
      }
      if (!header) continue;
      var span = header.querySelector('span');
      if (!span) continue;
      var innerSpan = inner.querySelector('span');
      var label = ((innerSpan ? innerSpan.textContent : inner.textContent) || '').trim();
      if (!THINKING_TEXTS[label]) label = 'Режим мышления';
      if (span.textContent !== label) span.textContent = label;
      if (header.getAttribute('data-agy-thinking-header') !== '1') {
        header.setAttribute('data-agy-thinking-header', '1');
      }
      if (inner.getAttribute('data-agy-thinking-inner') !== '1') {
        inner.setAttribute('data-agy-thinking-inner', '1');
      }
    }
  }

  var lastSig = null, lastRevision = -1, lastHasSticky = false;
  function tick() {
    var panel = document.querySelector('[data-testid="model-selector-panel"]');
    if (!panel) {
      lastSig = null;
      lastHasSticky = false;
      try { fix14Labels(null); } catch (e) {}
      return;
    }
    var sig = panelSignature(panel);
    var revision = typeof window.__agyProviderModelsRevision === 'function' ? window.__agyProviderModelsRevision() : -1;
    var hasSticky = !!panel.querySelector('div.sticky.top-0.z-10 > button');
    if (sig === lastSig && revision === lastRevision && hasSticky === lastHasSticky) return;
    lastSig = sig;
    lastRevision = revision;
    lastHasSticky = hasSticky;

    try { fix14Labels(panel); } catch (e) {}
    try { fix14ThinkingHeader(); } catch (e) {}

    var olds = panel.querySelectorAll('[data-agy-provider-sep="1"]');
    for (var i = 0; i < olds.length; i++) olds[i].remove();
    try { applySeparators(panel); } catch (e) {}
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () { scheduled = false; tick(); });
  }

  try {
    var observer = new MutationObserver(function () { schedule(); });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true
    });
  } catch (e) {}

  setInterval(tick, 600);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tick);
  } else {
    tick();
  }

  window.__agyAddSeparators = applySeparators;
})();
