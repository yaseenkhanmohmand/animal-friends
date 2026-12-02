// Shared bits of screen furniture: the hold-to-exit home button, the album
// badge that stickers fly into, idle hints, and small animation helpers.
import { centerOf } from './drag.js';
import { ICON_ART } from './art.js';
import { say, sfx, isSpeaking, wait } from './audio.js';

const ICONS = {
  home: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 22 24 8l16 14v16a4 4 0 0 1-4 4h-7V30h-10v12h-7a4 4 0 0 1-4-4z" fill="var(--coral)"/><path d="M5 23 24 6l19 17" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  book: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="6" width="30" height="36" rx="5" fill="var(--sky)"/><rect x="9" y="6" width="7" height="36" rx="3" fill="var(--ink)" opacity=".18"/><path d="m27 15 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#fff"/></svg>',
};

/**
 * A button that only fires after a press-and-hold (shown by a filling ring),
 * so a toddler does not trigger it by accident.
 */
function holdButton({ className, label, icon, ms = 1000, onHold }) {
  const btn = document.createElement('button');
  btn.className = `corner ${className}`;
  btn.setAttribute('aria-label', label);
  btn.style.setProperty('--hold', `${ms}ms`);
  btn.innerHTML = `
    <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="ring-track" cx="50" cy="50" r="44"/>
      <circle class="ring-fill" cx="50" cy="50" r="44" pathLength="100"/>
    </svg>
    <span class="corner-icon">${icon}</span>`;
  let timer = null;
  let pointer = null;
  let startAt = null;
  let downAt = 0;
  const cancel = (e) => {
    if (e && pointer !== null && e.pointerId !== pointer) return;
    const short = pointer !== null && Date.now() - downAt < 350;
    pointer = null;
    clearTimeout(timer);
    btn.classList.remove('holding');
    // A quick tap shows what to do: the ring fills once and empties.
    if (short && e && e.type === 'pointerup') restartClass(btn, 'demo', 700);
  };
  btn.addEventListener('pointerdown', (e) => {
    if (pointer !== null) return;
    pointer = e.pointerId;
    startAt = { x: e.clientX, y: e.clientY };
    downAt = Date.now();
    try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    btn.classList.remove('demo');
    btn.classList.add('holding');
    timer = setTimeout(() => { pointer = null; btn.classList.remove('holding'); onHold(); }, ms);
  });
  // Sliding the finger well away from the button cancels the hold.
  btn.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer || !startAt) return;
    if (Math.hypot(e.clientX - startAt.x, e.clientY - startAt.y) > 48) cancel(e);
  });
  btn.addEventListener('pointerup', cancel);
  btn.addEventListener('pointercancel', cancel);
  btn.addEventListener('lostpointercapture', cancel);
  // With a keyboard, Enter or Space also works (a held key does not repeat it).
  btn.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); onHold(); } });
  return btn;
}

/** Home button for a top corner: ~1 s press-and-hold. */
export function homeButton(onHome) {
  return holdButton({ className: 'home-btn', label: 'Home (press and hold)', icon: ICONS.home, onHold: onHome });
}

/**
 * The album badge that found animals and stars fly into. Tapping it gives a
 * little bump and says "My animals!"; it never leaves the game.
 */
export function albumBadge() {
  const el = document.createElement('button');
  el.className = 'corner badge';
  el.setAttribute('aria-label', 'My animals');
  el.innerHTML = `<span class="corner-icon">${ICONS.book}</span>`;
  el.bump = () => restartClass(el, 'bump');
  let lastSaid = 0;
  el.addEventListener('pointerdown', () => {
    el.bump();
    sfx.flip();
    // Ignored while a new friend is shown; never talks over the game, and not on every tap.
    if (document.querySelector('.sticker')) return;
    if (!isSpeaking() && Date.now() - lastSaid > 2500) { lastSaid = Date.now(); say('intro_album'); }
  });
  return el;
}

