// Matching pairs: flip two cards; matching animals stay up. Starts with 2 pairs,
// grows to 3 then 4. A mismatch just flips back quietly.
import { getAnimal } from '../animals.js';
import { pickRandom, makePairCards, isMatch, pairCountForWins, fitGrid, availableIds, TIMING } from '../logic.js';
import { getCount, bump, getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { ICON_ART } from '../art.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { div, idleHint, onResize, wait, bounce, pulse } from '../ui.js';

export function start({ screen, stage, badge }) {
  let alive = true;
  let cards = [];
  let first = null;
  let busy = false;
  let recent = [];
  const area = div('pairs-area', stage);

  const hint = idleHint(screen, () => {
    const down = cards.filter((c) => !c.up);
    return down.length ? { el: down[Math.floor(Math.random() * down.length)].el } : null;
  });
  const stopResize = onResize(stage, (w, h) => layout(w, h));

  function layout(w, h) {
    if (!cards.length) return;
    const g = fitGrid(cards.length, w, h, 16, 0.8);
    // Let cards grow a little taller when there is room, so no wide empty bands are left.
    const ch = Math.max(g.cellH, Math.min(g.cellW / 0.66, (h - 16 * (g.rows - 1)) / g.rows));
    area.style.setProperty('--cols', g.cols);
    area.style.setProperty('--cw', `${Math.floor(g.cellW)}px`);
    area.style.setProperty('--ch', `${Math.floor(ch)}px`);
  }

  function makeCard(card) {
    const animal = getAnimal(card.id);
    const el = document.createElement('button');
    el.className = 'card';
    el.setAttribute('aria-label', 'Card, face down');
    const inner = div('card-inner', el);
    const back = div('card-face card-back', inner);
    back.innerHTML = ICON_ART.paw;
    const front = div('card-face card-front', inner);
    front.style.setProperty('--c', animal.color);
    front.setAttribute('aria-hidden', 'true'); // the animal stays a secret until it is turned over
    front.append(animalPicture(animal, { label: false }));
    const c = { ...card, el, animal, up: false };
    el.addEventListener('pointerdown', () => flip(c));
    area.append(el);
    return c;
  }

  function newRound() {
    if (!alive) return;
    const ids = pickRandom(availableIds(getFound()), pairCountForWins(getCount('pairsWins')), recent);
    recent = ids;
    preload(ids.flatMap((id) => lines.hello(getAnimal(id))));
    area.replaceChildren();
    first = null;
    cards = makePairCards(ids).map(makeCard);
    layout(stage.clientWidth, stage.clientHeight);
    say('intro_pairs');
    setTimeout(() => alive && hint.show(), 1200);
    hint.reset();
  }

  async function flip(c) {
    if (busy || c.up || !alive) return;
    c.up = true;
    c.el.classList.add('up');
    c.el.setAttribute('aria-label', `${c.animal.name} card`);
    sfx.flip();
    const named = say(lines.name(c.animal));
    if (!first) { first = c; return; }

    const a = first;
    first = null;
    busy = true;
    if (isMatch(a, c)) {
      // The second card's name is heard first, then the happy match.
      await Promise.all([wait(450), Promise.race([named, wait(1500)])]);
      if (!alive) return;
      sfx.chime();
      [a, c].forEach((x) => { x.el.classList.add('matched'); bounce(x.el); });
      const done = cards.every((x) => x.up);
      if (!done) { say(lines.hello(a.animal)); busy = false; return; }
      // The last pair: its name and sound are heard to the end, then the reward.
      await sayFor(lines.hello(a.animal), TIMING.roundEndMin);
      if (!alive) return;
      await finishRound(screen, badge, { game: 'pairs' });
      if (!alive) return;
      bump('pairsWins');
      busy = false;
      newRound();
    } else {
      await wait(1100);
      if (!alive) return;
      [a, c].forEach((x) => { x.up = false; x.el.classList.remove('up'); x.el.setAttribute('aria-label', 'Card, face down'); });
      // No error sound. Gently pulse where the first card's twin is hiding.
      const twin = cards.find((x) => x.id === a.id && x !== a && !x.up);
      setTimeout(() => alive && pulse(twin && twin.el), 400);
      busy = false;
    }
  }

  newRound();
  return () => { alive = false; hint.stop(); stopResize(); };
}
