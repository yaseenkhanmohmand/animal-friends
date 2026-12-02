// Hatch the egg: a big speckled egg wobbles. Each tap adds a crack and a peep;
// on the fifth tap a baby dinosaur tumbles out, says its name in chunks then
// whole, and joins the album. Dinosaurs come in a fixed, gentle order.
import { getAnimal } from '../animals.js';
import { HATCH_ORDER, TAPS_TO_HATCH, nextHatch, TIMING } from '../logic.js';
import { getFound, addFound, getCount, bump } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, idleHint, onResize, wait, restartClass, flyToBadge, answerTapsWhile } from '../ui.js';

// Five crack lines, drawn one per tap (zig-zags across the egg's middle).
const CRACKS = [
  'M50 46 L56 52 L52 58',
  'M44 50 L38 46 L32 52',
  'M56 52 L64 48 L70 54',
  'M32 52 L24 50 L18 56',
  'M70 54 L78 50 L84 55',
];

export function start({ screen, stage, badge }) {
  let alive = true;
  let busy = false;
  let taps = 0;
  let egg = null;
  let eggEl = null;
  let soon = Promise.resolve(); // "Crack, crack! It's hatching!" while it plays
  const area = div('hatch-area', stage);

  const hint = idleHint(screen, () => (eggEl && !busy ? { el: eggEl } : null), 5000);
  const stopResize = onResize(stage, (w, h) => {
    // A big egg: it is the only thing on screen (the nest sits just below it).
    area.style.setProperty('--e', `${Math.floor(Math.min(w * 0.86, h * 0.74, 440))}px`);
  });

  function newEgg() {
    if (!alive) return;
    egg = nextHatch(HATCH_ORDER, getFound(), getCount('hatches'));
    const dino = getAnimal(egg.id);
    preload([lines.found(dino), lines.sound(dino)]);
    taps = 0;
    busy = false;
    area.replaceChildren();
    div('nest', area);
    eggEl = document.createElement('button');
    eggEl.className = 'big-egg wobbly';
    eggEl.setAttribute('aria-label', 'Egg');
    eggEl.style.setProperty('--tint', dino.color);
    eggEl.innerHTML = `
      <span class="shell shell-top"></span>
      <span class="shell shell-bottom"></span>
      <svg class="cracks" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        ${CRACKS.map((d) => `<path d="${d}"/>`).join('')}
      </svg>`;
    eggEl.addEventListener('pointerdown', tap);
    area.append(eggEl);
    hint.reset();
  }

  async function tap() {
    if (busy || !alive) return;
    taps++;
    eggEl.querySelectorAll('.cracks path').forEach((p, i) => p.classList.toggle('on', i < taps));
    restartClass(eggEl, 'knock', 500);
    sfx.crack();
    setTimeout(() => alive && sfx.peep(), 140);
    if (taps === TAPS_TO_HATCH - 1) soon = say('hatch_soon');
    if (taps < TAPS_TO_HATCH) return;

    busy = true;
    const dino = getAnimal(egg.id);
    eggEl.classList.remove('wobbly');
    eggEl.classList.add('open');
    sfx.pop();
    const baby = div('hatchling', area);
    baby.style.setProperty('--c', dino.color);
    baby.append(animalPicture(dino));
    const isNew = addFound(dino.id);
    bump('hatches');
    if (isNew) sfx.sparkle();
    // Let "It's hatching!" finish first (it is short), then
    // "Tri-cer-a-tops. Triceratops has three horns!" and its sound, to the end.
    await Promise.race([soon, wait(1800)]);
    if (!alive) return;
    // The whole name, fact and sound word are always heard: taps meanwhile only
    // make the baby bounce and blip.
    await answerTapsWhile(sayFor([lines.found(dino), lines.sound(dino)], TIMING.hatchShowMin), baby);
    if (!alive) return;
    // The baby flies to the book while the praise starts.
    flyToBadge(baby, badge).then(() => baby.remove());
    baby.style.visibility = 'hidden';
    await finishRound(screen, badge, { sticker: false, game: 'hatch' });
    newEgg();
  }

  newEgg();
  say('intro_hatch');
  setTimeout(() => alive && hint.show(), 1500);
  return () => { alive = false; hint.stop(); stopResize(); };
}
