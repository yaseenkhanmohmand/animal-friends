// Feed the animal: a hungry animal (or dinosaur) and two big foods. Tapping or
// dragging the food it eats gives a happy munch; the other food gets a funny
// shake of the head with eyes shut and a gentle "No, thank you. I like leaves!"
// Never a fail.
import { FOODS, getAnimal } from '../animals.js';
import { pickRoundAnimals, decoyFood, eatsFood, shuffle, availableIds, isPortrait, TIMING } from '../logic.js';
import { getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { FOOD_ART, ICON_ART, drawingSvg } from '../art.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { makeDraggable, flyTo, glideHome } from '../drag.js';
import { div, idleHint, onResize, restartClass, pulse, wiggle } from '../ui.js';

const ANIMALS_PER_ROUND = 3;

export function start({ screen, stage, badge }) {
  let alive = true;
  let busy = false;
  let round = 0;
  let queue = [];
  let animal = null;
  let foods = [];
  let eaterEl = null;
  let recent = [];
  const area = div('feed-area', stage);
  const eaterSpot = div('eater-spot', area);
  const plate = div('plate', area);

  const hint = idleHint(screen, () => {
    const f = foods.find((x) => x.right);
    return f && !busy ? { el: f.el, to: eaterEl } : null;
  }, 6000);
  const stopResize = onResize(stage, (w, h) => {
    const portrait = isPortrait(w, h);
    area.classList.toggle('portrait', portrait);
    const food = portrait ? Math.min((w - 24) / 2, h * 0.3, 190) : Math.min(h / 2 - 12, w * 0.3, 190);
    const eater = portrait ? Math.min(w, h - food - 32) : Math.min(h, w - food - 32);
    area.style.setProperty('--food', `${Math.floor(Math.max(120, food))}px`);
    area.style.setProperty('--eater', `${Math.floor(Math.max(150, eater * 0.92))}px`);
  });

  function showAnimal(first) {
    if (!alive) return;
    animal = getAnimal(queue.shift());
    const decoy = decoyFood(animal, FOODS);
    preload([lines.name(animal), 'feed_ask', lines.eats(animal), lines.likes(animal.food)]);
    eaterSpot.replaceChildren();
    eaterEl = div('eater', eaterSpot);
    eaterEl.style.setProperty('--c', animal.color);
    eaterEl.append(animalPicture(animal));
    div('bleh', eaterEl).innerHTML = ICON_ART.bleh;
    eaterEl.addEventListener('pointerdown', () => {
      if (busy) return;
      wiggle(eaterEl);
      say([lines.name(animal), 'feed_ask']);
    });
    restartClass(eaterEl, 'arrive', 700);

    plate.replaceChildren();
    foods = shuffle([animal.food, decoy]).map((id) => {
      const el = div('food', plate);
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', id);
      el.innerHTML = FOOD_ART[id];
      const f = { id, el, right: eatsFood(animal, id) };
      makeDraggable(el, {
        enabled: () => alive && !busy,
        onTap: () => offer(f),
        onDrop: (pt) => {
          const r = eaterEl.getBoundingClientRect();
          const near = pt.x > r.left - 30 && pt.x < r.right + 30 && pt.y > r.top - 30 && pt.y < r.bottom + 30;
          if (!near) return false;
          offer(f, true);
          return f.right;
        },
      });
      return f;
    });
    say(first ? ['intro_feed', lines.name(animal), 'feed_ask'] : [lines.name(animal), 'feed_ask']);
    hint.reset();
  }

  async function offer(f, dropped = false) {
    if (busy || !alive) return;
    busy = true;
    if (f.right) {
      // Only the food itself flies to the mouth; its card fades away.
      f.el.classList.add('serving');
      foods.forEach((x) => { if (x !== f) x.el.classList.add('cleared'); });
      await flyTo(f.el, eaterEl, dropped ? 250 : 450);
      if (!alive) return;
      f.el.classList.add('eaten');
      restartClass(eaterEl, 'munch', 1000);
      sfx.munch();
      await sayFor([Math.random() < 0.5 ? 'yum_1' : 'yum_2', lines.eats(animal)], TIMING.feedMin);
      if (!alive) return;
      if (queue.length) { busy = false; showAnimal(false); return; }
      await finishRound(screen, badge, { game: 'feed' });
      round++;
      newRound();
    } else {
      // The funny "no": eyes shut, a shake of the head, the food goes back. Then point at the right one.
      if (!dropped) {
        await flyTo(f.el, eaterEl, 380);
        if (!alive) return;
      }
      eaterEl.classList.add('yuck');
      const pic = eaterEl.querySelector('.pic');
      const drawn = pic && pic.querySelector('svg') ? pic.innerHTML : null; // not when a real picture is used
      if (drawn) pic.innerHTML = drawingSvg(animal.id, 'fill', [], { eyes: 'closed' });
      restartClass(eaterEl, 'shake', 900);
      glideHome(f.el);
      await sayFor(lines.likes(animal.food), 1400);
      if (!alive) return;
      eaterEl.classList.remove('yuck');
      if (drawn && pic.isConnected) pic.innerHTML = drawn;
      const right = foods.find((x) => x.right);
      pulse(right && right.el);
      busy = false;
    }
  }

  function newRound() {
    if (!alive) return;
    busy = false;
    // Familiar faces, with one new one now and then (dinosaurs once they have hatched).
    queue = pickRoundAnimals(availableIds(getFound()).filter((id) => !recent.includes(id)), getFound(), ANIMALS_PER_ROUND, 1);
    recent = queue.slice();
    showAnimal(round === 0);
  }

  newRound();
  setTimeout(() => alive && hint.show(), 2500);
  return () => { alive = false; hint.stop(); stopResize(); };
}
