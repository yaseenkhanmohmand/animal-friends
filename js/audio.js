// Sound. Spoken lines go through `say(key)`: each key is a phrase in
// assets/audio/phrases.json, played from assets/audio/voice/<key>.mp3. Only when
// a line has no recorded clip at all is it spoken by the phone's own on-device
// voice (speechSynthesis), never by an online voice. Effects (pops, chimes) are
// synthesised with Web Audio. Everything is optional: with no audio support the
// games simply run silently. Sound is always on; the phone's own volume buttons
// control it.
//
// Levels: voice clips play at full level and effects at about a third of that,
// both through one output cap, so the voice is always clearly on top.
//
// Timing: `say()` resolves when the whole line has finished (or was cut off by
// a newer line), so game flow can wait for the voice instead of guessing.
import { VOICE_MAX_MS, TIMING } from './logic.js';

const PHRASES_URL = 'assets/audio/phrases.json';
const VOICE_DIR = 'assets/audio/voice/';

const VOICE_LEVEL = 1;      // recorded clips
const EFFECTS_LEVEL = 0.32; // pops, chimes and so on: quieter than the voice
const OUTPUT_CAP = 0.9;     // overall ceiling

let ctx = null;
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
const hidden = () => typeof document !== 'undefined' && document.hidden;
let master = null;   // effects
let voiceOut = null; // voice clips
const speech = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
let voice = null;

let phrases = {};
const phrasesReady = fetch(PHRASES_URL)
  .then((r) => (r.ok ? r.json() : {}))
  .then((p) => { phrases = p || {}; })
  .catch(() => {});

const clips = new Map();   // key -> Promise<AudioBuffer | null>; oldest first
const MAX_CLIPS = 60;      // decoded clips kept in memory (about 20 MB at most)
let lineId = 0;            // bumps on every say(), so older lines stop
let current = null;        // the clip that is playing now

/** An English voice that runs on the device; null if there is none (then the fallback stays silent). */
function pickVoice() {
  if (!speech) return;
  const local = (speech.getVoices() || []).filter((v) => v.localService === true && /^en/i.test(v.lang));
  voice = local.find((v) => /samantha|karen|moira|female/i.test(v.name)) || local[0] || null;
}

/** Call from a user gesture. Mobile browsers keep audio locked until then. */
export function unlockAudio() {
  try {
    if (!ctx) {
      // iPhone: play through the silent switch, like a video would.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ignore */ }
      if (AC) {
        ctx = new AC();
        const out = ctx.createGain();
        out.gain.value = OUTPUT_CAP;
        out.connect(ctx.destination);
        master = ctx.createGain();
        master.gain.value = EFFECTS_LEVEL;
        master.connect(out);
        voiceOut = ctx.createGain();
        voiceOut.gain.value = VOICE_LEVEL;
        voiceOut.connect(out);
      }
    }
    if (ctx && ctx.state !== 'running' && !hidden()) ctx.resume().catch(() => {});
  } catch { ctx = null; }
  if (speech && !voice) {
    pickVoice();
    if (voice) {
      try {
        // A silent utterance inside the gesture unlocks speech on iOS.
        const u = new SpeechSynthesisUtterance(' ');
        u.voice = voice;
        u.volume = 0;
        speech.speak(u);
      } catch { /* ignore */ }
    }
  }
}

if (speech) {
  try { speech.addEventListener('voiceschanged', pickVoice); } catch { /* ignore */ }
}

function decode(data) {
  return new Promise((resolve) => {
    try {
      const p = ctx.decodeAudioData(data, resolve, () => resolve(null));
      if (p && p.catch) p.catch(() => resolve(null));
    } catch { resolve(null); }
  });
}

const NO_CLIP = 'none'; // the server says there is no clip for this key

/**
 * Fetches and decodes a voice clip once. Resolves to the AudioBuffer, to
 * NO_CLIP when the clip does not exist, or to null when it could not be loaded
 * right now (no audio yet, offline, decode error); null is not remembered.
 */
