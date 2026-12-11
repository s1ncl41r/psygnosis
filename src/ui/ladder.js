// The pitch's ladder (WO19): which teams are beaten, the best score and medal on each, and which is next.
// Kept in memory and written to localStorage (src/save.js, key psy.ladder) after every match; if storage fails,
// progress lasts for the session.
import { MEDALS } from '../sim/match.js';
import { loadLadder, writeLadder } from '../save.js';

// teams: src/tuning/teams.js, in ladder order.
export function createLadder(teams) {
  let data = loadLadder();
  const rec = (id) => data.teams[id] ?? null;
  const rank = (m) => (m ? MEDALS.indexOf(m) : -1);

  const api = {
    // The first team not yet beaten (the last team once every one is).
    nextIndex() {
      const i = teams.findIndex((t) => !rec(t.id)?.beaten);
      return i < 0 ? teams.length - 1 : i;
    },
    // 'beaten', 'next' or 'locked'.
    status(i) {
      if (rec(teams[i].id)?.beaten) return 'beaten';
      return i === api.nextIndex() ? 'next' : 'locked';
    },
    // Whether team i can be played: the next unbeaten team, and every beaten one (to retry for a better medal).
    playable: (i) => api.status(i) !== 'locked',
    // The best on a team so far: { best, medal, beaten }, or null.
    best: (id) => (rec(id) ? { ...rec(id) } : null),
    // A match on team id ended with this score and medal (null: not beaten). Keeps the better score and medal.
    // Returns whether it was saved to storage.
    record(id, score, medal) {
      const was = rec(id) ?? { beaten: false, best: 0, medal: null };
      data.teams[id] = {
        beaten: was.beaten || medal !== null,
        best: Math.max(was.best, score),
        medal: rank(medal) > rank(was.medal) ? medal : was.medal,
      };
      return writeLadder(data);
    },
    // A plain copy, for checks.
    state: () => JSON.parse(JSON.stringify(data)),
    // Checks only: start the ladder over.
    reset() {
      data = { ...data, teams: {} };
      writeLadder(data);
    },
  };
  return api;
}
