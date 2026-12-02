// Tickle the animal: a toy with no goal. One big animal; tapping its belly
// makes it giggle and wobble, its head sneezes or boops, its feet hop, and lots
// of quick taps make it roll over. Little hearts pop off where he touches. A
// big arrow brings another found animal. Where the head, belly and feet are is
// worked out from each drawing's own parts, so it always matches the picture.
import { getAnimal } from '../animals.js';
import { makeTickleZones, eyesOf, isTapBurst, nextFrom, isPortrait, NEW_ANIMAL_ORDER } from '../logic.js';
import { shapeBounds, regionDistance } from '../shapes.js';
import { DRAWINGS } from '../art.js';
import { getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, lines, preload } from '../audio.js';
import { div, onResize, restartClass, idleHint, chevron } from '../ui.js';

const IDLE_MS = 4500;
const IDLE_MOVES = ['blink', 'stretch', 'look', 'blink'];
const MOVES = ['jelly', 'boop', 'sneeze', 'hop', 'roll', 'nudge', 'idle-blink', 'idle-stretch', 'idle-look'];

const zonesCache = new Map();
function zonesFor(id) {
  if (!zonesCache.has(id)) {
    const d = DRAWINGS[id];
    const a = getAnimal(id);
    zonesCache.set(id, d ? makeTickleZones(d.regions, shapeBounds, regionDistance, { eyes: eyesOf(d), hasFeet: Boolean(a && a.feet) }) : () => 'belly');
  }
  return zonesCache.get(id);
}

