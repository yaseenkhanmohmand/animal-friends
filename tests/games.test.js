// Tests for the round-two games: tickle zones, egg order, footprint trails,
// peek scheduling, food facts, listening rounds, home pages, drawings and colouring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  makeTickleZones, eyesOf, isTapBurst, nextFrom, HATCH_ORDER, TAPS_TO_HATCH, nextHatch, pickWindow as pickWin, optionalRegions,
  trailLength, fitTrailLength, makeTrail, printScale, pickWindow, nextPeeker, PEEK_MS,
  eatsFood, decoyFood, isListeningRound, shouldSpawnTarget,
  paginate, distance, derange, nextLane, NEW_ANIMAL_ORDER, DISCOVERY_ORDER, pickRoundAnimals,
  PAINTS, COLOUR_ORDER, allColoured, cleanColours,
} from '../js/logic.js';
import { ANIMALS, FOODS, getAnimal, isPrehistoric } from '../js/animals.js';
import { shapeDistance, regionAt, visibleArea, shapeBounds, regionDistance, regionDepths } from '../js/shapes.js';
import { DRAWINGS, drawingSvg, regionsOf, FOOD_ART } from '../js/art.js';

const PHRASES = JSON.parse(readFileSync(new URL('../assets/audio/phrases.json', import.meta.url), 'utf8'));

// Small deterministic random generator so tests are repeatable. The seed is
// spread first, so even the first value differs between seeds (it used to be ~0).
function seeded(seed = 1) {
  let x = (seed * 48271 + 12345) % 2147483647 || 1;
  const next = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
  next(); next();
  return next;
}

test('tickle zones follow each drawing, 32 of 32 (item 10)', () => {
  const zoneFor = (id) => {
    const d = DRAWINGS[id];
    return makeTickleZones(d.regions, shapeBounds, regionDistance, { eyes: eyesOf(d), hasFeet: Boolean(getAnimal(id).feet) });
  };
  for (const a of ANIMALS) {
    const d = DRAWINGS[a.id];
    const zone = zoneFor(a.id);
    const eyes = eyesOf(d);
    assert.ok(eyes.length, `${a.id} has eyes`);
    // Its eyes (its face) are its head.
    for (const e of eyes) assert.equal(zone(e.x, e.y), 'head', `${a.id} eye`);
    // The bottom of its lowest part: feet for animals with feet, never feet otherwise.
    const low = d.regions.flatMap((r) => r.s.map(shapeBounds)).sort((p, q) => q.y1 - p.y1)[0];
    assert.equal(zone((low.x0 + low.x1) / 2, low.y1 - 1.5), a.feet ? 'feet' : 'belly', `${a.id} lowest part`);
    // The middle of its body is the belly.
    const body = d.regions.find((r) => /^(body|wool|shell)$/.test(r.n));
    if (body) {
      const regs = d.regions.map((q) => q.s);
      const i = d.regions.indexOf(body);
      const pts = [];
      for (let y = 1; y < 100; y += 2) for (let x = 1; x < 100; x += 2) if (regionAt(regs, x, y, 0) === i) pts.push([x, y]);
      const mid = pts.sort((p, q) => p[1] - q[1])[Math.floor(pts.length / 2)];
      if (mid && !eyes.some((e) => Math.hypot(e.x - mid[0], e.y - mid[1]) < 12)) assert.equal(zone(mid[0], mid[1]), 'belly', `${a.id} body at ${mid}`);
    }
    // Empty corners: nothing.
    for (const [x, y] of [[1, 1], [99, 1]]) if (regionAt(d.regions.map((q) => q.s), x, y, 3) < 0) assert.equal(zone(x, y), 'none', `${a.id} ${x},${y}`);
    assert.equal(zone(NaN, 50), 'none');
  }
  // The four the re-test found wrong.
  assert.equal(zoneFor('chicken')(44, 89), 'feet', 'chicken feet');
  assert.equal(zoneFor('owl')(50, 48.5), 'head', 'owl beak');
  assert.notEqual(zoneFor('whale')(45, 72), 'feet', 'whale flipper');
  assert.notEqual(zoneFor('bee')(57, 74), 'feet', 'bee lower body');
});

test('lots of quick taps make a burst (roll over), slow taps do not', () => {
  const now = 10000;
  assert.ok(isTapBurst([8000, 8400, 8800, 9200, 9600, 10000], now));
  assert.ok(!isTapBurst([1000, 3000, 5000, 7000, 9000, 10000], now));
  assert.ok(!isTapBurst([9800, 10000], now));
});

