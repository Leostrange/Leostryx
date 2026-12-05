import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../app/assets/web/agy_tools.js', import.meta.url), 'utf8');
const toolsScript = fileURLToPath(new URL('../../app/assets/web/agy_tools.sh', import.meta.url));

function mount(responses, { clipboardReject = false, legacyOk = false, storage = {} } = {}) {
  const calls = [];
  const timers = [];
  const storeMap = new Map(Object.entries(storage));
  const copyStatus = { textContent: '' };
  const copyField = { hidden: true, value: '', focused: false, selected: false, focus() { this.focused = true; }, select() { this.selected = true; } };
  const section = {
    isConnected: true,
    querySelector: sel => sel.includes('status') ? copyStatus : copyField,
  };
  const diagHost = { innerHTML: '' };
  const menuButtons = { health: {}, project: {}, bincheck: {}, history: {}, terminal: {} };
  const root = {
    isConnected: true,
    addEventListener(_, handler) { this.click = handler; },
    setAttribute() {},
    querySelector() { return null; },
  };
  let modalEl = null;
  let createCount = 0;
  let copied;
  const window = {
    addEventListener() {},
    __agyI18n: { getLanguage: () => 'en' },
    AgyTools: {
      start(op, arg) { calls.push([op, arg]); return String(calls.length); },
      read(id) { return JSON.stringify(responses[Number(id) - 1].shift()); },
    },
  };
  runInNewContext(source, {
    window,
    localStorage: {
      getItem: k => storeMap.has(k) ? storeMap.get(k) : null,
      setItem: (k, v) => storeMap.set(k, String(v)),
      removeItem: k => storeMap.delete(k),
    },
    document: {
      addEventListener() {},
      querySelector: () => null,
      scrollingElement: { scrollTop: 0, addEventListener() {}, removeEventListener() {} },
      documentElement: { scrollTop: 0, addEventListener() {}, removeEventListener() {} },
      createElement: tag => {
        if (tag === 'textarea') return { style: {}, focus() {}, select() {}, remove() {} };
        createCount += 1;
        if (createCount === 1) return root;
        modalEl = {
          style: {},
          innerHTML: '',
          remove() {},
          addEventListener(_, fn) { if (_ === 'click') this._click = fn; },
          querySelector(sel) {
            if (sel === '[data-diag-scroll]') return diagHost;
            const m = /\[data-modal="(\w+)"\]/.exec(sel);
            return m ? menuButtons[m[1]] : null;
          },
          querySelectorAll: () => [],
        };
        return modalEl;
      },
      body: { appendChild() {} },
      execCommand: () => legacyOk,
    },
    navigator: {
      clipboard: {
        writeText(text) {
          if (clipboardReject) return Promise.reject(new Error('denied'));
          copied = text;
          return Promise.resolve();
        },
      },
    },
    setTimeout: fn => timers.push(fn),
    clearTimeout() {},
  });
  timers.length = 0;
  window.__agyToolsMount({ appendChild() {} });
  const click = act => root.click({ target: { closest: () => ({
    getAttribute: name => name === 'data-act' ? act : null,
    matches: () => false,
    closest: sel => sel === 'section' ? section : null,
  }) } });
  return {
    root, diagHost, calls, copyStatus, copyField, copied: () => copied,
    openDiag(tab = 'health') {
      click('tools-menu');
      menuButtons[tab].onclick();
    },
    click,
    step: () => timers.shift()(),
  };
}

test('opening Tools with cached failed checks does not auto-run verify or disable actions', () => {
  const ui = mount([], {
    storage: {
      agyToolsCache: JSON.stringify({
        v: 2,
        t: Date.now(),
        status: {},
        checks: { jvm: { ok: false, text: 'cached failure' } },
        hasIndex: true,
      }),
    },
  });
  assert.equal(ui.calls.length, 0);
  assert.doesNotMatch(ui.root.innerHTML, /Environment health/);
});

test('Check all runs status and verify; copy excludes raw command output', async () => {
  const ui = mount([
    [{ rc: '' }, { rc: '0' }],
    [{ rc: '', log: '@@ok node v24\n' }, { rc: '1', log: '@@ok node v24\n@@fail jvm <private>\n@@verified 1 1\n' }],
  ]);
  ui.openDiag('health');
  assert.match(ui.diagHost.innerHTML, /No check has been run yet/);
  ui.click('refresh');
  assert.match(ui.diagHost.innerHTML, /Checking…/);
  ui.click('refresh');
  assert.equal(ui.calls.length, 1);
  ui.step();
  assert.deepEqual(ui.calls.map(call => call[0]), ['status', 'verify']);
  assert.equal(ui.calls[1][1], 'all');
  ui.step();
  assert.match(ui.diagHost.innerHTML, /Passed: 1 · Failed: 1/);
  assert.match(ui.diagHost.innerHTML, /&lt;private&gt;/);
  assert.doesNotMatch(ui.diagHost.innerHTML, /Check did not complete/);
  ui.click('copy-health');
  await Promise.resolve();
  assert.match(ui.copied(), /OK node\nFAIL jvm/);
  assert.doesNotMatch(ui.copied(), /private|v24/);
  assert.equal(ui.copyField.hidden, true);
  assert.equal(ui.copyStatus.textContent, 'Report copied');
});

test('copy-health reveals selectable fallback report when WebView clipboard fails', async () => {
  const ui = mount(
    [[{ rc: '0' }], [{ rc: '0', log: '@@ok node v24\n@@ok jvm ok\n@@verified 2 0\n' }]],
    { clipboardReject: true, legacyOk: false },
  );
  ui.openDiag('health');
  ui.click('refresh');
  ui.click('copy-health');
  await Promise.resolve();
  assert.equal(ui.copyField.hidden, false);
  assert.equal(ui.copyField.selected, true);
  assert.match(ui.copyField.value, /OK node\nOK jvm/);
  assert.match(ui.copyStatus.textContent, /Automatic copy failed/);
});

test('failed status does not launch verify', () => {
  const ui = mount([[{ rc: '1', log: 'status failed' }]]);
  ui.openDiag('health');
  ui.click('refresh');
  assert.equal(ui.calls.length, 1);
  assert.match(ui.diagHost.innerHTML, /Check did not complete/);
});

test('missing or inconsistent verify totals never look like a complete check', () => {
  for (const log of ['@@ok node v24\n', '@@ok node v24\n@@verified 2 0\n']) {
    const ui = mount([[{ rc: '0' }], [{ rc: '0', log }]]);
    ui.openDiag('health');
    ui.click('refresh');
    assert.match(ui.diagHost.innerHTML, /Check did not complete/);
  }
});

test('staged agy-tools.sh without sibling AgyTruststore.java passes verify jvm', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-native-tools-'));
  try {
    const staged = join(dir, 'agy-tools.sh');
    copyFileSync(toolsScript, staged);
    const out = execFileSync('bash', [staged, 'verify', 'jvm'], {
      encoding: 'utf8',
      env: { ...process.env, JDK_JAVA_OPTIONS: '-Djavax.net.ssl.trustStore=/dev/null' },
    });
    assert.match(out, /^@@ok jvm truststore ok:.*anchors=\d+ default=\d+/m);
    assert.match(out, /^@@verified 1 0$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
