// Game rules: loot, bank, defenders, modes. Plain data: no imports, no logic.
// Values named in WO3 are marked (WO3); everything else is taken from the greybox (reference/greybox.html).
export const rules = {
  // --- Court (WO5) ---
  // 'circle' is the court. 'rect' (looks.courtSize) is shelved: never offered, its code kept working.
  courtShape: 'circle',
  courtRadius: 16.8, // (WO12, was 14: about the old 32 by 20 rectangle) 20% bigger
  wallSegments: 56, // (WO12, was 48) flat wall pieces round the rim, each overlapping its neighbours
  wallOverlap: 1.05, // each piece is this much longer than the gap it covers
  exitCount: 4, // spaced evenly round the rim...
  exitFirstAngle: 45, // ...starting here (degrees from +x toward +y): where the old corners were

  // --- Rift rules (WO17) ---
  // A test: the trip to the hole becomes a contest. Carrying disarms you (the dash only dodges, no slam, stomps
  // only bounce); defenders take posts round the hole instead of all chasing you; walk-ins barely count, dunks
  // count more the bigger the load; the dunk's wave grows with the load. `on: false` is the WO16 game (#classic).
  rift: {
    on: true,
    // The defence (src/sim/defenders/defence.js). H: the hole the player is nearest; P: the player.
    react: 0.35, // seconds a defender keeps heading to its old post after the stance changes (a readable beat)
    rimPost: 2.2, // Leaper (rim protector): this far from H toward P...
    rimSpread: 50, // ...a second Leaper this many degrees to the side, further ones alternating
    laneAt: 0.55, // Bumper (lane): this share of the way from H to P...
    laneSpread: 2.4, // ...the first in the middle, then this far to each side, then twice it
    laneGuard: 3, // (WO18) a posted bumper winds up only when the player comes within this of its post; with laneSpread 2.4 the lanes just overlap, so there's no free gap through the middle
    trapBack: 5, // Hugger (the trap): this far behind the player, on the far side from H (WO18: 3 -> 5, outside trapClose, so it waits behind you)...
    trapClose: 3.5, // ...and within this of the player it goes for you as before
    zoneRing: 5, // empty-handed: bumpers, Leapers and huggers spread on a ring this far round H
    postGap: 1.4, // two posts are kept at least this far apart
    postEdge: 0.5, // posts stay this far inside the court, beyond the defender's radius
    arrive: 1.5, // a defender slows as it comes within this of its post (so it settles, not orbits)
    setHop: 3.5, // the small hop (upward speed) each idle defender gives as the defence sets
    // Scoring: a bank's value replaces its sphere count, for the round's target and the points.
    walkValue: 0.25, // a walk-in or dash-in: each sphere is worth this
    loadBonus: 0.15, // a dunk of n: n x (1 + loadBonus x (n - 1)). 3 -> 3.9, 6 -> 10.5, 10 -> 23.5
    target: { first: 16, perRound: 5, max: 70 }, // round targets, in value, in place of rules.target
    // The dunk's wave: reach = min(waveMax, waveBase + wavePer x n); daze = bankDizzy x (1 + dazePer x n).
    waveBase: 5,
    wavePer: 1.2,
    waveMax: 18,
    dazePer: 0.12,
    feelPer: 0.06, // the dunk's shake and rumble grow by this share per sphere, up to their max
    bigDunk: 8, // a dunk of this many spheres or more also shows "MONSTER!"
  },

  // --- Loot ---
  lootCount: 17, // (WO3: 14; WO12: 17 for the bigger court) blocks on the court at the start
  // (WO16) Loot is glass spheres of this radius. lootHalf is the shelved box size (WO3-WO15 blocks).
  lootRadius: 0.25,
  lootHalf: 0.22, // (shelved) half-size of a block (greybox box 0.44)
  lootMass: 0.15,
  lootDamping: 0.25, // linear damping
  lootRollDamping: 1.5, // (WO16) angular damping, so a sphere doesn't roll forever
  // (WO16) Rolling drag: a sphere on the floor (centre within lootRollContact of its radius) loses this much
  // speed per second, and stops dead below it. Damping alone only eases speed off: a sphere thrown at 6 u/s
  // still rolled after 8 s and 10 units.
  lootRollDrag: 2.5,
  lootRollContact: 0.03,
  // (WO16) How carried loot shows: 'inside' (the spheres vanish into the player; the HUD counts them).
  // 'stack' (WO3-WO15: a swaying tower on the head) is shelved.
  carryShow: 'inside',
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
  // (Shelved with carryShow 'stack') The stack: the first block's centre sits this far above the top of the
  // player, each next one this much higher.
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
  // (WO12) The Leaper arrives as the 4th defender, and again as the 10th.
  spawnOrder: ['bumper', 'grabber', 'bumper', 'leaper', 'grabber', 'hugger', 'grabber', 'bumper', 'hugger', 'leaper', 'grabber', 'bumper'],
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
  // (WO12) Leaper: the air is no longer safe. It prowls a ring round the player, coils (crouched, glowing: its
  // tell, shown before you jump) when you're near, and leaps at you if you leave the ground, swatting you down.
  leaper: {
    radius: 0.5,
    mass: 0.9,
    prowlSpeed: 0.8, // of defender speed
    grip: 4,
    keepAt: 5, // prowls a ring this far from the player: it never touches you on the ground
    coilRange: 6.5, // coils when a grounded player is within this
    coilMax: 2.5, // seconds coiled with the player staying grounded before it gives up...
    rest: 1.5, // ...then this many seconds prowling before it can coil again
    giveUpHop: 3, // giving up, it hops this fast upward (not named in WO12)
    coilBrake: 8, // per second: how fast it stops when it coils (not named in WO12)
    reaction: 0.08, // seconds after the player leaves the ground before it leaps
    leapTime: 0.38, // it aims at where the player will be this many seconds after the leap
    leapMax: 22, // cap on launch speed
    leapMinTime: 0.15, // a leap counts as landed only after this many seconds (not named in WO12)
    swatMinHeight: 0.3, // a leaping Leaper touching a player this high (lowest point) off the ground swats them
    swatDown: 9, // the player's vertical speed becomes minus this...
    swatKnock: 4, // ...knocked this fast away from the Leaper...
    swatBlocks: 2, // ...and the top this many blocks scatter
    swatSafe: 0.6, // seconds the player is then safe from Leapers
    recover: [1.2, 1.8], // seconds standing still after a leap (open to stomps and tackles); random within
  },
  // (WO24) Spitter: defends at range. It stands off keepAt from you on the far side of the hole, winds up (its tell:
  // it rears back, its cheeks puff and glow, a rising gurgle) and lobs a blob on an arc to where you'll be. A ring
  // grows on the court at the landing spot for the whole flight (the second tell). A direct hit costs 1 health; the
  // blob leaves a puddle that slows you and stops jumps. Named values are WO24's; the rest are first guesses.
  spitter: {
    radius: 0.5, // (WO24)
    mass: 0.9, // (WO24)
    speed: 0.6, // (WO24) of defender speed
    grip: 3,
    keepAt: 9, // (WO24) stands this far from the player...
    arrive: 2, // ...slowing within this of its spot
    range: 13, // (WO24) fires when the player is within this...
    cd: [3, 4.5], // (WO24) ...and its cooldown (drawn in this range after each spit) is over
    windup: 0.8, // (WO24) seconds of wind-up: the tell
    windupBrake: 6, // per second, while winding up
    lead: 0.3, // (WO24) aims at where the player will be this many seconds after launch (locked at launch)
    flight: 1.1, // (WO24) seconds in the air
    arcHeight: 4, // the arc's peak above the straight line
    hitR: 0.9, // (WO24) the player within this of the landing spot (and low enough) is hit
    hitHeight: 1.2, // ...the player's lowest point below this
    recoil: 0.35, // seconds the snout recoils after a spit (drawn only)
    puddle: { r: 1.6, time: 4, slow: 0.5 }, // (WO24) radius, seconds, the player's speed in it
    puddleHeight: 0.3, // the player is in a puddle with its lowest point below this
  },
  // (WO24) Splitter: hunts. It plods after you and knocks spheres loose; dazed by anything, its seam glows and it
  // shudders for splitDelay (the tell), then it pops into split.count splitlings. No damage.
  splitter: {
    radius: 0.6, // (WO24)
    mass: 1.4, // (WO24)
    speed: 0.7, // (WO24) of defender speed
    grip: 3,
    loose: 1, // (WO24) spheres knocked off a carrier per touch...
    touchCd: 1.2, // (WO24) ...then this many seconds before it can again
    looseSpeed: 3, // a knocked-loose sphere pops out this fast (lands nearby)
    splitDelay: 0.4, // (WO24) seconds from the daze to the split
    split: { count: 2, life: 12 }, // (WO24) splitlings made, and how long they live
    splitThrow: 4, // the splitlings fly apart this fast...
    splitUp: 4, // ...and up
  },
  // (WO24) Splitling: a splitter's half. Same touch; knocked down, it pops for good (no further split).
  splitling: {
    radius: 0.32, // (WO24)
    mass: 0.4, // (WO24)
    speed: 1.3, // (WO24) of defender speed
    grip: 5,
  },
  // (WO24) Shielder: defends up close. A heavy blocker with a shield on its front that turns to face you; hits from
  // inside the shield's arc bounce off. It shoves a carrier who touches its front. It never charges. No damage.
  shielder: {
    radius: 0.62, // (WO24)
    mass: 3, // (WO24)
    speed: 0.5, // (WO24) of defender speed
    grip: 2.5,
    turnRate: 1.8, // (WO24) radians per second toward the player
    shieldArc: 120, // (WO24) degrees of its front the shield covers
    bounce: 9, // (WO24) a blocked attacker is bounced back this fast
    bigDunk: 6, // (WO24) a dunk wave of at least this many spheres knocks it down from any side
    shove: 6, // (WO24) a carrier touching its front is knocked back this fast...
    shoveUp: 3, // ...and up
    loose: 2, // (WO24) ...with this many spheres popped off...
    looseSpeed: 3, // ...out this fast (they land nearby)
    shoveCd: 1.5, // (WO24) seconds between shoves
    keepAt: 2.5, // with no post, it holds this far in front of the player, between them and the hole
  },
  // (WO24) Swarm: hunts in a crowd. One spawn brings count mites that flock after you and nibble spheres off a
  // carrier. Any tackle, stomp, slam wave, bank or dunk wave, or bowling contact pops the mites it reaches. No damage.
  swarm: {
    count: 7, // (WO24) mites per swarm
    slots: 2, // (WO24) a swarm counts as this many defenders toward the caps
    cohesion: 1.5, // (WO24) pull toward the swarm's centre, per unit of distance
    separation: 0.4, // (WO24) mites keep at least this far apart (between surfaces)...
    separationPush: 6, // ...pushed apart this hard
    nibbleCd: 1.5, // (WO24) seconds a mite waits after a nibble
    spawnSpread: 0.9, // the mites appear within this of the exit
    fleeSpeed: 1.4, // (WO25) of defender speed: after one mite hurts you, the rest run to the nearest exit and leave
  },
  mite: {
    radius: 0.18, // (WO24)
    mass: 0.08, // (WO24)
    speed: 1.2, // (WO24) of defender speed
    grip: 6,
    looseSpeed: 3, // a nibbled sphere pops out this fast (lands nearby)
  },
  // (WO14) The giant: a vast being beyond the far rim who owns the creatures and runs the games. His temper runs
  // from -1 (delighted) through 0 (calm) to +1 (furious); his mood shows in his eyes before he acts
  // (src/sim/giant.js). Values named in WO14 are marked; the rest are the giant study's or new.
  giant: {
    // (WO15) Shelved: his code, tuning and art are kept; #giant brings him back for a look. While shelved he
    // feels nothing and does nothing, isn't built or drawn, and his buttons, tuning group and stats are hidden.
    shelved: true,
    enabled: true, // (WO14) false: no acts, and he's gone from the dark (the sandbox's on/off button)
    drift: 0.04, // (WO14) temper eases toward 0 by this per second
    styleDelight: 0.015, // (WO14) temper falls by this x style value x blocks, on each style bank
    bankDelight: 0.02, // (WO14) any bank
    tallStack: 6, // (WO14) carrying at least this many...
    tallDelight: 0.02, // (WO14) ...lowers temper by this per second
    hitSour: 0.04, // (WO14) the player is hurt
    stealSour: 0.03, // (WO14) per block stolen
    lostSour: 0.04, // (WO14) per block lost at the buzzer
    dullAfter: 10, // (WO14) seconds without a bank before he's bored...
    dullSour: 0.06, // (WO14) ...then temper rises by this per second
    delightAt: -0.6, // (WO14) at or below this he gives a gift
    furyAt: 0.75, // (WO14) at or above this he slams
    actCooldown: 14, // (WO14) seconds after an act before the next
    firstActAfter: 10, // (WO14) in the run, no act before this many seconds into a round
    schemeLead: 0.8, // (WO14) seconds of shifty eyes before any act starts
    // How long each act lasts from its start, after which the cooldown begins (the study's reach and slam).
    actLength: { gift: 3.2, meddle: 3.2, slam: 3 },
    // Gift: blocks dropped near the player.
    giftBlocks: 5, // (WO14)
    giftDistance: [3, 5], // (WO14) from the player
    giftDropAt: 2.0, // (WO14) seconds into the act
    giftVent: 0.3, // (WO14) temper after a gift (he's had his fun)
    giftSpread: 0.5, // each block lands within this of the spot...
    giftDropHeight: [1, 2], // ...dropped from this high
    // Meddle: the next defender in spawnOrder dropped onto the court.
    meddleDistance: [6, 9], // (WO14) from the player
    meddleDropAt: 2.0, // (WO14)
    meddleVent: -0.15, // (WO14)
    meddleDropHeight: 2, // dropped from this high
    // A spot for a gift or a meddle keeps this far inside the court's edge (and a gift this far outside every
    // hole); tries this many seeded spots, then falls back to anywhere on the court.
    spotMargin: 1.2,
    spotTries: 24,
    // Slam: his fist comes down where the player is.
    slamAt: 1.35, // (WO14) seconds into the act
    slamLockBefore: 0.35, // (WO14) the aim follows the player until this long before impact, then stays
    slamRadius: 4.5, // (WO14)
    slamDamage: 1, // (WO14) health lost by a player inside (run and endless)
    slamThrow: 14, // (WO14) the player is knocked away from the fist this fast...
    slamUp: 9, // (WO14) ...and up
    slamVent: -0.9, // (WO14)
    // Reactions he shows (src/render/giant/): he laughs at a hit above this temper (else he winces); a charge
    // passing within nearMiss of the player (between surfaces) without hitting is a double take; a streak
    // reaching aweStreak is awe.
    laughAbove: 0.4,
    nearMiss: 1,
    aweStreak: 10,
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
  // (WO8) 'run' is the loop: timed rounds and a home between them. The old run rules (one endless round,
  // health, heat, death) are 'endless': shelved, never offered, reachable with ?mode=endless.
  // (WO19) 'pitch': a one-way attack on a long pitch against a ladder of creature teams (src/sim/match.js).
  // (WO21) 'down': Downward (a test): each floor an arena, dunk through it to fall to the next (src/sim/down.js).
  // (WO23) Downward is shelved: off the front end and the mode button; #down still boots it.
  // (WO24) 'arena': the arena (endless), one big round court where more creatures, and stranger ones, join the
  // longer you last (src/sim/arena.js).
  modes: { offered: ['sandbox', 'run', 'pitch', 'arena'], shelved: ['endless', 'down'] },
  // (WO29) Shelved looks (kept whole; a hash word brings each back): the clay look (WO27-28, #clay). Sinclair:
  // everything looks like it's sliding around; not an improvement.
  looks: { shelved: ['clay'] },
  // (WO24) The arena: a bigger round court, one hole, spheres respawning, health, pickups; no rounds, target, pick,
  // mutations or twists. Rift rules are on. The run ends when health runs out.
  arena: {
    courtRadius: 20, // (WO24) the run's is courtRadius (16.8)
    lootCount: 24, // (WO24) spheres on the court
    // (WO24) Creatures join at `at` seconds; on: false keeps a type out entirely (the tuning panel's checkboxes).
    roster: [
      { type: 'bumper', at: 0, on: true },
      { type: 'grabber', at: 0, on: true },
      { type: 'hugger', at: 30, on: true },
      { type: 'leaper', at: 60, on: true },
      { type: 'spitter', at: 90, on: true },
      { type: 'splitter', at: 120, on: true },
      { type: 'shielder', at: 150, on: true },
      { type: 'swarm', at: 180, on: true },
    ],
    base: { start: 3, every: 25, max: 12 }, // (WO24) the base count: start, +1 per `every` seconds, up to max
    heatMax: 16, // (WO24) heat adds one per blocksPerDefender carried, up to this
    maxDefenders: 18, // (WO24) the cap (a swarm counts as swarm.slots)
    // (WO24) Each new defender is drawn from the types that have joined, weighted.
    weights: { bumper: 3, grabber: 3, hugger: 2, leaper: 2, spitter: 2, splitter: 2, shielder: 2, swarm: 1 },
    stylePer: 0.5, // (WO24) a bank's points: n x (1 + stylePer x style value) x streak
    // (WO25) Touch hurts: touching any creature but a grabber costs health (unless it's your attack, on its head,
    // or it's dizzy). A hit's scatter is how you lose spheres: the creatures' own sphere-taking touches are off.
    // false: the WO24 arena (bumps, nibbles and shoves knock spheres loose; nothing hurts by touch).
    touchHurts: true,
    // (WO25) false: grabbers never steal from you; they scavenge loose and scattered spheres. true: WO24.
    grabberSteals: false,
    // (WO25) Bumpers take no post in the arena: they stalk you and wind up within bumper.windupRange. false: WO24.
    bumpersHunt: true,
  },
  // (WO21) The front end (src/ui/frontEnd.js): the modes it lists, each with its hash word and its variants (the
  // first is the default and writes no word), then the options every mode takes. Choosing writes the words, joined
  // by '+', as the page hash and reloads, so main.js's hash handling does the rest. Text in src/i18n/en.json under
  // front.<id>. docs/modes.md lists every word.
  frontEnd: {
    modes: [
      { id: 'sandbox', word: 'sandbox', variants: [] },
      { id: 'run', word: 'run', variants: [{ id: 'rift', word: null }, { id: 'classic', word: 'classic' }, { id: 'timed', word: 'timed' }] },
      { id: 'pitch', word: 'pitch', variants: [{ id: 'sudden', word: null }, { id: 'trips', word: 'trips' }] },
      // (WO24) The arena (endless).
      { id: 'arena', word: 'arena', variants: [] },
      // (WO23) Shelved: the menu skips it; its word still boots it (#down).
      { id: 'down', word: 'down', variants: [], shelved: true },
    ],
    options: [
      { id: 'movement', values: [{ id: 'momentum', word: null }, { id: 'grip', word: 'grip' }] },
      { id: 'giant', values: [{ id: 'off', word: null }, { id: 'on', word: 'giant' }] },
      // (WO27) The look. (WO29) Gummy is the default again; clay is the shelved WO27-28 experiment (#clay).
      { id: 'look', values: [{ id: 'gummy', word: null }, { id: 'clay', word: 'clay' }] },
    ],
  },
  // (WO21) Downward. Floors are discs of square tiles with an open edge and a void below; floor k's top is gap
  // below floor k-1's. Only two exist at once: the one you're on and the one below it.
  down: {
    radius: 14, // a floor's radius (tiles whose centre is inside it)
    tile: 2, // tile size; each tile is its own fixed collider, feel.floorThickness thick
    gap: 12, // height between floors
    // The eye: the floor's target, a glowing ring at a seeded spot at least inset from the edge. Only a slam takes it.
    eye: { r: 1.6, inset: 4 },
    // A floor's strength (the power a dunk in its eye needs): first + per x (k - 1).
    strength: { first: 6, per: 2 },
    // Spheres on each floor: first + per x (k - 1), scattered (seeded) at least edge from the edge.
    loot: { first: 14, per: 2, edge: 1.5 },
    // Creatures on each floor: first + per x (k - 1), from rules.spawnOrder in turn, at least awayFrom from the
    // player's landing spot and margin from the edge.
    creatures: { first: 3, per: 1, awayFrom: 6, margin: 2, tries: 24 },
    // A slam's power: n x (1 + heightPer x the jump's peak), n = spheres carried.
    heightPer: 0.12,
    // A dunk breaks the tiles within breakBase + breakPer x power of where it lands.
    breakBase: 3,
    breakPer: 0.35,
    landDaze: 1.5, // seconds a creature that fell to the next floor is dizzy
    void: 6, // below the current floor's top by this, and off the disc: gone (a creature: a knockout)
    knockoutScore: 1, // score per knockout
    playerDrop: 3, // you off the edge: put back at the centre, dropped from this high (and it costs 1 health)
    // Arriving on the next floor: anything still within keepBelow of the old floor's top (on it, or above it) is
    // removed; anything lower is falling through, and keeps falling.
    keepBelow: 1,
  },
  // (WO19) The pitch. x runs along it (-length/2 to +length/2), y across it. Rift rules are always on here.
  pitch: {
    length: 72,
    width: 20,
    start: [-32, 0], // where every trip starts, facing +x
    goal: { x: 31, y: 0, r: 1.8 }, // the only hole: dunks and walk-ins as on the round court
    time: 150, // the match clock, seconds (it only runs during play: not on the team card or between trips)
    warnAt: 10, // the clock turns red and ticks in its last seconds
    tripPause: 1.2, // seconds from a bank to the next trip's start
    // Spheres scattered each trip between x from and to, at least edge from the side walls (kept off the goal by
    // lootAvoidBank and the corners by lootAvoidExit); seeded with the loot stream.
    loot: { count: 24, from: -27, to: 26, edge: 2 },
    passBy: 3, // a line is beaten once a carrying player is this far past its x: its defenders drop back to the goal
    pressRange: 6, // a holding grabber steps out to press a carrier within this of its home (and races you to spheres there)
    // (WO19, my pick) The goal's last stand (goal defenders, and beaten lines dropping back) forms against the
    // player's line to the goal, cut to this length: so it stands near the goal while you're far away, and is
    // exactly the WO17 carry defence once you're within it.
    goalWatch: 10,
  },
  // (WO19) Medals on a team: bronze at its target, silver and gold at these multiples of it.
  teamsMedals: { silver: 1.3, gold: 1.6 },
  // (WO20) On the pitch, three touches and one score: any score wins, and a big dunk earns the medal (a dunk of the
  // team's silver or gold load). Any touch from a defender hurts unless you're attacking. Every attempt starts
  // full and the same. `on: false` is the WO19 match (trips, a clock, five health), reachable with #trips.
  sudden: {
    on: true,
    hits: 3, // touches an attempt can take; the last one is "out"
    outPause: 0.6, // seconds from "out" to the retry (the out's hit-stop counts inside it)
    grabberHurts: false, // a grabber's touch only steals; true: it costs a touch too
    // Spheres scattered at each attempt (the same places every attempt: seeded from the team's id), between x from
    // and to, at least edge from the side walls, so the big loads sit among the defences.
    loot: { count: 20, from: -26, to: 24, edge: 2 },
  },
  health: 5, // (WO3) run and endless
  hitDamage: 1,
  playerStart: [0, 3.4],

  // --- The loop ---
  // (WO16) 'target': a round ends when you bank its target; between rounds you take one pick on the court (a
  // heal or a mutation). 'timed' (WO8-WO9: the timer, buzzer, home panel, shop and reroll) is shelved, reachable
  // with #timed.
  loop: 'target',
  // (WO16) A round's target: min(max, first + (round - 1) x perRound) spheres banked this round.
  // clearPause: seconds from the target bank to the pick.
  target: { first: 20, perRound: 6, max: 80, clearPause: 0.9 },
  // (WO16) The pick between rounds, on the court: `mutations` orbs drawn (rngShop) from the mutation pool, plus one
  // heal orb (heals `heal`, up to max). The orbs stand `ring` from the centre, spanning `spread` degrees round the
  // far side from playerStart; the heal's slot is drawn. radius, height: orb size and hover. after: seconds
  // from a pick to the next round.
  pick: { mutations: 3, heal: 2, ring: 6.5, spread: 150, radius: 0.7, height: 1.1, after: 0.8 },
  // (WO16) Pickups: things on the court you touch to take (never spheres). The first comes `first` seconds into
  // a round, then one every `every` seconds (drawn), at most `max` at once; each lasts `life`, blinking for its
  // last `blinkAt`. They float `float` above the court, `minFromPlayer` from the player, `edgeMargin` from the
  // edge, and lootAvoidBank from the holes. Health isn't drawn while health is full. In the run's play and the
  // sandbox; own seeded stream. dropAt: the sandbox button drops one this far in front of the player.
  pickups: {
    first: 8,
    every: [10, 18],
    max: 2,
    life: 10,
    blinkAt: 3,
    radius: 0.6,
    float: 0.9,
    minFromPlayer: 4,
    edgeMargin: 1.5,
    placeTries: 40,
    dropAt: 3,
    weights: { health: 2, stamina: 3, magnet: 1, moon: 1, bowling: 1, freeze: 1 },
    // Order the sandbox's "Drop a pickup" button goes through.
    order: ['health', 'stamina', 'magnet', 'moon', 'bowling', 'freeze'],
    health: { heal: 1 }, // +1 health, up to max
    stamina: { free: 4 }, // stamina to max, and moves cost none for `free` seconds
    magnet: { time: 8, range: 5, pull: 6 }, // ground and loose spheres within range pulled toward you
    moon: { time: 8, gravity: 0.55 }, // your gravity times this
    bowling: { time: 6 }, // touching a defender that isn't charging knocks it dizzy and throws it, like a tackle hit
    freeze: { time: 5, speed: 0.35 }, // every defender moves, charges and leaps at this times its speed
  },

  // --- The timed loop (WO8, shelved in WO16): rounds, style, currencies, the shop ---
  round: {
    time: 60, // (WO8) seconds a round lasts (only counted during play: not in hit-stop or pause)
    defenders: 3, // (WO8) defenders at the start of round 1...
    defendersPerRound: 1, // (WO8) ...plus this many more each round after the first...
    maxStartDefenders: 10, // (WO9, was 8) ...up to this. Heat adds to it, as in run rules.
    minTime: 15, // (WO9) twists and items never make a round shorter than this
    warnAt: 10, // (WO8) the last seconds: the timer turns red and ticks each second
    // At the buzzer the court stops and every carried block pops off, one at a time, from the top:
    popFirst: 0.35, // seconds before the first pops
    popEvery: 0.14, // seconds between pops
    endPause: 1, // seconds after the last pop (or the buzzer, with nothing carried) before the home opens
  },
  // Every bank is classed as one style move, the most stylish (highest value) that applies.
  // Style earned = value x blocks in that bank (only in mode 'run').
  style: {
    // (WO8) (WO25) shot: a shot caught by the hoop (as a dunk); longShot: one from feel.shoot.longFrom or further.
    value: { walkIn: 0, dashIn: 1, dunk: 2, slamDunk: 3, stompDunk: 4, shot: 2, longShot: 3 },
    stompWindow: 1, // (WO8) a dunk within this many seconds of a stomp is a stomp-dunk
    // A dunk drives the player straight down, so a slam can't start once the dunk has happened. A slam press
    // (WO12: the slam button) this many seconds after a dunk (or slamming as it happens) makes it a slam-dunk.
    slamWindow: 0.25,
    scorePer: 10, // (WO16) each point of style also adds this to the score
  },
  // The home's shop. currency: 'loot' (blocks banked) or 'style'. limit: times it can be bought in a run
  // (null: no limit). priceStep: the price rises by this each time it is bought in a run (0 if absent).
  // Names and descriptions live in src/i18n/en.json (shop.<id>.name, shop.<id>.desc).
  shop: {
    items: [
      'patchUp', 'biggerHeart', 'wall', 'doubleJump', 'trampoline', 'magnetSlam',
      // (WO9)
      'stackArmour', 'stickyStack', 'overtime', 'decoy', 'secondHole', 'springyStomp', 'pal',
    ],
    // (WO16) Never offered as a pick (the target loop's mutation pool is `items` minus these): the trampoline and
    // the wall (Sinclair's call), Overtime (no clock) and Patch up (the heal orb replaces it). Their code is kept;
    // the shelved timed loop (#timed) still sells them.
    shelved: ['trampoline', 'wall', 'overtime', 'patchUp'],
    // (WO9) The home offers a draft, not the catalogue: `offer` picks drawn (seeded, rngShop) from the items you
    // can still buy, plus `fixed` always on offer outside the draw. A reroll (style) draws a fresh set; its price
    // rises by rerollStep with each reroll in the same visit.
    draft: { offer: 3, fixed: 'patchUp', rerollPrice: 4, rerollStep: 3, rerollCurrency: 'style' },
    patchUp: { currency: 'loot', price: 6, priceStep: 4, limit: null, heal: 1 }, // (WO8) +1 health; (WO9) 6, 10, 14...
    biggerHeart: { currency: 'loot', price: 15, limit: 3, maxHp: 1, heal: 1 }, // (WO8)
    wall: { currency: 'loot', price: 10, limit: 1 }, // (WO8) on the court from the next round
    doubleJump: { currency: 'style', price: 8, limit: 1, airJumps: 1, power: 0.9 }, // power: of jump power
    trampoline: { currency: 'style', price: 6, limit: 1 }, // (WO8) on the court from the next round
    magnetSlam: { currency: 'style', price: 10, limit: 1, pull: 8, pullUp: 3 }, // pull: speed toward the player
    // (WO9) Bought with loot.
    stackArmour: { currency: 'loot', price: 12, limit: 1, scatterLess: 2, minScatter: 1 }, // a charge hit scatters 2 fewer
    stickyStack: { currency: 'loot', price: 10, limit: 1, shakeScale: 2 }, // a clinging hugger shakes a block loose half as often
    overtime: { currency: 'loot', price: 14, limit: 2, seconds: 10 }, // +10 s on every round from now on
    // (WO9) Bought with style.
    decoy: { currency: 'style', price: 8, limit: 1, count: 2, dizzy: 2 }, // decoy blocks each round; a grabber taking one pops
    secondHole: { currency: 'style', price: 14, limit: 1 }, // a second, smaller hole (rules.builds.secondHole)
    springyStomp: { currency: 'style', price: 9, limit: 1, bounceHeld: 1.4 }, // of jump power, jump held; restores the double jump
    pal: { currency: 'style', price: 16, limit: 1 }, // a friendly hugger (rules.pal)
  },
  // (WO9) Twists: from round firstRound, and every `every` rounds after, one new twist is drawn (seeded) from
  // `pool` and added for the rest of the run, so they stack. The home shows the one coming before it starts.
  twists: {
    firstRound: 4,
    every: 3,
    pool: ['greedyGrabbers', 'movingHole', 'shortClock', 'bumperHerd'],
    // (WO16) Shelved from the pool in the target loop (it has no clock).
    targetShelved: ['shortClock'],
    greedyGrabbers: { speed: 1.25, steal: 2 }, // grabbers move this much faster and steal this many at a time
    movingHole: { radius: 3.6, period: 20 }, // (WO12: radius was 3) // the hole drifts round a circle this big, once every period seconds
    shortClock: { seconds: 15 }, // rounds are this much shorter
    bumperHerd: { every: 2 }, // every second new defender is a bumper
  },
  // (WO9) Pal: a friendly hugger that walks with the player and clings to a grabber carrying a block, which
  // makes it drop the block. A charge knocks it down like any creature; it gets up after downTime.
  pal: {
    radius: 0.55, // as the hugger
    mass: 1.2,
    follow: 1.7, // walks this far behind the player...
    side: 0.9, // ...and this far off to its left
    slowWithin: 1.5, // eases to a stop within this of where it wants to be
    followSpeed: 1.05, // of the player's speed
    grip: 5,
    sight: 10, // chases a carrying grabber within this of the player
    chaseSpeed: 1.15, // of the player's speed (a grabber with a block runs at up to 0.93)
    chaseGrip: 6,
    reach: 0.2, // touches a grabber within radii plus this
    saveCooldown: 1.2, // seconds before it goes after another grabber
    downTime: 3, // knocked down by a charge: up again after this
    knockThrow: 9,
    knockUp: 6,
    knockReach: 0.25, // a charge knocks it within radii plus this
    startBehind: 1.5, // a round starts with it this far behind the player's start
  },
  // Court builds (grey-box shapes, fixed bodies).
  builds: {
    // A low curved wall between the hole and exit `exit` (an index into the exits): pieces flat boxes along an
    // arc `radius` from the centre, spanning `span` degrees. Defenders and blocks can't cross it; the player
    // jumps it (a held jump clears about 2.5).
    // (WO12: radius was 8)
    wall: { exit: 0, radius: 9.6, span: 50, pieces: 6, height: 0.8, thickness: 0.35, overlap: 1.08 },
    // A springy pad beside the hole, `angle` degrees round from +x and `distance` from the centre.
    // Landing on it launches the player at launch x jump power (a full jump is 1: a held jump peaks about 2.5
    // high; 1.45 peaks about 5.3, so a dunk is easy). A defender landing on it is launched at defenderLaunch x.
    // (WO12: distance was 3.7)
    trampoline: { angle: 180, distance: 4.4, radius: 0.95, height: 0.18, launch: 1.45, defenderLaunch: 1.2, reach: 0.12 },
    // (WO9) A second, smaller hole with its own hoop, straight across the court from the player's start (away
    // from the trampoline, the wall and the exits). Banks and dunks there work the same.
    secondHole: { x: 0, y: -9.6, radius: 1.1 }, // (WO12: y was -8)
    // (WO9) Decoy blocks are dropped at loot spots like real blocks (seeded).
  },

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
    // (WO12: each was ±9)
    circle: [
      ['ramp', -10.8, 0],
      ['ball', 0, -10.8],
      ['crates', 10.8, 0],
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
