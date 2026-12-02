// Voice tests: the phrase manifest against the code (both directions), the
// recorded clips against the manifest, praise reachability, and the timing
// budget (every spoken sequence fits the cap the game waits for).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { ANIMALS, FOODS } from '../js/animals.js';
import { PAINTS, VOICE_MAX_MS, TIMING } from '../js/logic.js';
import { praiseOptions, randomPraise, sayFor, say } from '../js/audio.js';

const root = new URL('../', import.meta.url);
const PHRASES = JSON.parse(readFileSync(new URL('assets/audio/phrases.json', root), 'utf8'));
const INDEX = JSON.parse(readFileSync(new URL('assets/audio/voice/_index.json', root), 'utf8')).clips;
const SOURCES = ['js/', 'js/games/'].flatMap((dir) => readdirSync(new URL(dir, root))
  .filter((f) => f.endsWith('.js')).map((f) => ({ file: dir + f, text: readFileSync(new URL(dir + f, root), 'utf8') })));
const ALL_CODE = SOURCES.map((s) => s.text).join('\n');

// Small deterministic random generator so tests are repeatable. The seed is
// spread first, so even the first value differs between seeds (it used to be ~0).
function seeded(seed = 1) {
  let x = (seed * 48271 + 12345) % 2147483647 || 1;
  const next = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  next(); next();
  return next;
}

/** The argument text of every call to one of `names` (balanced parentheses). */
function callArgs(text, names) {
  const out = [];
  const re = new RegExp(`\\b(${names.join('|')})\\(`, 'g');
  for (const m of text.matchAll(re)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const startAt = i;
    while (i < text.length && depth) { if (text[i] === '(') depth++; else if (text[i] === ')') depth--; i++; }
    out.push(text.slice(startAt, i - 1));
  }
  return out;
}

// The games that ask for praise, from `game: '...'` in the code.
// (Bubbles passes its two game names through endRound('...').)
const GAMES = [...new Set([...ALL_CODE.matchAll(/game: '([a-z]+)'|endRound\('([a-z]+)'\)/g)].map((m) => m[1] || m[2]))];

// Keys built from templates in js/audio.js (`lines`) and js/logic.js (PAINTS).
const ID = ANIMALS.map((a) => a.id).join('|');
const TEMPLATE = new RegExp(`^((${ID})|(${ID})_sound|found_(${ID})|where_(${ID})|thats_(${ID})|ask_(${ID})|eats_(${ID})|pop_(${ID})|likes_(${Object.keys(FOODS).join('|')}))$`);

test('missing test 4a: every phrase key the code says exists in the manifest', () => {
  const said = new Set();
  for (const { text } of SOURCES) {
    for (const args of callArgs(text, ['say', 'sayFor', 'speak', 'preload'])) {
      for (const m of args.matchAll(/'([a-z][a-z0-9_]*)'/g)) said.add(m[1]);
    }
  }
  assert.ok(said.size >= 25, `found ${said.size} keys`);
  for (const key of said) assert.ok(key in PHRASES, `the code says '${key}' but phrases.json has no such key`);
  for (const p of PAINTS) assert.ok(p.key in PHRASES, p.key);
  for (const a of ANIMALS) {
    for (const k of [a.id, `${a.id}_sound`, `found_${a.id}`, `where_${a.id}`, `thats_${a.id}`, `eats_${a.id}`, `pop_${a.id}`]) assert.ok(k in PHRASES, k);
  }
  for (const f of Object.keys(FOODS)) assert.ok(`likes_${f}` in PHRASES, f);
  for (const g of GAMES) assert.ok(praiseOptions(g, PHRASES).own.length >= 1, `praise for '${g}'`);
});

test('missing test 4b: every phrase in the manifest can actually be said', () => {
  const praise = new Set(GAMES.flatMap((g) => { const o = praiseOptions(g, PHRASES); return [...o.own, ...o.general]; }));
  const unused = Object.keys(PHRASES).filter((key) =>
    !TEMPLATE.test(key) && !praise.has(key) && !PAINTS.some((p) => p.key === key) && !ALL_CODE.includes(`'${key}'`));
  assert.deepEqual(unused, [], `phrases nothing ever says: ${unused.join(', ')}`);
});

test('missing test 3: every praise line is reachable', () => {
  for (const game of GAMES) {
    const { own, general } = praiseOptions(game, PHRASES);
    const heard = new Set();
    const rng = seeded(game.length * 7 + 3);
    for (let i = 0; i < 400; i++) heard.add(randomPraise(game, rng, PHRASES));
    assert.deepEqual([...heard].sort(), [...own, ...general].sort(), game);
  }
  assert.ok(GAMES.includes('listen'), 'listening rounds have their own praise');
  assert.equal(PHRASES.praise_listen_1, 'You listened and found it!');
});

