import en from './en.json';

// Look up a player-facing string by id, filling {name} from vars. A missing id shows the id itself,
// so gaps are visible.
export function t(id, vars) {
  const entry = en[id];
  let text = entry ? entry.text : id;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll('{' + k + '}', String(v));
  return text;
}

// Every string id, for checks and the art board.
export function stringIds() {
  return Object.keys(en);
}
