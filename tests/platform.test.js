// Platform tests: the offline file list, saved-data robustness, the drag state
// machine (with fake pointer events) and stylesheet animation conflicts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

/* ---------- Missing test 6: service worker file list, both directions ---------- */

test('service worker: every listed file exists, and every app file is listed', () => {
  const sw = read('sw.js');
  const files = JSON.parse(`[${sw.match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/'/g, '"').replace(/,\s*$/, '')}]`);
  for (const f of files) if (f !== './') assert.ok(existsSync(new URL(f, root)), `sw.js lists ${f}, which does not exist`);
  const must = ['index.html', 'manifest.webmanifest', 'css/style.css', 'assets/audio/phrases.json', 'assets/animals/index.json',
    ...['js/', 'js/games/', 'css/', 'icons/'].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => !f.startsWith('.')).map((f) => d + f))
      .filter((f) => /\.(js|css|png|svg)$/.test(f))];
  for (const f of must) assert.ok(files.includes(f), `${f} is not in sw.js FILES (it would not work offline)`);
  assert.match(sw, /const PREFIX = 'animal-friends-';/);
  assert.match(sw, /const CACHE = `\$\{PREFIX\}v\d+`;/);
  // Every icon the page and the manifest point at is cached.
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const i of manifest.icons) assert.ok(files.includes(i.src), i.src);
  assert.ok(manifest.icons.every((i) => !/\s/.test(i.purpose || '')), 'one purpose per icon entry');
  assert.ok(Array.isArray(JSON.parse(read('assets/animals/index.json'))), 'picture list is a JSON list');
});

/* ---------- Item 4: the service worker, run for real against fakes ---------- */

const ORIGIN = 'https://app.example';
function swWorld({ files = {}, net = () => null } = {}) {
  // A fake network (net(url) -> body string, null for 404, 'hang' or 'fail'),
  // fake caches, and the worker's global scope; sw.js runs inside it.
  const stores = new Map();
  const key = (r, ignoreSearch) => { const u = new URL(typeof r === 'string' ? r : r.url, ORIGIN + '/'); if (ignoreSearch) u.search = ''; return u.href; };
  class FakeRequest { constructor(url, init = {}) { this.url = key(url); this.mode = init.mode || 'cors'; this.method = 'GET'; } }
  const makeCache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async match(r, o = {}) { const k = key(r); if (m.has(k)) return m.get(k).clone(); if (o.ignoreSearch) { for (const [kk, v] of m) if (key(kk, true) === key(r, true)) return v.clone(); } return undefined; },
      async put(r, res) { m.set(key(r), res.clone()); },
      async addAll(reqs) {
        const got = [];
        for (const r of reqs) { const res = await fetchFake(r); if (!res.ok) throw new TypeError('addAll failed'); got.push([r, res]); }
        for (const [r, res] of got) m.set(key(r), res);
      },
      async keys() { return [...m.keys()].map((u) => new FakeRequest(u)); },
    };
  };
  const caches = {
    async open(n) { return makeCache(n); },
    async keys() { return [...stores.keys()]; },
    async delete(n) { return stores.delete(n); },
    async match() { return undefined; },
  };
  const requested = [];
  async function fetchFake(r) {
    const url = key(r, true).slice(ORIGIN.length + 1) || './';
    requested.push(url);
    const body = url in files ? files[url] : net(url);
    if (body === 'hang') return new Promise(() => {});
    if (body === 'fail') throw new TypeError('offline');
    return body === null || body === undefined ? new Response(null, { status: 404 }) : new Response(body, { status: 200 });
  }
  const listeners = {};
  const self = { addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, location: { origin: ORIGIN } };
  vm.runInNewContext(read('sw.js'), { self, caches, fetch: fetchFake, Request: FakeRequest, Response, URL, console, setTimeout });
  const fire = async (type, extra = {}) => {
    const waits = [];
    let response = null;
    listeners[type]({ ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => { response = p; } });
    if (type === 'fetch') return response;
    await Promise.all(waits);
    return waits.length;
  };
  const get = (path, mode) => fire('fetch', { request: new FakeRequest(path, { mode }) });
  return { stores, caches, fire, get, requested, makeCache, FakeRequest };
}
const SW_FILES = JSON.parse(`[${read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/'/g, '"').replace(/,\s*$/, '')}]`);
const SW_CACHE = 'animal-friends-' + read('sw.js').match(/const CACHE = `\$\{PREFIX\}(v\d+)`/)[1];
const shellFiles = (body) => Object.fromEntries(SW_FILES.map((f) => [f, f === 'assets/audio/phrases.json' ? JSON.stringify({ k1: 'One', k2: 'Two', k3: 'Three' }) : `${body}:${f}`]));

