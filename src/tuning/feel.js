// Movement and input numbers. Plain data: no imports, no logic.
export const feel = {
  // Units per second at full stick.
  playerSpeed: 9,
  // How fast the player reaches target speed (per second, exponential approach).
  groundGrip: 11,
  // Radial stick dead zone, 0..1. Input inside it reads as zero; outside is rescaled to 0..1.
  stickDeadZone: 0.2,
  // Simulation steps per second, regardless of frame rate.
  simHz: 60,
  // Most sim steps run in one frame before the clock gives up catching up (avoids a spiral after a stall).
  maxStepsPerFrame: 5,
  // Below this speed (units per second) the player keeps its last facing.
  faceMinSpeed: 0.5,
};