function loadClip(key) {
  // No audio context yet (no touch): not loadable now. No Web Audio at all: speak instead.
  if (!ctx) return Promise.resolve(AC ? null : NO_CLIP);
  if (clips.has(key)) {
    // Keep recently used clips: move this one to the newest end.
    const p = clips.get(key);
    clips.delete(key);
    clips.set(key, p);
    return p;
  }
  const p = fetch(`${VOICE_DIR}${key}.mp3`)
    .then((r) => (r.status === 200 ? r.arrayBuffer().then(decode) : r.status === 404 || r.status === 204 ? NO_CLIP : null))
    .catch(() => null)
    .then((res) => { if (res === null && clips.get(key) === p) clips.delete(key); return res; });
  clips.set(key, p);
  while (clips.size > MAX_CLIPS) clips.delete(clips.keys().next().value);
  return p;
}

/** Warms the clip cache, e.g. with the animals of the next round. */
export function preload(keys) {
  keys.forEach((k) => loadClip(k));
}

function playClip(buffer) {
  return new Promise((resolve) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(voiceOut);
    src.onended = () => { if (current === src) current = null; resolve(); };
    current = src;
    src.start();
  });
}

function speakText(text) {
  return new Promise((resolve) => {
    if (speech && !voice) pickVoice(); // voices can load late
    if (!speech || !text || !voice) { resolve(); return; } // on-device voices only
    const done = () => { clearTimeout(timer); resolve(); };
    // Some browsers never fire `end`; do not let a line block the queue.
    const timer = setTimeout(done, 1500 + text.length * 110);
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.85;
      u.pitch = 1.25;
      u.onend = done;
      u.onerror = done;
      speech.speak(u);
    } catch { done(); }
  });
}

/** Stops whatever is being said, cleanly. */
export function stopVoice() {
  lineId++;
  if (current) {
    const src = current;
    current = null;
    try { src.stop(); } catch { /* already stopped */ }
  }
  try { speech && speech.cancel(); } catch { /* ignore */ }
}

/** True while a line is being spoken. */
export const isSpeaking = () => speaking > 0;
let speaking = 0;

/* ---------- Game time: it stands still while the app is hidden ---------- */

let hiddenSince = hidden() ? Date.now() : null;
let hiddenTotal = 0;
const visibleWaiters = new Set();

/** Milliseconds of visible time (time spent hidden is not counted). */
export function gameNow() {
  return Date.now() - hiddenTotal - (hiddenSince !== null ? Date.now() - hiddenSince : 0);
}

/** Waits `ms` of visible time: hidden time does not count, so nothing moves on behind his back. */
export function wait(ms) {
  return new Promise((resolve) => {
    const end = gameNow() + ms;
    const tick = () => {
      const left = end - gameNow();
      if (left <= 0) resolve();
      else setTimeout(tick, hiddenSince !== null ? 250 : left);
    };
    setTimeout(tick, Math.max(0, ms));
  });
}

/** Resolves at once when visible, otherwise when the app is visible again. */
function untilVisible() {
  if (hiddenSince === null) return Promise.resolve();
  return new Promise((resolve) => visibleWaiters.add(resolve));
}

