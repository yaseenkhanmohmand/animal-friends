// Behaviour tests for the voice and the reward, run against the real
// js/audio.js and js/reward.js in node: a tiny fake page (DOM, window,
// localStorage) and a fake voice player (through audio.js's test hook) whose
// clips last a known time. These fail if a fixed timer cuts a line again, if a
// stalled clip hangs a game or plays late, if hiding the app skips a line, or if
// the reward runs on after the player has left.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

/* ---------- A tiny fake page ---------- */
class FakeEl extends EventTarget {
  constructor(tag = 'div') {
    super();
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.dataset = {};
    this.attrs = {};
    this.innerHTML = '';
    this.className = '';
    const css = {};
    this.style = new Proxy(css, { get: (t, k) => (k === 'setProperty' ? (n, v) => { t[n] = v; } : k === 'getPropertyValue' ? (n) => t[n] : t[k]), set: (t, k, v) => { t[k] = v; return true; } });
    const self = this;
    this.classList = {
      add: (...c) => { const s = new Set(self.className.split(' ').filter(Boolean)); c.forEach((x) => s.add(x)); self.className = [...s].join(' '); },
      remove: (...c) => { self.className = self.className.split(' ').filter((x) => x && !c.includes(x)).join(' '); },
      contains: (c) => self.className.split(' ').includes(c),
      toggle: (c, on) => { if (on === undefined ? !self.classList.contains(c) : on) self.classList.add(c); else self.classList.remove(c); },
    };
    this.removed = false;
    this.isRoot = false;
  }
  get isConnected() { return !this.removed && (this.isRoot || (this.parent ? this.parent.isConnected : false)); }
  append(...kids) { for (const k of kids) { k.parent = this; this.children.push(k); } }
  prepend(...kids) { this.append(...kids); }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  setAttribute(k, v) { this.attrs[k] = v; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; }
  animate() { return { finished: new Promise((r) => setTimeout(r, 20)), cancel() {} }; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}
const doc = new FakeEl('document');
doc.hidden = false;
doc.createElement = (t) => new FakeEl(t);
doc.body = new FakeEl('body');
doc.body.isRoot = true;
globalThis.document = doc;
globalThis.window = new EventTarget();
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };

const audio = await import('../js/audio.js');
const reward = await import('../js/reward.js');
const { TIMING } = await import('../js/logic.js');

