// Movement and input numbers. Plain data: no imports, no logic.
export const feel = {
  // Units per second at full stick.
  playerSpeed: 9,
  // How fast the player reaches target speed on the ground (per second, exponential approach).
  groundGrip: 11,
  // Radial stick dead zone, 0..1. Input inside it reads as zero; outside is rescaled to 0..1.
  stickDeadZone: 0.2,
  // In menus (the home, WO8), pushing the stick up or down past this (raw, 0..1) is one step.
  menuStick: 0.55,
  // Simulation steps per second, regardless of frame rate.
  simHz: 60,
  // Most sim steps run in one frame before the clock gives up catching up (avoids a spiral after a stall).
  maxStepsPerFrame: 5,
  // Below this speed (units per second) the player keeps its last facing.
  faceMinSpeed: 0.5,

  // Movement model on the ground (WO10): 'momentum' (the default since Sinclair's call after WO15: speed builds
  // and bleeds off, turns curve, reversing plants the feet first) or 'grip' (WO1-WO15's default: velocity eases
  // toward the stick at groundGrip; the tuning panel's checkbox or #grip switches back to it). (WO17) Momentum is
  // part of the Rift rules test: committing to a line matters.
  moveModel: 'momentum',
  // The momentum model's numbers (used only when moveModel is 'momentum'; air, tackle, slide, slam unchanged).
  momentum: {
    // Units/s² speeding up toward the stick: 0 to 9 takes about 0.38 s.
    accel: 24,
    // Units/s² slowing with the stick in its dead zone: 9 to 0 takes about 0.32 s.
    brake: 28,
    // Degrees/s the direction of travel can swing when nearly still.
    turnSlow: 900,
    // Degrees/s it can swing at full speed; in between, blended by speed / target speed.
    turnFast: 240,
    // Share of speed lost per radian the direction of travel actually turns: speed *= exp(-this * radians).
    // A 90° cut alone leaves about 62%. Not scaled by weightSlows.
    turnSpeedLoss: 0.3,
    // Degrees: the player only speeds up while the direction of travel is within this of the stick
    // (braking still applies). Not scaled by weightSlows.
    lineUpAngle: 20,
    // Degrees: a stick this far or more from the direction of travel...
    plantAngle: 120,
    // Units/s: ...while moving faster than this, plants the feet (a skid stop before reversing).
    plantMinSpeed: 4,
    // Units/s² of deceleration while planted, straight along the current direction.
    plantBrake: 36,
    // Units/s: below this the plant ends; direction snaps to the stick and accel takes over.
    plantExit: 1.5,
    // When true, accel, brake, both turn rates and plantBrake are multiplied by the carried-weight speed
    // factor, so carrying means slower turns and stops, not only a lower top speed.
    weightSlows: true,
  },

  // Jump.
  // Units per second per second, downward.
  gravity: 26,
  // Upward speed a jump starts with.
  jumpPower: 11.5,
  // Releasing jump while rising damps upward speed at this rate per second (tap = short hop).
  jumpCut: 9,
  // Steering grip in the air (same units as groundGrip).
  airControl: 3,
  // Seconds after leaving the ground a jump still works.
  coyoteTime: 0.1,
  // Seconds before landing a jump press is remembered and fires on landing.
  jumpBuffer: 0.1,

  // Tackle (the dash button on the ground; players see "dash"): lunge, then belly slide, then cooldown.
  tackleSpeed: 17,
  tackleTime: 0.18,
  // Upward speed of the small hop at the start of a tackle.
  tackleHop: 3.2,
  slideTime: 0.28,
  // Steering grip during the slide.
  slideGrip: 6,
  // Seconds after the slide ends before the next tackle.
  tackleCooldown: 0.75,

  // (WO13) Dash wind-up: a short charge between the dash press (ground only) and the tackle. The player is
  // exposed while it lasts (the tackle's safe window starts with the lunge). The tackle aims where the stick
  // points when it ends. Leaving the ground, a charge hit, a swat or a hugger latching on ends it with no tackle.
  dashWindup: {
    // Seconds from the press to the tackle; 0 gives the instant dash from before.
    time: 0.12,
    // Share of the stick's target speed the player brakes toward while winding up (they dig in, not stop dead).
    keep: 0.3,
    // How fast they brake to it (like groundGrip).
    grip: 18,
  },

  // (WO12) Air dash: the dash button in the air. A short flat burst, movement only (it hits nothing).
  airDash: {
    // Horizontal speed of the burst (units/s), toward the stick, or facing with the stick at rest.
    speed: 14,
    // Seconds the burst holds that speed, with gravity paused and no steering; then normal air control.
    time: 0.14,
    // Upward speed set at the start (vz = max(vz, lift)), so it floats a moment instead of dropping.
    lift: 1.5,
    // Air dashes per trip off the ground; landing resets it.
    perJump: 1,
  },

  // (WO12) Stamina: jumping and dashing use it. An action costing more than what's left doesn't happen.
  stamina: {
    // Full stamina.
    max: 100,
    // The cost of each move. Slam, stomp bounces and trampoline launches are free.
    jump: 30,
    doubleJump: 30,
    dash: 25,
    airDash: 30,
    // Refill per second, only while grounded...
    regen: 40,
    // ...starting this many seconds after landing or after spending.
    regenDelay: 0.35,
    // (WO21) The charged jump: paid when it launches; charging can't start with less than this.
    chargeJump: 45,
    // (WO25) Shoot: paid on release; aiming can't start with less than this.
    shoot: 35,
  },

  // (WO25) Shoot (B / the old slam button / K, the 'x' layout): hold on the ground with spheres to aim at the nearest
  // hole (you stop dead and turn to it); the shot's distance grows with the hold; let go and your body launches on
  // a fixed arc to that point. Landing within `catch` of the hole is a shot: a dunk of everything you carry.
  // (WO26) A throw: the hold builds the launch speed, and the distance is what that speed carries at `angle`. The
  // launch speeds (about 7.3 to 17.8 at gravity 26 and 40 degrees) are worked out from min and max, so those stay
  // the distances you tune.
  shoot: {
    // The shot's distance at the press (units)...
    min: 2,
    // ...growing to this...
    max: 12,
    // ...after this many seconds held, times (1 + loadSlow x spheres carried): heavier aims slower.
    fill: 0.9,
    loadSlow: 0.03,
    // (WO26) The launch angle above the ground (degrees).
    angle: 40,
    // (WO26) Gravity during the shot, times the jump's: a little snappier. Flight time 2 v sin(angle) / g: about
    // 0.29 s for 2 units and 0.70 s for 12.
    gravityScale: 1.25,
    // (WO26) The launch kick: the first `kick` seconds ease the ground speed in from kickFrom of it to all of it (a
    // push, not a teleport).
    kick: 0.08,
    kickFrom: 0.6,
    // (WO25, shelved in WO26: the fixed lob, unused) The arc's apex above the takeoff: apex + apexPer x distance.
    apex: 3.5,
    apexPer: 0.12,
    // The arc's end within this of the hole's centre: caught by the hoop (a shot).
    catch: 1.4,
    // A shot from at least this far is a long shot.
    longFrom: 8,
    // Aiming (and, WO25, charging a jump) brakes from full speed to a stop within this many seconds, whatever the
    // movement model, not scaled by weight.
    stopTime: 0.12,
  },

  // (WO21) The charged jump: hold the slam button on the ground to charge, let go to launch higher and further.
  // All modes. It is movement, so carrying (Rift rules) doesn't disarm it.
  chargeJump: {
    // Off: the slam button on the ground is denied, as before WO21. (WO25) Shelved (off): a jump press jumps at
    // once; its code and tuning are kept, and the Feel group's checkbox brings it back.
    on: false,
    // Seconds to full charge, empty-handed...
    fill: 0.7,
    // ...times (1 + loadSlow x spheres carried): heavier charges slower.
    loadSlow: 0.05,
    // At full charge the jump's power is x (1 + up).
    up: 0.75,
    // At full charge, a push of this speed (units/s) along the stick (or the facing, stick at rest).
    forward: 6,
    // A release below this charge is a normal jump (normal cost, normal height).
    minCharge: 0.15,
    // While charging, ground speed x this: you can turn but barely move.
    rooted: 0.12,
    // (WO23, the 'x' layout) On the ground a jump press released within this many seconds is a jump (fired on the
    // release); held this long, it starts charging. 0: a press jumps at once and holding never charges.
    tapTime: 0.09,
  },

  // (WO23) Which button does what. 'x': the jump button does it all (tap: jump; hold on the ground: charge; in
  // the air: double jump if left, else slam); the old slam button does nothing in play (kept free for a new verb).
  // 'split' (WO12-22, shelved): the slam and the charge on the east button / K.
  controls: 'x',
  // (WO23, 'x') A jump press while still rising in the first this-many seconds off the ground is ignored, so a
  // mashed jump doesn't slam by accident.
  slamAfter: 0.12,

  // Slam (the slam button in the air; WO12: its own button, was the tackle button; WO23: the jump button).
  // Lowest height (of the ball's lowest point) a slam can start from.
  slamMinHeight: 0.4,
  // Downward speed a slam sets.
  slamSpeed: 30,
  // Sideways speed is multiplied by this when a slam starts.
  slamCarry: 0.4,
  // Seconds after a slam lands before the next slam.
  slamCooldown: 0.75,

  // Physics.
  // Default restitution (bounciness) of everything except the player and defenders against the court.
  bounce: 0.45,
  // Multiplies upward launch speeds and tumble spin.
  chaos: 1,
  // Default friction between loose things (greybox).
  friction: 0.45,
  // Player and defenders slide on the court (they steer by velocity) and barely bounce (greybox).
  actorFriction: 0,
  actorBounce: 0.15,
  playerMass: 1,
  // A contact counts as ground if its normal points up at least this much (0..1).
  groundNormal: 0.5,
  // Anything this far below the court is put back.
  floorThickness: 1,
  // Walls at the court edge: tall enough that nothing leaves.
  wallHeight: 24,
  wallThickness: 2,

  // Hit-stop: the sim freezes this many seconds (whole steps) on each event (greybox values).
  hitStop: {
    hit: 0.08,
    tackleHit: 0.06,
    slamLand: 0.05,
    bank: 0.09,
    dunk: 0.16,
    swat: 0.06, // (WO12) a Leaper swats the player down
    giantSlam: 0.1, // (WO14) the giant's fist hits the court
    targetReached: 0.12, // (WO16) the bank that reaches a round's target
    out: 0.18, // (WO20) the third touch on the pitch (inside rules.sudden.outPause)
    breakthrough: 0.18, // (WO21) Downward: a dunk breaks the floor
    bomb: 0.1, // (WO21) Downward: a slam spends the charge as a blast
    blocked: 0.05, // (WO24) a shielder blocks a hit
  },

  // Pad rumble. strong/weak: 0..1 motor strengths; ms: length. rumbleScale multiplies every strength.
  rumbleScale: 1,
  rumble: {
    // Landing strength scales with impact speed, reaching full at landFullSpeed (units per second).
    land: { strong: 0.25, weak: 0.35, ms: 90 },
    landFullSpeed: 12,
    tackle: { strong: 0.35, weak: 0.5, ms: 120 },
    slamLand: { strong: 1, weak: 0.8, ms: 220 },
    denied: { strong: 0, weak: 0.15, ms: 35 },
    hit: { strong: 0.9, weak: 0.6, ms: 260 },
    tackleHit: { strong: 0.5, weak: 0.4, ms: 110 },
    bank: { strong: 0.3, weak: 0.5, ms: 140 },
    dunk: { strong: 1, weak: 1, ms: 320 },
    // The loop (WO8).
    buzzer: { strong: 0.7, weak: 0.7, ms: 400 },
    lost: { strong: 0, weak: 0.3, ms: 50 },
    trampoline: { strong: 0.2, weak: 0.5, ms: 120 },
    doubleJump: { strong: 0, weak: 0.3, ms: 70 },
    bought: { strong: 0.2, weak: 0.4, ms: 90 },
    // The momentum test's plant (WO10).
    plant: { strong: 0, weak: 0.25, ms: 80 },
    // (WO12)
    airDash: { strong: 0, weak: 0.3, ms: 60 },
    dashCharge: { strong: 0, weak: 0.15, ms: 60 },
    swat: { strong: 0.6, weak: 0.5, ms: 180 },
    // (WO14) The giant.
    giantSlam: { strong: 1, weak: 1, ms: 420 },
    giantGift: { strong: 0.1, weak: 0.35, ms: 120 },
    // (WO16) The target loop: the round's target banked, a pick taken, a pickup taken.
    targetReached: { strong: 0.5, weak: 0.8, ms: 300 },
    picked: { strong: 0.2, weak: 0.5, ms: 140 },
    pickupTaken: { strong: 0.1, weak: 0.3, ms: 80 },
    // (WO17) Rift rules: the defence setting (a light tick). A big dunk's rumble grows longer, up to maxMs.
    defenceSet: { strong: 0, weak: 0.2, ms: 60 },
    maxMs: 600,
    // (WO19) The pitch: a trip's end, and a match won.
    tripEnd: { strong: 0.2, weak: 0.4, ms: 120 },
    matchWon: { strong: 0.6, weak: 0.8, ms: 400 },
    // (WO20) Three touches: out.
    out: { strong: 1, weak: 0.8, ms: 300 },
    // (WO21) The charged jump: full, and the launch. Downward: the floor breaking, a bomb.
    chargeFull: { strong: 0, weak: 0.3, ms: 60 },
    chargeJump: { strong: 0.3, weak: 0.5, ms: 100 },
    breakthrough: { strong: 1, weak: 1, ms: 500 },
    bomb: { strong: 0.7, weak: 0.7, ms: 250 },
    // (WO24) The arena's creatures: a spitter's direct hit (as a hit), a shield block, a split; a nibble and a shove
    // (first guesses: something left your hands).
    spitHit: { strong: 0.9, weak: 0.6, ms: 260 },
    blocked: { strong: 0.3, weak: 0.4, ms: 90 },
    split: { strong: 0.2, weak: 0.4, ms: 80 },
    nibble: { strong: 0, weak: 0.2, ms: 40 },
    shove: { strong: 0.5, weak: 0.4, ms: 140 },
    // (WO25) Shoot: the release, and a press with nothing carried.
    // (WO26) Stronger with the hold: strong + strongPerF x the hold fraction.
    shootRelease: { strong: 0.1, strongPerF: 0.3, weak: 0.4, ms: 90 },
    shootEmpty: { strong: 0, weak: 0.15, ms: 40 },
  },
};
