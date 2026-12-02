// Colour the animal: a big line drawing made of a few large regions and six
// big paint blobs. Tap a region (or scribble across several) and it fills with
// the chosen colour; taps on an outline or just outside fill the nearest region.
// There is no wrong colour and nothing has to be finished. When every region
// has a colour the animal wiggles and says hello, and the "next" arrow pulses.
// His latest colouring of each animal is kept and comes back next time.
import { ANIMAL_IDS, getAnimal, isPrehistoric } from '../animals.js';
import { PAINTS, COLOUR_ORDER, allColoured, cleanColours, optionalRegions, isPortrait } from '../logic.js';
import { regionAt, regionDistance, visibleArea, regionDepths } from '../shapes.js';
import { drawingSvg, regionsOf, ICON_ART } from '../art.js';
import { load, save, getFound } from '../storage.js';
import { sfx, say, sayFor, lines, preload, stopVoice } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, onResize, restartClass, idleHint, wiggle, wait, chevron } from '../ui.js';

const ORDER = COLOUR_ORDER.concat(ANIMAL_IDS.filter((id) => !COLOUR_ORDER.includes(id)));
const STORE = 'colouring';
const SMALL = 4;   // regions narrower than this (drawing units, deepest radius) get help from near misses
const NEAR = 3.5;  // how close (drawing units) a tap must be to a small empty region to fill it instead

// Region geometry per animal, worked out once.
const geometry = new Map();
function geometryOf(id) {
  if (!geometry.has(id)) {
    const regions = regionsOf(id);
    const { depth } = regionDepths(regions, 1);
    const areas = regions.map((_, i) => visibleArea(regions, i, 2));
    geometry.set(id, { regions, depth, areas });
  }
  return geometry.get(id);
}

function loadAll() {
  const all = load(STORE, {});
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}