test('next animal: from the album, never the same one twice, any animal if the album is empty', () => {
  for (let s = 1; s < 30; s++) {
    assert.notEqual(nextFrom(['lion', 'cow'], ['x'], 'lion', seeded(s)), 'lion');
    assert.ok(['a', 'b', 'c'].includes(nextFrom([], ['a', 'b', 'c'], 'a', seeded(s))));
  }
  for (let s = 1; s < 30; s++) assert.notEqual(nextFrom(['lion'], ['dog', 'cat'], 'lion', seeded(s)), 'lion', 'only one found: another friend joins in');
});

test('eggs hatch every dinosaur (and the pteranodon) once, in a fixed order, then re-hatch known ones', () => {
  const dinos = ANIMALS.filter(isPrehistoric).map((a) => a.id);
  assert.deepEqual(HATCH_ORDER.slice().sort(), dinos.slice().sort());
  assert.deepEqual(HATCH_ORDER.slice(0, 2), ['triceratops', 'brachiosaurus']);
  assert.equal(HATCH_ORDER.at(-1), 'trex', 'T-rex comes last');
  assert.equal(TAPS_TO_HATCH, 5);
  const found = ['lion'];
  const seen = [];
  for (let i = 0; i < HATCH_ORDER.length; i++) {
    const egg = nextHatch(HATCH_ORDER, found, i);
    assert.ok(egg.isNew);
    seen.push(egg.id);
    found.push(egg.id);
  }
  assert.deepEqual(seen, HATCH_ORDER);
  const again = nextHatch(HATCH_ORDER, found, 9);
  assert.equal(again.isNew, false);
  assert.ok(HATCH_ORDER.includes(again.id));
  // Missing test 9: once all are found, eggs cycle through all eight, whatever the saved count.
  const cycle = Array.from({ length: 8 }, (_, i) => nextHatch(HATCH_ORDER, found, 16 + i).id);
  assert.deepEqual(cycle.slice().sort(), HATCH_ORDER.slice().sort());
  for (const odd of [2.5, -3, NaN, Infinity, '4', null, undefined, 1e21]) {
    const egg = nextHatch(HATCH_ORDER, found, odd);
    assert.ok(HATCH_ORDER.includes(egg.id), `hatches = ${odd}`);
  }
  // A dinosaur already found in another game is skipped.
  assert.equal(nextHatch(HATCH_ORDER, ['triceratops'], 0).id, 'brachiosaurus');
});

test('footprint trails: 4 then 5 prints, inside the box, never overlapping', () => {
  assert.equal(trailLength(0), 4);
  assert.equal(trailLength(5), 5);
  // Stage sizes for 360x640 portrait, 640x360 landscape and a tablet.
  const boxes = [[312, 492], [512, 316], [900, 600], [600, 900]];
  for (const [w, h] of boxes) {
    for (let seed = 1; seed < 25; seed++) {
      for (const count of [4, 5]) {
        const s = 120;
        const hs = 150;
        const pts = makeTrail(count, w, h, s, hs, seeded(seed));
        assert.equal(pts.length, count + 1);
        pts.forEach((p, i) => {
          const r = (i === count ? hs : s) / 2;
          assert.ok(p.x >= r - 0.5 && p.x <= w - r + 0.5 && p.y >= r - 0.5 && p.y <= h - r + 0.5, `inside ${w}x${h}`);
          assert.ok(Number.isFinite(p.angle));
        });
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const need = ((i === count ? hs : s) + (j === count ? hs : s)) / 2;
            assert.ok(distance(pts[i], pts[j]) >= need - 1, `${w}x${h} seed ${seed}: ${i} and ${j} overlap`);
          }
        }
      }
    }
  }
});

test('footprint trails leave at least 16px between the edges of any two targets', () => {
  const rectGap = (a, b, ra, rb) => Math.max(Math.abs(a.x - b.x) - ra - rb, Math.abs(a.y - b.y) - ra - rb);
  for (const [w, h] of [[312, 480], [512, 304], [700, 300], [342, 680]]) {
    for (let seed = 1; seed < 30; seed++) {
      for (const want of [4, 5]) {
        const s = 120;
        const hs = Math.round(s * 1.15);
        const count = fitTrailLength(want, w, h, s, hs);
        assert.ok(count >= 4 || Math.max(w, h) < 480, `${w}x${h}: ${count} prints`);
        const pts = makeTrail(count, w, h, s, hs, seeded(seed));
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
          const r = (k) => (k === count ? hs : s) / 2;
          assert.ok(rectGap(pts[i], pts[j], r(i), r(j)) >= 16, `${w}x${h} seed ${seed}: ${i}/${j}`);
        }
      }
    }
  }
});

