import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../app/assets/web/agy_tools.js', import.meta.url), 'utf8');
const toolsScript = fileURLToPath(new URL('../../app/assets/web/agy_tools.sh', import.meta.url));

function mountUi(responses, { confirmAccept = false, inputValue = '' } = {}) {
  const calls = [];
  const confirms = [];
  const storeMap = new Map();
  const diagHost = { innerHTML: '' };
  const menuButtons = { health: {}, project: {}, bincheck: {}, history: {}, terminal: {} };
  const root = {
    isConnected: true,
    addEventListener(_, handler) { this.click = handler; },
    setAttribute() {},
    querySelector(sel) {
      if (sel === '[data-project-path]') return { value: inputValue };
      return null;
    },
  };
  let createCount = 0;
  const window = {
    addEventListener() {},
    __agyI18n: { getLanguage: () => 'en' },
    __agyConfirm(msg, onOk) {
      confirms.push(msg);
      if (confirmAccept) onOk();
    },
    AgyTools: {
      start(op, arg) { calls.push([op, arg]); return String(calls.length); },
      read(id) { return JSON.stringify((responses[Number(id) - 1] || [{ rc: '0', log: '@@done\n' }]).shift() || { rc: '0', log: '@@done\n' }); },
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
      createElement: () => {
        createCount += 1;
        if (createCount === 1) return root;
        return {
          style: {},
          innerHTML: '',
          remove() {},
          addEventListener() {},
          querySelector(sel) {
            if (sel === '[data-diag-scroll]') return diagHost;
            if (sel === '[data-project-path]') return { value: inputValue };
            const m = /\[data-modal="(\w+)"\]/.exec(sel);
            return m ? menuButtons[m[1]] : null;
          },
          querySelectorAll: () => [],
        };
      },
      body: { appendChild() {} },
    },
    setTimeout: fn => fn(),
    clearTimeout() {},
  });
  window.__agyToolsMount({ appendChild() {} });
  const click = (act, attrs = {}) => root.click({
    target: {
      closest: () => ({
        getAttribute: name => name === 'data-act' ? act : (attrs[name] || null),
        matches: () => false,
      }),
    },
  });
  return {
    root, diagHost, calls, confirms,
    openProjects() {
      click('tools-menu');
      menuButtons.project.onclick();
    },
    click,
  };
}

test('op_project detects Android (.agy-toolchain over wrapper), Node.js, and Python read-only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-proj-'));
  try {
    mkdirSync(join(dir, 'gradle/wrapper'), { recursive: true });
    writeFileSync(join(dir, 'build.gradle'), '// android\n');
    writeFileSync(join(dir, 'gradle/wrapper/gradle-wrapper.properties'),
      'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.9-bin.zip\n');
    writeFileSync(join(dir, '.agy-toolchain'), 'gradle=8.14.7\nagp=8.7.3\n');
    writeFileSync(join(dir, 'package.json'), '{"name":"demo"}\n');
    writeFileSync(join(dir, 'tsconfig.json'), '{}\n');
    writeFileSync(join(dir, 'pyproject.toml'), '[project]\nname="demo"\n');

    const out = execFileSync('bash', [toolsScript, 'project', dir], { encoding: 'utf8' });
    assert.match(out, /^@@project-type android,nodejs,python$/m);
    assert.match(out, /^@@project-gradle 8\.14\.7 \S+ (ok|cached|missing) toolchain$/m);
    assert.match(out, /^@@project-agp 8\.7\.3 \S+ (ok|cached|missing)$/m);
    assert.match(out, /^@@project-req openjdk-17 (ok|missing) OpenJDK$/m);
    assert.match(out, /^@@project-req nodejs-lts (ok|missing) Node\.js$/m);
    assert.match(out, /^@@project-req typescript (ok|missing) TypeScript \(tsc\)$/m);
    assert.match(out, /^@@project-req python (ok|missing) Python 3$/m);
    assert.match(out, /^@@done$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('op_project falls back to gradle-wrapper.properties when .agy-toolchain is absent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-wrap-'));
  try {
    mkdirSync(join(dir, 'gradle/wrapper'), { recursive: true });
    writeFileSync(join(dir, 'gradle/wrapper/gradle-wrapper.properties'),
      'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.9-all.zip\n');
    const out = execFileSync('bash', [toolsScript, 'project', dir], { encoding: 'utf8' });
    assert.match(out, /^@@project-type android$/m);
    assert.match(out, /^@@project-gradle 8\.9 \S+ (ok|cached|missing) wrapper$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Project profiles UI never switches Gradle or installs without confirmation', () => {
  const scanLog = [
    '@@project-dir /storage/emulated/0/demo',
    '@@project-type android,python',
    '@@project-req openjdk-17 ok OpenJDK',
    '@@project-req python missing Python 3',
    '@@project-gradle 8.14.7 9.9.2 cached toolchain',
    '@@project-agp 8.7.3 8.7.3 ok',
    '@@project-note noexec',
    '@@done',
  ].join('\n') + '\n';

  // Cancelled confirmation must not invoke gradle or install.
  const denied = mountUi([[{ rc: '0', log: scanLog }]], {
    confirmAccept: false,
    inputValue: '/storage/emulated/0/demo',
  });
  denied.openProjects();
  denied.click('project-scan');
  assert.match(denied.diagHost.innerHTML, /Profile: Android, Python/);
  assert.match(denied.diagHost.innerHTML, /Switch to Gradle 8\.14\.7/);
  assert.match(denied.diagHost.innerHTML, /Install missing \(1\)/);
  assert.match(denied.diagHost.innerHTML, /noexec/);

  denied.click('project-switch-gradle');
  denied.click('project-install-missing');
  assert.equal(denied.confirms.length, 2);
  assert.deepEqual(denied.calls, [['project', '/storage/emulated/0/demo']]);

  // Accepted confirmation switches Gradle via the gradle operation.
  const accepted = mountUi(
    [[{ rc: '0', log: scanLog }], [{ rc: '0', log: '@@gradle 8.14.7\n@@done\n' }]],
    { confirmAccept: true, inputValue: '/storage/emulated/0/demo' },
  );
  accepted.openProjects();
  accepted.click('project-scan');
  accepted.click('project-switch-gradle');
  assert.equal(accepted.confirms.length, 1);
  assert.deepEqual(accepted.calls.slice(0, 2), [
    ['project', '/storage/emulated/0/demo'],
    ['gradle', '8.14.7'],
  ]);
});
