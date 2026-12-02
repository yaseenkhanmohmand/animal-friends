// Shadow match: put each animal on its shadow, by dragging or by tapping the
// animal and then the shadow. Snapping is generous; misses glide home.
import { getAnimal } from '../animals.js';
import { pickDistinctLooks, derange, shouldSnap, nearestIndex, availableIds, isPortrait, TIMING } from '../logic.js';
import { getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { makeDraggable, flyTo, resetOffset, centerOf } from '../drag.js';
import { div, idleHint, onResize, bounce, pulse, wiggle, wait } from '../ui.js';

const COUNT = 3;

export function start({ screen, stage, badge }) {
  let alive = true;
  let busy = false;
  let tokens = [];
  let targets = [];
  let selected = null;
  let recent = [];
  let size = 120;
  let naming = Promise.resolve(); // the chosen animal's name, while it is said
  const area = div('shadow-area', stage);
  const targetCol = div('lane targets', area);
  const homeCol = div('lane spots', area);

  const hint = idleHint(screen, () => {
    const t = tokens.find((x) => !x.done);
    return t ? { el: t.el, to: targetFor(t).el } : null;
  });
  const stopResize = onResize(stage, (w, h) => {
    const gap = 18;
    const portrait = isPortrait(w, h);
    area.classList.toggle('portrait', portrait);
    // 32px between the animals and the shadows, so a near miss never lands on the wrong one.
    // (8 px spare, so a wiggling token never dips into the bottom 40 px.)
    size = portrait
      ? Math.min((w - 32) / 2, (h - 8 - gap * 2) / 3)
      : Math.min((w - gap * 2) / 3, (h - 8 - 32) / 2);
    area.style.setProperty('--s', `${Math.floor(size)}px`);
  });

  const targetFor = (t) => targets.find((x) => x.id === t.id);

  function select(t) {
    if (selected) selected.el.classList.remove('selected');
    selected = t;
    if (t) { t.el.classList.add('selected'); sfx.pick(); naming = say(lines.name(t.animal)); }
  }

  async function place(t) {
    if (t.done || !alive) return;
    const target = targetFor(t);
    busy = true;
    select(null);
    t.done = true;
    await Promise.all([flyTo(t.el, target.el), Promise.race([naming, wait(1200)])]);
    if (!alive) return;
    target.el.append(t.el);
    resetOffset(t.el);
    target.el.classList.add('done');
    sfx.snap();
    bounce(t.el);
    if (!tokens.every((x) => x.done)) { say(lines.hello(t.animal)); busy = false; return; }
    // The last one: its name and sound are heard to the end, then the reward.
    await sayFor(lines.hello(t.animal), TIMING.roundEndMin);
    if (!alive) return;
    await finishRound(screen, badge, { game: 'shadow' });
    if (!alive) return;
    busy = false;
    newRound();
  }

  function onDrop(t, point) {
    const open = targets.filter((x) => !x.done);
    const centers = open.map((x) => centerOf(x.el));
    const correct = open.indexOf(targetFor(t));
    if (shouldSnap(point, centers, correct, size * 1.1)) { place(t); return true; }
    const near = nearestIndex(point, centers, size * 1.1);
    if (near >= 0) redirect(open[near], t);
    else pulse(targetFor(t).el); // gently show where it goes
    return false;
  }

  /** Wrong shadow: a gentle redirect, never a "no". */
  function redirect(target, t) {
    say([lines.thats(getAnimal(target.id)), lines.where(t.animal)]);
    pulse(targetFor(t).el);
  }

  function newRound() {
    if (!alive) return;
    // Never two look-alike silhouettes (bear, panda, tiger, koala, mouse) in one round.
    const ids = pickDistinctLooks(availableIds(getFound()), COUNT, recent);
    recent = ids;
    preload(ids.flatMap((id) => lines.hello(getAnimal(id))));
    selected = null;
    targetCol.replaceChildren();
    homeCol.replaceChildren();
    // No animal sits right beside its own shadow, so a near miss is not a give-away.
    targets = derange(ids).map((id) => {
      const el = div('target', targetCol);
      el.append(animalPicture(getAnimal(id), { shadow: true }));
      const target = { id, el };
      el.addEventListener('pointerdown', () => tapTarget(target));
      return target;
    });
    tokens = ids.map((id) => {
      const spot = div('spot', homeCol);
      const el = div('token', spot);
      const t = { id, el, animal: getAnimal(id), done: false };
      el.append(animalPicture(t.animal));
      makeDraggable(el, {
        enabled: () => alive && !busy && !t.done,
        taken: () => t.done,
        onStart: () => { select(null); sfx.pick(); },
        onTap: () => select(t),
        onDrop: (p) => onDrop(t, p),
      });
      return t;
    });
    say('intro_shadow');
    setTimeout(() => alive && hint.show(), 1300);
    hint.reset();
  }

  function tapTarget(target) {
    if (busy || !alive || target.el.classList.contains('done')) return;
    if (selected && selected.id === target.id) { place(selected); return; }
    if (selected) { redirect(target, selected); return; }
    // Nothing chosen yet: wiggle the animal that belongs to this shadow.
    const owner = tokens.find((x) => x.id === target.id);
    if (owner) wiggle(owner.el);
  }

  newRound();
  return () => { alive = false; hint.stop(); stopResize(); };
}