test('service worker: the app is stored as one set and served from it, never mixed and never waiting for the network', async () => {
  const w = swWorld({ files: shellFiles('NEW'), net: () => null });
  await w.fire('install');
  await w.fire('activate');
  // Afterwards the network hangs, or serves a newer version: the stored set is used, at once.
  const t0 = Date.now();
  w.requested.length = 0;
  const res = await Promise.race([w.get('js/app.js'), new Promise((r) => setTimeout(() => r('timeout'), 200))]);
  assert.notEqual(res, 'timeout', 'served without waiting for the network');
  assert.equal(await res.text(), 'NEW:js/app.js');
  assert.ok(Date.now() - t0 < 200);
  assert.ok(!w.requested.includes('js/app.js'), 'no network request for app code');
  // The start page, with or without ?retry=1, comes from the stored set.
  for (const p of ['./', 'index.html?retry=1']) assert.equal(await (await w.get(p, 'navigate')).text(), 'NEW:index.html');
});

test('service worker: a version that cannot store every file does not install (the old one keeps working)', async () => {
  const files = shellFiles('NEW');
  delete files['js/games/feed.js'];
  const w = swWorld({ files, net: () => null });
  await assert.rejects(w.fire('install'));
  assert.ok(!(await w.caches.keys()).includes(SW_CACHE) || (await (await w.caches.open(SW_CACHE)).keys()).length === 0, 'nothing half-stored');
});

test('service worker: only this app\'s own old caches are removed; unchanged clips are carried over', async () => {
  const w = swWorld({ files: shellFiles('NEW'), net: () => null });
  const old = await w.caches.open('animal-friends-v1');
  await old.put('assets/audio/phrases.json', new Response(JSON.stringify({ k1: 'One', k2: 'Old words', k3: 'Three' })));
  await old.put('assets/audio/voice/k1.mp3', new Response('clip1'));
  await old.put('assets/audio/voice/k2.mp3', new Response('old clip2'));
  const other = await w.caches.open('someone-elses-site');
  await other.put('x', new Response('theirs'));
  await w.fire('install');
  await w.fire('activate');
  const names = await w.caches.keys();
  assert.ok(names.includes('someone-elses-site'), 'another site\'s cache is left alone');
  assert.ok(!names.includes('animal-friends-v1'), 'our old version is removed');
  const now = await w.caches.open(SW_CACHE);
  assert.equal(await (await now.match('assets/audio/voice/k1.mp3')).text(), 'clip1', 'same words: clip carried over');
  assert.equal(await now.match('assets/audio/voice/k2.mp3'), undefined, 'changed words: old clip not reused');
});

test('service worker: missing clips are topped up at every launch, kept alive, and resume after a cut-short run', async () => {
  let online = false;
  const w = swWorld({ files: shellFiles('NEW'), net: (u) => (u.startsWith('assets/audio/voice/') ? (online ? `clip:${u}` : 'fail') : null) });
  await w.fire('install');
  await w.fire('activate');
  // First launch offline: nothing can be fetched, but the work is kept alive.
  const kept = await w.fire('message', { data: { type: 'topup' } });
  assert.equal(kept, 1, 'the top-up runs inside waitUntil');
  const cache = await w.caches.open(SW_CACHE);
  assert.equal(await cache.match('assets/audio/voice/k1.mp3'), undefined);
  // Next launch online: every missing clip is fetched.
  online = true;
  await w.fire('message', { data: { type: 'topup' } });
  for (const k of ['k1', 'k2', 'k3']) assert.equal(await (await cache.match(`assets/audio/voice/${k}.mp3`)).text(), `clip:assets/audio/voice/${k}.mp3`);
  // A clip that is cached comes from the cache; one that is not, while offline, answers 503 (not "no clip").
  online = false;
  assert.equal((await w.get('assets/audio/voice/k2.mp3')).status, 200);
  assert.equal((await w.get('assets/audio/voice/zz.mp3')).status, 503);
});

