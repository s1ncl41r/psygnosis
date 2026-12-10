// Game rules: loot, bank, defenders, modes. Plain data: no imports, no logic.
// Values named in WO3 are marked (WO3); everything else is taken from the greybox (reference/greybox.html).
export const rules = {
  // --- Court (WO5) ---
  // 'circle' is the court. 'rect' (looks.courtSize) is shelved: never offered, its code kept working.
  courtShape: 'circle',
  courtRadius: 14, // about the floor area of the old 32 by 20 rectangle
  wallSegments: 48, // flat wall pieces round the rim, each overlapping its neighbours
  wallOverlap: 1.05, // each piece is this much longer than the gap it covers
  exitCount: 4, // spaced evenly round the rim...
  exitFirstAngle: 45, // ...starting here (degrees from +x toward +y): where the old corners were

  // --- Loot ---
  lootCount: 14, // (WO3) blocks on the court at the start
  lootHalf: 0.22, // half-size of a block (greybox box 0.44)
  lootMass: 0.15,
  lootDamping: 0.25, // linear and angular damping
  lootDropHeight: [2.5, 4.5], // a new block drops in from a height in this range
  lootSpin: 6, // a new block starts tumbling at up to this many radians per second on each axis
  lootEdgeMargin: 1.5, // new blocks keep this far from the court edge
  lootAvoidBank: 4.6, // ...this far from the court centre
  lootAvoidExit: 2.4, // ...and this far from an exit
  lootPlaceTries: 40,
  pickupRadius: 1.05, // (WO3)
  pickupMaxHeight: 1.6, // block and player centres must both be below this to pick up
  weightPerBlock: 0.025, // (WO3) each carried block slows the player by this fraction
  minSpeedFactor: 0.5, // carrying never slows below half speed
  jumpLossPerBlock: 0.02, // each carried block lowers jump power by this fraction
  minJumpFactor: 0.6, // never below 60%
  maxBlocks: 60, // (WO3) cap on blocks in the game
  // The stack: the first block's centre sits this far above the top of the player, each next one this much higher.
  stackStart: 0.22,
  stackStep: 0.45,

  // Scatter: blocks knocked off the stack.
  scatterSpeed: 9, // outward speed up to this (from 40% of it)
  scatterUp: [4, 8], // upward speed range, before chaos
  scatterSpin: 12,
  scatterNoPickup: 0.5, // (WO3) seconds a scattered block can't be picked up
  scatterExpire: 5.5, // (WO3) every second scattered block expires after this many seconds
  lootRespawn: 2.5, // (WO3) seconds before a block lost for good is replaced
  dropSpeed: 6, // a grabber dropping its block throws it at up to this speed

  // --- Bank and dunk ---
  bankRadius: 1.6, // (WO3)
  hoopHeight: 2.2, // (WO3) drawn only
  dunkMinHeight: 1.5, // (WO3) the ball's centre must be above this, in the air, to dunk
  bankMaxHeight: 1.2, // a walk-in bank needs the ball's centre below this
  dunkDropSpeed: 24, // (WO3)
  pointsPerBlock: 10,
  dunkMultiplier: 2,
  streakWindow: 9, // (WO3) seconds
  bankPulse: 9, // (WO3) defenders within this are thrown back by a bank
  dunkPulse: 12, // (WO3) ...and within this by a dunk
  bankDizzy: 0.7,
  bankThrow: 16, // throw speed at the bank centre, falling off to bankThrowMin at the edge
  bankThrowMin: 4,
  bankThrowLatched: 15, // a hugger clinging on is thrown this hard
  bankUp: 8,
  dunkUp: 12,
  dunkThrowScale: 1.4,

  // --- Defenders ---
  defenderSpeed: 5.7, // (WO3)
  heatPerBlock: 0.05, // (WO3) each carried block adds this fraction to defender speed
  baseDefenders: 3, // (WO3) run rules
  blocksPerDefender: 3, // (WO3)
  maxHeatDefenders: 11, // run rules heat cap
  maxDefenders: 14, // (WO3) cap on defenders
  heatCheckEvery: 0.4, // seconds between heat checks
  exitInset: 1.3, // exits sit this far in from the rim (rect: from each corner, on both axes)
  exitReach: 1, // a leaving defender is gone within this of an exit
  spawnOrder: ['bumper', 'grabber', 'bumper', 'grabber', 'hugger', 'grabber', 'bumper', 'hugger', 'grabber', 'bumper'],
  firstCooldown: [0.5, 1.5], // a new defender's first cooldown range
  groundSteerHeight: 0.35, // defenders only steer with their centre within this of resting height
  spawnLift: 0.05, // defenders appear this far above the court
  defenderDamping: 0.01, // linear damping while upright
  leaveGrip: 4,

  bumperWindup: 0.55, // (WO3) seconds a bumper winds up (flashes and shakes) before charging: its tell
  bumper: {
    radius: 0.58, // half-size of the cube
    mass: 2.6, // (WO3)
    stalkSpeed: 0.55, // (WO3) of defender speed
    stalkGrip: 3,
    windupRange: 7.5, // (WO3)
    windupBrake: 6, // per second, while winding up
    aimLead: 0.25, // seconds of player velocity it aims ahead
    aimLockBefore: 0.15, // stops re-aiming this long before the charge
    chargeSpeed: 2.7, // (WO3) of defender speed
    chargeCap: 25, // (WO3)
    chargeTime: 0.8, // (WO3)
    rest: [1.1, 2], // (WO3) seconds after a charge
    bonkDizzy: 1.6, // (WO3)
    bonkWallGap: 0.12, // a charge this close to a wall bonks
    bonkRebound: 0.5,
    bonkUp: 5,
    oofDizzy: 1.2,
    oofThrow: 10,
    oofUp: 8,
    oofReach: 0.25, // extra reach for a charge hitting another defender
    hitCooldown: 1.6, // after hitting the player
  },
  grabber: {
    radius: 0.42,
    mass: 0.7, // (WO3)
    chaseSpeed: 1.15, // of defender speed
    grip: 4,
    runGrip: 5,
    runSpeed: 1.25, // of defender speed, carrying...
    runCapOfPlayer: 0.93, // (WO3) ...but never faster than this fraction of the player's unloaded speed
    wobble: 2, // side-to-side wobble on the run to the exit, units
    exitReach: 1.2,
    blockSightRange: 8.5, // goes for the player only if no scattered block is nearer than this
    stealReach: 0.25,
    grabReach: 0.5,
    afterGone: 1.5, // cooldown after carrying a block out
    circleRadius: 4.3,
    circleSpin: 0.25,
    circleGrip: 3,
    carryLift: 0.35, // a carried block rides this far above its top
    // Not in the greybox: for this long after grabbing a block, touching the grabber doesn't count, so a
    // steal (which happens within touching range) isn't undone the very next step.
    stealGrace: 0.35,
    dropDizzy: 1, // (WO3)
    dropThrow: 7,
    dropUp: 6,
  },
  hugger: {
    radius: 0.55,
    mass: 1.2, // (WO3)
    walkSpeed: 0.62, // (WO3) of defender speed
    grip: 2.2,
    lead: 0.3, // seconds of player velocity it aims ahead
    clingTime: 2.6, // (WO3)
    slowEach: 0.6, // (WO3) player speed multiplier per clinging hugger
    shakeEvery: 0.9, // (WO3)
    firstShake: 0.7,
    jumpShortens: 1.3, // (WO3)
    orbit: 0.45, // clinging, it circles the player at this distance...
    orbitSpin: 0.5, // ...at this fraction of its wobble clock
    orbitUp: 0.15,
    letGoDizzy: 1.2,
    letGoThrow: 9,
    letGoUp: 6,
    afterCling: 2.5, // cooldown before it can cling again
    peelJitter: 0.3, // thrown off, it is first moved this far (at random) off the player...
    peelHeight: 0.8, // ...at this height
  },
  dizzy: {
    damping: 0.55, // linear damping while tumbling
    spin: 9, // random spin, radians per second, times chaos
    hopUp: 4, // hops upright with this upward speed
    afterCooldown: 1,
  },
  touchReach: 0.12, // player and defender touch within radii plus this
  wobbleRate: 7, // defenders' wobble clock, per second

  // --- The player's moves ---
  tackleHitReach: 0.5, // (centres) within radii plus this, during the lunge
  tackleDizzy: 1.7, // (WO3)
  tackleThrow: 15, // divided by sqrt(mass), plus tackleThrowMin
  tackleThrowMin: 4,
  tackleUp: 8,
  tackleSafeExtra: 0.1, // the player can't be hit for the lunge plus this
  stompDizzy: 1.3, // (WO3)
  stompMinFall: 2, // falling faster than this to stomp
  stompReach: 0.1,
  stompTopReach: 0.35, // the player's centre must be no higher than this above the defender's top plus radius
  stompPush: 2, // a stomped defender is pushed down at this speed
  stompBounceHeld: 1.05, // of jump power, jump held
  stompBounceTap: 0.7, // of jump power, jump not held
  slamWave: 4.6, // (WO3)
  slamDizzy: 1.1,
  slamThrow: 13, // divided by sqrt(mass)
  slamUp: 10,
  slamKick: 9, // blocks and props in the wave
  slamKickUp: 6,
  hitScatter: 4, // (WO3)
  hitSafe: 1.1, // (WO3)
  hitKnock: 11,
  hitUp: 6,
  toolCost: 0, // (WO3) blocks dropped per tackle or slam

  // --- Modes ---
  health: 5, // (WO3) run rules
  hitDamage: 1,
  playerStart: [0, 3.4],

  // --- Props (sandbox) ---
  maxPropBodies: 40, // (WO3)
  bigBall: { radius: 1.1, mass: 1.6, damping: 0.15, angDamping: 0.2, dropHeight: 3 },
  crate: { half: 0.4, mass: 0.35, damping: 0.2, gap: 0.82, lift: 0.02 },
  ramp: { half: [2.6, 1.7, 0.15], height: 0.72, tilt: 0.3 },
  propEdgeMargin: [4, 3], // an added prop keeps this far in from the edge ([across, along]; a circle uses the larger)
  propAvoidBank: 5,
  // The sandbox's starting props, per court shape: [kind, x, y].
  sandboxProps: {
    // (WO5) Three of the four gaps between exits; the one toward the camera (where the player starts) stays open.
    circle: [
      ['ramp', -9, 0],
      ['ball', 0, -9],
      ['crates', 9, 0],
    ],
    rect: [
      ['ramp', -9, -4.5],
      ['ball', 9, -4],
      ['crates', 9.5, 5],
    ],
  },
  outOfBoundsDepth: -3, // anything below this is put back
  outOfBoundsMargin: 0.5, // ...or further than this outside the court edge
  scatterMinLift: 0.08, // a scattered block starts at least this far above resting height
  resetArea: 3, // ...at a random spot within this of the centre
  resetHeight: 3,
};
