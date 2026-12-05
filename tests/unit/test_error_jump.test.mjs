import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const pathsSource = readFileSync(new URL('../../app/assets/web/agy_paths.js', import.meta.url), 'utf8');
const toolsScript = fileURLToPath(new URL('../../app/assets/web/agy_tools.sh', import.meta.url));

function loadPathsModule() {
  const window = { addEventListener() {} };
  runInNewContext(pathsSource, {
    window,
    location: { hash: '' },
    document: {
      readyState: 'complete',
      addEventListener() {},
      querySelectorAll: () => [],
      getElementById: () => null,
      head: { appendChild() {} },
      documentElement: { appendChild() {} },
      body: { appendChild() {} },
      createElement: () => ({ style: {}, classList: { add() {} }, querySelector: () => ({}), addEventListener() {} }),
    },
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    console: { info() {} },
  });
  return window.__agyPaths;
}

test('parseErrorRef extracts Kotlin, Java, Python traceback, and absolute file:line refs', () => {
  const api = loadPathsModule();
  assert.deepEqual({ ...api.parseErrorRef('e: file MainActivity.kt:42:15 unresolved reference') }, {
    path: 'MainActivity.kt', line: 42, col: 15,
  });
  assert.deepEqual({ ...api.parseErrorRef('    at com.example.App.run(MainActivity.kt:88)') }, {
    path: 'MainActivity.kt', line: 88, col: 0,
  });
  assert.deepEqual({ ...api.parseErrorRef('  File "/storage/emulated/0/demo/app.py", line 17, in main') }, {
    path: '/storage/emulated/0/demo/app.py', line: 17, col: 0,
  });
  assert.deepEqual({ ...api.parseErrorRef('app/src/main/Foo.java:108') }, {
    path: 'app/src/main/Foo.java', line: 108, col: 0,
  });
  assert.equal(api.parseErrorRef('see https://example.com:443/docs'), null);
});

test('op_fileline resolves short filename inside project and returns context around target line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-err-'));
  try {
    const srcDir = join(dir, 'app/src/main/java/com/demo');
    mkdirSync(srcDir, { recursive: true });
    const file = join(srcDir, 'MainActivity.kt');
    const content = Array.from({ length: 60 }, (_, i) => `line_${i + 1}_content`).join('\n') + '\n';
    writeFileSync(file, content);

    const out = execFileSync('bash', [toolsScript, 'fileline', `42|${dir}|MainActivity.kt`], { encoding: 'utf8' });
    assert.match(out, new RegExp(`^@@file-resolved .*MainActivity\\.kt$`, 'm'));
    assert.match(out, /^@@file-line 42$/m);
    assert.match(out, /^@@file-total 60$/m);
    assert.match(out, /^@@file-ctx 42 line_42_content$/m);
    assert.match(out, /^@@done$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('op_fileread and op_filesave round-trip UTF-8 content for the built-in editor', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-edit-'));
  try {
    const file = join(dir, 'sample.kt');
    writeFileSync(file, 'val msg = "Привет"\nprintln(msg)\n', 'utf8');
    const readOut = execFileSync('bash', [toolsScript, 'fileread', file], { encoding: 'utf8' });
    const b64 = readOut.split('\n').filter(l => l.startsWith('@@file-b64 ')).map(l => l.slice(11)).join('');
    assert.equal(Buffer.from(b64, 'base64').toString('utf8'), 'val msg = "Привет"\nprintln(msg)\n');

    const updated = 'val msg = "Обновлено"\nprintln(msg)\n';
    const saveOut = execFileSync('bash', [toolsScript, 'filesave', `${file}|${Buffer.from(updated, 'utf8').toString('base64')}`], { encoding: 'utf8' });
    assert.match(saveOut, /^@@file-saved /m);
    assert.equal(readFileSync(file, 'utf8'), updated);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
