// Animal puzzle: a big picture cut into 2 pieces (later 4) that go into a
// faintly outlined frame, by dragging or by tapping a piece and then its spot.
import { getAnimal } from '../animals.js';
import { pickRandom, pieceCountForWins, pieceGrid, shuffleNotInOrder, shouldSnap, nearestIndex, availableIds, isPortrait, TIMING } from '../logic.js';
import { getCount, bump, getFound } from '../storage.js';
import { animalPicture } from '../picture.js';
import { sfx, say, sayFor, lines, preload } from '../audio.js';
import { finishRound } from '../reward.js';
import { makeDraggable, flyTo, resetOffset } from '../drag.js';
import { div, idleHint, onResize, wait, bounce, pulse, wiggle } from '../ui.js';

export function start({ screen, stage, badge }) {
  let alive = true;
  let busy = false;
  let pieces = [];
  let slots = [];
  let selected = null;
  let animal = null;
  let grid = { cols: 2, rows: 1 };
  let geo = null;
  let recent = [];
  const area = div('puzzle-area', stage);

  const hint = idleHint(screen, () => {
    const p = pieces.find((x) => !x.placed);
    return p ? { el: p.el, to: slots[p.index] } : null;
  });
  const stopResize = onResize(stage, (w, h) => layout(w, h));

  function picture() {
    const img = div('puzzle-img');
    img.style.setProperty('--c', animal.color);
    img.append(animalPicture(animal));
    return img;
  }

  function layout(w, h) {
    if (!animal) return;
    const gap = 28;      // between the frame and the loose pieces
    const SPREAD = 30;   // between loose pieces: at least 16px even with their small tilt
    const portrait = isPortrait(w, h);
    // Landscape: keep pieces 40px from the screen edges (the stage already gives 24px).
    // Portrait: a few px spare at the bottom, so tilted pieces stay 40px clear of the edge.
    const inset = portrait ? 0 : 16;
    const W = w - 2 * inset;
    const H = h - 2 * inset - (portrait ? 8 : 0);
    const sx = SPREAD * (grid.cols - 1);
    const sy = SPREAD * (grid.rows - 1);
    const S = Math.floor(portrait
      ? Math.min(W - sx, (H - gap - sy) / 2)
      : Math.min(H - sy, (W - gap - sx) / 2));
    const frame = portrait
      ? { x: inset + (W - S) / 2, y: inset + (H - 2 * S - gap - sy) / 2 }
      : { x: inset + (W - 2 * S - gap - sx) / 2, y: inset + (H - S) / 2 };
    const tray = portrait
      ? { x: inset + (W - S - sx) / 2, y: frame.y + S + gap }
      : { x: frame.x + S + gap, y: inset + (H - S - sy) / 2 };
    const pw = S / grid.cols;
    const ph = S / grid.rows;
    geo = { S, frame, tray, pw, ph, spread: SPREAD };
    area.style.setProperty('--S', `${S}px`);
    const frameEl = area.querySelector('.frame');
    Object.assign(frameEl.style, { left: `${frame.x}px`, top: `${frame.y}px` });
    slots.forEach((el, i) => {
      Object.assign(el.style, { left: `${(i % grid.cols) * pw}px`, top: `${Math.floor(i / grid.cols) * ph}px`, width: `${pw}px`, height: `${ph}px` });
    });
    pieces.forEach((p) => position(p));
  }

  function position(p) {
    const { frame, tray, pw, ph, spread } = geo;
    const i = p.placed ? p.index : p.spot;
    const base = p.placed ? frame : tray;
    const s = p.placed ? 0 : spread;
    Object.assign(p.el.style, {
      left: `${base.x + (i % grid.cols) * (pw + s)}px`, top: `${base.y + Math.floor(i / grid.cols) * (ph + s)}px`,
      width: `${pw}px`, height: `${ph}px`,
    });
    const inner = p.el.firstChild;
    inner.style.left = `${-(p.index % grid.cols) * pw}px`;
    inner.style.top = `${-Math.floor(p.index / grid.cols) * ph}px`;
  }

  function select(p) {
    if (selected) selected.el.classList.remove('selected');
    selected = p;
    if (p) { p.el.classList.add('selected'); sfx.pick(); }
  }

  async function place(p) {
    if (p.placed || !alive) return;
    busy = true;
    select(null);
    p.placed = true;
    p.el.classList.add('placed');
    p.el.style.rotate = '0deg';
    await flyTo(p.el, slots[p.index], 380);
    if (!alive) return;
    resetOffset(p.el);
    position(p);
    sfx.snap();
    busy = false;
    if (pieces.every((x) => x.placed)) {
      busy = true;
      const frameEl = area.querySelector('.frame');
      frameEl.classList.add('complete');
      await wait(300);
      if (!alive) return;
      bounce(frameEl);
      await sayFor(lines.hello(animal), TIMING.roundEndMin + 500);
      if (!alive) return;
      await finishRound(screen, badge, { game: 'puzzle' });
      if (!alive) return;
      bump('puzzleWins');
      busy = false;
      newRound();
    }
  }

  function slotCenters() {
    return slots.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
  }

  function onDrop(p, point) {
    if (shouldSnap(point, slotCenters(), p.index, 0.9 * Math.min(geo.pw, geo.ph))) { place(p); return true; }
    pulse(slots[p.index]);
    return false;
  }

  function tapFrame(e) {
    if (busy || !alive) return;
    if (!selected) {
      const loose = pieces.filter((x) => !x.placed);
      if (loose.length) wiggle(loose[Math.floor(Math.random() * loose.length)].el);
      return;
    }
    const i = nearestIndex({ x: e.clientX, y: e.clientY }, slotCenters());
    if (i === selected.index) place(selected); else pulse(slots[selected.index]);
  }

  function newRound() {
    if (!alive) return;
    [animal] = pickRandom(availableIds(getFound()), 1, recent).map(getAnimal);
    recent = recent.concat(animal.id).slice(-5);
    preload(lines.hello(animal));
    const count = pieceCountForWins(getCount('puzzleWins'));
    grid = pieceGrid(count);
    selected = null;
    area.replaceChildren();

    const frameEl = div('frame', area);
    const ghost = picture();
    ghost.classList.add('ghost');
    frameEl.append(ghost);
    // Dashed seams drawn once (not one border per slot, which doubled them).
    slots = Array.from({ length: count }, (_, i) => {
      const slot = div('slot', frameEl);
      if (i % grid.cols < grid.cols - 1) slot.classList.add('seam-right');
      if (Math.floor(i / grid.cols) < grid.rows - 1) slot.classList.add('seam-bottom');
      return slot;
    });
    frameEl.addEventListener('pointerdown', tapFrame);

    const order = shuffleNotInOrder([...Array(count).keys()]);
    pieces = order.map((index, spot) => {
      const el = div('piece', area);
      el.append(picture());
      el.style.rotate = `${(spot % 2 ? 1 : -1) * (1.5 + Math.random() * 1.5)}deg`; // 3 degrees at most
      const p = { el, index, spot, placed: false };
      makeDraggable(el, {
        enabled: () => alive && !busy && !p.placed,
        taken: () => p.placed,
        onStart: () => { select(null); sfx.pick(); },
        onTap: () => select(p),
        onDrop: (pt) => onDrop(p, pt),
      });
      return p;
    });
    layout(stage.clientWidth, stage.clientHeight);
    say('intro_puzzle');
    setTimeout(() => alive && hint.show(), 1300);
    hint.reset();
  }

  newRound();
  return () => { alive = false; hint.stop(); stopResize(); };
}
