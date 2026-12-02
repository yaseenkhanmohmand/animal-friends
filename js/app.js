// App shell: home screen (pages of big picture tiles), hash routing between
// games, gentle screen transitions, browser guards, audio unlock and the
// service worker.
import * as find from './games/find.js';
import * as pairs from './games/pairs.js';
import * as shadow from './games/shadow.js';
import * as puzzle from './games/puzzle.js';
import * as bubbles from './games/bubbles.js';
import * as tickle from './games/tickle.js';
import * as hatch from './games/hatch.js';
import * as tracks from './games/tracks.js';
import * as peekaboo from './games/peekaboo.js';
import * as feed from './games/feed.js';
import * as colour from './games/colour.js';
import * as album from './games/album.js';
import { unlockAudio, stopVoice, sfx } from './audio.js';
import { releaseDrag } from './drag.js';
import { homeButton, albumBadge, div, onResize, bounce, chevron, restartClass } from './ui.js';
import { fitGrid, paginate, isPortrait, makeFingerTracker } from './logic.js';
import { checkPictures } from './picture.js';
import { drawingSvg, ICON_ART, FOOD_ART } from './art.js';
import { forgetOldKeys, askToPersist } from './storage.js';

const GAMES = { find, pairs, shadow, puzzle, bubbles, tickle, hatch, tracks, peekaboo, feed, colour, album };

// Home tiles: pictures only, no words (`label` is for screen readers), all drawn
// in the same flat style as the games. Six per page; the first page keeps the
// original games in place.
const A = (id, cls) => `<span class="ta ${cls}">${drawingSvg(id)}</span>`;
const I = (svg, cls) => `<span class="ta ${cls}">${svg}</span>`;
const TILES = [
  { route: 'find', label: 'Find the animals', color: 'var(--leaf-soft)', art: A('rabbit', 'ta-peeker') + I(ICON_ART.bush, 'ta-bush') },
  { route: 'pairs', label: 'Matching pairs', color: 'var(--coral-soft)', art: `<span class="ta ta-card ta-card1">${drawingSvg('dog')}</span><span class="ta ta-card ta-card2">${drawingSvg('dog')}</span>` },
  { route: 'shadow', label: 'Shadow match', color: 'var(--sun-soft)', art: A('giraffe', 'ta-shadow') + A('giraffe', 'ta-colour') },
  { route: 'puzzle', label: 'Animal puzzle', color: 'var(--lilac-soft)', art: `<span class="ta ta-piece ta-piece1"><span>${drawingSvg('elephant')}</span></span><span class="ta ta-piece ta-piece2"><span>${drawingSvg('elephant')}</span></span>` },
  { route: 'bubbles', label: 'Pop the bubbles', color: 'var(--sky-soft)', art: `<span class="ta ta-bubble ta-bubble1">${drawingSvg('fish')}</span><span class="ta ta-bubble ta-bubble2">${drawingSvg('frog')}</span>` },
  { route: 'album', label: 'My animals', color: 'var(--sun-soft)', art: I(ICON_ART.book, 'ta-book') + A('lion', 'ta-corner') },
  { route: 'tickle', label: 'Tickle the animal', color: 'var(--coral-soft)', art: A('bear', 'ta-main') + I(ICON_ART.feather, 'ta-feather') },
  { route: 'hatch', label: 'Hatch the egg', color: 'var(--sun-soft)', art: A('triceratops', 'ta-hatchling') + I(ICON_ART.egg, 'ta-egg') },
  { route: 'tracks', label: 'Whose footprints?', color: 'var(--leaf-soft)', art: `<span class="ta ta-print ta-print1">${ICON_ART.paw}</span><span class="ta ta-print ta-print2">${ICON_ART.paw}</span><span class="ta ta-print ta-print3">${ICON_ART.paw}</span>${I(ICON_ART.fern, 'ta-fern')}` },
  { route: 'peekaboo', label: 'Peekaboo windows', color: 'var(--sky-soft)', art: `<span class="ta ta-window"><span class="ta-window-cat">${drawingSvg('cat')}</span><span class="ta-curtain ta-curtain-l"></span><span class="ta-curtain ta-curtain-r"></span></span>` },
  { route: 'feed', label: 'Feed the animal', color: 'var(--lilac-soft)', art: A('rabbit', 'ta-main') + I(FOOD_ART.carrots, 'ta-food') },
  { route: 'colour', label: 'Colour the animal', color: 'var(--coral-soft)', art: `<span class="ta ta-colouring">${drawingSvg('lion', 'line', ['#F7C55A', null, null, '#B58457', '#EE6F5B', null, '#F7C55A'])}</span><span class="ta ta-blob ta-blob1"></span><span class="ta ta-blob ta-blob2"></span><span class="ta ta-blob ta-blob3"></span>` },
];
const PAGES = paginate(TILES, 6);
let homePage = 0;

