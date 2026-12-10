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
