// End-of-round reward: a soft chime and spoken praise, a few big calm stars
// over the play area, a star that floats into the album badge, and (usually) a
// new animal for the album, in a fixed order. Every step waits for its spoken
// line to finish (with a cap), so nothing is cut off and nothing hangs.
import { getAnimal } from './animals.js';
import { pickSticker, NEW_ANIMAL_ORDER, TIMING } from './logic.js';
import { getFound, addFound } from './storage.js';
import { animalPicture } from './picture.js';
import { ICON_ART } from './art.js';
import { sfx, sayFor, lines, randomPraise } from './audio.js';
import { centerOf } from './drag.js';
import { div, wait, onScreen, reducedMotion, answerTapsWhile } from './ui.js';

/** Four big stars in a soft arc over the middle of the screen; they never take a tap. */
export function stars(root) {
  const layer = div('stars', root);
  for (let i = 0; i < 4; i++) {
    const s = div(`star star-${i}`, layer);
    s.innerHTML = ICON_ART.star;
    s.style.animationDelay = `${i * 110}ms`;
  }
  setTimeout(() => layer.remove(), 2400);
}

function floatTo(el, target, ms = 900) {
  const a = centerOf(el);
  const b = centerOf(target);
  try {
    const anim = el.animate(
      [{ transform: 'translate(-50%, -50%) scale(1)' },
        { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px)) scale(0.25)`, opacity: 0.4 }],
      { duration: ms, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
    return anim.finished.catch(() => {});
  } catch { return wait(ms); }
}

/**
 * Shows `animal` big in the middle and says it. The line is never cut by a
 * tap (taps get a little bounce instead). As soon as the line has finished the
 * card floats into the badge, without waiting for the float to end, so the next
 * round can start straight away. `hold` is the minimum time it stays.
 * `alive()` is false once the player has left the screen.
 */
export async function showSticker(root, badge, animal, isNew, line = null, hold = TIMING.stickerMin, alive = () => onScreen(root)) {
  const rays = div('sticker-rays', root);
  const card = div('sticker', root);
  card.style.setProperty('--c', animal.color);
  card.append(animalPicture(animal));
  sfx.sparkle();
  await answerTapsWhile(sayFor(line || (isNew ? ['new_friend', lines.found(animal), lines.sound(animal)] : lines.hello(animal)), hold), card);
  if (!alive() || !card.isConnected) { card.remove(); rays.remove(); return; }
  card.classList.add('lifting');
  rays.classList.add('off');
  floatTo(card, badge, reducedMotion() ? 250 : 650).then(() => {
    card.remove();
    rays.remove();
    if (badge.isConnected) { badge.bump(); sfx.pop(); }
  });
}

/**
 * Plays the end-of-round reward. Resolves when it is time for the next round.
 * The praise is said over the stars (which fly to the book meanwhile); then,
 * usually, a new friend. `sticker: false` skips the new animal (used where the
 * round itself already put animals into the album). `alive()` is false once
 * the player has left.
 */
export async function finishRound(root, badge, { sticker = true, game = '', praise = null, alive = () => onScreen(root) } = {}) {
  if (!alive()) return;
  sfx.jingle();
  stars(root);
  const spoken = sayFor(praise || randomPraise(game), TIMING.praiseMin, 5000);
  // The star flies to the book while the praise is being said.
  const star = div('flying-star', root);
  star.innerHTML = ICON_ART.star;
  wait(TIMING.praiseMin * 0.6).then(() => (alive() ? floatTo(star, badge, reducedMotion() ? 250 : 700) : null))
    .then(() => { star.remove(); if (alive() && badge.isConnected) badge.bump(); });
  await spoken;
  if (!alive()) return;

  if (sticker) {
    // New friends for the album come in a fixed order; dinosaurs only hatch from eggs.
    const id = pickSticker(NEW_ANIMAL_ORDER, getFound());
    if (id && alive()) {
      addFound(id);
      await showSticker(root, badge, getAnimal(id), true, null, TIMING.stickerMin, alive);
      if (!alive()) return;
    }
  }
  await wait(TIMING.afterReward);
}
