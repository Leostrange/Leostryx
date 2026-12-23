import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const SCRIPT_PATH = process.argv[2] || "/data/user/0/com.agyru.t2/files/web/agy_fun_notify.js";
const code = fs.readFileSync(SCRIPT_PATH, "utf8");

// Minimal DOM harness for agy_fun_notify.js
class FakeElement {
  constructor(tag, attrs = {}, text = "") {
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) this.attrs[k.toLowerCase()] = String(v);
    }
    this.id = this.attrs.id || "";
    this.className = this.attrs.class || "";
    this.children = [];
    this.parentElement = null;
    this.parentNode = null;
    this.style = {};
    this._text = text;
    this._rect = { width: 200, height: 40 };
    this.listeners = {};
    this.isConnected = true;
  }
  get textContent() {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => c.textContent).join(" ");
  }
  set textContent(v) {
    this._text = String(v ?? "");
    this.children = [];
  }
  getAttribute(k) {
    const kl = k.toLowerCase();
    if (kl === "id") return this.id || null;
    if (kl === "class") return this.className || null;
    return kl in this.attrs ? this.attrs[kl] : null;
  }
  setAttribute(k, v) {
    const kl = k.toLowerCase();
    this.attrs[kl] = String(v);
    if (kl === "id") this.id = String(v);
    if (kl === "class") this.className = String(v);
    if (kl === "style") {
      for (const part of String(v).split(";")) {
        const [pk, pv] = part.split(":");
        if (pk && pv !== undefined) this.style[pk.trim()] = pv.trim();
      }
    }
  }
  hasAttribute(k) {
    return this.getAttribute(k) !== null;
  }
  appendChild(ch) {
    if (ch.parentElement) ch.remove();
    ch.parentElement = this;
    ch.parentNode = this;
    this.children.push(ch);
    return ch;
  }
  remove() {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((x) => x !== this);
    this.parentElement = null;
    this.parentNode = null;
  }
  getBoundingClientRect() {
    if (this.style.display === "none") return { width: 0, height: 0 };
    return this._rect;
  }
  addEventListener(ev, fn) {
    (this.listeners[ev] ||= []).push(fn);
  }
  matches(sel) {
    return sel.split(",").some((part) => matchSingle(this, part.trim()));
  }
  closest(sel) {
    let cur = this;
    while (cur) {
      if (cur.matches(sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.children) {
        if (ch.matches(sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
  contains(node) {
    let cur = node;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentElement;
    }
    return false;
  }
}

function matchSingle(el, sel) {
  if (!sel) return false;
  // Support :not(...)
  const notRe = /:not\(([^)]+)\)/g;
  let m;
  const nots = [];
  while ((m = notRe.exec(sel))) nots.push(m[1].trim());
  const base = sel.replace(notRe, "").trim();
  for (const n of nots) {
    if (matchSingle(el, n)) return false;
  }
  // Support descendant combinator (simple)
  if (/\s+/.test(base)) {
    const parts = base.split(/\s+/);
    if (!matchSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    let pi = parts.length - 2;
    while (cur && pi >= 0) {
      if (matchSimple(cur, parts[pi])) pi--;
      cur = cur.parentElement;
    }
    return pi < 0;
  }
  return matchSimple(el, base);
}

function matchSimple(el, tok) {
  if (!tok || tok === "*") return true;
  // Tag
  const tagMatch = tok.match(/^([a-zA-Z0-9_-]+)/);
  if (tagMatch && el.tagName !== tagMatch[1].toUpperCase()) return false;
  // ID
  for (const im of tok.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
    if (el.id !== im[1]) return false;
  }
  // Classes
  for (const cm of tok.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    const cls = (el.className || "").split(/\s+/);
    if (!cls.includes(cm[1])) return false;
  }
  // Attributes
  for (const am of tok.matchAll(/\[([^\]=~*^$|]+)(?:([*^$|]?=)"([^"]*)"(\s+i)?)?\]/g)) {
    const [, attr, op, val, ci] = am;
    const actual = el.getAttribute(attr);
    if (actual === null) return false;
    if (op) {
      const a = ci ? actual.toLowerCase() : actual;
      const v = ci ? val.toLowerCase() : val;
      if (op === "=" && a !== v) return false;
      if (op === "*=" && !a.includes(v)) return false;
      if (op === "^=" && !a.startsWith(v)) return false;
      if (op === "$=" && !a.endsWith(v)) return false;
    }
  }
  return true;
}

function createHarness() {
  const root = new FakeElement("html");
  const body = new FakeElement("body");
  root.appendChild(body);

  const convo = new FakeElement("div", { "data-testid": "conversation-view", "data-cascade-id": "cid-1" });
  const vp = new FakeElement("div", { "data-testid": "autoscroll-viewport" });
  const list = new FakeElement("div");
  vp.appendChild(list);
  convo.appendChild(vp);
  body.appendChild(convo);

  const winListeners = {};
  const docListeners = {};
  const playedSounds = [];
  const insertedGifs = [];

  const timers = [];
  let now = 100000;
  let nextTimerId = 1;

  function setTimer(fn, ms, repeat) {
    const t = { id: nextTimerId++, fn, ms: Math.max(0, ms || 0), at: now + Math.max(0, ms || 0), repeat, cleared: false };
    timers.push(t);
    return t.id;
  }
  function clearTimer(id) {
    for (const t of timers) if (t.id === id) t.cleared = true;
  }
  function advance(ms) {
    const target = now + ms;
    while (true) {
      const due = timers.filter((t) => !t.cleared && t.at <= target).sort((a, b) => a.at - b.at);
      if (!due.length) break;
      const t = due[0];
      now = t.at;
      if (t.repeat) t.at = now + Math.max(1, t.ms);
      else t.cleared = true;
      t.fn();
    }
    now = target;
  }

  const origAppend = FakeElement.prototype.appendChild;
  const documentObj = {
    documentElement: root,
    body,
    visibilityState: "visible",
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
    getElementById: (id) => root.querySelector("#" + id),
    contains: (el) => root.contains(el),
    createElement: (tag) => new FakeElement(tag),
    addEventListener: (ev, fn) => (docListeners[ev] ||= []).push(fn),
    createTreeWalker: (startNode) => {
      const textNodes = [];
      const walk = (n) => {
        if (n._text) textNodes.push({ nodeValue: n._text, parentElement: n });
        for (const ch of n.children) walk(ch);
      };
      walk(startNode);
      let idx = -1;
      return {
        nextNode() {
          idx++;
          return idx < textNodes.length ? textNodes[idx] : null;
        }
      };
    }
  };

  class FakeAudio {
    constructor() { this.attrs = {}; this.muted = false; this.volume = 1; this.currentTime = 0; }
    getAttribute(k) { return this.attrs[k] ?? null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    pause() {}
    play() {
      if (!this.muted) playedSounds.push(this.attrs.src || "");
      return Promise.resolve();
    }
  }

  class FakeCustomEvent {
    constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
  }

  const ls = new Map([["agy.funDoneEnabled", "1"], ["agy.funDoneInChat", "1"]]);
  const sandbox = {
    console,
    Date: { now: () => now },
    setTimeout: (fn, ms) => setTimer(fn, ms, false),
    clearTimeout: clearTimer,
    setInterval: (fn, ms) => setTimer(fn, ms, true),
    clearInterval: clearTimer,
    Audio: FakeAudio,
    CustomEvent: FakeCustomEvent,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class { observe() {} disconnect() {} },
    WeakSet,
    Set,
    Map,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Math,
    Promise,
    location: { origin: "http://127.0.0.1:48155", search: "" },
    navigator: { language: "ru-RU" },
    localStorage: {
      getItem: (k) => (ls.has(k) ? ls.get(k) : null),
      setItem: (k, v) => ls.set(k, String(v)),
      removeItem: (k) => ls.delete(k)
    },
    getComputedStyle: (el) => ({
      display: el.style.display || "block",
      visibility: el.style.visibility || "visible",
      opacity: el.style.opacity !== undefined ? String(el.style.opacity) : "1"
    }),
    fetch: (src) => Promise.resolve({ ok: true, status: 200, blob: () => Promise.resolve({ src }) }),
    FileReader: class {
      readAsDataURL(b) {
        this.result = "data:image/gif;base64," + (b.src || "");
        if (this.onloadend) this.onloadend();
      }
    },
    document: documentObj,
    addEventListener: (ev, fn) => (winListeners[ev] ||= []).push(fn),
    dispatchEvent: (ev) => {
      for (const fn of winListeners[ev.type] || []) fn(ev);
    },
    __agyI18n: { getLanguage: () => "ru" }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(code, sandbox);
  // Advance past 8s warmup
  advance(9000);

  function clickSend() {
    const box = new FakeElement("div", { "data-testid": "agent-input-box" });
    const btn = new FakeElement("button", { "data-testid": "send-button" });
    box.appendChild(btn);
    for (const fn of docListeners.click || []) fn({ target: btn });
  }
  function setBusy(on) {
    const existing = body.querySelector('[data-tooltip-id="input-send-button-cancel-tooltip"]');
    if (on && !existing) body.appendChild(new FakeElement("button", { "data-tooltip-id": "input-send-button-cancel-tooltip" }));
    if (!on && existing) existing.remove();
  }
  function addTurn(child) {
    for (const old of list.querySelectorAll('[data-turn-content="latest"]')) {
      old.setAttribute("data-turn-content", "");
    }
    const turn = new FakeElement("div", { "data-turn-content": "latest" });
    if (child) turn.appendChild(child);
    list.appendChild(turn);
    return turn;
  }
  function lastGifInfo() {
    const wrap = root.querySelector(".agy-fun-chat");
    if (!wrap) return null;
    const img = wrap.querySelector("img");
    return { src: img ? img.src : "", alt: img ? img.alt : "", text: wrap.textContent };
  }

  return {
    root, body, list, convo, sandbox, playedSounds, advance, clickSend, setBusy, addTurn, lastGifInfo,
    dispatchWin: (type, detail) => sandbox.dispatchEvent(new FakeCustomEvent(type, { detail })),
    flushMicrotasks: () => new Promise((r) => setImmediate(r))
  };
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
  }
}

// 1. input-box-notification-card (L6c / $4 error card above composer — NO role=alert, NO data-testid*=error!)
await test("1. input-box-notification-card error card triggers ERROR gif+sound", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", {}, "user prompt"));
  const card = new FakeElement("div", { "data-testid": "input-box-notification-card", "data-agy-error-card": "1" }, "Агент остановлен из-за ошибки");
  h.body.appendChild(card);
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
  assert.ok((h.lastGifInfo()?.src || "").includes("fail_"), `Expected fail gif, got: ${JSON.stringify(h.lastGifInfo())}`);
});

// 2. TCd bubble error (<div class="text-error text-base select-text">Что-то пошло не так.</div>)
await test("2. TCd .text-error bubble inside latest turn triggers ERROR gif+sound", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  const bubble = new FakeElement("div", { "data-testid": "agent-message-bubble" });
  bubble.appendChild(new FakeElement("div", { class: "text-error text-base select-text" }, "Что-то пошло не так."));
  h.addTurn(bubble);
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
  assert.ok((h.lastGifInfo()?.src || "").includes("fail_"), `Expected fail gif, got: ${JSON.stringify(h.lastGifInfo())}`);
});

// 3. jzd step-mode error ("Выполнение агента завершилось с ошибкой." without role=alert)
await test("3. jzd step-mode RU error text triggers ERROR gif+sound", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", {}, "Выполнение агента завершилось с ошибкой."));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
  assert.ok((h.lastGifInfo()?.src || "").includes("fail_"), `Expected fail gif, got: ${JSON.stringify(h.lastGifInfo())}`);
});

// 4. Authoritative agy:turn-finished event with isErr=true (even from Retry without send-button arm!)
await test("4. agy:turn-finished isErr=true triggers ERROR gif+sound even without arm", async () => {
  const h = createHarness();
  h.addTurn(new FakeElement("div", {}, "retry turn"));
  h.dispatchWin("agy:turn-finished", { cascadeId: "cid-1", isErr: true, isCanceled: false, reason: 1 });
  h.advance(600);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
  assert.ok((h.lastGifInfo()?.src || "").includes("fail_"), `Expected fail gif, got: ${JSON.stringify(h.lastGifInfo())}`);
});

// 5. agy:empty-model-output event triggers ERROR gif+sound
await test("5. agy:empty-model-output event triggers ERROR gif+sound", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", {}, ""));
  h.dispatchWin("agy:empty-model-output", { count: 1 });
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
});

// 6. Instant error BEFORE any latest turn exists and WITHOUT seenBusy
await test("6. Instant error before latest turn and without busy indicator triggers ERROR", async () => {
  const h = createHarness();
  h.clickSend();
  const card = new FakeElement("div", { "data-testid": "chat-composer-error", role: "alert" }, "Ошибка отправки");
  h.body.appendChild(card);
  h.advance(3000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound, got: ${JSON.stringify(h.playedSounds)}`);
});

// 7. Successful turn AFTER a previous failed turn (stale error banner still visible!) -> MUST play SUCCESS
await test("7. Stale error card from previous turn does NOT poison next successful turn", async () => {
  const h = createHarness();
  // Pre-existing failed turn & stale error card
  const oldBubble = new FakeElement("div", { "data-testid": "agent-message-bubble" });
  oldBubble.appendChild(new FakeElement("div", { class: "text-error text-base select-text" }, "Что-то пошло не так."));
  h.addTurn(oldBubble);
  const staleCard = new FakeElement("div", { "data-testid": "input-box-notification-card", "data-agy-error-card": "1" }, "Агент остановлен из-за ошибки");
  h.body.appendChild(staleCard);

  // User starts NEW turn 2
  h.clickSend();
  h.advance(750); // tick while old turn is still latest and busy not yet shown
  h.setBusy(true);
  h.advance(800);
  const okTurn = new FakeElement("div", { "data-markdown-root": "1" }, "Всё готово!");
  h.addTurn(okTurn);
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("CascadeDone")), `Expected done sound, got: ${JSON.stringify(h.playedSounds)}`);
  assert.ok((h.lastGifInfo()?.src || "").includes("fun_michael"), `Expected success gif, got: ${JSON.stringify(h.lastGifInfo())}`);
});

// 8. User cancel (agy:turn-finished isCanceled=true) -> plays NOTHING
await test("8. User cancel disarms and plays neither success nor error", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", {}, "partial"));
  h.setBusy(false);
  h.dispatchWin("agy:turn-finished", { cascadeId: "cid-1", isErr: false, isCanceled: true, reason: 2 });
  h.advance(6000);
  await h.flushMicrotasks();
  assert.equal(h.playedSounds.length, 0, `Expected no sound on cancel, got: ${JSON.stringify(h.playedSounds)}`);
  assert.equal(h.lastGifInfo(), null, `Expected no gif on cancel`);
});

// 9. Normal success notice card (input-box-notification-card WITHOUT data-agy-error-card) -> SUCCESS
await test("9. Non-error input-box-notification-card does NOT trigger error", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", { "data-markdown-root": "1" }, "Готово"));
  h.body.appendChild(new FakeElement("div", { "data-testid": "input-box-notification-card" }, "Quota reset claimed successfully"));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("CascadeDone")), `Expected done sound, got: ${JSON.stringify(h.playedSounds)}`);
});

// 10. Error text inside markdown prose -> MUST NOT trigger error
await test("10. Error text inside markdown prose does NOT trigger error", async () => {
  const h = createHarness();
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", { "data-markdown-root": "1" }, "Agent execution terminated due to error. HTTP 429 Выполнение агента завершилось с ошибкой."));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("CascadeDone")), `Expected done sound, got: ${JSON.stringify(h.playedSounds)}`);
});


// 11. Hidden #agy-empty-output-banner (opacity: 0) does NOT trigger error; visible (opacity: 1) DOES
await test("11. Hidden #agy-empty-output-banner ignored; visible triggers ERROR", async () => {
  const h = createHarness();
  const banner = new FakeElement("div", { id: "agy-empty-output-banner" }, "empty_model_output");
  banner.style.opacity = "0";
  h.body.appendChild(banner);
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  h.addTurn(new FakeElement("div", { "data-markdown-root": "1" }, "Успех"));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("CascadeDone")), `Expected done sound when banner hidden, got: ${JSON.stringify(h.playedSounds)}`);

  // Now show banner on next turn
  h.playedSounds.length = 0;
  h.clickSend();
  h.setBusy(true);
  h.advance(800);
  banner.style.opacity = "1";
  h.addTurn(new FakeElement("div", {}, ""));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound when banner visible, got: ${JSON.stringify(h.playedSounds)}`);
});

// 12. Background cascade finishes with ERROR via agy:cascade-finished -> error sound in background
await test("12. Background agy:cascade-finished isErr=true plays ERROR sound", async () => {
  const h = createHarness();
  h.clickSend();
  h.sandbox.document.visibilityState = "hidden";
  h.dispatchWin("agy:cascade-finished", { cascadeId: "cid-1", isErr: true, isCanceled: false, reason: 1 });
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound in background, got: ${JSON.stringify(h.playedSounds)}`);
});

// 13. Repeated identical error after error card disappeared during busy -> detected as NEW error
await test("13. Re-appearing identical error card after running triggers ERROR", async () => {
  const h = createHarness();
  const card1 = new FakeElement("div", { "data-testid": "input-box-notification-card", "data-agy-error-card": "1" }, "Агент остановлен из-за ошибки");
  h.body.appendChild(card1);
  h.clickSend();
  h.setBusy(true);
  card1.remove(); // disappears while agent runs
  h.advance(800); // prunePreExisting removes card1 signature
  const card2 = new FakeElement("div", { "data-testid": "input-box-notification-card", "data-agy-error-card": "1" }, "Агент остановлен из-за ошибки");
  h.body.appendChild(card2);
  h.addTurn(new FakeElement("div", {}, "retry failed"));
  h.setBusy(false);
  h.advance(5000);
  await h.flushMicrotasks();
  assert.ok(h.playedSounds.some((s) => s.includes("fail_")), `Expected fail sound for repeated error, got: ${JSON.stringify(h.playedSounds)}`);
});

let failed = 0;
for (const r of results) {
  console.log((r.ok ? "PASS" : "FAIL") + "  " + r.name + (r.err ? "\n      " + r.err : ""));
  if (!r.ok) failed++;
}
console.log(`\nSummary: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
