// Movement and input numbers. Plain data: no imports, no logic.
export const feel = {
  // Units per second at full stick.
  playerSpeed: 9,
  // How fast the player reaches target speed on the ground (per second, exponential approach).
  groundGrip: 11,
  // Radial stick dead zone, 0..1. Input inside it reads as zero; outside is rescaled to 0..1.
  stickDeadZone: 0.2,
  // Simulation steps per second, regardless of frame rate.
  simHz: 60,
  // Most sim steps run in one frame before the clock gives up catching up (avoids a spiral after a stall).
  maxStepsPerFrame: 5,
  // Below this speed (units per second) the player keeps its last facing.
  faceMinSpeed: 0.5,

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

  // Tackle (tackle pressed on the ground): lunge, then belly slide, then cooldown.
  tackleSpeed: 21,
  tackleTime: 0.22,
  // Upward speed of the small hop at the start of a tackle.
  tackleHop: 3.2,
  slideTime: 0.28,
  // Steering grip during the slide.
  slideGrip: 1.5,
  // Seconds after the slide ends before the next tackle.
  tackleCooldown: 0.75,

  // Slam (tackle pressed in the air).
  // Lowest height (of the ball's lowest point) a slam can start from.
  slamMinHeight: 0.4,
  // Downward speed a slam sets.
  slamSpeed: 30,
  // Sideways speed is multiplied by this when a slam starts.
  slamCarry: 0.4,
  // Seconds after a slam lands before the next slam.
  slamCooldown: 0.75,

  // Pad rumble. strong/weak: 0..1 motor strengths; ms: length. rumbleScale multiplies every strength.
  rumbleScale: 1,
  rumble: {
    // Landing strength scales with impact speed, reaching full at landFullSpeed (units per second).
    land: { strong: 0.25, weak: 0.35, ms: 90 },
    landFullSpeed: 12,
    tackle: { strong: 0.35, weak: 0.5, ms: 120 },
    slamLand: { strong: 1, weak: 0.8, ms: 220 },
    denied: { strong: 0, weak: 0.15, ms: 35 },
  },
};
