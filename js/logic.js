// Pure helpers with no DOM access, so they can be tested with `node --test`.

/** Returns a shuffled copy of `items` (Fisher-Yates). */
export function shuffle(items, rng = Math.random) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffle, but never return the original order (when that is possible). */
export function shuffleNotInOrder(items, rng = Math.random) {
  if (items.length < 2) return items.slice();
  for (let tries = 0; tries < 20; tries++) {
    const out = shuffle(items, rng);
    if (out.some((v, i) => v !== items[i])) return out;
  }
  return items.slice(1).concat(items[0]);
}

/**
 * Picks `count` distinct animal ids for a round. Up to `maxNew` of them are
 * animals not found yet (so new ones keep appearing but do not run out in a
 * few rounds); the rest are familiar ones. If there are not enough familiar
 * animals, more new ones fill the gap. New animals come in the fixed order of
 * `allIds` (never a random prize); the round itself is shuffled.
 */
export function pickRoundAnimals(allIds, foundIds, count, maxNew = 2, rng = Math.random) {
  const found = new Set(foundIds);
  const fresh = allIds.filter((id) => !found.has(id));
  const known = shuffle(allIds.filter((id) => found.has(id)), rng);
  const n = Math.min(count, allIds.length);
  // Remember how many new ones were taken, so the top-up below carries on in
  // order from there (the familiar ones pushed in between must not shift it).
  const taken = Math.min(maxNew, n, fresh.length);
  const picked = fresh.slice(0, taken);
  for (const id of known) if (picked.length < n) picked.push(id);
  for (const id of fresh.slice(taken)) if (picked.length < n) picked.push(id);
  return shuffle(picked, rng);
}

/** The next sticker to award: the first animal in `order` not found yet, or null if all are found. */
export function pickSticker(order, foundIds) {
  const found = new Set(foundIds);
  return order.find((id) => !found.has(id)) || null;
}

/**
 * The order new animals arrive in: familiar farm animals and pets first, then
 * the wild ones, then the sea and the bugs. Dinosaurs come from the eggs, in
 * their own order (HATCH_ORDER), after the others.
 */
export const NEW_ANIMAL_ORDER = [
  'dog', 'cat', 'cow', 'duck', 'sheep', 'horse', 'chicken', 'rabbit', 'mouse', 'frog',
  'lion', 'elephant', 'monkey', 'giraffe', 'bear', 'panda', 'tiger', 'koala', 'owl', 'penguin',
  'fish', 'whale', 'crocodile', 'bee',
];

/** Picks `count` random distinct ids, avoiding the ones in `avoid` when possible. */
export function pickRandom(allIds, count, avoid = [], rng = Math.random) {
  const skip = new Set(avoid);
  return shuffle(allIds.filter((id) => !skip.has(id)), rng)
    .concat(shuffle(allIds.filter((id) => skip.has(id)), rng))
    .slice(0, count);
}

/** A shuffled copy in which no item stays at its own index (when there are 2 or more). */
export function derange(items, rng = Math.random) {
  if (items.length < 2) return items.slice();
  for (let tries = 0; tries < 50; tries++) {
    const out = shuffle(items, rng);
    if (out.every((v, i) => v !== items[i])) return out;
  }
  return items.slice(1).concat(items[0]); // a rotation always works
}

/** Matching pairs: 2 pairs, then 3 after 3 wins, then 4 after 6 wins (never more). */
export function pairCountForWins(wins) {
  return Math.min(4, 2 + Math.floor(Math.max(0, wins) / 3));
}

/** Builds a shuffled deck with two cards per animal id. */
export function makePairCards(ids, rng = Math.random) {
  const cards = [];
  ids.forEach((id) => {
    cards.push({ uid: `${id}-a`, id });
    cards.push({ uid: `${id}-b`, id });
  });
  return shuffle(cards, rng);
}

export function isMatch(a, b) {
  return Boolean(a && b) && a.id === b.id && a.uid !== b.uid;
}

