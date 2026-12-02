// Renders an animal. Uses assets/animals/<id>.png for the ids listed in
// assets/animals/index.json (a plain JSON list such as ["lion", "cow"]) and the
// app's own flat drawing (js/art.js) for everything else, so real art can be
// added later without code changes. One small request at start, no probing.
import { drawingSvg } from './art.js';

let available = Promise.resolve(new Set());

/** Loads the list of real pictures once (a missing or broken list means none). */
export function checkPictures() {
  available = fetch('assets/animals/index.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => new Set(Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []))
    .catch(() => new Set());
  return available;
}

/**
 * Returns a square element showing the animal, filling its parent.
 * `shadow: true` draws it as a silhouette. `label: false` hides it from screen
 * readers (for example on a face-down card).
 */
export function animalPicture(animal, { shadow = false, label = true } = {}) {
  const el = document.createElement('div');
  el.className = 'pic' + (shadow ? ' shadow' : '');
  el.dataset.animal = animal.id;
  el.innerHTML = drawingSvg(animal.id);
  if (label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', animal.name);
  } else el.setAttribute('aria-hidden', 'true');
  available.then((ids) => {
    if (!ids.has(animal.id)) return;
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.onload = () => el.replaceChildren(img);
    img.src = `assets/animals/${animal.id}.png`;
  });
  return el;
}
