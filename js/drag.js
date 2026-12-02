// Pointer-events drag helper. Only one finger drags at a time across the whole
// app; any other finger (or a resting palm) is ignored, so it cannot break a drag.
let activePointer = null;
let activeEnd = null; // ends the drag in progress (as cancelled)

// A window-level safety net: if the dragged element was moved or removed from
// the page and never saw its own pointerup, the lock is still released.
if (typeof window !== 'undefined' && window.addEventListener) {
  const clear = (e) => {
    if (activePointer === null || e.pointerId !== activePointer) return;
    const end = activeEnd;
    // Let the element's own handler run first (it is earlier in the event path).
    setTimeout(() => { if (activePointer === e.pointerId && activeEnd === end) { if (end) end(); else activePointer = null; } }, 0);
  };
  window.addEventListener('pointerup', clear, true);
  window.addEventListener('pointercancel', clear, true);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && activeEnd) activeEnd(); });
}

function offset(el) {
  return { x: Number(el.dataset.dx || 0), y: Number(el.dataset.dy || 0) };
}

// Uses the independent `translate`/`scale` properties (not `transform`), so a
// piece that is tilted with `rotate` still moves exactly under the finger.
function setOffset(el, x, y, scale = 1) {
  el.dataset.dx = x;
  el.dataset.dy = y;
  el.style.translate = x || y ? `${x}px ${y}px` : '';
  el.style.scale = scale !== 1 ? String(scale) : '';
}

export function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * Makes `el` draggable.
 * - onTap(): pointer went down and up without moving much.
 * - onDrop(center): return true if the game took the piece; otherwise it glides home.
 * - enabled(): return false to ignore touches.
 * - taken(): true once the game has placed the piece (it then never moves again).
 */
export function makeDraggable(el, { onTap, onDrop, onStart, enabled = () => true, taken = () => false }) {
  let start = null;

  function down(e) {
    if (activePointer !== null || !enabled()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointer = e.pointerId;
    activeEnd = () => end({ pointerId: activePointer }, true);
    start = { x: e.clientX, y: e.clientY, moved: false };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    el.style.transition = 'none';
    setOffset(el, 0, 0);
  }

  function move(e) {
    if (!start || e.pointerId !== activePointer) return;
    if (!enabled()) return; // placed, or the game is busy: it no longer follows the finger
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) > 14) {
      start.moved = true;
      el.classList.add('dragging');
      onStart && onStart();
    }
    if (start.moved) setOffset(el, dx, dy, 1.08);
  }

  function end(e, cancelled) {
    if (!start || e.pointerId !== activePointer) return;
    activePointer = null;
    activeEnd = null;
    const moved = start.moved;
    start = null;
    el.classList.remove('dragging');
    // The game took this piece meanwhile (another finger placed it): leave it
    // exactly where the game put it. Merely busy: it glides home.
    if (!enabled()) { if (!taken()) glideHome(el); return; }
    if (!moved && !cancelled) {
      setOffset(el, 0, 0);
      onTap && onTap();
      return;
    }
    const took = !cancelled && onDrop && onDrop(centerOf(el));
    if (!took) glideHome(el);
  }

  const up = (e) => end(e, false);
  const cancel = (e) => end(e, true);
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', cancel);
}

/** Animates `el` back to where it sits in the layout. */
const lessMotion = () => {
  try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export function glideHome(el) {
  const s = lessMotion() ? 0.15 : 0.4;
  el.style.transition = `translate ${s}s cubic-bezier(.2,.8,.3,1), scale ${s}s cubic-bezier(.2,.8,.3,1)`;
  setOffset(el, 0, 0);
}

/** Animates `el` so its centre lands on `target`'s centre. Resolves when done. */
export function flyTo(el, target, ms = 420) {
  if (lessMotion()) ms = Math.min(ms, 150);
  return new Promise((resolve) => {
    // Measure from where the piece sits in the layout, not mid-transition (a
    // selected piece is lifted 6px by CSS, which would make it land low).
    const prev = el.style.transition;
    el.style.transition = 'none';
    const from = centerOf(el);
    el.style.transition = prev;
    const to = centerOf(target);
    const cur = offset(el);
    el.style.transition = `translate ${ms}ms cubic-bezier(.2,.8,.3,1), scale ${ms}ms cubic-bezier(.2,.8,.3,1)`;
    setOffset(el, cur.x + to.x - from.x, cur.y + to.y - from.y);
    setTimeout(() => { el.style.transition = 'none'; resolve(); }, ms + 20);
  });
}

/** Clears any drag offset immediately (after re-parenting an element). */
export function resetOffset(el) {
  el.style.transition = 'none';
  setOffset(el, 0, 0);
}

/** Resets the global drag lock (used when leaving a screen mid-drag). */
export function releaseDrag() {
  activePointer = null;
  activeEnd = null;
}