/** Puzzle: 2 pieces for the first 3 wins, then 4 (2x2). */
export function pieceCountForWins(wins) {
  return wins < 3 ? 2 : 4;
}

/** Grid shape for a puzzle with `count` pieces. */
export function pieceGrid(count) {
  return count <= 2 ? { cols: 2, rows: 1 } : { cols: 2, rows: 2 };
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Index of the nearest of `targets` to `point`, or -1 if none is within `threshold`. */
export function nearestIndex(point, targets, threshold = Infinity) {
  let best = -1;
  let bestDist = Infinity;
  targets.forEach((t, i) => {
    const d = distance(point, t);
    if (d < bestDist) { best = i; bestDist = d; }
  });
  return bestDist <= threshold ? best : -1;
}

/**
 * Snap rule for drag games: snap when the correct target is the nearest one
 * and is within `threshold`. Forgiving, but never snaps onto the wrong spot.
 */
export function shouldSnap(point, targets, correctIndex, threshold) {
  return nearestIndex(point, targets, threshold) === correctIndex;
}

/**
 * Lays `n` equal cells out in a `width` x `height` box, choosing the column
 * count that gives the biggest cells. `aspect` is cell width / height.
 */
export function fitGrid(n, width, height, gap = 12, aspect = 1) {
  let best = { cols: 1, rows: n, cellW: 0, cellH: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const maxW = (width - gap * (cols - 1)) / cols;
    const maxH = (height - gap * (rows - 1)) / rows;
    const cellW = Math.max(0, Math.min(maxW, maxH * aspect));
    if (cellW > best.cellW) best = { cols, rows, cellW, cellH: cellW / aspect };
  }
  return best;
}

/* ---------- Tickle the animal ---------- */

// Region names (from the drawing data in js/art.js) that mean "head" or "feet".
const HEAD_PART = /head|face|muzzle|ear|horn|crest|beak|mane|ruff|frill|nose|snout|trunk|tuft|spout|eye|bill|comb/i;
const FEET_PART = /leg|paw|feet|foot|hoof|claw/i;

/**
 * The eye centres of a drawing (from its details): marked eyes, eye glints, or
 * small dark upright ovals. Used to find the face of a drawing with no head part.
 */
export function eyesOf(drawing) {
  const out = [];
  for (const x of (drawing && drawing.details) || []) {
    if (Array.isArray(x.eye)) out.push({ x: x.eye[0], y: x.eye[1] });
    else if (x.glint && x.s) out.push({ x: x.s[1], y: x.s[2] });
    else if (x.s && x.s[0] === 'e' && x.s[3] <= 4 && x.s[4] > x.s[3] && /^#2A2B3D$/i.test(x.f || '')) out.push({ x: x.s[1], y: x.s[2] });
  }
  return out;
}

/**
 * Tickle zones for one drawing, worked out from the drawing's own geometry so
 * they follow the picture when it is redrawn. `regions` is a list of
 * { n: name, s: shapes } in the 100 x 100 box; `bounds(shape)` gives a shape's
 * box { x0, y0, x1, y1 } and `distance(shapes, x, y)` the signed distance to a
 * region (both from js/shapes.js). `eyes` are the eye centres ({ x, y }): for a
 * drawing with no separate head part (a fish, a whale), the face around the
 * eyes is the head. Returns `zoneAt(x, y)` -> 'head' | 'belly' | 'feet' |
 * 'none' for a point in the same 100 x 100 units.
 */
export function makeTickleZones(regions, bounds, distanceTo, { eyes = [], tolerance = 2, hasFeet = true } = {}) {
  const boxes = regions.map((r) => r.s.map(bounds));
  const all = boxes.flat();
  if (!all.length) return () => 'none';
  const fig = {
    x0: Math.min(...all.map((b) => b.x0)), y0: Math.min(...all.map((b) => b.y0)),
    x1: Math.max(...all.map((b) => b.x1)), y1: Math.max(...all.map((b) => b.y1)),
  };
  const fh = Math.max(1, fig.y1 - fig.y0);
  // Fallback for parts with a name we do not know: bands of the figure's own box.
  const byBand = (y) => {
    const t = (y - fig.y0) / fh;
    if (t < 0.36) return 'head';
    if (t > 0.86) return 'feet';
    return 'belly';
  };
  const named = regions.map((r) => (HEAD_PART.test(r.n || '') ? 'head' : FEET_PART.test(r.n || '') ? 'feet' : null));
  const faceOnly = !named.includes('head') && eyes.length > 0;
  const faceR = Math.max(10, Math.min(16, (fig.x1 - fig.x0) * 0.2));
  const nearEye = (x, y) => eyes.some((e) => Math.hypot(x - e.x, y - e.y) <= faceR);
  // Between two eyes (and just below them: a beak or nose drawn as a detail) is the face.
  const ex = eyes.map((e) => e.x);
  const ey = eyes.map((e) => e.y);
  const betweenEyes = (x, y) => eyes.length >= 2 && x >= Math.min(...ex) && x <= Math.max(...ex) && y >= Math.min(...ey) - 6 && y <= Math.max(...ey) + 10;
  const limb = (t) => (hasFeet && t > 0.62 ? 'feet' : 'belly');
  const zoneOfShape = (ri, si, x, y) => {
    const z = named[ri];
    const b = boxes[ri][si];
    const mid = ((b.y0 + b.y1) / 2 - fig.y0) / fh;
    if (betweenEyes(x, y)) return 'head';
    // A part named like a head part but drawn at the bottom of the figure is a leg.
    if (z === 'head') return mid > 0.72 ? limb(mid) : 'head';
    if (faceOnly && nearEye(x, y)) return 'head';
    if (z === 'feet') return limb(mid); // paws held at the sides (arms) are body
    const r = regions[ri].n || '';
    if (r && /body|belly|tail|wing|shell|back|plate|sail|club|fin|spots|wool|tummy|stripe|flipper|bamboo/i.test(r)) return 'belly';
    const band = byBand(y);
    return band === 'feet' && !hasFeet ? 'belly' : band;
  };
  return (x, y) => {
    if (!(Number.isFinite(x) && Number.isFinite(y))) return 'none';
    // The topmost part under the finger, or the nearest one just outside the outline.
    let best = null;
    let bestD = Infinity;
    for (let ri = regions.length - 1; ri >= 0; ri--) {
      const shapes = regions[ri].s;
      for (let si = 0; si < shapes.length; si++) {
        const d = distanceTo([shapes[si]], x, y);
        if (d <= 0) return zoneOfShape(ri, si, x, y);
        if (d < bestD) { bestD = d; best = [ri, si]; }
      }
    }
    return best && bestD <= tolerance ? zoneOfShape(best[0], best[1], x, y) : 'none';
  };
}

/** True when `times` (tap timestamps in ms) hold `count` taps within `windowMs` before `now`. */
export function isTapBurst(times, now, count = 6, windowMs = 2500) {
  return times.filter((t) => now - t <= windowMs && t <= now).length >= count;
}

/**
 * Another id from `pool` (not `current` when there is a choice). While the pool
 * has fewer than two animals, the first few of `all` join it, so the arrow
 * always brings someone different.
 */
export function nextFrom(pool, all, current, rng = Math.random) {
  const list = pool.length >= 2 ? pool : [...new Set(pool.concat(all.slice(0, 6)))];
  const others = list.filter((id) => id !== current);
  const from = others.length ? others : list;
  return from[Math.floor(rng() * from.length)];
}

/* ---------- Hatch the egg ---------- */

/** Dinosaurs hatch in this fixed, gentle order: big friendly plant-eaters first, T-rex last. */
export const HATCH_ORDER = [
  'triceratops', 'brachiosaurus', 'stegosaurus', 'ankylosaurus',
  'pteranodon', 'velociraptor', 'spinosaurus', 'trex',
];
export const TAPS_TO_HATCH = 5;

/**
 * The next egg: the first dinosaur in `order` not found yet. Once all are
 * found, eggs re-hatch known ones in the same order (`hatches` counts eggs so far).
 */
export function nextHatch(order, foundIds, hatches = 0) {
  const found = new Set(foundIds);
  const fresh = order.find((id) => !found.has(id));
  if (fresh) return { id: fresh, isNew: true };
  const n = Math.floor(Number(hatches));
  return { id: order[(Number.isFinite(n) ? Math.max(0, n) : 0) % order.length], isNew: false };
}

/* ---------- Whose footprints? ---------- */

/** 4 prints for the first rounds, then 5. */
export function trailLength(round) {
  return round < 3 ? 4 : 5;
}

/**
 * Lays out a footprint trail in a `w` x `h` box: `count` prints of size `s`
 * zig-zagging from one end to a hiding place of size `hs` at the other.
 * Portrait boxes run bottom to top, landscape ones left to right. Returns
 * `count + 1` centres (the last is the hiding place) and each print's angle.
 */
export function makeTrail(count, w, h, s, hs, rng = Math.random) {
  const portrait = h >= w;
  const main = portrait ? h : w;
  const cross = portrait ? w : h;
  const start = s / 2;
  const end = main - hs / 2;
  const step = (end - start) / count;
  const flip = rng() < 0.5;
  const points = [];
  for (let i = 0; i <= count; i++) {
    const size = i === count ? hs : s;
    const lo = size / 2;
    const hi = cross - size / 2;
    const side = (i % 2 === 0) !== flip;
    const jitter = (rng() - 0.5) * Math.min(16, Math.max(0, hi - lo) * 0.1);
    const c = Math.min(hi, Math.max(lo, (side ? lo : hi) + (side ? 1 : -1) * Math.abs(jitter)));
    const m = start + i * step;
    points.push(portrait ? { x: c, y: main - m } : { x: m, y: c });
  }
  return points.map((p, i) => {
    const q = points[Math.min(i + 1, points.length - 1)];
    const from = i === points.length - 1 ? points[i - 1] : p;
    const to = i === points.length - 1 ? p : q;
    return { ...p, angle: Math.round((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI) + 90 };
  });
}

/**
 * The longest trail (at most `want` prints, at least 3) that keeps 16px between
 * the edges of prints two steps apart (they sit on the same side of the zig-zag).
 */
export function fitTrailLength(want, w, h, s, hs, gap = 16) {
  const main = h >= w ? h : w;
  for (let n = want; n > 3; n--) {
    const step = (main - s / 2 - hs / 2) / n;
    if (2 * step - (s + hs) / 2 >= gap && 2 * step - s >= gap) return n;
  }
  return 3;
}

/** Print scale (inside a tap target that never shrinks) for small, medium and large animals. */
export function printScale(size) {
  return { s: 0.54, m: 0.7, l: 0.9 }[size] || 0.7;
}

/* ---------- Peekaboo windows ---------- */

export const PEEK_MS = 4000;       // an animal stays in the window this long
export const PEEK_GAP_MS = 900;    // pause between peeks
export const CATCHES_PER_ROUND = 5;

/** A window index in 0..count-1 that is not `last` (so the next peek moves). */
export function pickWindow(count, last = -1, rng = Math.random) {
  if (count < 2) return 0;
  const options = [...Array(count).keys()].filter((i) => i !== last);
  return options[Math.floor(rng() * options.length)];
}

/** Next animal to peek: the first in `queue` after `lastIndex` that is not caught yet. */
export function nextPeeker(queue, caught, lastIndex = -1) {
  for (let k = 1; k <= queue.length; k++) {
    const i = (lastIndex + k) % queue.length;
    if (!caught.includes(queue[i])) return i;
  }
  return -1;
}

/* ---------- Feed the animal ---------- */

/** True when `foodId` is the animal's main food. */
export function eatsFood(animal, foodId) {
  return animal.food === foodId;
}

/**
 * The second, funny choice for the feeding game: the food set for each animal
 * in js/animals.js (`refuses`), checked by the tests for every animal.
 */
export function decoyFood(animal) {
  return animal.refuses || null;
}

/* ---------- Pop the bubbles: listening rounds ---------- */

/** Rounds alternate: free popping, then "pop the bubble with the duck". */
export function isListeningRound(round) {
  return round % 2 === 1;
}
export const TARGETS_PER_LISTENING_ROUND = 3;

/** In a listening round, spawn the target when none is on screen, or every third bubble. */
export function shouldSpawnTarget(targetsOnScreen, spawnsSinceTarget) {
  return targetsOnScreen === 0 || spawnsSinceTarget >= 2;
}

/* ---------- Home pages ---------- */

/** Splits `items` into pages of at most `perPage`. */
export function paginate(items, perPage) {
  const pages = [];
  for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage));
  return pages;
}

/* ---------- Pop the bubbles: lanes ---------- */

/**
 * The lane for the next bubble: lanes take turns (round-robin from `last`),
 * skipping any lane that is still busy near the bottom. -1 if all are busy.
 */
export function nextLane(lanes, last, busy) {
  for (let k = 1; k <= lanes; k++) {
    const lane = (last + k) % lanes;
    if (!busy.includes(lane)) return lane;
  }
  return -1;
}

/**
 * Where the next bubble goes in a play area `w` wide, for bubbles `size` px:
 * { lane, x } with 0 <= x <= w - size, or null when every lane is busy (then
 * no bubble is made: never one off-screen).
 */
export function bubbleSlot(w, size, last, busy) {
  const lanes = Math.max(1, Math.floor(w / (size * 1.05)));
  const lane = nextLane(lanes, last, busy);
  if (lane < 0) return null;
  const x = lanes === 1 ? (w - size) / 2 : lane * ((w - size) / (lanes - 1));
  return { lane, x: Math.max(0, Math.min(w - size, x)) };
}

/* ---------- Colour the animal ---------- */

/** The six paint colours: the app's accents plus a brown. `key` is the phrase key. */
export const PAINTS = [
  { id: 'red', hex: '#EE6F5B', key: 'colour_red' },
  { id: 'yellow', hex: '#F7C55A', key: 'colour_yellow' },
  { id: 'green', hex: '#7CC49A', key: 'colour_green' },
  { id: 'blue', hex: '#78B8E6', key: 'colour_blue' },
  { id: 'purple', hex: '#B79CE0', key: 'colour_purple' },
  { id: 'brown', hex: '#B58457', key: 'colour_brown' },
];

/** Animals for colouring, simplest first; then the rest. */
export const COLOUR_ORDER = ['lion', 'elephant', 'giraffe', 'frog', 'owl', 'fish', 'triceratops', 'stegosaurus'];

/** True when every one of `count` regions has a colour (tiny `optional` ones may stay white). */
export function allColoured(colours, count, optional = []) {
  return count > 0 && Array.from({ length: count }, (_, i) => Boolean(colours[i]) || optional.includes(i)).every(Boolean);
}

/**
 * Regions that may stay white: ones covering under 1% of the picture, and ones
 * too narrow for a 16px fingertip at the current size. `depths` are the
 * deepest-point radii from regionDepths (drawing units), `pxPerUnit` the scale.
 */
export function optionalRegions(depths, areas, pxPerUnit, finger = 16) {
  const tiny = depths.map((d, i) => i).filter((i) => areas[i] < 0.01);
  // Too narrow for a fingertip: optional, but never more than a quarter of the
  // picture (the narrowest first), so a picture is never "done" after one part.
  const narrow = depths.map((d, i) => i).filter((i) => !tiny.includes(i) && 2 * depths[i] * pxPerUnit < finger)
    .sort((a, b) => depths[a] - depths[b])
    .slice(0, Math.max(0, Math.floor(depths.length / 4) - tiny.length));
  return tiny.concat(narrow).sort((a, b) => a - b);
}

/** Keeps only valid paint colours for a drawing with `count` regions (for saved pictures). */
export function cleanColours(saved, count) {
  const ok = new Set(PAINTS.map((p) => p.hex));
  return Array.from({ length: count }, (_, i) => (Array.isArray(saved) && ok.has(saved[i]) ? saved[i] : null));
}

/** Every animal in one list: the fixed order of new animals, then the eggs' order. */
export const DISCOVERY_ORDER = NEW_ANIMAL_ORDER.concat(HATCH_ORDER);

/**
 * The animals other games may show: every ordinary animal, plus the dinosaurs
 * (and the pteranodon) he has already hatched. Unhatched ones stay in the eggs.
 * Keeps the fixed order of DISCOVERY_ORDER.
 */
export function availableIds(foundIds) {
  const found = new Set(foundIds);
  return NEW_ANIMAL_ORDER.concat(HATCH_ORDER.filter((id) => found.has(id)));
}

/**
 * Tracks the fingers on the screen, healing itself: a new primary finger means
 * every earlier one has gone; fingers older than `maxAgeMs` are dropped; and it
 * can be cleared (on cancel, blur, hide). So one lost "finger up" can never
 * leave the home screen locked.
 */
export function makeFingerTracker(maxAgeMs = 3000) {
  const down = new Map(); // pointer id -> time it went down
  const prune = (t) => { for (const [id, at] of down) if (t - at > maxAgeMs) down.delete(id); };
  return {
    down(id, primary, t) { if (primary) down.clear(); down.set(id, t); },
    up(id) { down.delete(id); },
    clear() { down.clear(); },
    count(t) { prune(t); return down.size; },
  };
}

/** Portrait when the box is at least as tall as it is wide (used by every layout). */
export const isPortrait = (w, h) => h >= w;

/* ---------- Shadow match: look-alikes ---------- */

/** Animals whose silhouettes are too alike to share a shadow round. */
export const LOOK_ALIKES = [['bear', 'panda', 'tiger', 'koala', 'mouse'], ['cat', 'tiger'], ['dog', 'monkey']];

/** True when `a` and `b` are in a look-alike group together. */
export const looksAlike = (a, b, groups = LOOK_ALIKES) => groups.some((g) => g.includes(a) && g.includes(b));

/** Like pickRandom, but never two animals that look alike. */
export function pickDistinctLooks(allIds, count, avoid = [], rng = Math.random, groups = LOOK_ALIKES) {
  const out = [];
  for (const id of pickRandom(allIds, allIds.length, avoid, rng)) {
    if (out.some((o) => looksAlike(o, id, groups))) continue;
    out.push(id);
    if (out.length === count) break;
  }
  return out;
}

/* ---------- Voice timing ---------- */

/**
 * Game flow waits for the spoken line to finish, but never for longer than
 * VOICE_MAX_MS (so a stalled clip cannot hang a game), and shows things for at
 * least the minimum times below even when the line is short.
 */
export const VOICE_MAX_MS = 11000;
export const TIMING = {
  roundEndMin: 700,       // last match/piece: its name and sound, then the reward
  praiseMin: 1300,        // praise over the stars (the star flies to the book meanwhile)
  stickerMin: 1600,       // the new friend in the middle of the screen
  afterReward: 150,       // pause before the next round starts
  findLockMin: 900,       // Find: each animal is seen and heard before the next tap
  findStayMin: 1400,      // Find: then it flies to the book
  hatchShowMin: 2600,     // Hatch: the baby is shown at least this long
  feedMin: 1600,          // Feed: munching, then the next animal
  peekCatchMin: 1800,     // Peekaboo: the caught animal stays up
  targetSwitchMin: 1200,  // Bubbles: before the next animal to listen for
  tracksStickerMin: 1600, // Footprints: the animal who made the prints
  clipStartMax: 2500,     // a clip that has not arrived by then is skipped (never played late)
};
