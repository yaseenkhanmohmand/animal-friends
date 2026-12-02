import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shuffle, shuffleNotInOrder, pickRoundAnimals, pickSticker, pickRandom,
  pairCountForWins, makePairCards, isMatch, pieceCountForWins, pieceGrid,
  nearestIndex, shouldSnap, fitGrid, derange, distance,
  DISCOVERY_ORDER, NEW_ANIMAL_ORDER, HATCH_ORDER, availableIds, pickDistinctLooks, LOOK_ALIKES, looksAlike, nextFrom,
  makeFingerTracker, bubbleSlot,
} from '../js/logic.js';
import { ANIMALS } from '../js/animals.js';
import { readFileSync, readdirSync } from 'node:fs';

const PHRASES = JSON.parse(readFileSync(new URL('../assets/audio/phrases.json', import.meta.url), 'utf8'));

// Small deterministic random generator so tests are repeatable.
// Small deterministic random generator so tests are repeatable. The seed is
// spread first, so even the first value differs between seeds (it used to be ~0).
function seeded(seed = 1) {
  let x = (seed * 48271 + 12345) % 2147483647 || 1;
  const next = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  next(); next();
  return next;
}

test('shuffle keeps every item and does not mutate the input', () => {
  const input = [1, 2, 3, 4, 5, 6];
  const out = shuffle(input, seeded(3));
  assert.deepEqual(input, [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(out.slice().sort(), input);
});

test('shuffleNotInOrder never returns the original order', () => {
  for (let s = 1; s < 50; s++) {
    assert.notDeepEqual(shuffleNotInOrder([0, 1], seeded(s)), [0, 1]);
    assert.notDeepEqual(shuffleNotInOrder([0, 1, 2, 3], seeded(s)), [0, 1, 2, 3]);
  }
});

test('pickRoundAnimals includes up to maxNew undiscovered animals', () => {
  const all = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const found = ['a', 'b', 'c', 'd', 'e'];
  const picked = pickRoundAnimals(all, found, 6, 2, seeded(7));
  assert.equal(picked.length, 6);
  assert.equal(new Set(picked).size, 6);
  assert.equal(picked.filter((id) => !found.includes(id)).length, 2);
});

test('pickRoundAnimals fills with new animals when few are known', () => {
  const all = ['a', 'b', 'c', 'd', 'e', 'f'];
  const picked = pickRoundAnimals(all, [], 4, 2, seeded(2));
  assert.equal(picked.length, 4);
  assert.equal(new Set(picked).size, 4);
});

test('pickRoundAnimals works when everything is found', () => {
  const all = ['a', 'b', 'c'];
  assert.equal(pickRoundAnimals(all, all, 3, 2, seeded(1)).length, 3);
});

test('pickSticker only picks undiscovered animals, in a fixed order', () => {
  assert.equal(pickSticker(['a', 'b', 'c'], ['a', 'c']), 'b');
  assert.equal(pickSticker(['a', 'b', 'c'], []), 'a', 'never a random prize');
  assert.equal(pickSticker(['a'], ['a']), null);
});

test('pickRandom avoids recent ids when it can', () => {
  const out = pickRandom(['a', 'b', 'c', 'd'], 2, ['a', 'b'], seeded(5));
  assert.deepEqual(out.slice().sort(), ['c', 'd']);
});

test('pair count grows from 2 to 3 and caps at 4', () => {
  assert.deepEqual([0, 1, 2, 3, 5, 6, 20].map(pairCountForWins), [2, 2, 2, 3, 3, 4, 4]);
});

test('makePairCards makes two cards per animal that match each other', () => {
  const cards = makePairCards(['lion', 'cow'], seeded(9));
  assert.equal(cards.length, 4);
  const lions = cards.filter((c) => c.id === 'lion');
  assert.equal(lions.length, 2);
  assert.ok(isMatch(lions[0], lions[1]));
  assert.ok(!isMatch(lions[0], lions[0]), 'a card does not match itself');
  assert.ok(!isMatch(lions[0], cards.find((c) => c.id === 'cow')));
});

test('puzzle starts with 2 pieces then moves to a 2x2 grid', () => {
  assert.equal(pieceCountForWins(0), 2);
  assert.equal(pieceCountForWins(3), 4);
  assert.deepEqual(pieceGrid(2), { cols: 2, rows: 1 });
  assert.deepEqual(pieceGrid(4), { cols: 2, rows: 2 });
});

test('snap distance checks', () => {
  assert.equal(distance({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  const targets = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  assert.equal(nearestIndex({ x: 80, y: 10 }, targets), 1);
  assert.equal(nearestIndex({ x: 500, y: 500 }, targets, 60), -1);
  assert.ok(shouldSnap({ x: 90, y: 30 }, targets, 1, 80));
  assert.ok(!shouldSnap({ x: 10, y: 0 }, targets, 1, 200), 'never snaps when a wrong target is nearer');
});

test('fitGrid picks the layout with the biggest cells', () => {
  const portrait = fitGrid(6, 360, 520, 12);
  assert.equal(portrait.cols, 2);
  const landscape = fitGrid(6, 520, 330, 12);
  assert.equal(landscape.cols, 3);
  assert.ok(portrait.cellW >= 120 && landscape.cellW >= 120);
});

test('pickRandom picks distinct ids', () => {
  for (let seed = 1; seed < 40; seed++) {
    const out = pickRandom(ANIMALS.map((a) => a.id), 4, [], seeded(seed));
    assert.equal(new Set(out).size, 4);
  }
});

const PRAISE_GAMES = ['find', 'pairs', 'shadow', 'puzzle', 'bubbles'];

test('phrase manifest: snake_case keys and every line each animal needs', () => {
  for (const key of Object.keys(PHRASES)) assert.match(key, /^[a-z0-9]+(_[a-z0-9]+)*$/, key);
  for (const a of ANIMALS) {
    assert.equal(PHRASES[a.id].toLowerCase(), a.name.toLowerCase());
    assert.equal(PHRASES[`${a.id}_sound`], a.sound);
    const found = PHRASES[`found_${a.id}`];
    // Feature line: names the animal (repeated), short.
    assert.ok(found.toLowerCase().split(a.name.toLowerCase()).length >= 2, a.id);
    assert.ok(found.split(/\s+/).length <= 9, `${a.id}: keep it short`);
    assert.ok(PHRASES[`where_${a.id}`] && PHRASES[`thats_${a.id}`], a.id);
  }
  assert.ok(!/dinosaur/i.test(PHRASES.found_pteranodon), 'a pteranodon is not a dinosaur');
  for (let i = 1; i <= 4; i++) assert.ok(PHRASES[`praise_${i}`]);
  for (const g of PRAISE_GAMES) assert.ok(PHRASES[`praise_${g}_1`] && PHRASES[`praise_${g}_2`], g);
  const all = Object.values(PHRASES).join(' ');
  assert.ok(!/smart|good job/i.test(all), 'praise describes what he did');
  // Banned words, spelled in pieces so a plain text search of the repo stays clean.
  const banned = new RegExp(`\\b(${['p' + 'ig', 'p' + 'iglet', 'h' + 'og', 'b' + 'oar', 'o' + 'ink'].join('|')})\\b`, 'i');
  assert.ok(!banned.test(all));
});

test('animal data is complete and ids are unique', () => {
  const dinos = ANIMALS.filter((a) => a.group === 'dinosaur');
  const valley = ANIMALS.filter((a) => a.group === 'dinosaur' || a.group === 'flying_reptile');
  assert.equal(ANIMALS.length - valley.length, 24);
  assert.equal(dinos.length, 7);
  assert.equal(ANIMALS.find((a) => a.id === 'pteranodon').group, 'flying_reptile', 'a pteranodon is not a dinosaur');
  assert.equal(new Set(ANIMALS.map((a) => a.id)).size, ANIMALS.length);
  const groups = new Set(['wild', 'farm', 'pet', 'water', 'bird', 'bug', 'dinosaur', 'flying_reptile']);
  for (const a of ANIMALS) {
    assert.match(a.id, /^[a-z]+$/);
    assert.ok(groups.has(a.group), a.id);
    assert.ok(a.name && a.sound && /^#[0-9a-f]{6}$/i.test(a.color), a.id);
  }
  // Each Dino Valley animal has its own background colour.
  assert.equal(new Set(valley.map((d) => d.color)).size, valley.length);
});

/* ---------- Missing test 1: new animals arrive in the fixed order, none skipped ---------- */

test('pickRoundAnimals: the new ones are the next ids in the order, with none skipped', () => {
  for (const known of [1, 2, 3, 5, 10]) {
    const found = NEW_ANIMAL_ORDER.slice(0, known);
    for (const [count, maxNew] of [[6, 2], [5, 1], [3, 1], [4, 2]]) {
      for (let s = 1; s < 30; s++) {
        const picked = pickRoundAnimals(availableIds(found), found, count, maxNew, seeded(s));
        assert.equal(picked.length, count);
        assert.equal(new Set(picked).size, count);
        const fresh = picked.filter((id) => !found.includes(id));
        const want = NEW_ANIMAL_ORDER.slice(known, known + fresh.length);
        assert.deepEqual(fresh.slice().sort(), want.slice().sort(), `${known} known, ${count}/${maxNew}: got ${fresh}`);
        // Only as many new ones as needed: maxNew, or more when too few are known.
        assert.equal(fresh.length, Math.max(Math.min(maxNew, count), count - known));
      }
    }
  }
});

test('dinosaurs appear outside the eggs only once they have hatched', () => {
  assert.deepEqual(availableIds([]), NEW_ANIMAL_ORDER);
  assert.ok(availableIds(['dog']).every((id) => !HATCH_ORDER.includes(id)));
  assert.deepEqual(availableIds(['dog', 'triceratops']).filter((id) => HATCH_ORDER.includes(id)), ['triceratops']);
  assert.equal(availableIds(DISCOVERY_ORDER).length, DISCOVERY_ORDER.length);
  // Even with everything ordinary found, a round never shows an unhatched dinosaur.
  for (let s = 1; s < 20; s++) {
    const picked = pickRoundAnimals(availableIds(NEW_ANIMAL_ORDER), NEW_ANIMAL_ORDER, 6, 2, seeded(s));
    assert.ok(picked.every((id) => !HATCH_ORDER.includes(id)));
  }
  assert.equal(pickSticker(NEW_ANIMAL_ORDER, NEW_ANIMAL_ORDER), null, 'stickers never hand out dinosaurs');
});

test('shadow match never deals two look-alikes together', () => {
  const all = ANIMALS.map((a) => a.id);
  for (let s = 1; s < 200; s++) {
    const out = pickDistinctLooks(all, 3, [], seeded(s));
    assert.equal(out.length, 3);
    assert.equal(new Set(out).size, 3);
    for (const g of LOOK_ALIKES) assert.ok(out.filter((id) => g.includes(id)).length <= 1, `${out}`);
  }
  // Item 16: cat and tiger, dog and monkey are never dealt together either.
  assert.ok(looksAlike('cat', 'tiger') && looksAlike('dog', 'monkey') && looksAlike('bear', 'panda'));
  assert.ok(!looksAlike('dog', 'cat'));
  for (let s = 1; s < 300; s++) {
    const out = pickDistinctLooks(['cat', 'tiger', 'dog', 'monkey', 'lion'], 3, [], seeded(s));
    assert.ok(!(out.includes('cat') && out.includes('tiger')) && !(out.includes('dog') && out.includes('monkey')), `${out}`);
  }
  // Only look-alikes available: still never two.
  assert.equal(pickDistinctLooks(['bear', 'panda', 'tiger'], 3).length, 1);
});

/* ---------- Missing test 11: fallback paths with a constant random source ---------- */

test('fallback paths work with a stuck random source', () => {
  const zero = () => 0;
  const nearlyOne = () => 0.999999;
  for (const rng of [zero, nearlyOne]) {
    assert.notDeepEqual(shuffleNotInOrder([1, 2, 3], rng), [1, 2, 3]);
    const d = derange([1, 2, 3, 4], rng);
    assert.ok(d.every((v, i) => v !== [1, 2, 3, 4][i]));
    assert.deepEqual(derange([7], rng), [7]);
    assert.equal(pickRandom(['a', 'b'], 5, [], rng).length, 2, 'more wanted than there are');
    assert.ok(['a', 'b'].includes(nextFrom(['a'], ['a', 'b'], 'a', rng)));
  }
  for (const [n, w, h] of [[6, 0, 0], [4, -50, 200], [1, 10, -10]]) {
    const g = fitGrid(n, w, h, 16);
    assert.ok(g.cellW >= 0 && Number.isFinite(g.cellW), `${n} ${w}x${h}`);
    assert.ok(g.cols >= 1 && g.rows >= 1);
  }
});

/* ---------- Item 5: the home screen's finger tracker heals itself ---------- */

test('finger tracker: a lost finger-up can never keep the home screen locked', () => {
  const f = makeFingerTracker(3000);
  f.down(1, true, 0);
  assert.equal(f.count(500), 1, 'a finger holding the house');
  f.up(1);
  assert.equal(f.count(600), 0);
  // A pointerdown whose pointerup never comes...
  f.down(777, true, 1000);
  assert.equal(f.count(1500), 1);
  // ...is forgotten after a few seconds,
  assert.equal(f.count(4100), 0, 'stale finger dropped');
  // ...or as soon as a new first finger touches the screen,
  f.down(778, true, 5000); f.down(779, true, 5100);
  assert.equal(f.count(5200), 1, 'a new primary finger replaces the lost one');
  // ...or on cancel, blur or hiding the app.
  f.down(780, false, 5300);
  f.clear();
  assert.equal(f.count(5400), 0);
  // Two real fingers at once are both tracked.
  f.down(1, true, 6000); f.down(2, false, 6050);
  assert.equal(f.count(6100), 2);
});

/* ---------- Item 3: a bubble is never placed off-screen ---------- */

test('bubble slots: always inside the play area, none when every lane is busy', () => {
  for (const [w, size] of [[312, 123], [272, 120], [342, 123], [716, 140], [500, 210]]) {
    const lanes = Math.max(1, Math.floor(w / (size * 1.05)));
    const all = [...Array(lanes).keys()];
    assert.equal(bubbleSlot(w, size, 0, all), null, `${w}: all busy -> no bubble`);
    for (let last = -1; last < lanes; last++) {
      for (let k = 0; k < lanes; k++) {
        const busy = all.filter((l) => l !== k);
        const slot = bubbleSlot(w, size, last, busy);
        assert.ok(slot, `${w}: lane ${k} free`);
        assert.equal(slot.lane, k);
        assert.ok(slot.x >= 0 && slot.x <= w - size, `${w}: x ${slot.x}`);
      }
    }
  }
  // The game uses it: no other way to place a bubble.
  const src = readFileSync(new URL('../js/games/bubbles.js', import.meta.url), 'utf8');
  assert.match(src, /const slot = bubbleSlot\(/);
  assert.match(src, /if \(!slot\)/);
  assert.ok(!/nextLane\(/.test(src), 'bubbles.js places bubbles only through bubbleSlot');
});