const app = document.getElementById('app');
let cleanup = null;
let leavingHome = false;   // a tile was tapped: ignore any more tile taps
let goingHome = false;     // the home button fired: never land in a game on the way
let lockedAt = 0;          // home appeared under a finger: wait until every finger is up
const LOCK_MAX_MS = 3000;  // ...but never longer than this
const isLocked = () => lockedAt > 0 && Date.now() - lockedAt < LOCK_MAX_MS;
const unlock = () => { lockedAt = 0; };

// Fingers currently on the screen (so home can wait until they are all lifted).
// The tracker heals itself, so a lost "finger up" can never kill the home screen.
const fingers = makeFingerTracker(LOCK_MAX_MS);
window.addEventListener('pointerdown', (e) => {
  fingers.down(e.pointerId, e.isPrimary, Date.now());
  // A new first finger means every earlier finger is up, whatever was missed.
  if (e.isPrimary && fingers.count(Date.now()) === 1) unlock();
}, true);
const lift = (e) => {
  fingers.up(e.pointerId);
  if (!fingers.count(Date.now())) unlock();
};
window.addEventListener('pointerup', lift, true);
window.addEventListener('pointercancel', lift, true);
const forget = () => { fingers.clear(); unlock(); };
window.addEventListener('blur', forget);
window.addEventListener('pagehide', forget);
document.addEventListener('visibilitychange', forget);

/** Ends the current screen; it fades out underneath the next one. */
function clearScreen() {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null;
  releaseDrag();
  stopVoice();
  for (const old of [...app.children]) {
    if (old.classList.contains('leaving')) continue;
    old.classList.add('leaving');
    setTimeout(() => old.remove(), 260);
  }
}

function showHome() {
  clearScreen();
  leavingHome = false;
  goingHome = false;
  // If home appeared under a finger (the home button was held), nothing on it
  // reacts until every finger has been lifted.
  lockedAt = fingers.count(Date.now()) > 0 ? Date.now() : 0;
  const screen = div('screen home', app);
  const pager = div('home-pager', screen);
  const grid = div('home-grid', pager);
  const arrow = (cls, dir, step) => {
    const btn = document.createElement('button');
    btn.className = `round-arrow home-arrow ${cls}`;
    btn.setAttribute('aria-label', step < 0 ? 'Previous page' : 'Next page');
    btn.innerHTML = chevron(dir);
    btn.addEventListener('pointerdown', () => {
      if (isLocked() || leavingHome) return;
      const to = homePage + step;
      if (to < 0 || to >= PAGES.length) return;
      homePage = to;
      sfx.flip();
      render(step);
    });
    pager.append(btn);
    return btn;
  };
  const prev = arrow('prev', 'left', -1);
  const next = arrow('next', 'right', 1);
  const dots = div('album-dots home-dots', pager);

  function render(step = 0) {
    grid.replaceChildren();
    grid.classList.remove('from-left', 'from-right');
    if (step) { void grid.offsetWidth; grid.classList.add(step > 0 ? 'from-right' : 'from-left'); }
    prev.classList.toggle('hidden', homePage === 0);
    next.classList.toggle('hidden', homePage === PAGES.length - 1);
    PAGES[homePage].forEach((t) => {
      const btn = document.createElement('button');
      btn.className = `tile tile-${t.route}`;
      btn.style.setProperty('--c', t.color);
      btn.setAttribute('aria-label', t.label);
      btn.innerHTML = `<span class="tile-art" aria-hidden="true">${t.art}</span>`;
      // A tile only opens when the same finger went down and came up on it, so a
      // finger lifted after holding the home button never opens a game.
      let downId = null;
      btn.addEventListener('pointerdown', (e) => { downId = isLocked() ? null : e.pointerId; });
      btn.addEventListener('pointercancel', () => { downId = null; });
      btn.addEventListener('click', () => {
        if (downId === null || isLocked() || leavingHome) return;
        downId = null;
        leavingHome = true; // two quick taps open one game, not two
        sfx.pop();
        bounce(btn);
        setTimeout(() => openGame(t.route), 160);
      });
      // Keyboard and switch users: Enter or Space opens it.
      btn.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !leavingHome) {
          e.preventDefault(); leavingHome = true; setTimeout(() => openGame(t.route), 160);
        }
      });
      grid.append(btn);
    });
    dots.replaceChildren(...PAGES.map((_, i) => div(i === homePage ? 'dot on' : 'dot')));
  }

  render();
  // A little life: every few seconds one tile's picture moves.
  const idle = setInterval(() => {
    if (document.hidden) return;
    const arts = grid.querySelectorAll('.tile-art');
    if (arts.length) restartClass(arts[Math.floor(Math.random() * arts.length)], 'idle', 1300);
  }, 3500);
  const stopResize = onResize(pager, (w, h) => {
    const portrait = isPortrait(w, h);
    pager.classList.toggle('portrait', portrait);
    // Arrows: a row below the tiles in portrait, columns at the sides in landscape.
    const gap = portrait ? 18 : 16;
    const gw = portrait ? w : w - 2 * 104;
    const gh = portrait ? h - 112 : h - 28;
    const g = fitGrid(6, gw, gh, gap);
    // On tall phones the tiles may grow a little taller than wide, so no empty band is left.
    const cellH = Math.min(g.cellW * 1.25, (gh - gap * (g.rows - 1)) / g.rows);
    grid.style.setProperty('--cols', g.cols);
    grid.style.setProperty('--gap', `${gap}px`);
    grid.style.setProperty('--cell', `${Math.floor(g.cellW)}px`);
    grid.style.setProperty('--cell-h', `${Math.floor(Math.max(g.cellW, cellH))}px`);
  });
  cleanup = () => { clearInterval(idle); stopResize(); };
}

