// Whose footprints? A trail of big prints leads to a bush (or a fern, for
// dinosaurs). Each tap on the glowing print makes a soft step and moves the
// glow on; the last one reveals who made them. Big animals leave big prints.
// Now and then the big prints turn out to belong to a tiny friend, as a joke.
import { getAnimal, isPrehistoric } from '../animals.js';
import { pickSticker, pickRandom, trailLength, fitTrailLength, makeTrail, printScale, availableIds, isPortrait, NEW_ANIMAL_ORDER, TIMING } from '../logic.js';
import { getFound, addFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { ICON_ART, PRINT_ART } from '../art.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound, showSticker } from '../reward.js';
import { div, idleHint, onResize, wait, restartClass, pulse } from '../ui.js';

/** A small repeatable random source, so a trail keeps its shape when the screen turns. */
function seeded(seed) {
  let x = seed % 2147483647 || 1;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

// Footprint shapes, all drawn pointing up (toes at the top), soft and round.
const PRINTS = {
  paw: '<ellipse cx="50" cy="66" rx="22" ry="19"/><circle cx="24" cy="38" r="9"/><circle cx="40" cy="25" r="9.5"/><circle cx="60" cy="25" r="9.5"/><circle cx="76" cy="38" r="9"/>',
  hoof: PRINT_ART.hoof, // a rounded U (drawn in js/art.js)
  bird: '<g stroke-width="9" stroke-linecap="round" fill="none"><path d="M50 82 V44"/><path d="M50 50 L26 22"/><path d="M50 50 L50 14"/><path d="M50 50 L74 22"/></g>',
  round: '<ellipse cx="50" cy="56" rx="30" ry="32"/><circle cx="30" cy="22" r="7"/><circle cx="50" cy="17" r="7"/><circle cx="70" cy="22" r="7"/>',
  dino: '<path d="M50 88c-14 0-20-10-18-24l-8-34c-1-6 6-9 9-4l12 22 1-30c0-6 8-6 8 0l1 30 12-22c3-5 10-2 9 4l-8 34c2 14-4 24-18 24z"/>',
};
const JOKE_SIZE = 'l';
const JOKE_FEET = ['round', 'dino'];

const hasFeet = (a) => Boolean(a.feet);

export function start({ screen, stage, badge }) {
  let alive = true;
  let busy = false;
  let round = 0;
  let prints = [];
  let next = 0;
  let animal = null;
  let joke = false;
  let hider = null;
  let recent = [];
  let seed = 1;
  let w = 300;
  let h = 500;
  const area = div('tracks-area', stage);

  const hint = idleHint(screen, () => (prints[next] && !busy ? { el: prints[next].el } : (hider && !busy ? { el: hider } : null)), 5000);
  const stopResize = onResize(stage, (sw, sh) => {
    const changed = Math.abs(sw - w) > 4 || Math.abs(sh - h) > 4;
    w = sw; h = sh;
    // Also during the reveal, so the bush never ends up off-screen after a turn.
    if (changed && animal) layout();
  });

  function sizes() {
    const s = Math.round(Math.max(120, Math.min(170, Math.min(w, h) * 0.3)));
    return { s, hs: Math.round(s * 1.15) };
  }

  /** Places prints and the hiding place along a fresh trail for the current size. */
  function layout() {
    const { s, hs } = sizes();
    // Portrait: keep the hiding place clear of the corner buttons with a little margin at the top.
    const top = isPortrait(w, h) ? 12 : 0;
    // Fit the number of prints to this size (the ones already stepped on stay stepped).
    const fit = fitTrailLength(trailLength(round), w, h - top, s, hs);
    while (prints.length > fit && prints.length > next + 1) prints.pop().el.remove();
    const pts = makeTrail(prints.length, w, h - top, s, hs, seeded(seed)).map((pt) => ({ ...pt, y: pt.y + top }));
    area.style.setProperty('--p', `${s}px`);
    area.style.setProperty('--hs', `${hs}px`);
    prints.forEach((p, i) => {
      Object.assign(p.el.style, { left: `${pts[i].x - s / 2}px`, top: `${pts[i].y - s / 2}px` });
      p.el.style.setProperty('--angle', `${pts[i].angle}deg`);
    });
    const end = pts[pts.length - 1];
    Object.assign(hider.style, { left: `${end.x - hs / 2}px`, top: `${end.y - hs / 2}px` });
  }

  function chooseAnimal() {
    const found = getFound();
    // The joke: after a couple of rounds, about 1 in 7 trails of big prints is a tiny animal's.
    joke = round >= 2 && Math.random() < 1 / 7;
    const fits = (a) => hasFeet(a) && (!joke || a.size === 's');
    const nextNew = getAnimal(pickSticker(NEW_ANIMAL_ORDER, found) || '');
    let known = availableIds(found).filter((id) => found.includes(id) && fits(getAnimal(id)));
    if (joke && !known.length) { joke = false; known = availableIds(found).filter((id) => found.includes(id) && hasFeet(getAnimal(id))); }
    let id;
    // Half the time the next new friend in the fixed order (when it leaves
    // footprints); otherwise a familiar one, dinosaurs included once hatched.
    if (nextNew && fits(nextNew) && (Math.random() < 0.5 || !known.length)) id = nextNew.id;
    else if (known.length) [id] = pickRandom(known, 1, recent);
    else [id] = NEW_ANIMAL_ORDER.filter((x) => hasFeet(getAnimal(x))); // very first rounds only
    recent = recent.concat(id).slice(-6);
    return getAnimal(id);
  }

  function newRound() {
    if (!alive) return;
    animal = chooseAnimal();
    preload([lines.found(animal), ...lines.hello(animal), 'tracks_who']);
    const shape = joke ? JOKE_FEET[Math.floor(Math.random() * JOKE_FEET.length)] : animal.feet;
    const scale = printScale(joke ? JOKE_SIZE : animal.size);
    const dino = isPrehistoric(animal);
    screen.dataset.scene = dino ? 'fern' : 'bush';
    area.replaceChildren();
    next = 0;
    busy = false;
    seed = 1 + Math.floor(Math.random() * 1e9);
    const { s, hs } = sizes();
    const count = fitTrailLength(trailLength(round), w, h - (isPortrait(w, h) ? 12 : 0), s, hs);
    prints = Array.from({ length: count }, (_, i) => {
      const el = document.createElement('button');
      el.className = 'print';
      el.setAttribute('aria-label', 'Footprint');
      el.style.setProperty('--ps', scale);
      el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true" class="${i % 2 ? 'right' : 'left'}">${PRINTS[shape]}</svg>`;
      const p = { el, i };
      el.addEventListener('pointerdown', () => step(p));
      area.append(el);
      return p;
    });
    hider = document.createElement('button');
    hider.className = `track-hider ${dino ? 'fern' : 'bush'}`;
    hider.setAttribute('aria-label', 'Hiding place');
    const peek = div('peek', hider);
    peek.append(animalPicture(animal));
    // The same bush as in "Find the animals" (a fern in Dino Valley).
    div('leaves', hider).innerHTML = dino ? ICON_ART.fern : ICON_ART.bush;
    hider.addEventListener('pointerdown', () => {
      if (busy || !alive) return;
      if (next < prints.length) { restartClass(hider, 'wiggle', 1300); pulse(prints[next].el); } else reveal();
    });
    area.append(hider);
    layout();
    glow();
    say('intro_tracks');
    hint.reset();
  }

  function glow() {
    prints.forEach((p, i) => p.el.classList.toggle('next', i === next));
    if (next >= prints.length) restartClass(hider, 'wiggle', 1300);
  }

  function step(p) {
    if (busy || !alive) return;
    // Forgiving: any print further along also counts as the next step.
    if (p.i < next) return;
    const cur = prints[next];
    cur.el.classList.add('stepped');
    restartClass(cur.el, 'bounce', 900);
    sfx.step(joke || animal.size === 'l');
    next++;
    if (next >= prints.length) {
      glow();
      reveal();
    } else {
      glow();
    }
  }

  async function reveal() {
    if (busy) return;
    busy = true;
    prints.forEach((p) => p.el.classList.remove('next'));
    restartClass(hider, 'wiggle', 1300);
    await sayFor('tracks_who', 1100);
    if (!alive) return;
    // The bush opens and the animal comes out of it first...
    hider.classList.add('open');
    sfx.pop();
    const isNew = addFound(animal.id);
    if (isNew) hider.classList.add('new');
    await wait(650);
    if (!alive) return;
    // ...then big in the middle, with its name and feature, and into the album.
    hider.querySelector('.peek').style.visibility = 'hidden';
    const line = [lines.found(animal), lines.sound(animal)];
    if (joke) line.unshift('tracks_joke');
    await showSticker(screen, badge, animal, isNew, line, TIMING.tracksStickerMin, () => alive);
    if (!alive) return;
    await finishRound(screen, badge, { sticker: false, game: 'tracks' });
    round++;
    newRound();
  }

  newRound();
  setTimeout(() => alive && hint.show(), 1600);
  return () => { alive = false; hint.stop(); stopResize(); };
}
