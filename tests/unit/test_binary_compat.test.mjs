import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const toolsSource = readFileSync(new URL('../../app/assets/web/agy_tools.js', import.meta.url), 'utf8');
const toolsScript = fileURLToPath(new URL('../../app/assets/web/agy_tools.sh', import.meta.url));

function makeSyntheticElf64(eMachine, interpPath) {
  const ehdrSize = 64;
  const phdrSize = 56;
  const interpBytes = interpPath ? Buffer.from(interpPath + '\0', 'utf8') : Buffer.alloc(0);
  const phCount = interpPath ? 1 : 0;
  const interpOff = ehdrSize + phdrSize * phCount;
  const buf = Buffer.alloc(interpOff + interpBytes.length);
  // ELF magic + 64-bit + little-endian + version 1
  buf.write('\x7fELF', 0, 'binary');
  buf[4] = 2; // ELFCLASS64
  buf[5] = 1; // ELFDATA2LSB
  buf[6] = 1;
  buf.writeUInt16LE(2, 16); // ET_EXEC
  buf.writeUInt16LE(eMachine, 18);
  buf.writeUInt32LE(1, 20);
  buf.writeBigUInt64LE(BigInt(ehdrSize), 32); // e_phoff
  buf.writeUInt16LE(ehdrSize, 52);
  buf.writeUInt16LE(phdrSize, 54);
  buf.writeUInt16LE(phCount, 56);
  if (interpPath) {
    buf.writeUInt32LE(3, ehdrSize); // PT_INTERP
    buf.writeBigUInt64LE(BigInt(interpOff), ehdrSize + 8); // p_offset
    buf.writeBigUInt64LE(BigInt(interpBytes.length), ehdrSize + 32); // p_filesz
    interpBytes.copy(buf, interpOff);
  }
  return buf;
}

test('op_bincheck identifies native ARM64 bionic binary as compatible', () => {
  const prefix = process.env.PREFIX || '/data/user/0/com.agyru.t2/files/usr';
  const out = execFileSync('bash', [toolsScript, 'bincheck', join(prefix, 'bin/git')], { encoding: 'utf8' });
  assert.match(out, /^@@bin-kind ELF 64-bit$/m);
  assert.match(out, /^@@bin-arch ARM64 \(aarch64\)$/m);
  assert.match(out, /^@@bin-loader \/system\/bin\/linker64$/m);
  assert.match(out, /^@@bin-verdict ok /m);
});

