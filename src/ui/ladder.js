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
    // The best on a team so far: { beaten, best, medal, bestLoad, bestTime, attempts, firstWin }, or null.
    //   best: (WO19) the best match score; (WO20) bestLoad: the biggest winning load; bestTime: the fastest winning
    //   attempt (seconds); attempts: attempts made until the first win (then frozen); firstWin: attempts it took.
    best: (id) => (rec(id) ? { ...rec(id) } : null),
    // (WO20) Every sphere brought in by a winning score.
    spheres: () => data.spheres ?? 0,
    // A match on team id ended (its matchOver event, e). Keeps the better of each; (WO20) adds a win's spheres to
    // the total. Returns whether it was saved to storage.
    record(e) {
      const was = { beaten: false, best: 0, medal: null, bestLoad: 0, bestTime: null, attempts: 0, firstWin: null, ...rec(e.team) };
      const won = e.medal !== null;
      const next = {
        ...was,
        beaten: was.beaten || won,
        best: Math.max(was.best, e.score ?? 0),
        medal: rank(e.medal) > rank(was.medal) ? e.medal : was.medal,
      };
      // (WO20) Three touches and one score: the load, the time, the attempts to the first win.
      if (e.attempts !== undefined) {
        if (!was.beaten) next.attempts = was.attempts + e.attempts;
        if (won) {
          next.bestLoad = Math.max(was.bestLoad, e.n);
          next.bestTime = was.bestTime === null ? e.time : Math.min(was.bestTime, e.time);
          if (was.firstWin === null) next.firstWin = next.attempts;
          data.spheres = (data.spheres ?? 0) + e.n;
        }
      }
      data.teams[e.team] = next;
      return writeLadder(data);
    },
    // A plain copy, for checks.
    state: () => JSON.parse(JSON.stringify(data)),
    // Checks only: start the ladder over.
    reset() {
      data = { ...data, spheres: 0, teams: {} };
      writeLadder(data);
    },
  };
  return api;
}
