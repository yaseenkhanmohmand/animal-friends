// Peekaboo windows: a house with four big windows. One animal at a time peeks
// out and stays for a good few seconds; tapping it makes it pop out happily
// and say hello. Being slow or tapping an empty window is fine: the animal
// simply comes back later. About five catches end the round.
import { getAnimal } from '../animals.js';
import { availableIds, pickRoundAnimals, pickWindow, nextPeeker, isPortrait, PEEK_MS, PEEK_GAP_MS, CATCHES_PER_ROUND, TIMING } from '../logic.js';
import { getFound, addFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, idleHint, onResize, wait, restartClass } from '../ui.js';

const WINDOWS = 4;

export function start({ screen, stage, badge }) {
  let alive = true;
  let queue = [];
  let caught = [];
  let current = null;   // { win, id, done(), timer }
  let lastWin = -1;
  let lastIndex = -1;
  let ending = false;
  let windows = [];
  const area = div('peek-area', stage);
  const house = div('house', area);
  div('roof', house);
  div('chimney', house);
  const wall = div('wall', house);

  const hint = idleHint(screen, () => (current && !current.caught ? { el: windows[current.win].el } : null), 3000);
  const stopResize = onResize(stage, (w, h) => {
    // Windows as big as the space allows (at least 120px where it fits).
    const roof = isPortrait(w, h) ? Math.min(70, h * 0.14) : Math.min(40, h * 0.11);
    const pad = 16; // at least 16px between windows
    // (The 12px is the sill below the bottom windows.)
    const win = Math.floor(Math.max(96, Math.min((w - pad * 3) / 2, (h - roof - pad * 3 - 12) / 2, 220)));
    area.style.setProperty('--pad', `${pad}px`);
    area.style.setProperty('--win', `${win}px`);
    area.style.setProperty('--roof', `${Math.floor(roof)}px`);
  });

  windows = Array.from({ length: WINDOWS }, (_, i) => {
    const el = document.createElement('button');
    el.className = 'window';
    el.setAttribute('aria-label', 'Window');
    const glass = div('glass', el);
    const peeker = div('peeker', glass);
    div('curtain left', el);
    div('curtain right', el);
    div('sill', el);
    const w = { el, glass, peeker, i };
    el.addEventListener('pointerdown', () => tapWindow(w));
    wall.append(el);
    return w;
  });

  function tapWindow(w) {
    if (!alive) return;
    if (current && current.win === w.i && !current.caught && !ending) catchIt();
    else { restartClass(w.el, 'rustle', 700); sfx.flip(); } // empty window: just a little curtain flutter
  }

  async function catchIt() {
    const c = current;
    c.caught = true;
    clearTimeout(c.timer);
    const w = windows[c.win];
    const animal = getAnimal(c.id);
    caught.push(c.id);
    w.el.classList.add('caught');
    restartClass(w.el, 'bounce', 900);
    sfx.pop();
    const isNew = addFound(animal.id);
    if (isNew) { sfx.sparkle(); w.el.classList.add('new'); }
    // It stays up, happy, until its whole line has been said.
    await sayFor(isNew ? ['peekaboo', lines.found(animal), lines.sound(animal)] : ['peekaboo', ...lines.hello(animal)], TIMING.peekCatchMin);
    if (!alive) return;
    w.el.classList.remove('caught', 'new', 'peeking');
    c.done();
  }

  /** One peek: shows the next animal in a new window until caught or its time is up. */
  function peek() {
    return new Promise((resolve) => {
      lastIndex = nextPeeker(queue, caught, lastIndex);
      const id = queue[lastIndex];
      const win = pickWindow(WINDOWS, lastWin);
      lastWin = win;
      const w = windows[win];
      w.peeker.replaceChildren(animalPicture(getAnimal(id)));
      w.el.classList.add('peeking');
      sfx.peek();
      current = { win, id, caught: false, done: resolve };
      current.timer = setTimeout(() => {
        if (!current || current.caught || !alive) return;
        w.el.classList.remove('peeking'); // ducks down; it will come back
        resolve();
      }, PEEK_MS);
    });
  }

  async function play(first = false) {
    while (alive && caught.length < CATCHES_PER_ROUND) {
      await peek();
      current = null;
      if (!alive) return;
      await wait(first ? 300 : PEEK_GAP_MS);
      first = false;
    }
    if (!alive) return;
    ending = true;
    await finishRound(screen, badge, { sticker: false, game: 'peekaboo' });
    newRound();
  }

  function newRound() {
    if (!alive) return;
    ending = false;
    caught = [];
    lastIndex = -1;
    queue = pickRoundAnimals(availableIds(getFound()), getFound(), CATCHES_PER_ROUND, 1);
    preload(queue.flatMap((id) => [lines.found(getAnimal(id)), ...lines.hello(getAnimal(id))]));
    say('intro_peekaboo');
    hint.reset();
    // Someone is already peeking out when the house appears.
    setTimeout(() => alive && play(true), 250);
  }

  newRound();
  return () => { alive = false; if (current) clearTimeout(current.timer); hint.stop(); stopResize(); };
}
