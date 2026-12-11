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

// (WO19) The pitch's ladder progress, under its own key: { version, teams: { <team id>: { beaten, best, medal } } }.
// Same fallbacks: if storage fails, progress lasts for the session (the caller keeps its copy).
const LADDER_KEY = 'psy.ladder';

export function freshLadder() {
  return { version: SAVE_VERSION, teams: {} };
}

export function loadLadder() {
  const s = storage();
  if (!s) return freshLadder();
  try {
    const raw = s.getItem(LADDER_KEY);
    if (!raw) return freshLadder();
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION || typeof data.teams !== 'object') return freshLadder();
    return data;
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