export function start({ screen, stage }) {
  let alive = true;
  let animal = null;
  let taps = [];
  let lastVoice = 0;
  let headTaps = 0;
  let bellyTaps = 0;
  let busy = false;
  let idleTimer = null;
  let idleStep = 0;
  let touched = false;

  const area = div('tickle-area', stage);
  const holder = div('tickle-holder', area);
  const nextBtn = document.createElement('button');
  nextBtn.className = 'round-arrow tickle-next';
  nextBtn.setAttribute('aria-label', 'Next animal');
  nextBtn.innerHTML = chevron('right');
  area.append(nextBtn);

  let body = null;   // the element that moves (inside the tap box)
  let box = null;    // the tap box (never moves, so zones stay put)

  const hint = idleHint(screen, () => (box ? { el: box } : null), 7000);
  // The very first time, show the hand early: tickling is not obvious.
  const firstHint = setTimeout(() => { if (alive && !touched) hint.show(); }, 1500);
  const stopResize = onResize(stage, (w, h) => {
    const portrait = isPortrait(w, h);
    area.classList.toggle('portrait', portrait);
    // The animal gets all the space left after the 88px "next" button.
    const size = portrait ? Math.min(w, h - 88 - 32) : Math.min(h, w - 88 - 40);
    area.style.setProperty('--t', `${Math.floor(Math.max(160, size))}px`);
  });

  /** The animal pool: found animals (nextFrom adds the first ordinary ones while there are fewer than two). */
  const pool = () => getFound();

  /** Says a line, but not on top of one that just started (taps can be fast). */
  function speak(keys, gap = 1300) {
    const now = Date.now();
    if (now - lastVoice < gap) return;
    lastVoice = now;
    say(keys);
  }

  /** One move at a time: any other move (or idle motion) stops, so this one always shows. */
  function play(cls, ms) {
    if (!body) return;
    body.classList.remove(...MOVES.filter((m) => m !== cls));
    restartClass(body, cls, ms);
  }

  /** Little hearts and giggle marks pop off the spot he touched. */
  function sparkle(e) {
    if (!box) return;
    const r = box.getBoundingClientRect();
    for (let i = 0; i < 3; i++) {
      const p = div(i === 1 ? 'tickle-pop mark' : 'tickle-pop heart', holder);
      p.style.left = `${e.clientX - r.left}px`;
      p.style.top = `${e.clientY - r.top}px`;
      p.style.setProperty('--dx', `${(i - 1) * 34 + (Math.random() * 12 - 6)}px`);
      p.style.setProperty('--dy', `${-50 - Math.random() * 24}px`);
      setTimeout(() => p.remove(), 900);
    }
  }

  function scheduleIdle() {
    clearTimeout(idleTimer);
    if (!alive) return;
    idleTimer = setTimeout(() => {
      if (!alive || busy || document.hidden) { scheduleIdle(); return; }
      const move = IDLE_MOVES[idleStep++ % IDLE_MOVES.length];
      play(`idle-${move}`, move === 'stretch' ? 2200 : 1300);
      if (move === 'stretch') sfx.peek();
      scheduleIdle();
    }, IDLE_MS);
  }

  function show(id, enterFrom = 0, greet = true) {
    animal = getAnimal(id);
    preload(lines.hello(animal));
    const old = box;
    box = document.createElement('button');
    box.className = 'tickle-box';
    box.setAttribute('aria-label', `Tickle the ${animal.name}`);
    box.style.setProperty('--c', animal.color);
    body = div('tickle-body', box);
    body.append(animalPicture(animal));
    box.addEventListener('pointerdown', onTap);
    if (old) {
      old.classList.add('leaving');
      old.style.pointerEvents = 'none';
      setTimeout(() => old.remove(), 450);
    }
    holder.append(box);
    if (enterFrom) restartClass(box, 'arriving', 600);
    if (greet) say(lines.hello(animal));
    lastVoice = Date.now();
    taps = [];
    headTaps = 0;
    bellyTaps = 0;
    scheduleIdle();
  }

  /** Where on the drawing a touch landed, in its 100 x 100 units. */
  function zoneOf(e) {
    const svg = body && body.querySelector('svg');
    if (!svg) return 'belly'; // a real picture (PNG): any touch tickles the belly
    const r = svg.getBoundingClientRect();
    if (!r.width) return 'none';
    return zonesFor(animal.id)(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
  }

  function onTap(e) {
    if (!alive || !animal) return;
    touched = true;
    scheduleIdle();
    const zone = zoneOf(e);
    if (zone === 'none') {
      // Empty space beside the animal: just a gentle little nudge.
      if (!busy) play('nudge', 500);
      return;
    }
    const now = Date.now();
    taps = taps.filter((t) => now - t < 3000).concat(now);
    if (busy) return;
    sparkle(e);

    if (isTapBurst(taps, now, 6, 2500)) {
      // Lots of tickles: it rolls right over.
      taps = [];
      busy = true;
      play('roll', 1300);
      sfx.wheee();
      speak(['tickle_wheee'], 0);
      setTimeout(() => { busy = false; }, 1200);
      return;
    }
    if (zone === 'head') {
      headTaps++;
      if (headTaps % 3 === 0) {
        busy = true;
        play('sneeze', 1100);
        sfx.sneeze();
        speak(['tickle_achoo'], 0);
        setTimeout(() => { busy = false; }, 900);
      } else {
        play('boop', 500);
        sfx.boop();
        speak(['tickle_boop']);
      }
    } else if (zone === 'feet') {
      play('hop', 700);
      sfx.boing();
      if (Math.random() < 0.4) speak(lines.sound(animal));
    } else {
      bellyTaps++;
      play('jelly', 800);
      sfx.giggle();
      if (bellyTaps % 2 === 1) speak(lines.sound(animal));
    }
  }

  nextBtn.addEventListener('pointerdown', () => {
    if (!alive) return;
    touched = true;
    sfx.pop();
    restartClass(nextBtn, 'bounce', 900);
    show(nextFrom(pool(), NEW_ANIMAL_ORDER, animal && animal.id), 1);
  });

  show(nextFrom(pool(), NEW_ANIMAL_ORDER, null), 0, false);
  say(['intro_tickle', ...lines.hello(animal)]);

  return () => { alive = false; clearTimeout(idleTimer); clearTimeout(firstHint); hint.stop(); stopResize(); };
}
