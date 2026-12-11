// The pitch's ladder of teams (WO19), in ladder order. Plain data: no imports, no logic.
// Names and playbooks are strings in src/i18n/en.json (team.<id>.name, team.<id>.playbook); placeholders that
// Sinclair will rename.
//
// A team: { id, target, speed, lines, goal }.
//   target: the score to beat (bank value, as under Rift rules); medals at rules.teamsMedals of it.
//   speed:  scales rules.defenderSpeed for this team.
//   lines:  lines of defence across the pitch at x; each slot is a defender of `type` whose home is (line.x, slot.y).
//   goal:   defenders whose home is the Rift carry post round the goal (Leaper on the rim, bumper in the lane,
//           hugger trapping), so the last stand works as in WO17.
export const teams = [
  {
    id: 'bouncers',
    target: 25,
    speed: 1,
    lines: [{ x: -5, slots: [{ type: 'bumper', y: -4 }, { type: 'bumper', y: 4 }] }],
    goal: ['bumper'],
  },
  {
    id: 'rimRats',
    target: 32,
    speed: 1,
    lines: [
      { x: -10, slots: [{ type: 'bumper', y: 0 }] },
      { x: 8, slots: [{ type: 'leaper', y: 0 }] },
    ],
    goal: ['leaper', 'leaper'],
  },
  {
    id: 'stickyFingers',
    target: 38,
    speed: 1,
    lines: [
      { x: -14, slots: [{ type: 'grabber', y: -5 }, { type: 'grabber', y: 5 }] },
      { x: 4, slots: [{ type: 'grabber', y: 0 }, { type: 'hugger', y: 4 }] },
    ],
    goal: ['leaper'],
  },
  {
    id: 'theWall',
    target: 44,
    speed: 1,
    lines: [
      { x: -8, slots: [{ type: 'bumper', y: -6 }, { type: 'bumper', y: 0 }, { type: 'bumper', y: 6 }] },
      { x: 12, slots: [{ type: 'bumper', y: -3 }, { type: 'bumper', y: 3 }] },
    ],
    goal: ['leaper', 'hugger'],
  },
  {
    id: 'fullCourt',
    target: 52,
    speed: 1.1,
    lines: [
      { x: -16, slots: [{ type: 'grabber', y: -5 }, { type: 'grabber', y: 5 }] },
      { x: -2, slots: [{ type: 'bumper', y: -4 }, { type: 'bumper', y: 4 }, { type: 'hugger', y: 0 }] },
      { x: 14, slots: [{ type: 'leaper', y: 0 }, { type: 'bumper', y: 5 }] },
    ],
    goal: ['leaper', 'bumper', 'hugger'],
  },
];
