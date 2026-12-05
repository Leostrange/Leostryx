import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const REPO = path.resolve(import.meta.dirname, "..", "..");
const SH_PATH = path.join(REPO, "app/assets/web/agy_tools.sh");
const JS_PATH = path.join(REPO, "app/assets/web/agy_tools.js");

function runCleanWs(mode, fakeHome, fakePrefix, curJob = "") {
  const env = {
    ...process.env,
    AGY_CLEANWS_HOME: fakeHome,
    AGY_CLEANWS_PREFIX: fakePrefix,
    JOB_DIR: curJob
  };
  return execFileSync("bash", [SH_PATH, "cleanws", mode], {
    env,
    encoding: "utf8",
    timeout: 20000
  });
}

test("op_cleanws scans read-only and cleans only caches without touching installed packages or Gradle", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-cleanws-"));
  const fakeHome = path.join(tmp, "home");
  const fakePrefix = path.join(fakeHome, "usr");
  try {
    // Caches to be cleaned
    fs.mkdirSync(path.join(fakeHome, ".npm", "_cacache"), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, ".npm", "_cacache", "a.dat"), "x".repeat(4096));

    fs.mkdirSync(path.join(fakeHome, ".cache", "pip"), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, ".cache", "pip", "wheel.whl"), "y".repeat(2048));

    fs.mkdirSync(path.join(fakeHome, "tmp"), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, "tmp", "junk.tmp"), "z".repeat(1024));

    const oldJob = path.join(fakeHome, "agy-tools", "job-1000");
    const curJob = path.join(fakeHome, "agy-tools", "job-current");
    fs.mkdirSync(oldJob, { recursive: true });
    fs.mkdirSync(curJob, { recursive: true });
    fs.writeFileSync(path.join(oldJob, "log"), "old".repeat(200));
    fs.writeFileSync(path.join(curJob, "log"), "active");
    const past = new Date(Date.now() - 60000);
    fs.utimesSync(oldJob, past, past);

    fs.mkdirSync(path.join(fakePrefix, "var", "cache", "apt", "archives"), { recursive: true });
    fs.writeFileSync(path.join(fakePrefix, "var", "cache", "apt", "archives", "foo.deb"), "d".repeat(3000));

    // Protected files (must NEVER be deleted)
    fs.mkdirSync(path.join(fakePrefix, "bin"), { recursive: true });
    const installedBin = path.join(fakePrefix, "bin", "python3");
    fs.writeFileSync(installedBin, "#!/bin/sh\n");

    fs.mkdirSync(path.join(fakeHome, ".gradle", "caches"), { recursive: true });
    const gradleCache = path.join(fakeHome, ".gradle", "caches", "agp.jar");
    fs.writeFileSync(gradleCache, "keep-agp");

    // 1. Scan mode is strictly read-only
    const scanOut = runCleanWs("scan", fakeHome, fakePrefix, curJob);
    assert.match(scanOut, /@@cleanws-item npm 4096 1/);
    assert.match(scanOut, /@@cleanws-item pip 2048 1/);
    assert.match(scanOut, /@@cleanws-item tmp 1024 1/);
    assert.match(scanOut, /@@cleanws-item jobs 600 1/);
    assert.match(scanOut, /@@cleanws-item pkg 3000 1/);
    assert.match(scanOut, /@@cleanws-total 10768/);
    assert.equal(fs.existsSync(path.join(fakeHome, ".npm", "_cacache", "a.dat")), true);

    // 2. Run mode removes caches and preserves installed packages, Gradle cache, and current job
    const runOut = runCleanWs("run", fakeHome, fakePrefix, curJob);
    assert.match(runOut, /@@cleanws-freed 10768/);
    assert.match(runOut, /@@cleanws-total 0/);
    assert.equal(fs.existsSync(path.join(fakeHome, ".npm", "_cacache", "a.dat")), false);
    assert.equal(fs.existsSync(path.join(fakeHome, ".cache", "pip", "wheel.whl")), false);
    assert.equal(fs.existsSync(path.join(fakeHome, "tmp", "junk.tmp")), false);
    assert.equal(fs.existsSync(oldJob), false);
    assert.equal(fs.existsSync(path.join(fakePrefix, "var", "cache", "apt", "archives", "foo.deb")), false);

    // Protected files remain intact
    assert.equal(fs.existsSync(installedBin), true);
    assert.equal(fs.existsSync(gradleCache), true);
    assert.equal(fs.existsSync(path.join(curJob, "log")), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Clean workspace UI scans on open and requires confirmation before cleaning", () => {
  const source = fs.readFileSync(JS_PATH, "utf8");
  const started = [];
  const jobs = new Map();
  let nextId = 1;
  let confirmAnswer = false;
  let confirmCalls = 0;

  const modalChildren = [];
  const makeEl = (tag) => ({
    tagName: String(tag || "DIV").toUpperCase(),
    className: "",
    isConnected: true,
    parentElement: null,
    children: [],
    style: {},
    _html: "",
    _listeners: {},
    set innerHTML(v) { this._html = String(v); },
    get innerHTML() { return this._html; },
    setAttribute() {},
    getAttribute() { return null; },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    remove() {},
    addEventListener(type, fn) { (this._listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    querySelector(sel) {
      if (sel === "[data-diag-scroll]") {
        if (!this._diagScroll) this._diagScroll = makeEl("div");
        return this._diagScroll;
      }
      const m = /\[data-modal="(\w+)"\]/.exec(sel);
      if (m) {
        if (!this._modalBtns) this._modalBtns = {};
        if (!this._modalBtns[m[1]]) this._modalBtns[m[1]] = makeEl("button");
        return this._modalBtns[m[1]];
      }
      return null;
    },
    querySelectorAll() { return []; }
  });

  const body = makeEl("body");
  body.appendChild = (child) => {
    child.parentElement = body;
    modalChildren.push(child);
    return child;
  };
  const host = makeEl("div");

  const bridge = {
    start(op, arg) {
      const id = "j" + nextId++;
      started.push({ op, arg });
      if (op === "cleanws" && arg === "scan") {
        jobs.set(id, {
          rc: "0",
          log: "@@cleanws-item npm 10485760 12\n@@cleanws-item pip 5242880 4\n@@cleanws-total 15728640\n@@done\n"
        });
      } else if (op === "cleanws" && arg === "run") {
        jobs.set(id, {
          rc: "0",
          log: "@@cleanws-freed 15728640\n@@cleanws-item npm 0 0\n@@cleanws-item pip 0 0\n@@cleanws-total 0\n@@done\n"
        });
      } else {
        jobs.set(id, { rc: "0", log: "@@done\n" });
      }
      return id;
    },
    read(id) { return JSON.stringify(jobs.get(id) || { rc: "0", log: "@@done\n" }); }
  };

  const ctx = {
    console,
    addEventListener() {},
    removeEventListener() {},
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    Date,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    confirm: () => { confirmCalls++; return confirmAnswer; },
    document: {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
      createElement: makeEl,
      querySelector: () => null,
      body,
      scrollingElement: { scrollTop: 0, addEventListener() {}, removeEventListener() {} },
      documentElement: { scrollTop: 0, addEventListener() {}, removeEventListener() {} }
    },
    window: null
  };
  ctx.window = ctx;
  ctx.window.AgyTools = bridge;
  ctx.window.__agyI18n = { getLanguage: () => "ru" };

  vm.runInNewContext(source, ctx);
  ctx.window.__agyToolsMount(host);

  // Open hamburger menu -> Clean workspace cache
  const root = host.children[0];
  root._listeners.click[0]({
    target: {
      closest: (s) => s.includes("button") ? { getAttribute: (a) => (a === "data-act" ? "tools-menu" : null), matches: () => false, disabled: false } : null
    }
  });
  const menuModal = modalChildren.at(-1);
  menuModal._modalBtns.cleanws.onclick();

  assert.equal(started.some((s) => s.op === "cleanws" && s.arg === "scan"), true);
  const cleanModal = modalChildren.at(-1);
  assert.match(cleanModal._diagScroll.innerHTML, /15\.0 MB/);

  const fireClick = (el, act) => {
    const btn = { getAttribute: (a) => (a === "data-act" ? act : null), matches: () => false, disabled: false };
    const ev = { target: { getAttribute: () => null, closest: () => btn } };
    (el._listeners.click || []).forEach((fn) => fn(ev));
  };

  // Click Clean cache with confirm = false -> must NOT run cleanup
  fireClick(cleanModal, "cleanws-run");
  assert.equal(confirmCalls, 1);
  assert.equal(started.some((s) => s.op === "cleanws" && s.arg === "run"), false);

  // Click Clean cache with confirm = true -> runs cleanup and displays freed badge
  confirmAnswer = true;
  fireClick(cleanModal, "cleanws-run");
  assert.equal(confirmCalls, 2);
  assert.equal(started.some((s) => s.op === "cleanws" && s.arg === "run"), true);
  assert.match(cleanModal._diagScroll.innerHTML, /Освобождено: 15\.0 MB/);
});

test("op_apkresolve locates APK by short filename inside workspace hint", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-apkres-"));
  try {
    const apk = path.join(tmp, "Leostryx-3.2.3-standard.apk");
    fs.writeFileSync(apk, "PK\x03\x04dummy");
    const out = execFileSync("bash", [SH_PATH, "apkresolve", `${tmp}|Leostryx-3.2.3-standard.apk`], {
      encoding: "utf8",
      timeout: 15000
    });
    assert.match(out, new RegExp(`@@apk-resolved ${fs.realpathSync(apk).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
