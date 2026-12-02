// Find the animals: tap the hiding places; an animal pops out, says hello and
// flies into the album. New animals get extra sparkle. While he looks, a hiding
// place sometimes rustles and an ear peeks out; rarely one holds a butterfly
// that flutters off, and its animal sneaks in from the side instead.
import { getAnimal } from '../animals.js';
import { pickRoundAnimals, fitGrid, availableIds, TIMING } from '../logic.js';
import { getFound, addFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { ICON_ART } from '../art.js';
import { sfx, say, sayFor, lines, preload, hasPhrase } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, idleHint, onResize, wait, wiggle, restartClass, flyToBadge } from '../ui.js';

const THEMES = ['bush', 'egg', 'gift', 'cloud'];
const HIDERS = 6;
const MAX_NEW_PER_ROUND = 2;
const SURPRISE_CHANCE = 0.1; // about 1 round in 10 has a butterfly
const TEASE_MS = [3500, 6500]; // a rustle and a peek every few seconds

export function start({ screen, stage, badge }) {
  let round = Math.floor(Math.random() * THEMES.length); // start on a different scene each time
  let teaseTimer = null;
  let busy = false;
  let ending = false;
  let alive = true;
  let hiders = [];
  const area = div('find-area', stage);

  const hint = idleHint(screen, () => {
    const closed = hiders.filter((h) => !h.open);
    return closed.length ? { el: closed[Math.floor(Math.random() * closed.length)].el } : null;
  });
  const stopResize = onResize(stage, (w, h) => {
    // 8 px spare, so a wiggling hiding place never dips into the bottom 40 px.
    const g = fitGrid(HIDERS, w, h - 8, 22);
    const cell = Math.floor(g.cellW);
    area.style.setProperty('--cols', g.cols);
    area.style.setProperty('--cell', `${cell}px`);
    // Put the horizon just above the middle of the first row, so every hiding place stands on grass.
    const firstRowTop = stage.offsetTop + (h - (g.rows * cell + (g.rows - 1) * 22)) / 2;
    screen.style.setProperty('--horizon', `${Math.round(firstRowTop + cell * 0.45)}px`);
  });

  function makeHider(id, theme) {
    const animal = getAnimal(id);
    const el = document.createElement('button');
    el.className = `hider ${theme}`;
    el.setAttribute('aria-label', 'Hiding place');
    const peek = div('peek', el);
    peek.append(animalPicture(animal, { label: false })); // a secret until found
    const cover = div('cover', el);
    const top = div('part top', cover);
    if (theme === 'bush') top.innerHTML = ICON_ART.bush;
    if (theme === 'cloud') top.innerHTML = ICON_ART.cloud;
    div('part bottom', cover);
    const h = { el, peek, animal, open: false, surprise: false };
    // While an animal is being named, other hiding places answer with a little rustle.
    el.addEventListener('pointerdown', () => { if (busy && !h.open && alive) wiggle(el); else open(h); });
    area.append(el);
    return h;
  }

  function newRound() {
    if (!alive) return;
    const theme = THEMES[round++ % THEMES.length];
    screen.dataset.theme = theme;
    area.replaceChildren();
    const ids = pickRoundAnimals(availableIds(getFound()), getFound(), HIDERS, MAX_NEW_PER_ROUND);
    preload(ids.flatMap((id) => [lines.found(getAnimal(id)), ...lines.hello(getAnimal(id))]));
    hiders = ids.map((id) => makeHider(id, theme));
    if (Math.random() < SURPRISE_CHANCE) {
      const h = hiders[Math.floor(Math.random() * hiders.length)];
      h.surprise = true;
      h.el.classList.add('surprise');
      const fly = div('butterfly', h.el);
      fly.innerHTML = ICON_ART.butterfly;
    }
    scheduleTease();
    // Visual cue for the spoken prompt: every hiding place rustles in turn.
    hiders.forEach((h, i) => setTimeout(() => alive && wiggle(h.el), 300 + i * 180));
    say('intro_find');
    hint.reset();
  }

  /** Now and then a closed hiding place rustles and a little bit of its animal peeks out. */
  function scheduleTease() {
    clearTimeout(teaseTimer);
    teaseTimer = setTimeout(() => {
      if (!alive) return;
      const closed = hiders.filter((x) => !x.open && !x.surprise);
      if (!busy && closed.length) {
        const h = closed[Math.floor(Math.random() * closed.length)];
        restartClass(h.el, 'tease', 1600);
        sfx.peek();
      }
      scheduleTease();
    }, TEASE_MS[0] + Math.random() * (TEASE_MS[1] - TEASE_MS[0]));
  }

  /** A copy flies into the book; the animal itself stays sitting in its spot until the round ends. */
  function flyToAlbum(h) {
    flyToBadge(h.peek, badge);
    h.el.classList.add('gone');
  }

  async function open(h) {
    if (busy || h.open || !alive) return;
    busy = true;
    h.open = true;
    h.el.classList.remove('tease'); // a rustle in progress must not hide the animal
    h.el.classList.add('open');
    h.el.setAttribute('aria-label', h.animal.name);
    sfx.pop();
    if (h.surprise) {
      // A butterfly flutters off; then the animal sneaks in from the side.
      h.el.classList.add('fluttering');
      await sayFor('find_butterfly', 1900);
      if (!alive) return;
      h.el.classList.add('sneak');
      await sayFor('find_there', 1000);
      if (!alive) return;
    }
    const isNew = addFound(h.animal.id);
    let line;
    let question = null;
    if (isNew) {
      h.el.classList.add('new');
      sfx.sparkle();
      line = [lines.found(h.animal), lines.sound(h.animal)];
      // Now and then, an open question to talk about together (a tap may interrupt it).
      if (hasPhrase(lines.ask(h.animal)) && Math.random() < 0.35) question = lines.ask(h.animal);
    } else {
      line = lines.hello(h.animal);
    }
    const last = hiders.every((x) => x.open);
    if (last) ending = true;
    // Each animal's name and sound are heard to the end; then the next hiding
    // place can be opened straight away (the question does not hold him up).
    const spoken = sayFor(line, TIMING.findLockMin);
    spoken.then(() => { if (alive && !ending) { busy = false; if (question) say(question); } });
    await Promise.all([wait(TIMING.findStayMin), spoken]);
    if (!alive) return;
    flyToAlbum(h);
    h.flown = true;
    if (last) {
      busy = true;
      await wait(900);
      if (!alive) return;
      await finishRound(screen, badge, { sticker: false, game: 'find' });
      ending = false;
      busy = false;
      newRound();
    }
  }

  newRound();
  return () => { alive = false; clearTimeout(teaseTimer); hint.stop(); stopResize(); };
}