test('missing test 5: one non-empty clip per phrase, no stray clips, recorded text matches the manifest', () => {
  const dir = new URL('assets/audio/voice/', root);
  const files = readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => f.replace(/\.mp3$/, ''));
  const missing = Object.keys(PHRASES).filter((k) => !files.includes(k) || statSync(new URL(`${k}.mp3`, dir)).size === 0);
  const stray = files.filter((f) => !(f in PHRASES));
  const changed = Object.keys(PHRASES).filter((k) => INDEX[k] && INDEX[k].text !== PHRASES[k]);
  const unindexed = Object.keys(PHRASES).filter((k) => !INDEX[k]);
  const report = [
    missing.length && `no clip yet (run tools/make_voice.py): ${missing.join(', ')}`,
    changed.length && `clip says old text (run tools/make_voice.py): ${changed.map((k) => `${k} ("${INDEX[k].text}" -> "${PHRASES[k]}")`).join('; ')}`,
    unindexed.length && `not in _index.json: ${unindexed.join(', ')}`,
    stray.length && `clips with no phrase (tools/make_voice.py --prune): ${stray.join(', ')}`,
  ].filter(Boolean).join('\n');
  assert.equal(report, '', `\n${report}\n`);
});

/* ---------- Missing test 2: the voice timing budget ---------- */

const secs = (keys) => keys.reduce((t, k) => t + (INDEX[k] ? INDEX[k].seconds : 0), 0);
const LOAD_SLACK = 1.2; // fetching and decoding, on top of the clip time

test('every spoken sequence fits within the cap the game waits for (nothing is cut off)', () => {
  const seqs = [];
  for (const a of ANIMALS) {
    const id = a.id;
    seqs.push(
      [`found_${id}`, `${id}_sound`], // hatch, find, tracks, album
      ['new_friend', `found_${id}`, `${id}_sound`], // sticker
      ['tracks_joke', `found_${id}`, `${id}_sound`], // footprints joke
      ['peekaboo', `found_${id}`, `${id}_sound`], ['peekaboo', id, `${id}_sound`],
      ['pop_found', id, `${id}_sound`], [`found_${id}`, `${id}_sound`, `eats_${id}`],
      ['yum_1', `eats_${id}`], ['yum_2', `eats_${id}`], [`likes_${a.food}`],
      [`found_${id}`, `${id}_sound`, `ask_${id}`].filter((k) => k in PHRASES),
    );
  }
  const cap = VOICE_MAX_MS / 1000;
  const over = seqs.filter((s) => secs(s) + LOAD_SLACK > cap).map((s) => `${s.join('+')} = ${secs(s).toFixed(2)} s`);
  assert.deepEqual(over, [], `longer than the ${cap} s cap`);
  // Every part of every sequence has a recorded clip with a known length.
  for (const s of seqs) for (const k of s) assert.ok(INDEX[k] && INDEX[k].seconds > 0, `no clip length for ${k}`);
  // Hatch lets "It's hatching!" finish for up to 1.8 s before the baby speaks.
  assert.ok(secs(['hatch_soon']) <= 1.8, 'hatch_soon fits its wait');
});

test('an ordinary round ends calmly and quickly: about 5 s from the last tap to the next round', () => {
  // Last match: its name and sound, then praise with the star (star flies after
  // praiseMin, 0.8 s), then a short pause. No sticker (album full, or find/hatch/peekaboo).
  const praiseLines = Object.keys(PHRASES).filter((k) => /^praise_/.test(k));
  const longestPraise = Math.max(...praiseLines.map((k) => secs([k])));
  const worst = [];
  for (const a of ANIMALS.filter((x) => x.group !== 'dinosaur' && x.group !== 'flying_reptile')) {
    const end = Math.max(TIMING.roundEndMin / 1000, secs([a.id, `${a.id}_sound`]));
    const reward = Math.max(TIMING.praiseMin / 1000 + 0.8, longestPraise) + TIMING.afterReward / 1000;
    worst.push(end + reward);
  }
  const max = Math.max(...worst);
  assert.ok(max <= 6.5, `slowest ordinary round end: ${max.toFixed(1)} s`);
});

test('say and sayFor always resolve (no sound in node), and sayFor waits at least its minimum', async () => {
  await say(['lion', 'lion_sound']);
  const t = Date.now();
  await sayFor(['lion'], 60);
  assert.ok(Date.now() - t >= 55);
  await sayFor('lion'); // the default cap must exist
});
