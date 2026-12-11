// The pitch's ladder of teams (WO19), in ladder order. Plain data: no imports, no logic.
// Names and playbooks are strings in src/i18n/en.json (team.<id>.name, team.<id>.playbook); placeholders that
// Sinclair will rename.
//
// A team: { id, target, speed, silver, gold, trips, sudden }.
//   target: (WO19 match) the score to beat (bank value, as under Rift rules); medals at rules.teamsMedals of it.
//   speed:  scales rules.defenderSpeed for this team.
//   silver, gold: (WO20, three touches and one score) the dunk loads for those medals: any score is bronze; a dunk
//           of at least `silver` spheres is silver; of at least `gold`, gold.
//   trips:  (WO19) the layout for the trips-and-clock match (rules.sudden.on false, #trips).
//   sudden: (WO20) the denser layout for three touches and one score (rules.sudden.on).
// A layout: { lines, goal }.
//   lines:  lines of defence across the pitch at x; each slot is a defender of `type` whose home is (line.x, slot.y).
//   goal:   defenders whose home is the Rift carry post round the goal (Leaper on the rim, bumper in the lane,
//           hugger trapping), so the last stand works as in WO17.
// The pitch runs x -36..36, y -10..10; the start is (-32, 0), the goal (31, 0).
const line = (x, ...slots) => ({ x, slots: slots.map(([type, y]) => ({ type, y })) });

export const teams = [
  {
    id: 'bouncers',
    target: 25,
    speed: 1,
    silver: 4,
    gold: 8,
    trips: {
      lines: [line(-5, ['bumper', -4], ['bumper', 4])],
      goal: ['bumper'],
    },
    // Learn the bumper's wind-up.
    sudden: {
      lines: [
        line(-18, ['bumper', -5], ['bumper', 5]),
        line(0, ['bumper', -7], ['bumper', 0], ['bumper', 7]),
        line(16, ['bumper', -4], ['bumper', 4]),
      ],
      goal: ['bumper'],
    },
  },
  {
    id: 'rimRats',
    target: 32,
    speed: 1,
    silver: 4,
    gold: 8,
    trips: {
      lines: [line(-10, ['bumper', 0]), line(8, ['leaper', 0])],
      goal: ['leaper', 'leaper'],
    },
    // Learn the Leaper.
    sudden: {
      lines: [
        line(-16, ['bumper', -6], ['bumper', 6], ['leaper', 0]),
        line(2, ['leaper', -5], ['leaper', 5], ['bumper', 0]),
        line(16, ['bumper', -6], ['bumper', 6]),
      ],
      goal: ['leaper', 'leaper'],
    },
  },
  {
    id: 'stickyFingers',
    target: 38,
    speed: 1,
    silver: 5,
    gold: 9,
    trips: {
      lines: [line(-14, ['grabber', -5], ['grabber', 5]), line(4, ['grabber', 0], ['hugger', 4])],
      goal: ['leaper'],
    },
    // Hold on to your load.
    sudden: {
      lines: [
        line(-20, ['grabber', -6], ['grabber', 0], ['grabber', 6]),
        line(-4, ['hugger', -4], ['hugger', 4], ['bumper', 0]),
        line(12, ['grabber', -5], ['grabber', 5], ['leaper', 0]),
      ],
      goal: ['leaper', 'hugger'],
    },
  },
  {
    id: 'theWall',
    target: 44,
    speed: 1,
    silver: 5,
    gold: 10,
    trips: {
      lines: [
        line(-8, ['bumper', -6], ['bumper', 0], ['bumper', 6]),
        line(12, ['bumper', -3], ['bumper', 3]),
      ],
      goal: ['leaper', 'hugger'],
    },
    // Find the gap, time the wind-up.
    sudden: {
      lines: [
        line(-18, ['bumper', -8], ['bumper', -4], ['bumper', 0], ['bumper', 4], ['bumper', 8]),
        line(0, ['bumper', -6], ['bumper', -2], ['bumper', 2], ['bumper', 6]),
        line(16, ['bumper', -8], ['bumper', -4], ['bumper', 0], ['bumper', 4], ['bumper', 8]),
      ],
      goal: ['leaper', 'hugger'],
    },
  },
  {
    id: 'fullCourt',
    target: 52,
    speed: 1.1,
    silver: 6,
    gold: 12,
    trips: {
      lines: [
        line(-16, ['grabber', -5], ['grabber', 5]),
        line(-2, ['bumper', -4], ['bumper', 4], ['hugger', 0]),
        line(14, ['leaper', 0], ['bumper', 5]),
      ],
      goal: ['leaper', 'bumper', 'hugger'],
    },
    // Everything.
    sudden: {
      lines: [
        line(-20, ['grabber', -6], ['grabber', 6], ['bumper', 0]),
        line(-8, ['hugger', -5], ['hugger', 5], ['leaper', 0]),
        line(4, ['bumper', -7], ['bumper', -2], ['bumper', 3], ['bumper', 8]),
        line(16, ['leaper', -4], ['leaper', 4], ['grabber', 0]),
      ],
      goal: ['leaper', 'bumper', 'hugger'],
    },
  },
];