/** Re-triggers a CSS animation class. */
export function restartClass(el, cls, ms = 1200) {
  el.classList.remove(cls);
  void el.getBoundingClientRect(); // forces a restart (offsetWidth does not exist on SVG)
  el.classList.add(cls);
  clearTimeout(el['_t_' + cls]);
  el['_t_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
}

/** Gentle glow + pulse used to point at the right target after a wrong try. */
export const pulse = (el) => el && restartClass(el, 'pulse', 1300);
export const wiggle = (el) => el && restartClass(el, 'wiggle', 1300);
export const bounce = (el) => el && restartClass(el, 'bounce', 900);

/**
 * Idle hint: when nothing has been touched for `delay` ms, wiggle the thing to
 * tap and show a pointing hand (moving to `to` for drag games). `getHint()`
 * returns { el, to } or null. Also gives every spoken prompt a visual cue via `show()`.
 */
export function idleHint(root, getHint, delay = 5000) {
  const hand = document.createElement('div');
  hand.className = 'hand';
  hand.innerHTML = ICON_ART.hand;
  hand.setAttribute('aria-hidden', 'true');
  root.append(hand);
  let timer = null;
  let stopped = false;

  function show() {
    const hint = !stopped && getHint();
    if (!hint || !hint.el || !hint.el.isConnected) return;
    wiggle(hint.el);
    const a = centerOf(hint.el);
    const b = hint.to ? centerOf(hint.to) : null;
    const at = (p) => `translate(${p.x}px, ${p.y}px)`;
    // Fully visible for the middle part of the move.
    const frames = b
      ? [{ transform: at(a), opacity: 0 }, { transform: at(a), opacity: 1, offset: 0.12 },
        { transform: at(b), opacity: 1, offset: 0.8 }, { transform: at(b), opacity: 0 }]
      : [{ transform: at(a) + ' scale(1)', opacity: 0 }, { transform: at(a) + ' scale(1)', opacity: 1, offset: 0.15 },
        { transform: at(a) + ' scale(0.85)', offset: 0.45 }, { transform: at(a) + ' scale(1)', opacity: 1, offset: 0.8 },
        { transform: at(a) + ' scale(1)', opacity: 0 }];
    // Less motion: the hand appears at the target and fades, without travelling.
    const still = reducedMotion() ? [{ transform: at(b || a), opacity: 0 }, { transform: at(b || a), opacity: 1, offset: 0.3 }, { transform: at(b || a), opacity: 0 }] : null;
    try { hand.animate(still || frames, { duration: b ? 2000 : 1600, easing: 'ease-in-out' }); } catch { /* ignore */ }
  }

  function schedule() {
    clearTimeout(timer);
    if (stopped) return;
    timer = setTimeout(() => { show(); schedule(); }, delay);
  }

  const onTouch = () => schedule();
  window.addEventListener('pointerdown', onTouch, true);
  schedule();
  return {
    show,
    reset: schedule,
    stop() {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('pointerdown', onTouch, true);
      hand.remove();
    },
  };
}

/** Calls `fn(width, height)` now and whenever `el` changes size. Returns a stop function. */
export function onResize(el, fn) {
  let last = '';
  const run = () => {
    // Layout size, not the on-screen box: screens arrive with a small scale animation.
    const w = el.clientWidth;
    const h = el.clientHeight;
    const key = `${w}x${h}`;
    if (key !== last && w > 0) { last = key; fn(w, h); }
  };
  const ro = new ResizeObserver(run);
  ro.observe(el);
  run();
  return () => ro.disconnect();
}

/** Waits in visible time (it stands still while the app is hidden). */
export { wait };

/**
 * While `promise` is pending, every touch on the screen gives `el` a little
 * friendly bounce and blip (no words), so a waiting child is answered without
 * cutting the line being said. Returns `promise`.
 */
export function answerTapsWhile(promise, el) {
  const on = () => { if (el && el.isConnected) { restartClass(el, 'bounce', 500); sfx.boop(); } };
  window.addEventListener('pointerdown', on, true);
  const off = () => window.removeEventListener('pointerdown', on, true);
  promise.then(off, off);
  return promise;
}

/** The big chevron used on every arrow button. `dir` is 'left' or 'right'. */
export function chevron(dir) {
  const d = dir === 'left' ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8';
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** True when the phone asks for less motion. */
export const reducedMotion = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/** True while `screen` is still the current screen (not removed, not fading out). */
export const onScreen = (screen) => Boolean(screen && screen.isConnected && !screen.classList.contains('leaving'));

/**
 * Sends a copy of `el` flying into the album badge and resolves when it lands.
 * The original stays where it is (the caller decides whether to hide it).
 */
export function flyToBadge(el, badge, ms = reducedMotion() ? 250 : 800) {
  const r = el.getBoundingClientRect();
  const b = badge.getBoundingClientRect();
  const host = badge.parentElement || document.body;
  const flyer = div('flyer', host);
  Object.assign(flyer.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  const copy = el.cloneNode(true);
  copy.classList.add('flying-copy');
  flyer.append(copy);
  const dx = b.left + b.width / 2 - (r.left + r.width / 2);
  const dy = b.top + b.height / 2 - (r.top + r.height / 2);
  let anim = null;
  try {
    anim = flyer.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0.5 }],
      { duration: ms, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'forwards' });
  } catch { /* no Web Animations: just land */ }
  const done = anim ? anim.finished.catch(() => {}) : Promise.resolve();
  return done.then(() => { flyer.remove(); if (badge.isConnected) badge.bump(); });
}

export function div(className, parent) {
  const el = document.createElement('div');
  if (className) el.className = className;
  if (parent) parent.append(el);
  return el;
}
