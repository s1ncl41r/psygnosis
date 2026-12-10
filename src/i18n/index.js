import en from './en.json';

// Look up a player-facing string by id. A missing id shows the id itself, so gaps are visible.
export function t(id) {
  const entry = en[id];
  return entry ? entry.text : id;
}