test('big animals leave bigger prints; animals without feet leave none', () => {
  assert.ok(printScale('l') > printScale('m') && printScale('m') > printScale('s'));
  for (const id of ['fish', 'whale', 'bee']) assert.equal(getAnimal(id).feet, null);
  const shapes = new Set(['paw', 'hoof', 'bird', 'round', 'dino', null]);
  for (const a of ANIMALS) {
    assert.ok(shapes.has(a.feet), a.id);
    assert.ok(['s', 'm', 'l'].includes(a.size), a.id);
  }
  assert.equal(getAnimal('mouse').size, 's');
  assert.equal(getAnimal('elephant').size, 'l');
});

test('peekaboo: each peek moves to another window, every animal gets a turn, slow is fine', () => {
  assert.ok(PEEK_MS >= 3000, 'peeks last long enough for a 3-year-old');
  for (let s = 1; s < 40; s++) {
    const w = pickWindow(4, 2, seeded(s));
    assert.ok(w >= 0 && w < 4 && w !== 2);
  }
  const queue = ['a', 'b', 'c'];
  assert.equal(nextPeeker(queue, [], -1), 0);
  assert.equal(nextPeeker(queue, ['b'], 0), 2);
  assert.equal(nextPeeker(queue, ['a', 'b'], 2), 2, 'a missed animal comes back');
  assert.equal(nextPeeker(queue, ['a', 'b', 'c'], 0), -1);
});

test('food facts: every animal eats a known food; dinosaurs eat the right things', () => {
  for (const a of ANIMALS) {
    assert.ok(FOODS[a.food], `${a.id} has a food`);
    for (const f of a.alsoEats || []) assert.ok(FOODS[f], `${a.id}: ${f}`);
  }
  const food = (id) => getAnimal(id).food;
  for (const id of ['triceratops', 'stegosaurus', 'brachiosaurus', 'ankylosaurus']) assert.equal(food(id), 'leaves', id);
  for (const id of ['trex', 'velociraptor']) assert.equal(food(id), 'meat', id);
  assert.equal(food('spinosaurus'), 'fish', 'spinosaurus mostly ate fish');
  assert.equal(food('pteranodon'), 'fish');
  assert.equal(food('panda'), 'bamboo');
  assert.equal(food('koala'), 'leaves');
  assert.equal(food('bee'), 'flowers');
  assert.equal(food('mouse'), 'corn', 'no cheese myth');
  for (const id of ['lion', 'tiger']) assert.equal(food(id), 'meat');
  for (const id of ['cow', 'sheep', 'horse']) assert.equal(food(id), 'grass');
});

test('feeding: every animal has a funny food a parent would agree with (item 9)', () => {
  const GREEN = ['leaves', 'grass', 'bamboo'];
  for (const a of ANIMALS) {
    const d = decoyFood(a, FOODS);
    const eats = [a.food, ...(a.alsoEats || [])];
    assert.ok(d && FOODS[d], `${a.id} has a funny food`);
    assert.equal(d, a.refuses, a.id);
    assert.ok(!eats.includes(d), `${a.id} does eat ${d}`);
    if (isPrehistoric(a)) {
      assert.equal(d, a.food === 'leaves' ? 'meat' : 'leaves', `${a.id}: dinosaurs and the pteranodon choose leaves or meat`);
      continue;
    }
    // An animal that eats any meat, fish or bugs never refuses one of them.
    const eatsAnimals = eats.some((f) => FOODS[f].kind === 'animal');
    if (eatsAnimals) assert.equal(FOODS[d].kind, 'plant', `${a.id} eats animals, so it must not refuse ${d}`);
    // Never two green plants side by side.
    assert.ok(!(GREEN.includes(a.food) && GREEN.includes(d)), `${a.id}: ${a.food} next to ${d}`);
  }
  // The cases the re-test found wrong.
  for (const id of ['bear', 'chicken', 'duck']) assert.notEqual(decoyFood(getAnimal(id)), 'meat', id);
  assert.ok(getAnimal('bear').alsoEats.includes('meat'), 'bears do eat meat');
  assert.equal(decoyFood(getAnimal('pteranodon')), 'leaves');
  assert.equal(decoyFood(getAnimal('triceratops')), 'meat');
  assert.ok(eatsFood(getAnimal('trex'), 'meat'));
});

