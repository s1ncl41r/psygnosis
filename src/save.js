// Versioned save data. Nothing is saved yet; this exists so every later feature saves the same way.
// Every failure (no storage, private mode, bad JSON, wrong version) falls back to a fresh save.

export const SAVE_VERSION = 1;
const KEY = 'psygnosis.save';

export function freshSave() {
  return { version: SAVE_VERSION };
}

function storage() {
  try {
    const s = globalThis.localStorage;
    return s || null;
  } catch {
    return null;
  }
}

export function loadSave() {
  const s = storage();
  if (!s) return freshSave();
  try {
    const raw = s.getItem(KEY);
    if (!raw) return freshSave();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return freshSave();
    return data;
  } catch {
    return freshSave();
  }
}

// (WO19) The pitch's ladder progress, under its own key: { version, spheres, teams: { <team id>: { beaten, best,
// medal, bestLoad, bestTime, attempts, firstWin } } } (src/ui/ladder.js says what each means). (WO20) spheres:
// every sphere brought in by a winning score, kept for what they'll buy later. Same fallbacks: if storage fails,
// progress lasts for the session (the caller keeps its copy).
const LADDER_KEY = 'psy.ladder';

export function freshLadder() {
  return { version: SAVE_VERSION, spheres: 0, teams: {} };
}

export function loadLadder() {
  const s = storage();
  if (!s) return freshLadder();
  try {
    const raw = s.getItem(LADDER_KEY);
    if (!raw) return freshLadder();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION || typeof data.teams !== 'object') return freshLadder();
    // (WO20) A WO19 ladder has no sphere total yet.
    return { ...data, spheres: Number(data.spheres) || 0 };
  } catch {
    return freshLadder();
  }
}

// Returns true if the ladder was written.
export function writeLadder(data) {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(LADDER_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
    return true;
  } catch {
    return false;
  }
}

// (WO21) Downward's bests, under their own key: { version, bestFloor, bestScore, runs }. Same fallbacks: if storage
// fails, they last for the session (the caller keeps its copy).
const DOWN_KEY = 'psy.down';

export function freshDown() {
  return { version: SAVE_VERSION, bestFloor: 0, bestScore: 0, runs: 0 };
}

export function loadDown() {
  const s = storage();
  if (!s) return freshDown();
  try {
    const raw = s.getItem(DOWN_KEY);
    if (!raw) return freshDown();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return freshDown();
    return { ...freshDown(), ...data };
  } catch {
    return freshDown();
  }
}

// Returns true if Downward's bests were written.
export function writeDown(data) {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(DOWN_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
    return true;
  } catch {
    return false;
  }
}

// (WO24) The arena's bests, under their own key: { version, bestScore, bestTime (seconds survived), runs }. Same
// fallbacks: if storage fails, they last for the session.
const ARENA_KEY = 'psy.arena';

export function freshArena() {
  return { version: SAVE_VERSION, bestScore: 0, bestTime: 0, runs: 0 };
}

export function loadArena() {
  const s = storage();
  if (!s) return freshArena();
  try {
    const raw = s.getItem(ARENA_KEY);
    if (!raw) return freshArena();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return freshArena();
    return { ...freshArena(), ...data };
  } catch {
    return freshArena();
  }
}

// Returns true if the arena's bests were written.
export function writeArena(data) {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(ARENA_KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
    return true;
  } catch {
    return false;
  }
}

// Returns true if the save was written.
export function writeSave(data) {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(KEY, JSON.stringify({ ...data, version: SAVE_VERSION }));
    return true;
  } catch {
    return false;
  }
}
