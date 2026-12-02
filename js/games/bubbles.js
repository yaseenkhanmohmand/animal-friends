// Pop the bubbles: big, slow bubbles float up with animals inside. Tap to pop.
// No score, no timer. Rounds alternate: free popping, then a listening round
// ("Pop the bubble with the duck!") with the duck also shown big on screen and
// a soft ring on its bubbles, so it works with the sound off. Popping any other
// bubble is still fine.
import { getAnimal } from '../animals.js';
import { pickRandom, isListeningRound, shouldSpawnTarget, bubbleSlot, availableIds, TARGETS_PER_LISTENING_ROUND, TIMING } from '../logic.js';
import { getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, idleHint, onResize, restartClass } from '../ui.js';

const POPS_PER_ROUND = 8;
const MIN_BUBBLES = 3;
const MAX_BUBBLES = 5;
const RISE_S = 13;   // every bubble rises at the same speed, so bubbles in a lane never catch up
const BELOW = 40;    // bubbles start below the stage, at the screen's bottom edge

export function start({ screen, stage, badge }) {
  let alive = true;
  let paused = false;         // the reward is playing
  let ending = false;         // a round is ending (guards against a second reward)
  let pops = 0;               // pops in this free round
  let round = 0;
  let target = null;          // listening round: the animal to find
  let targetHits = 0;
  let switching = false;      // between one target and the next
  let sinceTarget = 0;
  let recentTargets = [];
  let recent = [];
  let lastLane = -1;
  const cue = div('bubble-cue', screen);
  cue.setAttribute('aria-hidden', 'true');
  let w = 0;
  let h = 0;
  let size = 140;
  const live = new Set();

  const pool = () => availableIds(getFound());

  const hint = idleHint(screen, () => {
    const s = stage.getBoundingClientRect();
    const visible = [...live].filter((b) => {
      const r = b.el.getBoundingClientRect();
      return r.top > s.top + h * 0.1 && r.bottom < s.bottom - 10;
    });
    const pick = target ? visible.find((b) => b.animal.id === target.id) : visible[0];
    return pick ? { el: pick.el } : null;
  });

  const stopResize = onResize(stage, (sw, sh) => {
    const first = !w;
    const big = Math.abs(sw - w) > 40 || Math.abs(sh - h) > 40;
    w = sw; h = sh;
    size = Math.round(Math.max(120, Math.min(210, Math.min(w, h) * 0.36)));
    // Rotated or resized a lot: the old bubbles no longer fit, so they float
    // away and fresh ones start (the listening target comes back too).
    if (!first && big) {
      for (const b of [...live]) fadeAway(b);
      seed();
    }
  });

  function pickId() {
    const ids = pool();
    if (!target) return pickRandom(ids, 1, recent)[0];
    const onScreen = [...live].filter((b) => b.animal.id === target.id).length;
    if (shouldSpawnTarget(onScreen, sinceTarget)) { sinceTarget = 0; return target.id; }
    sinceTarget++;
    return pickRandom(ids.filter((id) => id !== target.id), 1, recent)[0];
  }

  /** Lanes still busy: a bubble in that lane has not yet risen clear of the bottom. */
  function busyLanes() {
    const s = stage.getBoundingClientRect();
    return [...live].filter((b) => b.el.getBoundingClientRect().top > s.top + h - size * 0.9).map((b) => b.lane);
  }

  function spawn(head = 0, forceId = null) {
    if (!alive || live.size >= MAX_BUBBLES || !w) return;
    // Lanes take turns, so bubbles spread across the screen instead of stacking
    // on one side. No free lane: no bubble (never one off-screen); the animal to
    // listen for tries again in a moment.
    const slot = bubbleSlot(w, size, lastLane, head ? [] : busyLanes());
    if (!slot) {
      if (forceId && target && forceId === target.id) setTimeout(() => alive && target && target.id === forceId && spawn(head, forceId), 500);
      return;
    }
    const { lane, x } = slot;
    lastLane = lane;
    const id = forceId || pickId();
    recent = recent.concat(id).slice(-6);
    const animal = getAnimal(id);
    preload([lines.name(animal)]);
    const el = div('bubble', stage);
    if (target && id === target.id) {
      el.classList.add('is-target');
      restartClass(cue, 'bounce', 900); // the picture at the top nods: here it comes
    }
    Object.assign(el.style, { left: `${x}px`, top: `${h + BELOW}px`, width: `${size}px`, height: `${size}px` });
    const sway = div('bubble-sway', el);
    sway.style.animationDuration = `${3 + Math.random() * 2}s`;
    sway.append(animalPicture(animal));
    div('bubble-skin', sway);
    const b = { el, animal, lane, popped: false, rise: null };
    live.add(b);
    // Rises until its top reaches the top of the play area, fading out at the
    // end, so it never drifts under the corner buttons. Driven by the Web
    // Animations API (not a CSS class), so a hint's wiggle can never replace it.
    try {
      b.rise = el.animate(
        [{ transform: 'translateY(0)', opacity: 1 }, { opacity: 1, offset: 0.9 }, { transform: `translateY(${-(h + BELOW)}px)`, opacity: 0 }],
        { duration: RISE_S * 1000, delay: -head * RISE_S * 1000, easing: 'linear', fill: 'forwards' });
      b.rise.finished.then(() => { if (!b.popped) { live.delete(b); el.remove(); } }).catch(() => {});
    } catch {
      setTimeout(() => { if (!b.popped) { live.delete(b); el.remove(); } }, RISE_S * 1000);
    }
    el.addEventListener('pointerdown', (e) => pop(b, e));
  }

  function fadeAway(b) {
    live.delete(b);
    b.popped = true;
    b.el.classList.add('fading');
    setTimeout(() => b.el.remove(), 500);
  }

  /** A few bubbles already part-way up, so there is something to tap at once. */
  function seed() {
    spawn(0.5);
    spawn(0.32);
    spawn(0.14, target ? target.id : null);
  }

  /** Taps in the bottom band (where wrists rest) or above the play area do not pop. */
  function inPlayArea(e) {
    const s = stage.getBoundingClientRect();
    return e.clientY <= s.bottom && e.clientY >= s.top;
  }

  function burst(b) {
    if (b.rise) b.rise.pause(); // it stays where it was popped
    b.el.classList.add('popped');
    for (let i = 0; i < 6; i++) {
      const d = div('drop', b.el);
      d.style.setProperty('--a', `${i * 60 + 20}deg`);
    }
    sfx.pop();
    setTimeout(() => b.el.remove(), 1100);
  }

  async function pop(b, e) {
    if (b.popped || !alive || (e && !inPlayArea(e))) return;
    b.popped = true;
    live.delete(b);
    burst(b);
    // During the reward, or while the found line plays, pops are quiet and do
    // not count, so nothing is cut off and every round needs its full pops.
    if (paused || ending || switching) return;
    if (target) {
      if (b.animal.id !== target.id) { say(lines.name(b.animal)); return; } // any bubble is fine
      switching = true;
      sfx.chime();
      restartClass(cue, 'bounce', 900);
      targetHits++;
      const line = ['pop_found', ...lines.hello(b.animal)];
      if (targetHits < TARGETS_PER_LISTENING_ROUND) {
        await sayFor(line, TIMING.targetSwitchMin);
        switching = false;
        if (alive && target) newTarget();
        return;
      }
      ending = true;
      await sayFor(line, TIMING.roundEndMin);
      switching = false;
      if (alive) await endRound('listen');
      return;
    }
    pops++;
    if (pops < POPS_PER_ROUND) { say(lines.name(b.animal)); return; }
    // The last pop: its name is heard, then the reward.
    ending = true;
    await sayFor(lines.name(b.animal), 500);
    if (alive) await endRound('bubbles');
  }

  async function endRound(game) {
    paused = true;
    target = null;
    live.forEach((b) => b.el.classList.remove('is-target'));
    cue.classList.remove('on');
    await finishRound(screen, badge, { game });
    if (!alive) return;
    pops = 0;
    paused = false;
    ending = false;
    round++;
    if (isListeningRound(round)) startListening();
  }

  /** Listening round: a familiar animal (when there are some) to look and listen for. */
  function newTarget() {
    const found = getFound();
    const ids = found.length >= 3 ? found : pool();
    const [id] = pickRandom(ids, 1, recentTargets.concat(target ? target.id : []));
    recentTargets = recentTargets.concat(id).slice(-4);
    target = getAnimal(id);
    sinceTarget = 0;
    live.forEach((b) => b.el.classList.toggle('is-target', b.animal.id === id));
    preload([lines.pop(target), 'pop_found', ...lines.hello(target)]);
    cue.replaceChildren(animalPicture(target));
    cue.style.setProperty('--c', target.color);
    cue.classList.add('on');
    restartClass(cue, 'bounce', 900);
    say(lines.pop(target));
    // Make sure one is on its way up soon.
    if (![...live].some((b) => b.animal.id === target.id)) setTimeout(() => alive && target && spawn(0.15, target.id), 600);
    hint.reset();
  }

  function startListening() {
    targetHits = 0;
    newTarget();
  }

  seed();
  const timer = setInterval(() => {
    if (paused || document.hidden) return;
    // In a listening round the animal to pop is always on its way up.
    if (target && ![...live].some((b) => b.animal.id === target.id)) spawn(0, target.id);
    else if (live.size < MIN_BUBBLES || Math.random() < 0.35) spawn();
  }, 1800);
  say('intro_bubbles');
  setTimeout(() => alive && hint.show(), 1200);

  return () => { alive = false; clearInterval(timer); hint.stop(); stopResize(); cue.remove(); };
}
