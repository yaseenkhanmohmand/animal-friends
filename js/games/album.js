// My animals: a calm field guide of the animals he has found. There is no grid
// of grey "still to collect" silhouettes: after the found animals come at most
// two soft patches of grass with footprints, hinting that more friends are out
// there. Dinosaurs and the pteranodon live on their own Dino Valley pages.
// Tapping an animal opens a big page that says its name, sound and feature and
// shows what it eats. Big arrows at the sides turn the pages.
import { ANIMALS, getAnimal, isPrehistoric } from '../animals.js';
import { fitGrid, paginate, isPortrait } from '../logic.js';
import { getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { FOOD_ART, ICON_ART } from '../art.js';
import { sfx, say, lines, stopVoice } from '../audio.js';
import { div, onResize, bounce, restartClass, chevron } from '../ui.js';

const MAX_HINT_SLOTS = 2;

// Dino Valley scenery (behind the cards): the volcano from js/art.js and a ground band with ferns.
const GRASS = `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="#9FD3B4"><rect x="14" y="52" width="10" height="40" rx="5" transform="rotate(-14 19 72)"/><rect x="28" y="40" width="10" height="52" rx="5" transform="rotate(-5 33 66)"/><rect x="62" y="40" width="10" height="52" rx="5" transform="rotate(6 67 66)"/><rect x="76" y="50" width="10" height="42" rx="5" transform="rotate(15 81 71)"/></g><g fill="#C9AE8E" opacity=".75"><g transform="translate(40 52) scale(.2)">${ICON_ART.paw.replace(/<\/?svg[^>]*>/g, '').replace('currentColor', '#C9AE8E')}</g><g transform="translate(46 30) scale(.16) rotate(15)">${ICON_ART.paw.replace(/<\/?svg[^>]*>/g, '').replace('currentColor', '#C9AE8E')}</g></g></svg>`;

export function start({ stage, screen }) {
  const found = new Set(getFound());
  const inOrder = (list) => getFound().map(getAnimal).filter((a) => list.includes(a)); // the order he found them
  const animals = ANIMALS.filter((a) => !isPrehistoric(a));
  const valley = ANIMALS.filter(isPrehistoric);
  const hintSlots = (list) => Array.from({ length: Math.min(MAX_HINT_SLOTS, list.filter((a) => !found.has(a.id)).length) }, () => null);
  // Cells: an animal, or null for a "more to find" patch of grass.
  const animalCells = inOrder(animals).concat(hintSlots(animals));
  const valleyCells = inOrder(valley).concat(hintSlots(valley));

  let perPage = 4;
  let PAGES = [];
  let valleyFrom = 0;
  let page = 0;
  let guide = null;

  const wrap = div('album', stage);
  const prev = arrow('prev', chevron('left'), -1);
  const grid = div('album-grid', wrap);
  const next = arrow('next', chevron('right'), 1);
  const dots = div('album-dots', wrap);
  const volcano = div('volcano', wrap);
  volcano.innerHTML = ICON_ART.volcano;
  const ground = div('valley-ground', screen || stage);
  ground.innerHTML = `<span class="vg-fern vg-fern1">${ICON_ART.fern}</span><span class="vg-fern vg-fern2">${ICON_ART.fern}</span>`;
  wrap.prepend(prev);

  function arrow(cls, symbol, step) {
    const btn = document.createElement('button');
    btn.className = `round-arrow album-arrow ${cls}`;
    btn.setAttribute('aria-label', step < 0 ? 'Previous page' : 'Next page');
    btn.innerHTML = symbol;
    btn.addEventListener('pointerdown', () => {
      const to = page + step;
      if (to < 0 || to >= PAGES.length) return;
      page = to;
      sfx.flip();
      render(step);
    });
    wrap.append(btn);
    return btn;
  }

  /** Pages of cells; a page holding only "more to find" patches is dropped (unless it is the only one). */
  function pagesOf(cells) {
    const pages = cells.length ? paginate(cells, perPage) : [];
    if (pages.length > 1 && pages[pages.length - 1].every((c) => !c)) pages.pop();
    return pages;
  }

  function paginateAll() {
    const a = pagesOf(animalCells);
    const v = pagesOf(valleyCells);
    PAGES = a.concat(v);
    valleyFrom = a.length;
    page = Math.min(page, PAGES.length - 1);
  }

  function render(step = 0) {
    grid.replaceChildren();
    grid.classList.remove('from-left', 'from-right');
    if (step) { void grid.offsetWidth; grid.classList.add(step > 0 ? 'from-right' : 'from-left'); }
    const inValley = page >= valleyFrom;
    if (screen) screen.dataset.valley = inValley ? 'yes' : 'no';
    if (screen) screen.dataset.empty = found.size ? 'no' : 'yes';
    wrap.classList.toggle('valley', inValley);
    prev.classList.toggle('hidden', page === 0);
    next.classList.toggle('hidden', page === PAGES.length - 1);
    PAGES[page].forEach((animal) => {
      const cell = document.createElement('button');
      if (!animal) {
        cell.className = 'album-cell more';
        cell.setAttribute('aria-label', 'More animals to find');
        cell.innerHTML = inValley ? ICON_ART.fern : GRASS;
        cell.addEventListener('pointerdown', () => { restartClass(cell, 'wiggle', 1300); say('intro_album_empty'); });
      } else {
        cell.className = 'album-cell found';
        cell.style.setProperty('--c', animal.color);
        cell.setAttribute('aria-label', animal.name);
        cell.append(animalPicture(animal));
        cell.addEventListener('pointerdown', () => { sfx.pop(); bounce(cell); openGuide(animal); });
      }
      grid.append(cell);
    });
    dots.replaceChildren(...PAGES.map((_, i) => div(`dot${i === page ? ' on' : ''}${i >= valleyFrom ? ' dino' : ''}`)));
  }

  /** The big field-guide page for one animal: name, sound, feature, food. */
  function openGuide(animal) {
    closeGuide();
    const opened = Date.now();
    guide = div('guide', screen || stage);
    wrap.classList.add('guide-open'); // the book's arrows step aside; the house stays usable
    guide.setAttribute('role', 'dialog');
    guide.setAttribute('aria-label', animal.name);
    const card = div('guide-card', guide);
    card.style.setProperty('--c', animal.color);
    const pic = div('guide-pic', card);
    pic.append(animalPicture(animal));
    const name = div('guide-name', card);
    name.textContent = animal.name[0].toUpperCase() + animal.name.slice(1);
    const food = document.createElement('button');
    food.className = 'guide-food';
    food.setAttribute('aria-label', `Eats ${animal.food}`);
    food.innerHTML = FOOD_ART[animal.food];
    card.append(food);
    const back = document.createElement('button');
    back.className = 'round-arrow guide-back';
    back.setAttribute('aria-label', 'Back to the book');
    back.innerHTML = chevron('left');
    guide.append(back);

    say([lines.found(animal), lines.sound(animal), lines.eats(animal)]);
    pic.addEventListener('pointerdown', (e) => { e.stopPropagation(); bounce(pic); say(lines.hello(animal)); });
    // The food: the animal leans in and munches.
    food.addEventListener('pointerdown', (e) => { e.stopPropagation(); bounce(food); restartClass(pic, 'munch', 1000); sfx.munch(); say(lines.eats(animal)); });
    back.addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx.flip(); closeGuide(); });
    // Tapping around the card also goes back (not straight away, so the opening tap does not close it).
    guide.addEventListener('pointerdown', (e) => {
      if (e.target === guide && Date.now() - opened > 700) { sfx.flip(); closeGuide(); }
    });
  }

  function closeGuide() {
    if (!guide) return;
    stopVoice(); // the card's words stop with it
    wrap.classList.remove('guide-open');
    const g = guide;
    guide = null;
    g.classList.add('closing');
    setTimeout(() => g.remove(), 200);
  }

  const stopResize = onResize(stage, (w, h) => {
    const portrait = isPortrait(w, h);
    wrap.classList.toggle('portrait', portrait);
    // Portrait: four big cards a page (six on tall phones), arrows in the bottom row. Landscape: four, arrows at the sides.
    const was = perPage;
    perPage = portrait ? (h / w > 1.75 ? 6 : 4) : 4;
    const g = portrait ? fitGrid(perPage, w, h - 88 - 16, 16) : fitGrid(perPage, w - 2 * (88 + 20), h - 34, 16);
    grid.style.setProperty('--cols', g.cols);
    grid.style.setProperty('--cell', `${Math.floor(g.cellW)}px`);
    if (was !== perPage || !PAGES.length) {
      const first = PAGES.length ? PAGES[page][0] : null;
      paginateAll();
      if (first) page = Math.max(0, PAGES.findIndex((p) => p.includes(first)));
      render();
    }
  });

  say(found.size ? 'intro_album' : 'intro_album_empty');
  return () => { stopResize(); if (guide) guide.remove(); ground.remove(); };
}