test('op_bincheck flags x86_64, glibc aarch64, and broken shebang without executing files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agy-bin-'));
  try {
    const x86 = join(dir, 'tool-x86_64');
    writeFileSync(x86, makeSyntheticElf64(62, '/lib64/ld-linux-x86-64.so.2'));
    chmodSync(x86, 0o755);
    const outX86 = execFileSync('bash', [toolsScript, 'bincheck', x86], { encoding: 'utf8' });
    assert.match(outX86, /^@@bin-arch x86_64$/m);
    assert.match(outX86, /^@@bin-verdict incompatible /m);

    const glibcArm = join(dir, 'tool-glibc-arm64');
    writeFileSync(glibcArm, makeSyntheticElf64(183, '/lib/ld-linux-aarch64.so.1'));
    chmodSync(glibcArm, 0o755);
    const outGlibc = execFileSync('bash', [toolsScript, 'bincheck', glibcArm], { encoding: 'utf8' });
    assert.match(outGlibc, /^@@bin-arch ARM64 \(aarch64\)$/m);
    assert.match(outGlibc, /^@@bin-loader \/lib\/ld-linux-aarch64\.so\.1$/m);
    assert.match(outGlibc, /^@@bin-verdict incompatible /m);

    const badScript = join(dir, 'run.sh');
    writeFileSync(badScript, '#!/data/data/com.termux/files/usr/bin/bash\nexit 99\n');
    const outScript = execFileSync('bash', [toolsScript, 'bincheck', badScript], { encoding: 'utf8' });
    assert.match(outScript, /^@@bin-kind script$/m);
    assert.match(outScript, /^@@bin-verdict warn shebang interpreter not found/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Binary compatibility UI renders verdict and loader details on inspect', () => {
  const calls = [];
  const storeMap = new Map();
  const diagHost = { innerHTML: '' };
  const menuButtons = { health: {}, project: {}, bincheck: {}, history: {}, terminal: {} };
  const root = {
    isConnected: true,
    addEventListener(_, handler) { this.click = handler; },
    setAttribute() {},
    querySelector: sel => sel === '[data-bincheck-path]' ? { value: '/storage/emulated/0/Download/tool' } : null,
  };
  let createCount = 0;
  const binLog = [
    '@@bin-path /storage/emulated/0/Download/tool',
    '@@bin-kind ELF 64-bit',
    '@@bin-arch ARM64 (aarch64)',
    '@@bin-loader /system/bin/linker64',
    '@@bin-noexec yes',
    '@@bin-exec no',
    '@@bin-verdict warn ARM64 bionic/static binary, but shared storage is mounted noexec',
    '@@done',
  ].join('\n') + '\n';

  const window = {
    addEventListener() {},
    __agyI18n: { getLanguage: () => 'en' },
    AgyTools: {
      start(op, arg) { calls.push([op, arg]); return '1'; },
      read() { return JSON.stringify({ rc: '0', log: binLog }); },
    },
  };
  runInNewContext(toolsSource, {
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
            if (sel === '[data-bincheck-path]') return { value: '/storage/emulated/0/Download/tool' };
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
  assert.equal(calls.length, 0);

  const click = act => root.click({
    target: {
      closest: () => ({
        getAttribute: name => name === 'data-act' ? act : null,
        matches: () => false,
      }),
    },
  });
  click('tools-menu');
  menuButtons.bincheck.onclick();
  click('bincheck-run');
  assert.deepEqual(calls, [['bincheck', '/storage/emulated/0/Download/tool']]);
  assert.match(diagHost.innerHTML, /Needs adjustment/);
  assert.match(diagHost.innerHTML, /ARM64 \(aarch64\)/);
  assert.match(diagHost.innerHTML, /\/system\/bin\/linker64/);
  assert.match(diagHost.innerHTML, /noexec: yes/);
});

test('Binary compatibility picker inspects selected file headers in-browser without executing', async () => {
  const diagHost = { innerHTML: '' };
  const menuButtons = { health: {}, project: {}, bincheck: {}, history: {}, terminal: {} };
  const root = {
    isConnected: true,
    addEventListener(_, handler) { this.click = handler; },
    setAttribute() {},
    querySelector: () => null,
  };
  let createCount = 0;
  let changeHandler = null;
  const window = {
    addEventListener() {},
    __agyI18n: { getLanguage: () => 'en' },
    AgyTools: { start: () => '1', read: () => JSON.stringify({ rc: '0', log: '@@done\n' }) },
  };
  runInNewContext(toolsSource, {
    window,
    Uint8Array,
    DataView,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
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
          addEventListener(ev, fn) { if (ev === 'change') changeHandler = fn; },
          querySelector(sel) {
            if (sel === '[data-diag-scroll]') return diagHost;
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
  root.click({
    target: { closest: () => ({ getAttribute: n => n === 'data-act' ? 'tools-menu' : null, matches: () => false }) },
  });
  menuButtons.bincheck.onclick();
  assert.ok(changeHandler);

  const x86Buf = makeSyntheticElf64(62, '/lib64/ld-linux-x86-64.so.2');
  changeHandler({
    target: {
      matches: s => s === '[data-bincheck-file]',
      files: [{
        name: 'desktop-tool',
        slice: () => ({ arrayBuffer: () => Promise.resolve(x86Buf.buffer.slice(x86Buf.byteOffset, x86Buf.byteOffset + x86Buf.byteLength)) }),
      }],
    },
  });
  await Promise.resolve();
  assert.match(diagHost.innerHTML, /Incompatible/);
  assert.match(diagHost.innerHTML, /x86_64/);
  assert.match(diagHost.innerHTML, /desktop-tool/);
});