/** Waits (up to the clip start limit) for sound to be running, e.g. for the next touch after coming back. */
async function whenRunning(id) {
  if (!ctx || ctx.state === 'running') return;
  try { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch { /* ignore */ }
  const end = gameNow() + TIMING.clipStartMax;
  while (ctx.state !== 'running' && gameNow() < end && id === lineId) await wait(100);
}

const LATE = 'late';
let test = null; // node tests drive say() through this (see tests/voice.test.js)
/** For tests only: { phrases, load(key) -> Promise<clip|'none'|null>, play(clip, isCut) -> Promise }. */
export const __test = { use(t) { test = t; if (t && t.phrases) phrases = t.phrases; } };

/**
 * Says one phrase key, or several in order (e.g. ['lion', 'lion_sound']).
 * A new call cuts off the previous line. Resolves when the whole line has
 * finished or was cut off; it never rejects. A part whose clip does not
 * arrive within TIMING.clipStartMax is skipped, and never played late.
 */
export async function say(keys) {
  stopVoice();
  const id = lineId;
  const list = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
  if (!list.length) return;
  speaking++;
  try {
    if (!test) await phrasesReady;
    // Start fetching every part at once, so a multi-part line has no gaps.
    const load = test ? test.load : loadClip;
    const loads = list.map((key) => load(key));
    for (let i = 0; i < list.length; i++) {
      const key = list[i];
      if (id !== lineId) return;
      await untilVisible();
      if (id !== lineId) return;
      if (!(key in phrases)) { console.warn(`No phrase for "${key}" in ${PHRASES_URL}`); continue; }
      const clip = await Promise.race([loads[i], wait(TIMING.clipStartMax).then(() => LATE)]);
      if (id !== lineId) return;
      if (clip === LATE || clip === null) continue; // stalled or not loadable right now: skip quietly
      if (clip === NO_CLIP) { await speakText(phrases[key]); continue; } // no recording exists: the on-device voice
      if (test) { await test.play(clip, () => id !== lineId); continue; }
      // Never swap a recorded clip for the robot voice: wait briefly for sound
      // to run (the next touch after coming back), otherwise skip this part.
      await whenRunning(id);
      if (id !== lineId) return;
      if (ctx && ctx.state === 'running') await playClip(clip);
    }
  } finally {
    speaking--;
  }
}

/**
 * Says `keys` and resolves when both the line has finished and `minMs` have
 * passed, but after `maxMs` at the latest (so a stalled clip never hangs a
 * game); a line that hits that cap is stopped, so it can never play late.
 */
export function sayFor(keys, minMs = 0, maxMs = VOICE_MAX_MS) {
  const spoken = say(keys);
  const id = lineId;
  const cap = wait(Math.max(minMs, maxMs)).then(() => { if (lineId === id && speaking) stopVoice(); });
  return Promise.all([wait(minMs), Promise.race([spoken, cap])]).then(() => {});
}

// Leaving the app (home button, app switcher, lock screen): everything pauses
// (sound, the line being said, game time) and carries on where it was when he
// comes back, so no line is skipped and no round moves on behind his back.
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (hiddenSince === null) hiddenSince = Date.now();
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
      try { if (speech) speech.pause(); } catch { /* ignore */ }
    } else {
      if (hiddenSince !== null) { hiddenTotal += Date.now() - hiddenSince; hiddenSince = null; }
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
      try { if (speech) speech.resume(); } catch { /* ignore */ }
      for (const r of visibleWaiters) r();
      visibleWaiters.clear();
    }
  });
}

/** Phrase keys for an animal (see assets/audio/phrases.json). */
export const lines = {
  name: (a) => a.id,
  sound: (a) => `${a.id}_sound`,
  found: (a) => `found_${a.id}`,
  hello: (a) => [a.id, `${a.id}_sound`],
  where: (a) => `where_${a.id}`,
  thats: (a) => `thats_${a.id}`,
  ask: (a) => `ask_${a.id}`,
  eats: (a) => `eats_${a.id}`,
  pop: (a) => `pop_${a.id}`,
  likes: (foodId) => `likes_${foodId}`,
};

/** True once the manifest is loaded and has `key`. */
export const hasPhrase = (key) => key in phrases;

/**
 * The praise lines for a game: its own lines (praise_<game>_1, _2, ...) and the
 * general ones (praise_1 ...). `manifest` is the phrase list.
 */
export function praiseOptions(game, manifest = phrases) {
  const keys = Object.keys(manifest);
  const own = keys.filter((k) => game && new RegExp(`^praise_${game}_\\d+$`).test(k));
  const general = keys.filter((k) => /^praise_\d+$/.test(k));
  return { own, general };
}

/**
 * Praise that describes what he did: half the time one of the game's own lines,
 * otherwise a general one, so every praise line is heard now and then.
 */
