// Tiny localStorage wrapper. Storage can be missing, blocked (private mode) or
// full, so every access is wrapped and the app keeps working from memory.
// Everything read back is checked: saved data may come from an older version.
import { getAnimal } from './animals.js';

const PREFIX = 'animal-friends:';
const memory = new Map();

export function load(key, fallback) {
  // The in-memory copy is always the newest (a write to storage may have failed).
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw !== null) return JSON.parse(raw);
  } catch { /* missing, blocked or not JSON */ }
  return fallback;
}

export function save(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* full or blocked: memory still has it */ }
}

/** The animals found so far, in the order found: known ids only, no repeats. */
export function getFound() {
  const list = load('found', []);
  if (!Array.isArray(list)) return [];
  return [...new Set(list)].filter((id) => typeof id === 'string' && getAnimal(id));
}

/** Adds an animal to the album. Returns true if it was new. */
export function addFound(id) {
  if (!getAnimal(id)) return false;
  const found = getFound();
  if (found.includes(id)) return false;
  save('found', found.concat(id));
  return true;
}

/** A whole, non-negative counter (bad saved values count as 0). */
export function getCount(key) {
  const n = Math.floor(Number(load(key, 0)));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function bump(key) {
  const n = getCount(key) + 1;
  save(key, n);
  return n;
}

/** Keys kept by earlier versions that nothing reads any more; removed so nothing is left behind. */
export function forgetOldKeys() {
  for (const key of ['soundOff', 'restMinutes', 'stars']) {
    memory.delete(key);
    try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
  }
}

let persistAsked = false;
/** Asks the browser to keep this site's data (helps on Android). Call after a user gesture. */
export function askToPersist() {
  if (persistAsked) return;
  persistAsked = true;
  try { const p = navigator.storage && navigator.storage.persist && navigator.storage.persist(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ }
}