export function start({ screen, stage, badge }) {
  let alive = true;
  let index = Math.max(0, ORDER.indexOf(load('colouringAt', ORDER[0])));
  let animal = null;
  let regions = [];
  let optional = [];      // regions too small for a fingertip: they may stay white
  let depth = [];
  let colours = [];
  let paint = PAINTS[0];
  let done = false;       // this picture is complete and has had (or is having) its reward
  let generation = 0;     // bumps whenever the picture changes (next animal, eraser)
  let hintStep = 0;
  let paperPx = 300;
  const painting = new Map(); // pointerId -> last region painted by that finger

  const area = div('colour-area', stage);
  const paper = div('paper', area);
  paper.setAttribute('role', 'img');
  const tools = div('tools', area);
  const blobs = PAINTS.map((p) => {
    const b = document.createElement('button');
    b.className = 'blob';
    b.style.setProperty('--paint', p.hex);
    b.setAttribute('aria-label', p.id);
    b.addEventListener('pointerdown', () => choose(p, b));
    tools.append(b);
    return b;
  });
  const eraser = document.createElement('button');
  eraser.className = 'tool-btn eraser';
  eraser.setAttribute('aria-label', 'Start again');
  eraser.innerHTML = ICON_ART.eraser;
  const next = document.createElement('button');
  next.className = 'tool-btn next';
  next.setAttribute('aria-label', 'Next animal');
  next.innerHTML = chevron('right');
  tools.append(eraser, next);

  // The idle hint points at the paints first, then at a region still to colour.
  const hint = idleHint(screen, () => {
    if (!alive) return null;
    hintStep++;
    if (hintStep % 2 === 1) return { el: blobs.find((b) => b.classList.contains('on')) || blobs[0] };
    const empty = colours.findIndex((c) => !c);
    const g = empty >= 0 && paper.querySelector(`.rg[data-r="${empty}"]`);
    return g ? { el: g } : null;
  }, 6000);

  const stopResize = onResize(stage, (w, h) => {
    const portrait = isPortrait(w, h);
    area.classList.toggle('portrait', portrait);
    const gap = 16; // at least 16px between paints and buttons
    let blob;
    let size;
    if (portrait) {
      // Paints in two rows of three, with the eraser and the arrow at the end of each row.
      // Never wider than the screen (a 320px phone gets slightly smaller paints).
      blob = Math.floor(Math.min(Math.max(72, Math.min(96, (w - 3 * gap) / 4)), (w - 3 * gap) / 4));
      size = Math.min(w, h - (2 * blob + gap) - 20);
    } else {
      // Paints in three rows of two, with a third column for the eraser and the arrow.
      blob = Math.floor(Math.max(72, Math.min(96, (h - 2 * gap) / 3, (w - h * 0.8 - 2 * gap - 20) / 3)));
      size = Math.min(h - 8, w - (3 * blob + 2 * gap) - 20); // 8 px spare for the wiggle
    }
    area.style.setProperty('--blob', `${blob}px`);
    paperPx = Math.floor(Math.max(160, size));
    area.style.setProperty('--paper', `${paperPx}px`);
    if (animal) updateOptional();
  });

  /** Parts too narrow for a 16px fingertip at this size do not have to be coloured. */
  function updateOptional() {
    const g = geometryOf(animal.id);
    optional = optionalRegions(g.depth, g.areas, (paperPx * 0.94) / 100);
  }

  /** The animals to colour: dinosaurs only once they have hatched. */
  function allowed(id) {
    const a = getAnimal(id);
    return a && (!isPrehistoric(a) || getFound().includes(id));
  }

  function choose(p, b) {
    paint = p;
    blobs.forEach((x) => x.classList.toggle('on', x === b));
    restartClass(b, 'bounce', 900);
    sfx.pick();
    say(p.key);
  }

  function show(i, step = 1) {
    generation++;
    index = (i + ORDER.length) % ORDER.length;
    for (let k = 0; k < ORDER.length && !allowed(ORDER[index]); k++) index = (index + step + ORDER.length) % ORDER.length;
    save('colouringAt', ORDER[index]);
    animal = getAnimal(ORDER[index]);
    const g = geometryOf(animal.id);
    regions = g.regions;
    depth = g.depth;
    updateOptional();
    colours = cleanColours(loadAll()[animal.id], regions.length);
    done = allColoured(colours, regions.length, optional);
    preload(lines.hello(animal));
    paper.innerHTML = drawingSvg(animal.id, 'line', colours);
    paper.setAttribute('aria-label', `Colour the ${animal.name}`);
    restartClass(paper, 'arrive', 600);
    next.classList.toggle('ready', done);
    painting.clear();
    hint.reset();
  }

  function store() {
    const all = loadAll();
    all[animal.id] = colours;
    save(STORE, all);
  }

  /** A point in the drawing's 100 x 100 units. */
  function toDrawing(e) {
    const svg = paper.querySelector('svg');
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  }

  /** The region under a point (or the nearest within `tolerance`). */
  function regionFor(e, tolerance) {
    const p = toDrawing(e);
    return p ? regionAt(regions, p.x, p.y, tolerance) : -1;
  }

  /**
   * For a tap: the region under the finger, except that a near miss next to a
   * small part that is still white fills that part (small parts are hard to hit).
   */
  function regionForTap(e) {
    const p = toDrawing(e);
    if (!p) return -1;
    const hit = regionAt(regions, p.x, p.y, 9);
    if (hit >= 0 && !colours[hit]) return hit;
    let best = -1;
    let bestD = NEAR;
    regions.forEach((shapes, i) => {
      if (i === hit || colours[i] || depth[i] >= SMALL) return;
      const d = Math.max(0, regionDistance(shapes, p.x, p.y));
      if (d <= bestD) { bestD = d; best = i; }
    });
    return best >= 0 ? best : hit;
  }

  function fill(i) {
    if (i < 0 || !alive) return;
    const g = paper.querySelector(`.rg[data-r="${i}"]`);
    if (!g) return;
    if (colours[i] !== paint.hex) {
      colours[i] = paint.hex;
      g.setAttribute('fill', paint.hex);
      sfx.pop();
      store();
    }
    restartClass(g, 'wobble', 450);
    if (!done && allColoured(colours, regions.length, optional)) celebrate();
  }

  /**
   * The reward for this picture, once: it belongs to the animal on the paper
   * and stops if the picture changes (next animal, eraser) while it waits.
   */
  async function celebrate() {
    done = true;
    const gen = generation;
    const still = () => alive && gen === generation;
    painting.clear();
    await wait(400);
    if (!still()) return;
    restartClass(paper, 'happy', 1300);
    await sayFor(lines.hello(animal), 1200);
    if (!still()) return;
    await finishRound(screen, badge, { sticker: false, game: 'colour', alive: still });
    if (still() && allColoured(colours, regions.length, optional)) next.classList.add('ready');
  }

  paper.addEventListener('pointerdown', (e) => {
    try { paper.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const i = regionForTap(e); // forgiving: an outline, just outside, or next to a small part
    painting.set(e.pointerId, i);
    fill(i);
  });
  paper.addEventListener('pointermove', (e) => {
    if (!painting.has(e.pointerId)) return;
    const i = regionFor(e, 0); // scribbling: fill each region the finger passes over
    if (i >= 0 && i !== painting.get(e.pointerId)) { painting.set(e.pointerId, i); fill(i); }
  });
  const lift = (e) => painting.delete(e.pointerId);
  paper.addEventListener('pointerup', lift);
  paper.addEventListener('pointercancel', lift);
  paper.addEventListener('lostpointercapture', lift);

  eraser.addEventListener('pointerdown', () => {
    restartClass(eraser, 'bounce', 900);
    sfx.flip();
    colours = colours.map(() => null);
    generation++; // a reward still waiting for this picture is called off
    stopVoice();  // and its words stop with it
    done = false;
    store();
    paper.querySelectorAll('.rg').forEach((g) => g.setAttribute('fill', '#FFFFFF'));
    wiggle(paper);
    next.classList.remove('ready');
  });
  next.addEventListener('pointerdown', () => {
    restartClass(next, 'bounce', 900);
    sfx.pop();
    show(index + 1);
    say(lines.hello(animal));
  });

  choose(PAINTS[0], blobs[0]);
  show(index);
  say(['intro_colour', ...lines.hello(animal)]);
  return () => { alive = false; hint.stop(); stopResize(); };
}