/* ---------- Missing test 7: storage robustness ---------- */

function fakeStorage(init = {}, { failWrites = false, blocked = false } = {}) {
  const data = new Map(Object.entries(init));
  const guard = () => { if (blocked) throw new Error('blocked'); };
  return {
    getItem: (k) => { guard(); return data.has(k) ? data.get(k) : null; },
    setItem: (k, v) => { guard(); if (failWrites) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
    removeItem: (k) => { guard(); data.delete(k); },
  };
}
let loads = 0;
async function freshStorage(init, opts) {
  globalThis.localStorage = fakeStorage(init, opts);
  return import(`../js/storage.js?run=${++loads}`); // a new module instance, with an empty memory copy
}
const K = (k) => `animal-friends:${k}`;

test('storage: unknown ids, wrong types and duplicates are dropped from the album', async () => {
  const s = await freshStorage({ [K('found')]: JSON.stringify(['dog', 'pi' + 'g', 7, null, 'dog', 'cat', { id: 'x' }, 'constructor']) });
  assert.deepEqual(s.getFound(), ['dog', 'cat']);
  assert.equal(s.addFound('unicorn'), false);
  assert.equal(s.addFound('cow'), true);
  assert.deepEqual(s.getFound(), ['dog', 'cat', 'cow']);
  for (const bad of ['not json', '"dog"', '{"a":1}', 'null', '42']) {
    const t = await freshStorage({ [K('found')]: bad });
    assert.deepEqual(t.getFound(), [], bad);
  }
});

test('storage: counters are whole and never negative', async () => {
  const cases = { 2.7: 2, '-3': 0, '"5"': 5, 'NaN': 0, '"x"': 0, 'null': 0, 'true': 1, 1e400: 0 };
  for (const [raw, want] of Object.entries(cases)) {
    const s = await freshStorage({ [K('hatches')]: String(raw) });
    assert.equal(s.getCount('hatches'), want, `saved ${raw}`);
  }
});

test('storage: a failed write keeps the newest value in memory; blocked storage still works', async () => {
  const s = await freshStorage({ [K('found')]: '["dog"]' }, { failWrites: true });
  assert.ok(s.addFound('cat'));
  assert.deepEqual(s.getFound(), ['dog', 'cat'], 'not the stale stored copy');
  assert.equal(s.addFound('cat'), false, 'the same sticker is not given twice');
  const b = await freshStorage({}, { blocked: true });
  assert.deepEqual(b.getFound(), []);
  b.addFound('dog');
  assert.equal(b.bump('pairsWins'), 1);
  assert.equal(b.bump('pairsWins'), 2);
  assert.deepEqual(b.getFound(), ['dog']);
  b.forgetOldKeys();
});

/* ---------- Missing test 8: the drag state machine ---------- */

class FakeEl extends EventTarget {
  constructor() {
    super();
    this.dataset = {};
    this.style = {};
    const set = new Set();
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c) };
  }
  setPointerCapture() {}
  getBoundingClientRect() { const dx = Number(this.dataset.dx || 0); const dy = Number(this.dataset.dy || 0); return { left: dx, top: dy, width: 100, height: 100 }; }
}
function ptr(type, id, x = 0, y = 0) {
  const e = new Event(type);
  Object.assign(e, { pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0 });
  return e;
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('drag: tap, drag, second finger, cancel, a taken piece, and a lost element', async () => {
  globalThis.window = new EventTarget();
  const { makeDraggable, releaseDrag } = await import('../js/drag.js?drag=1');
  const log = [];
  let enabledA = true;
  const a = new FakeEl();
  const b = new FakeEl();
  makeDraggable(a, { enabled: () => enabledA, onTap: () => log.push('tapA'), onDrop: () => { log.push('dropA'); return true; } });
  makeDraggable(b, { onTap: () => log.push('tapB'), onDrop: () => { log.push('dropB'); return false; } });

  // A tap.
  a.dispatchEvent(ptr('pointerdown', 1)); a.dispatchEvent(ptr('pointerup', 1));
  assert.deepEqual(log, ['tapA']);

  // A second finger is ignored while the first drags.
  a.dispatchEvent(ptr('pointerdown', 1));
  b.dispatchEvent(ptr('pointerdown', 2)); b.dispatchEvent(ptr('pointerup', 2));
  a.dispatchEvent(ptr('pointermove', 1, 60, 0)); a.dispatchEvent(ptr('pointerup', 1, 60, 0));
  assert.deepEqual(log, ['tapA', 'dropA']);

  // A cancelled drag glides home without a drop.
  b.dispatchEvent(ptr('pointerdown', 3)); b.dispatchEvent(ptr('pointermove', 3, 40, 40)); b.dispatchEvent(ptr('pointercancel', 3));
  assert.deepEqual(log, ['tapA', 'dropA']);
  assert.match(b.style.transition, /translate 0\.4s/);
  assert.equal(b.style.translate, '');

  // The game took the piece meanwhile (another finger placed it): no tap on release.
  a.dispatchEvent(ptr('pointerdown', 4));
  enabledA = false;
  a.dispatchEvent(ptr('pointerup', 4));
  assert.deepEqual(log, ['tapA', 'dropA']);
  enabledA = true;

  // The element lost the finger (moved in the page): the window releases the lock.
  a.dispatchEvent(ptr('pointerdown', 5));
  window.dispatchEvent(ptr('pointerup', 5));
  await tick();
  b.dispatchEvent(ptr('pointerdown', 6)); b.dispatchEvent(ptr('pointerup', 6));
  assert.deepEqual(log, ['tapA', 'dropA', 'tapB'], 'other pieces respond again');
  // Item 6: a piece the game placed (another finger) no longer follows the finger, and stays put.
  let placed = false;
  let busy = false;
  const c = new FakeEl();
  makeDraggable(c, { enabled: () => !placed && !busy, taken: () => placed, onTap: () => log.push('tapC'), onDrop: () => false });
  c.dispatchEvent(ptr('pointerdown', 7)); c.dispatchEvent(ptr('pointermove', 7, 40, 0));
  placed = true;
  c.style.translate = 'PLACED'; // where the game put it
  c.dispatchEvent(ptr('pointermove', 7, 200, 300));
  assert.equal(c.style.translate, 'PLACED', 'a placed piece cannot be dragged away');
  c.dispatchEvent(ptr('pointerup', 7, 200, 300));
  assert.equal(c.style.translate, 'PLACED', 'and is not moved on release');
  // A piece dropped while the game is busy (another piece being placed) glides home.
  const d = new FakeEl();
  makeDraggable(d, { enabled: () => !busy, taken: () => false, onDrop: () => true });
  d.dispatchEvent(ptr('pointerdown', 8)); d.dispatchEvent(ptr('pointermove', 8, 90, 380));
  busy = true;
  d.dispatchEvent(ptr('pointerup', 8, 90, 380));
  assert.match(d.style.transition, /translate/, 'it glides');
  assert.equal(d.style.translate, '', 'home');
  releaseDrag();
  delete globalThis.window;
});

/* ---------- Missing test 13 / item 19: which animation really plays ---------- */

// A small cascade: parse the stylesheet into rules (normal, and inside the
// reduced-motion block), match them against model elements that carry exactly
// the classes the code gives them, and work out which `animation` wins by
// specificity and order, as the browser would.
function cssRules(text, media = null) {
  text = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  let order = 0;
  const block = (from) => { let d = 1; let k = from; while (d && k < text.length) { if (text[k] === '{') d++; else if (text[k] === '}') d--; k++; } return k; };
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const head = text.slice(i, open).trim();
    const end = block(open + 1);
    const body = text.slice(open + 1, end - 1);
    if (head.startsWith('@keyframes')) { /* skip */ } else if (head.startsWith('@media')) {
      const isReduce = /prefers-reduced-motion:\s*reduce/.test(head);
      for (const r of cssRules(body, isReduce ? 'reduce' : head)) out.push({ ...r, order: order++ });
    } else {
      const anim = /(?:^|;)\s*animation\s*:\s*([^;]+)/.exec(body);
      if (anim) for (const sel of head.split(',').map((x) => x.trim()).filter(Boolean)) out.push({ sel, value: anim[1].trim(), media, order: order++ });
    }
    i = end;
  }
  return out;
}
const RULES = cssRules(read('css/style.css'));
function compound(c) {
  return {
    classes: [...c.replace(/:not\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)].map((m) => m[1]),
    attrs: [...c.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1].replace(/"/g, '')),
    nots: [...c.matchAll(/:not\(\.([\w-]+)\)/g)].map((m) => m[1]),
    pseudo: (/::([\w-]+)/.exec(c) || [])[1] || null,
  };
}
function specificity(sel) {
  const ids = (sel.match(/#/g) || []).length;
  const cls = (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length;
  const tags = (sel.replace(/:not\([^)]*\)/g, (m) => m.slice(5, -1)).match(/(^|[\s>+~])[a-z]+/g) || []).length;
  return ids * 10000 + cls * 100 + tags;
}
/** Does `sel` match an element with `el` classes/attrs, inside ancestors with `up` classes/attrs? */
function matches(sel, el, up, pseudo = null) {
  const parts = sel.replace(/\s*>\s*/g, ' ').split(/\s+/).filter(Boolean).map(compound);
  const last = parts.pop();
  if ((last.pseudo || null) !== pseudo) return false;
  const has = (set, c) => c.classes.every((x) => set.classes.includes(x)) && c.attrs.every((x) => set.attrs.includes(x)) && c.nots.every((x) => !set.classes.includes(x));
  if (!has(el, last)) return false;
  return parts.every((c) => has(up, c));
}
function winner(el, up, { reduce = false, pseudo = null } = {}) {
  const cands = RULES.filter((r) => (r.media === null || (reduce && r.media === 'reduce')) && matches(r.sel, el, up, pseudo));
  cands.sort((x, y) => specificity(x.sel) - specificity(y.sel) || x.order - y.order);
  return cands.at(-1) || null;
}
const names = (v) => (v || '').split(',').map((x) => x.trim().split(/\s+/)[0]);
const E = (classes, attrs = []) => ({ classes, attrs });

// Each element the code animates, the classes that can be on it together, and
// the animation each state must show. `up` are the ancestor classes.
const CASES = [
  // Tracks: the next print glows; an early bush tap pulses it; the idle hint wiggles it.
  { el: ['print', 'next'], up: ['tracks-area'], want: ['next-glow'] },
  { el: ['print', 'next', 'pulse'], up: ['tracks-area'], want: ['glow'] },
  { el: ['print', 'next', 'wiggle'], up: ['tracks-area'], want: ['wiggle'] },
  // Colouring: the arrow glows when ready; a tap bounces it.
  { el: ['tool-btn', 'next', 'ready'], up: ['tools'], want: ['ready'] },
  { el: ['tool-btn', 'next', 'ready', 'bounce'], up: ['tools'], want: ['bounce'] },
  // Hatch: the egg wobbles; a tap knocks it; the hint wiggles it.
  { el: ['big-egg', 'wobbly'], up: ['hatch-area'], want: ['egg-wobble'] },
  { el: ['big-egg', 'wobbly', 'knock'], up: ['hatch-area'], want: ['knock'] },
  { el: ['big-egg', 'wobbly', 'wiggle'], up: ['hatch-area'], want: ['wiggle'] },
  // Find: tapping a rustling place shows the animal; a sneaking animal; a found one settles.
  { el: ['peek'], up: ['hider', 'bush', 'tease', 'open'], want: ['pop-out'] },
  { el: ['peek'], up: ['hider', 'bush', 'tease'], want: ['tease'] },
  { el: ['peek'], up: ['hider', 'bush', 'open', 'surprise', 'sneak'], want: ['sneak-in'] },
  { el: ['peek'], up: ['hider', 'bush', 'open', 'gone'], want: ['settle'] },
  { el: ['peek'], up: ['hider', 'bush', 'open', 'surprise', 'sneak', 'gone'], want: ['settle'] },
  // The new-friend glow fades when the animal leaves; the sticker rays fade.
  { el: ['hider', 'bush', 'open', 'new', 'gone'], up: ['find-area'], pseudo: 'before', want: ['fade-out'] },
  { el: ['sticker-rays', 'off'], up: ['screen'], want: ['fade-out'] },
  // Album: a tapped grass patch wiggles, also while the empty album stirs.
  { el: ['album-cell', 'more', 'wiggle'], up: ['game-album', 'album-grid'], upAttrs: ['data-empty=yes'], want: ['wiggle'] },
  // Shared motions on one element, alone and together.
  { el: ['card', 'wiggle'], up: ['pairs-area'], want: ['wiggle'] },
  { el: ['card', 'bounce', 'pulse'], up: ['pairs-area'], want: ['bounce', 'glow'] },
  { el: ['card', 'wiggle', 'bounce'], up: ['pairs-area'], want: ['wiggle', 'bounce'] },
  { el: ['card', 'wiggle', 'pulse'], up: ['pairs-area'], want: ['wiggle', 'glow'] },
  // Colouring: a part's fill wobble shows even during a hint wiggle.
  { el: ['rg', 'wobble', 'wiggle'], up: ['paper'], want: ['wobble'] },
  // Tickle: one move at a time (play() removes the others), each shows.
  ...['jelly', 'boop', 'sneeze', 'hop', 'roll', 'nudge', 'idle-blink', 'idle-stretch', 'idle-look'].map((m) => ({ el: ['tickle-body', m], up: ['tickle-box'], want: [{ 'idle-blink': 'blink', 'idle-stretch': 'stretch', 'idle-look': 'look' }[m] || m] })),
];

test('stylesheet: every state shows its own animation, even when classes overlap (item 19)', () => {
  const bad = [];
  for (const c of CASES) {
    const w = winner(E(c.el), E(c.up, c.upAttrs || []), { pseudo: c.pseudo || null });
    const got = names(w && w.value);
    for (const n of c.want) if (!got.includes(n)) bad.push(`${c.el.join('.')} in ${c.up.join('.')}: wants ${n}, plays "${w ? w.value : 'nothing'}" (${w ? w.sel : '-'})`);
  }
  assert.deepEqual(bad, []);
  // Tickle moves are exclusive because play() removes every other move first.
  assert.match(read('js/games/tickle.js'), /body\.classList\.remove\(\.\.\.MOVES/);
});

test('stylesheet: with reduced motion, the calmed rules really win (item 14)', () => {
  // Movement that must stop or turn into a soft glow when the phone asks for less motion.
  const calm = [
    { el: ['home-grid', 'from-right'], up: ['home-pager'] }, { el: ['album-grid', 'from-left'], up: ['album'] },
    { el: ['card', 'wiggle', 'bounce'], up: ['pairs-area'] }, { el: ['card', 'bounce', 'pulse'], up: ['pairs-area'] },
    { el: ['card', 'wiggle', 'pulse'], up: ['pairs-area'] }, { el: ['print', 'next', 'wiggle'], up: ['tracks-area'] },
    { el: ['big-egg', 'wobbly'], up: ['hatch-area'] }, { el: ['big-egg', 'wobbly', 'wiggle'], up: ['hatch-area'] },
    { el: ['tickle-box', 'arriving'], up: ['tickle-holder'] }, { el: ['eater', 'arrive'], up: ['eater-spot'] },
    { el: ['paper', 'arrive'], up: ['colour-area'] }, { el: ['tickle-body', 'roll'], up: ['tickle-box'] },
    { el: ['peek'], up: ['hider', 'open', 'surprise', 'sneak'] }, { el: ['tile-art', 'idle'], up: ['tile'] },
    { el: ['album-cell', 'more'], up: ['game-album'], upAttrs: ['data-empty=yes'] },
  ];
  const bad = [];
  for (const c of calm) {
    const w = winner(E(c.el), E(c.up, c.upAttrs || []), { reduce: true });
    const v = w ? w.value : 'none';
    if (!/^none\b/.test(v) && !/^glow\b/.test(v)) bad.push(`${c.el.join('.')}: still plays "${v}" (${w.sel})`);
  }
  assert.deepEqual(bad, []);
});