test('bubbles alternate free and listening rounds; the target keeps coming back', () => {
  assert.deepEqual([0, 1, 2, 3].map(isListeningRound), [false, true, false, true]);
  assert.ok(shouldSpawnTarget(0, 0));
  assert.ok(!shouldSpawnTarget(1, 0));
  assert.ok(shouldSpawnTarget(1, 2));
});

test('home pages hold at most 6 tiles', () => {
  const pages = paginate([...Array(12).keys()], 6);
  assert.equal(pages.length, 2);
  assert.ok(pages.every((p) => p.length <= 6));
  assert.equal(pages.flat().length, 12);
});

test('new phrases: every food redirect, eating line and listening prompt exists and stays short', () => {
  for (const f of Object.keys(FOODS)) {
    assert.match(PHRASES[`likes_${f}`] || '', new RegExp(`^No, thank you\\. I like ${f}!$`), f);
  }
  for (const a of ANIMALS) {
    const eats = PHRASES[`eats_${a.id}`];
    assert.ok(eats && eats.toLowerCase().includes(a.name.toLowerCase()), `eats_${a.id}`);
    const pop = PHRASES[`pop_${a.id}`];
    assert.ok(pop && pop.toLowerCase().includes(a.name.toLowerCase()), `pop_${a.id}`);
    for (const line of [eats, pop]) assert.ok(line.split(/\s+/).length <= 7, line);
  }
  for (const g of ['hatch', 'tracks', 'peekaboo', 'feed']) {
    assert.ok(PHRASES[`praise_${g}_1`] && PHRASES[`praise_${g}_2`], g);
    assert.ok(!/dinosaur/i.test(PHRASES[`praise_${g}_1`] + PHRASES[`praise_${g}_2`]), 'pteranodon hatches too');
  }
  assert.ok(!/dinosaur/i.test(PHRASES.eats_pteranodon + PHRASES.pop_pteranodon));
  // Dinosaurs stay friendly: no scary words anywhere.
  const all = Object.values(PHRASES).join(' ');
  assert.ok(!/\b(teeth|bite|hunt|chase|scary|eat you)\b/i.test(all));
});

test('new animals arrive in a fixed order: every animal once, dinosaurs last', () => {
  const ids = ANIMALS.map((a) => a.id).sort();
  assert.deepEqual(DISCOVERY_ORDER.slice().sort(), ids);
  assert.ok(NEW_ANIMAL_ORDER.every((id) => !isPrehistoric(getAnimal(id))));
  // The round is shuffled, but which new ones appear is not random.
  for (let s = 1; s < 10; s++) {
    const picked = pickRoundAnimals(DISCOVERY_ORDER, ['dog'], 3, 1, seeded(s));
    assert.ok(picked.includes('cat'), 'the next one in the order');
  }
});

test('shadow match: no animal sits beside its own shadow', () => {
  for (let s = 1; s < 60; s++) {
    const items = ['a', 'b', 'c'];
    const out = derange(items, seeded(s));
    assert.deepEqual(out.slice().sort(), items);
    assert.ok(out.every((v, i) => v !== items[i]));
  }
});

test('bubble lanes take turns and skip busy lanes', () => {
  assert.equal(nextLane(3, -1, []), 0);
  assert.equal(nextLane(3, 0, []), 1);
  assert.equal(nextLane(3, 2, []), 0);
  assert.equal(nextLane(3, 0, [1]), 2);
  assert.equal(nextLane(2, 0, [0, 1]), -1);
});