export function randomPraise(game, rng = Math.random, manifest = phrases) {
  const { own, general } = praiseOptions(game, manifest);
  const from = own.length && (rng() < 0.5 || !general.length) ? own : general;
  return from.length ? from[Math.floor(rng() * from.length)] : null;
}

/** Effects only play while the app is visible and sound is running. */
function canPlay() {
  return ctx && ctx.state === 'running' && !hidden();
}

function tone(freq, { at = 0, dur = 0.2, type = 'sine', vol = 0.25, to = null } = {}) {
  if (!canPlay()) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A short burst of soft filtered noise (steps, sneezes, munches). */
function noise({ at = 0, dur = 0.12, vol = 0.2, freq = 900, q = 0.8, type = 'bandpass' } = {}) {
  if (!canPlay()) return;
  const t = ctx.currentTime + at;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// All effects are short and soft. There is deliberately no "wrong" sound.
export const sfx = {
  pop: () => tone(420, { dur: 0.14, type: 'triangle', to: 900, vol: 0.3 }),
  flip: () => tone(600, { dur: 0.08, type: 'sine', to: 760, vol: 0.12 }),
  pick: () => tone(520, { dur: 0.1, type: 'sine', to: 700, vol: 0.15 }),
  snap: () => { tone(660, { dur: 0.12 }); tone(990, { at: 0.08, dur: 0.18 }); },
  chime: () => [784, 988, 1175].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.35, vol: 0.18 })),
  sparkle: () => [1319, 1568, 1760, 2093].forEach((f, i) => tone(f, { at: i * 0.06, dur: 0.25, vol: 0.08 })),
  jingle: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
    tone(f, { at: i * 0.13, dur: i === 5 ? 0.6 : 0.22, type: 'triangle', vol: 0.16 })),
  // Tickle: a bubbly "hee-hee-hee" made of quick up-and-down chirps.
  giggle: () => [0, 1, 2, 3, 4].forEach((i) => {
    const f = 700 + Math.random() * 120 + (i % 2) * 90;
    tone(f, { at: i * 0.085, dur: 0.075, type: 'triangle', to: f * 1.35, vol: 0.12 });
  }),
  boing: () => { tone(320, { dur: 0.32, type: 'sine', to: 760, vol: 0.22 }); tone(620, { at: 0.2, dur: 0.18, to: 440, vol: 0.08 }); },
  boop: () => tone(880, { dur: 0.09, type: 'sine', to: 1250, vol: 0.16 }),
  sneeze: () => { tone(500, { dur: 0.35, to: 900, vol: 0.05 }); noise({ at: 0.36, dur: 0.22, vol: 0.18, freq: 2500, q: 0.5 }); },
  wheee: () => tone(300, { dur: 0.7, type: 'triangle', to: 1100, vol: 0.12 }),
  // Hatch: a tiny peep and a soft crack.
  peep: () => { tone(1500, { dur: 0.07, to: 2100, vol: 0.09 }); tone(1600, { at: 0.11, dur: 0.07, to: 2300, vol: 0.08 }); },
  crack: () => noise({ dur: 0.07, vol: 0.22, freq: 3200, q: 1.2 }),
  // Footprints: a soft step; big animals step lower. Kept at 300 Hz and above
  // so a phone speaker can play it.
  step: (big = false) => { noise({ dur: 0.16, vol: 0.34, freq: big ? 700 : 1300, q: 1, type: 'bandpass' }); tone(big ? 320 : 480, { dur: 0.13, type: 'triangle', to: big ? 300 : 440, vol: 0.14 }); },
  // Feeding: three soft munches.
  munch: () => [0, 1, 2].forEach((i) => noise({ at: i * 0.2, dur: 0.09, vol: 0.24, freq: 1100, q: 0.9, type: 'bandpass' })),
  // Peekaboo: a little "pop up" slide.
  peek: () => tone(400, { dur: 0.18, type: 'sine', to: 700, vol: 0.08 }),
};