/** From a home tile: a history entry marked as coming from home, so going home can step back. */
function openGame(name) {
  if (routeName() === name) return;
  history.pushState({ fromHome: true }, '', `#${name}`);
  route();
}

function showGame(name) {
  clearScreen();
  const screen = div(`screen game game-${name}`, app);
  const stage = div('stage', screen);
  const badge = albumBadge();
  screen.append(homeButton(goHome));
  if (name !== 'album') screen.append(badge);
  cleanup = GAMES[name].start({ screen, stage, badge });
}

/**
 * Back to the home screen. Steps back when the game was opened from home (so
 * the browser's back button keeps working), otherwise replaces the entry. While
 * going home, any game entry the history lands on is skipped, so it can never
 * end up in another game.
 */
function goHome() {
  sfx.pop();
  if (!routeName()) return;
  goingHome = true;
  if (history.state && history.state.fromHome) history.back();
  else location.replace('#');
  setTimeout(() => { if (goingHome && routeName()) location.replace('#'); }, 600);
}

const routeName = () => {
  const name = location.hash.replace('#', '');
  return Object.prototype.hasOwnProperty.call(GAMES, name) ? name : '';
};

let current = null; // the route on screen
function route() {
  const name = routeName();
  if (name && goingHome) { location.replace('#'); return; }
  current = name;
  if (name) showGame(name); else showHome();
}

// Recovery: an unexpected error restarts the current screen (at most once every
// 5 seconds, so a persistent error cannot loop). There is never an error message.
let lastRestart = 0;
function recover(err) {
  console.error(err);
  const now = Date.now();
  if (now - lastRestart < 5000) return;
  lastRestart = now;
  try { if (current === routeName()) route(); } catch (e) { console.error(e); }
}
window.addEventListener('error', (e) => { if (!(e.target && e.target !== window && e.target.tagName)) recover(e.error || e.message); });
window.addEventListener('unhandledrejection', (e) => recover(e.reason));

// Keep the browser out of the way: no context menu, zoom gestures or double-tap zoom.
const block = (e) => e.preventDefault();
document.addEventListener('contextmenu', block);
document.addEventListener('gesturestart', block);
document.addEventListener('dblclick', block);
document.addEventListener('touchmove', block, { passive: false });
document.addEventListener('selectstart', block);

// Audio needs a user gesture on mobile; try on every touch until it works.
// The first gesture also asks the browser to keep the album safe.
const onGesture = () => {
  // A finger going down is not yet a "gesture" for the browser (lifting it is); wait for one.
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  unlockAudio();
  askToPersist();
};
['pointerdown', 'pointerup', 'touchend', 'click'].forEach((type) =>
  window.addEventListener(type, onGesture, { capture: true, passive: true }));

forgetOldKeys();
checkPictures();
window.addEventListener('hashchange', route);
route();
window.__afStarted = true;
document.querySelectorAll('.retry').forEach((el) => el.remove());
// Started fine after a retry: tidy the address (keeps the game in the hash).
if (/[?&]retry=1/.test(location.search)) history.replaceState(history.state, '', location.pathname + location.hash);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // Always check for a new version of the worker itself (not from the HTTP cache),
  // and at every launch ask it to fetch any voice clip still missing for offline use.
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  navigator.serviceWorker.ready.then((reg) => { if (reg.active) reg.active.postMessage({ type: 'topup' }); }).catch(() => {});
}