test('shapes: inside, outline and nearest-region hit testing', () => {
  assert.ok(shapeDistance(['c', 50, 50, 10], 50, 50) < 0);
  assert.ok(Math.abs(shapeDistance(['c', 50, 50, 10], 60, 50)) < 1e-9);
  assert.ok(shapeDistance(['e', 50, 50, 20, 10, 90], 50, 68) < 0, 'rotated ellipse');
  assert.ok(shapeDistance(['r', 10, 10, 20, 10, 3], 20, 15) < 0);
  assert.ok(shapeDistance(['r', 10, 10, 20, 10, 3], 40, 15) > 0);
  assert.ok(shapeDistance(['p', 0, 0, 20, 0, 0, 20], 4, 4) < 0);
  assert.ok(shapeDistance(['p', 0, 0, 20, 0, 0, 20], 20, 20) > 0);
  const regions = [[['c', 30, 50, 15]], [['c', 70, 50, 15]], [['c', 50, 50, 8]]];
  assert.equal(regionAt(regions, 50, 50), 2, 'the top region wins where they overlap');
  assert.equal(regionAt(regions, 30, 50), 0);
  assert.equal(regionAt(regions, 87, 50), 1, 'just outside fills the nearest region');
  assert.equal(regionAt(regions, 50, 95), -1, 'far away fills nothing');
});

test('every animal has its own drawing; colouring pictures have big regions', () => {
  for (const a of ANIMALS) {
    const d = DRAWINGS[a.id];
    assert.ok(d, a.id);
    assert.ok(d.regions.length >= 4 && d.regions.length <= 8, `${a.id}: ${d.regions.length} regions`);
    assert.match(drawingSvg(a.id), /^<svg[^>]*viewBox="0 0 100 100"/);
    assert.equal((drawingSvg(a.id, 'line').match(/class="rg"/g) || []).length, d.regions.length);
  }
  for (const id of COLOUR_ORDER) {
    const regions = regionsOf(id);
    assert.ok(regions.length >= 5, `${id} has 5 to 8 regions`);
  }
  // The eight colouring animals that come first.
  assert.deepEqual(COLOUR_ORDER, ['lion', 'elephant', 'giraffe', 'frog', 'owl', 'fish', 'triceratops', 'stegosaurus']);
  for (const f of Object.keys(FOODS)) assert.match(FOOD_ART[f], /^<svg/, f);
});

test('colouring: six named paints, finished when every region has a colour, saved pictures are cleaned', () => {
  assert.equal(PAINTS.length, 6);
  assert.ok(PAINTS.some((p) => p.id === 'brown'));
  for (const p of PAINTS) assert.ok(PHRASES[p.key] && PHRASES[p.key].length <= 8, p.key);
  assert.ok(!allColoured([], 3));
  assert.ok(!allColoured(['#F7C55A', null, '#F7C55A'], 3));
  assert.ok(allColoured(['#F7C55A', '#78B8E6', '#F7C55A'], 3));
  assert.ok(allColoured(['#F7C55A', null, '#F7C55A'], 3, [1]), 'a tiny region may stay white');
  assert.deepEqual(cleanColours(['#F7C55A', 'javascript:x', 7], 4), ['#F7C55A', null, null, null]);
  assert.deepEqual(cleanColours('junk', 2), [null, null]);
  assert.ok(PHRASES.praise_colour_1 && PHRASES.praise_colour_2 && PHRASES.intro_colour);
});

/* ---------- Missing test 12: every animal can be coloured in by taps ---------- */

test('colouring: for all 32 drawings, every part that must be coloured can be hit by a fingertip', () => {
  // A small paper (320px phone): about 2.5px per drawing unit.
  for (const pxPerUnit of [2.3, 2.5, 3.4]) {
    for (const a of ANIMALS) {
      const regions = regionsOf(a.id);
      const { depth, at } = regionDepths(regions, 1);
      const areas = regions.map((_, i) => visibleArea(regions, i, 2));
      const optional = optionalRegions(depth, areas, pxPerUnit);
      assert.ok(optional.length <= Math.max(1, Math.floor(regions.length / 4)), `${a.id}: at most a quarter of the parts are optional`);
      regions.forEach((_, i) => {
        if (optional.includes(i)) return;
        // A fingertip fits inside the visible part, and a tap there colours this part.
        assert.ok(2 * depth[i] * pxPerUnit >= 15, `${a.id} part ${i}: ${(2 * depth[i] * pxPerUnit).toFixed(1)} px`);
        assert.equal(regionAt(regions, at[i].x, at[i].y), i, `${a.id} part ${i} tap point`);
      });
      // So the picture can always be finished.
      const colours = regions.map((_, i) => (optional.includes(i) ? null : '#F7C55A'));
      assert.ok(allColoured(colours, regions.length, optional), a.id);
    }
  }
});