/* ---------- A fake voice whose clips last a known time ---------- */
const log = [];
const LENGTH = {};
let stalled = new Set();
const releaseStalled = [];
function useVoice(lengths) {
  Object.assign(LENGTH, lengths);
  audio.__test.use({
    phrases: new Proxy({}, { has: () => true, get: (t, k) => String(k) }),
    load: (key) => (stalled.has(key) ? new Promise((r) => releaseStalled.push(() => r({ key, ms: LENGTH[key] || 100 }))) : Promise.resolve({ key, ms: LENGTH[key] || 100 })),
    play: (clip, isCut) => new Promise((resolve) => {
      const t0 = Date.now();
      log.push({ ev: 'start', k: clip.key, t: t0 });
      const tick = () => {
        if (isCut()) { log.push({ ev: 'cut', k: clip.key, t: Date.now() }); resolve(); return; }
        if (Date.now() - t0 >= clip.ms) { log.push({ ev: 'end', k: clip.key, t: Date.now() }); resolve(); return; }
        setTimeout(tick, 5);
      };
      tick();
    }),
  });
}
const since = (t0) => log.filter((e) => e.t >= t0);
// Each test starts clean: no events from the one before, no stalled clips.
beforeEach(async () => {
  audio.stopVoice();
  await new Promise((r) => setTimeout(r, 30));
  log.length = 0;
  stalled = new Set();
  releaseStalled.splice(0).forEach((r) => r());
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
useVoice({ short: 300, a: 400, b: 400, c: 400, praise: 1500, new_friend: 400, found_dog: 1500, dog_sound: 300 });

/* ---------- The voice ---------- */

test('sayFor waits for the whole line, and for its minimum', async () => {
  const t0 = Date.now();
  await audio.sayFor(['a', 'b'], 100);
  const took = Date.now() - t0;
  assert.ok(took >= 790 && took < 1100, `took ${took} ms`);
  assert.deepEqual(since(t0).filter((e) => e.ev !== 'start').map((e) => e.ev + ':' + e.k), ['end:a', 'end:b']);
  const t1 = Date.now();
  await audio.sayFor('short', 700);
  assert.ok(Date.now() - t1 >= 690, 'the minimum time');
});

test('a newer line cuts the older one; two lines never overlap', async () => {
  const t0 = Date.now();
  const first = audio.say(['a', 'b']);
  await sleep(150);
  await audio.say('short');
  await first;
  const ev = since(t0);
  const cut = ev.find((e) => e.ev === 'cut' && e.k === 'a');
  const next = ev.find((e) => e.ev === 'start' && e.k === 'short');
  assert.ok(cut && next, 'a was cut and short started');
  assert.ok(Math.abs(cut.t - next.t) <= 15, 'the old line stops as the new one starts (the fake player polls every 5 ms)');
  assert.deepEqual(ev.filter((e) => e.ev === 'end').map((e) => e.k), ['short']);
});

test('item 8: a stalled clip is skipped after the short start limit and never plays late', async () => {
  stalled = new Set(['b']);
  const t0 = Date.now();
  await audio.sayFor(['a', 'b', 'c']);
  const took = Date.now() - t0;
  assert.ok(took < 400 + TIMING.clipStartMax + 800, `moved on after ${took} ms, not the 11 s cap`);
  assert.deepEqual(since(t0).filter((e) => e.ev === 'end').map((e) => e.k), ['a', 'c'], 'b skipped, c still said');
  releaseStalled.splice(0).forEach((r) => r()); // the stalled download finally arrives
  await sleep(300);
  assert.ok(!since(t0).some((e) => e.k === 'b'), 'b never plays late');
  stalled = new Set();
});

test('a line that runs into the cap is stopped there, so nothing plays after the game moved on', async () => {
  const t0 = Date.now();
  await audio.sayFor(['a', 'b', 'c'], 0, 600);
  const took = Date.now() - t0;
  assert.ok(took >= 590 && took < 800, `capped at ${took} ms`);
  await sleep(500);
  const ev = since(t0).map((e) => e.ev + ':' + e.k);
  assert.ok(ev.includes('cut:b') && !ev.includes('start:c'), ev.join(' '));
});

test('item 7: while the app is hidden, game time and the line stand still, and carry on afterwards', async () => {
  // A wait does not count hidden time.
  const t0 = Date.now();
  const w = audio.wait(300);
  await sleep(50);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  await sleep(500);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  await w;
  assert.ok(Date.now() - t0 >= 780, `wait counted hidden time (${Date.now() - t0} ms)`);
  // The next part of a line waits until he is back, and nothing is skipped.
  const t1 = Date.now();
  const line = audio.sayFor(['a', 'b'], 0);
  await sleep(100);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  await sleep(700);
  assert.ok(!since(t1).some((e) => e.k === 'b'), 'b did not start while hidden');
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange'));
  await line;
  assert.deepEqual(since(t1).filter((e) => e.ev === 'end').map((e) => e.k), ['a', 'b']);
});

/* ---------- The reward ---------- */

function screen() {
  const root = new FakeEl('div');
  root.isRoot = true;
  const badge = new FakeEl('button');
  root.append(badge);
  badge.bump = () => {};
  return { root, badge };
}

test('item 2: an ordinary round ends quickly: praise over the stars, next round right after', async () => {
  const { root, badge } = screen();
  const t0 = Date.now();
  await reward.finishRound(root, badge, { sticker: false, praise: 'praise' });
  const took = Date.now() - t0;
  const praiseEnd = since(t0).find((e) => e.k === 'praise' && e.ev === 'end');
  assert.ok(praiseEnd, 'praise said in full');
  assert.ok(took < 1500 + 600, `${took} ms`);
  assert.ok(Date.now() - praiseEnd.t < 400, 'next round starts right after the praise');
});

test('items 1 and 2: the new friend is said in full even with taps; the next round follows within 1.5 s', async () => {
  store.set('animal-friends:found', JSON.stringify([]));
  const { root, badge } = screen();
  const t0 = Date.now();
  const taps = setInterval(() => window.dispatchEvent(new Event('pointerdown')), 120); // an excited toddler
  await reward.finishRound(root, badge, { praise: 'praise' });
  clearInterval(taps);
  const ev = since(t0);
  for (const k of ['praise', 'new_friend', 'found_dog', 'dog_sound']) assert.ok(ev.some((e) => e.k === k && e.ev === 'end'), `${k} said to the end`);
  assert.ok(!ev.some((e) => e.ev === 'cut'), 'nothing cut');
  const last = ev.filter((e) => e.ev === 'end').at(-1);
  assert.ok(Date.now() - last.t <= 1500, `next round ${Date.now() - last.t} ms after the last line`);
  assert.deepEqual(JSON.parse(store.get('animal-friends:found')), ['dog']);
});

test('left screen: the reward stops, says nothing more and adds no animal unseen', async () => {
  store.set('animal-friends:found', JSON.stringify(['dog']));
  const { root, badge } = screen();
  const t0 = Date.now();
  const done = reward.finishRound(root, badge, { praise: 'praise' });
  await sleep(400);
  root.classList.add('leaving'); // the player held the house
  audio.stopVoice();
  await done;
  await sleep(300);
  assert.deepEqual(JSON.parse(store.get('animal-friends:found')), ['dog'], 'no sticker added after leaving');
  assert.ok(!since(t0).some((e) => /new_friend|found_/.test(e.k)), 'nothing said after leaving');
});

/* ---------- No fixed timers over the voice, anywhere ---------- */

test('no game waits a fixed time over a line it did not wait for', () => {
  const dir = new URL('../js/games/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => ({ f, s: readFileSync(new URL(f, dir), 'utf8') }));
  files.push({ f: 'reward.js', s: readFileSync(new URL('../js/reward.js', import.meta.url), 'utf8') });
  for (const { f, s } of files) {
    // say(...) not awaited, then a fixed wait before the next step: the round-1 bug.
    assert.ok(!/\bsay\([^;]*\);\s*\n\s*await wait\(\d{3,}/.test(s), `${f}: say() followed by a fixed wait`);
    assert.ok(!/nextTapAfter/.test(s), `${f}: taps must not skip a line on a timer`);
  }
});
