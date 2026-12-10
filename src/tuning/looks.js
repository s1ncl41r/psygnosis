// Colours, sizes, light and camera numbers. Grey-box only: no art direction yet.
export const looks = {
  // Court: width (x) by depth (z), in units.
  courtSize: [32, 20],
  courtThickness: 0.2,
  rimHeight: 0.3,
  rimWidth: 0.3,

  playerRadius: 0.5,
  playerSegments: 32,
  // The facing dot: radius, and how far its centre sits inside the sphere's surface.
  dotRadius: 0.09,
  dotInset: 0.02,
  dotSegments: 16,

  colors: {
    background: 0x1c1d20,
    court: 0x8a8d91,
    rim: 0x5b5e63,
    player: 0xd9d9d9,
    playerDot: 0x1a1a1a,
    sunLight: 0xffffff,
    fillSky: 0xdde4ee,
    fillGround: 0x3a3c40,
    impactRing: 0xf2f2f2,
  },
  roughness: {
    court: 0.95,
    rim: 0.85,
    player: 0.55,
    playerDot: 0.6,
  },

  // Key light: direction it comes from (normalized at use), strength, and soft shadow settings.
  sunFrom: [-0.6, 1, 0.45],
  sunDistance: 30,
  sunIntensity: 2.2,
  shadowMapSize: 2048,
  shadowRadius: 4,
  shadowBias: -0.0005,
  shadowNormalBias: 0.02,
  // Extra margin around the court that the shadow camera covers.
  shadowMargin: 2,
  shadowNear: 0.1,
  fillIntensity: 0.9,

  // Camera: distance from its target, tilt down from horizontal (degrees), vertical field of view (degrees).
  camDistance: 17,
  camTiltDeg: 55,
  camFov: 45,
  camNear: 0.1,
  camFar: 200,
  // How fast the camera eases after the player (per second, exponential approach).
  camFollow: 4,
  // Seconds of player velocity the camera leads by.
  camLookAhead: 0.15,

  maxPixelRatio: 2,

  // Squash and stretch: the ball's height scale s, with width 1/sqrt(s) so volume stays the same.
  // A spring pulls s back to its rest value; kicks push it on events.
  squash: {
    // Spring stiffness (per second squared) and damping (per second). Underdamped: it wobbles once and settles.
    stiffness: 260,
    damping: 13,
    // Rest value on the ground and in the air, and during tackle and slide (flattened).
    rest: 1,
    tackleRest: 0.72,
    // Kicks to the spring's speed: stretch on jump; squash on landing, per unit of impact speed.
    jumpKick: 5,
    landKickPerSpeed: 0.55,
    slamLandKickPerSpeed: 0.3,
    tackleKick: -4,
    // Limits on s.
    min: 0.55,
    max: 1.4,
    // The spring runs in substeps of at most subStep seconds, and ignores frame time beyond maxFrame.
    subStep: 1 / 120,
    maxFrame: 0.1,
  },

  // Expanding rings on the court for hard landings and slam landings.
  rings: {
    // Landings at or above this impact speed (units per second) show the small ring.
    hardLandSpeed: 9,
    land: { from: 0.4, to: 1.6, width: 0.12, time: 0.3, opacity: 0.55 },
    slamLand: { from: 0.5, to: 4.2, width: 0.28, time: 0.45, opacity: 0.8 },
    segments: 48,
    // Lifts the ring off the court so it never flickers into it.
    lift: 0.01,
  },
};
