// Sound recipes, all made in code (no audio files), from the greybox's sfx table.
// Sound ids are permanent: never rename one once it exists.
//
// A recipe is a list of layers, played together:
//   { tone: freq, d, wave, vol, slide, delay }  an oscillator from freq, sliding to freq * slide over d seconds
//   { noise: d, vol, freq, delay }              low-passed noise, the filter falling from freq
//   { note: step, d, wave, vol, mult, delay }   a tone at note(n + step) * mult, n from the event (scale below)
//   { arp: max, gap, d, wave, vol }             notes 0..min(n, max)-1, gap seconds apart, then a held tail note
// vol, noise vol may be scaled by the event's speed: volPerSpeed, volMax.
export const sound = {
  volume: 0.6,
  // pickup climbs this scale with the stack height; bank plays it back. Semitones above base.
  scale: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31],
  base: 330,
  // Landings softer than this (units per second) make no sound.
  landMinSpeed: 3,
  // The style sound climbs this many scale steps per point of style value (WO8).
  styleStep: 2,
  recipes: {
    jump: [{ tone: 300, d: 0.16, wave: 'square', vol: 0.07, slide: 1.9 }],
    land: [
      { noise: 0.12, vol: 0.1, volPerSpeed: 0.012, volMax: 0.4, freq: 500 },
      { tone: 95, d: 0.1, wave: 'sine', vol: 0.25, slide: 0.5 },
    ],
    pickup: [
      { note: 0, d: 0.1, wave: 'triangle', vol: 0.16 },
      { note: 0, mult: 2, d: 0.06, wave: 'sine', vol: 0.05, delay: 0.03 },
    ],
    bank: [{ arp: 8, gap: 0.045, d: 0.16, wave: 'triangle', vol: 0.14, tailD: 0.4, tailWave: 'sine', tailVol: 0.18 }],
    dunk: [
      { tone: 70, d: 0.55, wave: 'sine', vol: 0.7, slide: 0.4 },
      { noise: 0.45, vol: 0.5, freq: 1400 },
      { note: 3, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.05 },
      { note: 4, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.08 },
      { note: 5, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.11 },
      { note: 6, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.14 },
      { note: 7, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.17 },
    ],
    hit: [
      { noise: 0.25, vol: 0.5, freq: 700 },
      { tone: 170, d: 0.3, wave: 'sawtooth', vol: 0.18, slide: 0.3 },
    ],
    bonk: [
      { tone: 210, d: 0.16, wave: 'square', vol: 0.12, slide: 0.5 },
      { noise: 0.08, vol: 0.2, freq: 900 },
    ],
    whoosh: [{ noise: 0.2, vol: 0.22, freq: 2400 }],
    smack: [
      { tone: 130, d: 0.2, wave: 'square', vol: 0.22, slide: 0.45 },
      { noise: 0.12, vol: 0.35, freq: 1100 },
    ],
    slam: [
      { tone: 60, d: 0.4, wave: 'sine', vol: 0.6, slide: 0.5 },
      { noise: 0.3, vol: 0.45, freq: 900 },
    ],
    stomp: [
      { tone: 420, d: 0.12, wave: 'square', vol: 0.1, slide: 2.1 },
      { noise: 0.06, vol: 0.2, freq: 1200 },
    ],
    steal: [{ tone: 760, d: 0.14, wave: 'sawtooth', vol: 0.06, slide: 0.5 }],
    wind: [{ tone: 180, d: 0.5, wave: 'sawtooth', vol: 0.05, slide: 3.2 }],
    hug: [
      { tone: 240, d: 0.18, wave: 'sine', vol: 0.14, slide: 0.7 },
      { tone: 300, d: 0.18, wave: 'sine', vol: 0.1, slide: 0.7, delay: 0.08 },
    ],
    drop: [{ tone: 520, d: 0.1, wave: 'triangle', vol: 0.08, slide: 0.5 }],
    denied: [{ tone: 110, d: 0.09, wave: 'square', vol: 0.08, slide: 0.8 }],
    // The loop (WO8).
    tick: [{ tone: 1200, d: 0.05, wave: 'square', vol: 0.05 }],
    buzzer: [
      { tone: 150, d: 0.7, wave: 'sawtooth', vol: 0.16, slide: 0.9 },
      { tone: 152, d: 0.7, wave: 'square', vol: 0.1, slide: 0.9 },
      { noise: 0.3, vol: 0.2, freq: 600 },
    ],
    lost: [{ tone: 700, d: 0.09, wave: 'triangle', vol: 0.09, slide: 0.35 }],
    // Pitched by the move's style value (n): higher value, higher notes.
    style: [
      { note: 4, d: 0.12, wave: 'triangle', vol: 0.12 },
      { note: 6, d: 0.12, wave: 'triangle', vol: 0.12, delay: 0.07 },
      { note: 8, d: 0.25, wave: 'sine', vol: 0.14, delay: 0.14 },
    ],
    buy: [
      { note: 5, absolute: true, d: 0.08, wave: 'square', vol: 0.07 },
      { note: 8, absolute: true, d: 0.18, wave: 'triangle', vol: 0.12, delay: 0.06 },
      { noise: 0.05, vol: 0.08, freq: 3000 },
    ],
    doubleJump: [{ tone: 420, d: 0.14, wave: 'square', vol: 0.06, slide: 2.2 }, { noise: 0.08, vol: 0.12, freq: 2000 }],
    trampoline: [{ tone: 140, d: 0.3, wave: 'sine', vol: 0.3, slide: 3.5 }, { tone: 280, d: 0.2, wave: 'triangle', vol: 0.08, slide: 2.5, delay: 0.03 }],
    // (WO10) The momentum plant: a short skid squeak.
    plant: [
      { noise: 0.12, vol: 0.18, freq: 2200 },
      { tone: 520, d: 0.12, wave: 'square', vol: 0.05, slide: 0.7 },
    ],
    // (WO9) A shuffle: three quick noise flicks and a rising blip.
    reroll: [
      { noise: 0.04, vol: 0.1, freq: 4000 },
      { noise: 0.04, vol: 0.1, freq: 3200, delay: 0.05 },
      { noise: 0.04, vol: 0.1, freq: 2600, delay: 0.1 },
      { tone: 500, d: 0.12, wave: 'triangle', vol: 0.1, slide: 1.8, delay: 0.14 },
    ],
    // A grabber pops on a decoy: a wet pop, then a deflating whistle.
    decoyPop: [
      { noise: 0.06, vol: 0.25, freq: 2500 },
      { tone: 900, d: 0.3, wave: 'sine', vol: 0.12, slide: 0.25, delay: 0.03 },
    ],
    // Pal clings to a grabber: the hugger's two soft notes, brighter and rising.
    pal: [
      { tone: 330, d: 0.14, wave: 'sine', vol: 0.14, slide: 1.3 },
      { tone: 440, d: 0.18, wave: 'sine', vol: 0.12, slide: 1.3, delay: 0.08 },
    ],
    // (WO12) The air dash: a quick airy whip.
    airDash: [
      { noise: 0.14, vol: 0.2, freq: 3000 },
      { tone: 500, d: 0.1, wave: 'triangle', vol: 0.06, slide: 1.5 },
    ],
    // (WO13) The dash wind-up: a short rising whir that the tackle's whoosh follows.
    dashCharge: [
      { tone: 200, d: 0.12, wave: 'square', vol: 0.06, slide: 1.8 },
      { noise: 0.06, vol: 0.08, freq: 1500 },
    ],
    // A move denied for lack of stamina: a tired low sigh.
    winded: [
      { tone: 140, d: 0.2, wave: 'sine', vol: 0.1, slide: 0.6 },
      { noise: 0.1, vol: 0.06, freq: 500 },
    ],
    // The Leaper: coiling (a rising creak), leaping, and swatting the player down.
    coil: [{ tone: 160, d: 0.3, wave: 'sine', vol: 0.08, slide: 1.6 }],
    leap: [
      { tone: 220, d: 0.22, wave: 'square', vol: 0.08, slide: 2.4 },
      { noise: 0.06, vol: 0.12, freq: 1800 },
    ],
    swat: [
      { noise: 0.12, vol: 0.35, freq: 1000 },
      { tone: 300, d: 0.15, wave: 'square', vol: 0.12, slide: 0.4 },
    ],
    // (WO14) The giant. A low content hum (a nod, a grin); a laugh of three low pulses; a growl (his temper
    // crossing into fury, and the slam's wind-up); his arm sweeping in; a gift landing; his fist hitting the court.
    giantHum: [{ tone: 70, d: 0.6, wave: 'sine', vol: 0.25, slide: 1.1 }],
    giantLaugh: [
      { tone: 95, d: 0.12, wave: 'triangle', vol: 0.2, slide: 0.8 },
      { tone: 95, d: 0.12, wave: 'triangle', vol: 0.2, slide: 0.8, delay: 0.15 },
      { tone: 95, d: 0.12, wave: 'triangle', vol: 0.2, slide: 0.8, delay: 0.3 },
    ],
    giantGrowl: [
      { noise: 0.8, vol: 0.18, freq: 300 },
      { tone: 55, d: 0.8, wave: 'sawtooth', vol: 0.1, slide: 0.7 },
    ],
    giantReach: [{ noise: 0.5, vol: 0.12, freq: 500 }],
    giantGift: [
      { note: 5, d: 0.15, wave: 'triangle', vol: 0.12 },
      { note: 8, d: 0.2, wave: 'triangle', vol: 0.12, delay: 0.1 },
      { note: 12, d: 0.35, wave: 'sine', vol: 0.14, delay: 0.2 },
    ],
    giantSlam: [
      { tone: 40, d: 0.7, wave: 'sine', vol: 0.8, slide: 0.5 },
      { noise: 1.2, vol: 0.55, freq: 400 },
    ],
    // (WO16) The target loop. targetReached and pickupFun are arpeggios: the event passes the note count.
    targetReached: [{ arp: 10, gap: 0.04, d: 0.18, wave: 'triangle', vol: 0.16, tailD: 0.6, tailWave: 'sine', tailVol: 0.2 }],
    orbsAppear: [{ tone: 260, d: 0.5, wave: 'sine', vol: 0.12, slide: 1.6 }],
    picked: [
      { note: 7, d: 0.15, wave: 'triangle', vol: 0.14 },
      { note: 12, d: 0.35, wave: 'sine', vol: 0.16, delay: 0.08 },
    ],
    pickGone: [{ noise: 0.15, vol: 0.18, freq: 3500 }],
    // (WO16) Pickups.
    pickupHealth: [
      { note: 4, d: 0.12, wave: 'sine', vol: 0.14 },
      { note: 9, d: 0.25, wave: 'sine', vol: 0.14, delay: 0.08 },
    ],
    pickupStamina: [{ tone: 400, d: 0.2, wave: 'triangle', vol: 0.12, slide: 2 }],
    pickupFun: [{ arp: 4, gap: 0.05, d: 0.12, wave: 'square', vol: 0.07 }], // magnet, moon, bowling, freeze
    effectEnd: [{ tone: 500, d: 0.2, wave: 'triangle', vol: 0.08, slide: 0.5 }],
    pickupGone: [{ noise: 0.06, vol: 0.06, freq: 2500 }],
    // (WO17) Rift rules: the defence setting (a two-blip whistle), being disarmed and armed again, a bounce off a
    // head while carrying.
    defenceSet: [
      { tone: 1800, d: 0.18, wave: 'sine', vol: 0.08, slide: 0.95 },
      { tone: 1800, d: 0.12, wave: 'sine', vol: 0.07, slide: 0.95, delay: 0.2 },
    ],
    disarmed: [{ tone: 240, d: 0.1, wave: 'triangle', vol: 0.06, slide: 0.8 }],
    armed: [{ tone: 300, d: 0.1, wave: 'triangle', vol: 0.06, slide: 1.4 }],
    bounce: [{ tone: 520, d: 0.08, wave: 'sine', vol: 0.08, slide: 1.6 }],
    // (WO19) The pitch: the match's long whistle, a trip's end (an arpeggio of its spheres) and start, the match
    // won or lost, and one chime per medal earned (bronze to gold, medalGap apart).
    matchStart: [{ tone: 1800, d: 0.35, wave: 'sine', vol: 0.1, slide: 0.95 }],
    tripEnd: [{ arp: 6, gap: 0.04, d: 0.14, wave: 'triangle', vol: 0.12 }],
    tripStart: [{ tone: 1800, d: 0.12, wave: 'sine', vol: 0.08, slide: 0.95 }],
    matchWon: [{ arp: 12, gap: 0.05, d: 0.2, wave: 'triangle', vol: 0.16, tailD: 0.8, tailWave: 'sine', tailVol: 0.2 }],
    matchLost: [{ tone: 220, d: 0.6, wave: 'triangle', vol: 0.12, slide: 0.6 }],
    medal: [
      { note: 12, d: 0.3, wave: 'sine', vol: 0.14 },
      { note: 16, d: 0.4, wave: 'sine', vol: 0.14, delay: 0.12 },
    ],
    // (WO20) Three touches: out (the third touch), a new attempt's whistle, and the carried load reaching a medal's
    // load (silver or gold as a dunk). A touch itself uses hit.
    out: [
      { noise: 0.3, vol: 0.5, freq: 600 },
      { tone: 200, d: 0.35, wave: 'square', vol: 0.12, slide: 0.4 },
    ],
    retry: [{ tone: 1800, d: 0.1, wave: 'sine', vol: 0.07, slide: 0.95 }],
    medalLoad: [{ note: 9, d: 0.12, wave: 'triangle', vol: 0.1 }],
    // (WO21) The charged jump: a rising tone as it starts charging, a ping when full, the launch.
    charge: [{ tone: 180, d: 0.7, wave: 'triangle', vol: 0.06, slide: 2.2 }],
    chargeFull: [{ note: 12, d: 0.12, wave: 'sine', vol: 0.1 }],
    chargeJump: [
      { tone: 260, d: 0.25, wave: 'square', vol: 0.08, slide: 2.6 },
      { noise: 0.12, vol: 0.2, freq: 1800 },
    ],
    // (WO21) Downward: the floor breaking, a bomb, the next floor reached, a creature falling off the edge.
    breakthrough: [
      { tone: 45, d: 0.9, wave: 'sine', vol: 0.8, slide: 0.4 },
      { noise: 1, vol: 0.6, freq: 500 },
    ],
    bomb: [
      { tone: 60, d: 0.5, wave: 'sine', vol: 0.6, slide: 0.5 },
      { noise: 0.5, vol: 0.4, freq: 900 },
    ],
    floorReached: [{ arp: 5, gap: 0.05, d: 0.12, wave: 'triangle', vol: 0.1 }],
    knockout: [{ tone: 600, d: 0.4, wave: 'triangle', vol: 0.06, slide: 0.3 }],
    // (WO22) The bomb (Downward): the fuse hisses while carrying, louder per sphere (volPerSphere, up to volMax),
    // retriggered every fuseHissEvery seconds; and the cracks open once, when the power first reaches the floor's
    // strength. Neither is a sim event: the audio's bomb loop plays them from the world each frame.
    fuseHiss: [{ noise: 0.25, vol: 0.02, volPerSphere: 0.004, volMax: 0.07, freq: 4500 }],
    cracksOpen: [
      { tone: 900, d: 0.25, wave: 'triangle', vol: 0.06, slide: 0.6 },
      { noise: 0.08, vol: 0.12, freq: 3000 },
    ],
    // (WO24) The arena's creatures (the designer's picks, in the style of the others).
    // Spitter: the wind-up's rising gurgle (its tell), the spit's wet pop, the blob landing, stepping in a puddle.
    spitWind: [
      { tone: 140, d: 0.8, wave: 'sawtooth', vol: 0.05, slide: 2.2 },
      { noise: 0.8, vol: 0.05, freq: 700 },
    ],
    spit: [
      { tone: 420, d: 0.12, wave: 'sine', vol: 0.12, slide: 0.4 },
      { noise: 0.06, vol: 0.12, freq: 1600 },
    ],
    splat: [
      { noise: 0.22, vol: 0.28, freq: 900 },
      { tone: 160, d: 0.18, wave: 'sine', vol: 0.12, slide: 0.5 },
    ],
    puddleStep: [{ noise: 0.14, vol: 0.12, freq: 1300 }],
    // Splitter: the crackle before the split (its tell), the split (a pop and a squeak), a splitling popping.
    splitWarn: [
      { noise: 0.4, vol: 0.1, freq: 5000 },
      { tone: 700, d: 0.4, wave: 'square', vol: 0.03, slide: 1.4 },
    ],
    split: [
      { noise: 0.08, vol: 0.3, freq: 2400 },
      { tone: 900, d: 0.14, wave: 'triangle', vol: 0.08, slide: 1.8, delay: 0.05 },
    ],
    splitlingPop: [
      { noise: 0.05, vol: 0.18, freq: 3000 },
      { tone: 1200, d: 0.08, wave: 'triangle', vol: 0.05, slide: 1.5 },
    ],
    // Shielder: a block (a clang), a shove (a heavy thud).
    clang: [
      { tone: 620, d: 0.35, wave: 'square', vol: 0.06, slide: 0.98 },
      { tone: 930, d: 0.25, wave: 'triangle', vol: 0.06, slide: 0.98 },
      { noise: 0.05, vol: 0.2, freq: 6000 },
    ],
    shove: [
      { tone: 90, d: 0.22, wave: 'sine', vol: 0.4, slide: 0.6 },
      { noise: 0.12, vol: 0.25, freq: 700 },
    ],
    // Swarm: the buzz (a soft loop, louder the closer the nearest mite: retriggered every buzzEvery seconds, n is
    // the closeness 0..buzzSteps, per volPerSphere), a nibble, a mite popping.
    buzz: [{ tone: 210, d: 0.3, wave: 'sawtooth', vol: 0, volPerSphere: 0.006, volMax: 0.06, slide: 1.04 }],
    nibble: [
      { tone: 1500, d: 0.05, wave: 'square', vol: 0.04, slide: 0.7 },
      { noise: 0.04, vol: 0.1, freq: 4000 },
    ],
    mitePop: [
      { noise: 0.04, vol: 0.15, freq: 3500 },
      { tone: 1600, d: 0.06, wave: 'sine', vol: 0.05, slide: 2 },
    ],
    // The arena: a new creature joins (a short sting), the spheres a splitter's bump knocks loose.
    newCreature: [
      { note: 7, d: 0.1, wave: 'square', vol: 0.06, absolute: true },
      { note: 11, d: 0.25, wave: 'square', vol: 0.06, absolute: true, delay: 0.1 },
    ],
    bump: [{ tone: 300, d: 0.1, wave: 'triangle', vol: 0.1, slide: 0.6 }],
    // (WO25) Shoot: aiming (a rising tone), the arc first reaching the hole, the release, a press with nothing
    // carried (a dry click), a shot caught by the hoop (the dunk, plus a swish).
    // (WO26) The aim's tone swells a little as it rises (swell: the volume it grows to, x vol).
    aim: [{ tone: 200, d: 0.9, wave: 'triangle', vol: 0.06, slide: 2, swell: 1.6 }],
    onTarget: [{ note: 12, d: 0.08, wave: 'sine', vol: 0.08 }],
    shootRelease: [
      { noise: 0.15, vol: 0.25, freq: 2200 },
      { tone: 300, d: 0.2, wave: 'square', vol: 0.07, slide: 2.4 },
    ],
    shootEmpty: [{ tone: 140, d: 0.06, wave: 'square', vol: 0.06, slide: 0.7 }],
    shotIn: [
      { tone: 70, d: 0.55, wave: 'sine', vol: 0.7, slide: 0.4 },
      { noise: 0.45, vol: 0.5, freq: 1400 },
      { note: 3, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.05 },
      { note: 4, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.08 },
      { note: 5, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.11 },
      { note: 6, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.14 },
      { note: 7, absolute: true, d: 0.3, wave: 'sawtooth', vol: 0.05, delay: 0.17 },
      { noise: 0.3, vol: 0.3, freq: 4000 },
    ],
    // (WO25) The rest of a swarm fleeing after one mite hurt you (the designer's pick: a falling chirp).
    swarmFlees: [{ tone: 1400, d: 0.25, wave: 'triangle', vol: 0.05, slide: 0.5 }],
  },
  fuseHissEvery: 0.25,
  // (WO26) A swelling tone peaks this far through its length; a shot's release plays at volume x (base + perF x the
  // hold fraction).
  swellAt: 0.9,
  shootReleaseGain: { base: 0.6, perF: 0.4 },
  // (WO24) The swarm's buzz: retriggered this often, within buzzRange of the nearest mite, in this many loudness steps.
  buzzEvery: 0.28,
  buzzRange: 8,
  buzzSteps: 10,
  // (WO16) Notes the arpeggios play: the target's fanfare, and a fun pickup's.
  targetArp: 10,
  pickupArp: 4,
  // (WO19) The match won's fanfare notes, and the seconds between medal chimes (each starts after the last).
  matchWonArp: 12,
  medalGap: 0.45,
  // Lowest frequencies the slides and filters fall to.
  minFreq: 20,
  minFilter: 60,
  filterFall: 0.2,
  release: 0.03,
};
