// The giant's look and acting (WO14), ported from reference/giant-study.html (study 9). Plain data: no imports,
// no logic. What he feels and does is the sim's (rules.giant); this is only how it shows.
// Units are the study's (its court is the game's size, so they carry over). Three.js axes: x across, y up,
// z toward the camera. Envelopes are [start, full, holdEnd, end] in seconds: rise, hold, fall.
export const giant = {
  // --- Where he sits: anchored to the camera, beyond the far rim, in the dark ---
  place: {
    dist: [96, 64], // ahead of the camera along its horizontal facing: calm (presence 0) ... out of the dark (1)
    screenFromTop: 0.16, // his eyes sit this share of the way down the screen...
    // ...but rise to keep their centres at least this many eye radii above the court's far rim (the camera
    // follows the player, so the rim moves on screen: at a 35° tilt it sits 10-15% down the screen with the player
    // mid-court, so at 0.16 his eyes would be behind it)...
    // At 35° and camDistance 22 there's less than an eye's height between the screen's top and the rim, so he
    // peeks over it: 0.8 leaves the bottom of each eye behind the rim.
    clearRim: 0.8,
    minFromTop: 0.065, // ...and never higher than this share of the way down (above it the screen edge cuts him)
    parallax: 0.35, // sideways, he follows the camera's x by this share
  },
  // The whole head drifts and bobs (study: head.position and head.rotation).
  head: {
    swayX: [1.2, 0.11], // amplitude, radians of the clock per second
    bobY: [0.4, 0.08], // amplitude, cycles per second
    furyShake: [0.6, 0.3], // above this temper, a random shake this big per unit of temper over it
    bounce: 1.7, // per unit of the mood's bounce
    dip: 0.9, // per unit of dip (a nod)
    rotDip: 0.09,
    rotX: [0.015, 0.07],
    rotY: [0.03, 0.05],
    wobble: [0.02, 22],
    sway: 0.05,
    rotZ: [0.01, 0.09],
  },
  presenceEase: 2, // per second: how fast he comes out of, or sinks into, the dark
  fadeEase: 3, // per second: fading out when switched off (and back in)
  boredEase: 1.8,
  // How much light his eyes catch: the mood's bright x lerp(pres[0], pres[1], presence), capped at max.
  glow: { pres: [0.3, 1.1], max: 1.4 },

  // --- The eyes ---
  eyes: {
    radius: 6.2,
    spacing: 13, // each eye's centre is this far from the middle
    irisHue: 40,
    irisTexture: 512, // px
    scleraTexture: [1024, 512], // px; the front of the eye sits at u 0.25
    textureSeeds: { iris: 7, sclera: 3, looks: 11 },
    irisCap: 0.55, // radians of the sphere the iris covers
    pupilCap: 0.2,
    irisLift: 1.004, // iris and pupil caps sit just outside the sclera
    pupilLift: 1.008,
    segments: { sclera: [96, 64], cornea: [64, 48], cap: [96, 24], glint: [16, 12] },
    sclera: { rough: 0.25, clearcoat: 1, clearcoatRough: 0.04, env: 1 },
    // The study lit his face with a point light in front of it; here (lit only by his own rules) the sclera
    // glows from its own texture instead, with the glow: lerp(glowRange[0], glowRange[1], light caught).
    scleraGlow: [0.04, 0.32],
    iris: { rough: 0.4, emissive: [0.06, 0.3] },
    cornea: { scale: [0.58, 0.58, 0.22], z: 0.9, opacity: 0.1, env: 2.6 },
    glints: [{ size: 0.05, at: [-0.2, 0.24, 0.975] }, { size: 0.02, at: [0.22, -0.18, 0.975] }],
    glintColor: 0xfff6e8,
    glintOpacity: [0.35, 1],
    glintGrow: 0.6, // the big glint grows with the cheeks (a smile)
    dim: 0.3, // the sclera's colour at no light caught
    red: { h: 0, s: 0.6, l: 0.62, mix: 0.45 }, // bloodshot with fury
    pupilRange: [0.2, 2.3],
    look: { pitch: 0.45, yaw: 0.5 }, // how far an eye can turn (radians)
    tremble: 0.6, // random offset per unit of tremble
    sag: 0.28, // eyes drop by this x radius per unit of sag
    bulge: 1.3, // eyes come forward by this x radius per unit of z
    minScale: 0.3,
    // The opening cut into the eye (the aperture shader): lid closure 0..1 maps the upper edge from open[0]
    // (open) to open[1] (shut), the lower from bottom[0] to bottom[1].
    lids: {
      open: [1.02, -0.05], bottom: [-1.02, 0.05],
      cheekTop: 0.1, cheekMax: 1.6, // cheeks push the upper edge down a little
      slant: 0.42, // anger slants the upper edge (inner corners down)
      droopWorry: 0.6, droopSag: 1.1,
      arch: 0.62, archMax: 1.7, // the lower edge arches up into a smile
      blinkLower: 0.3, squeezeU: 0.45, squeezeL: 0.25,
    },
  },

  // --- The face: never solid, only blurred light and shadow round the eyes (sprites) ---
  face: {
    hue: 24, s: 0.35, l: 0.42,
    angry: { h: 0, s: 0.55, l: 0.4, mix: 0.6 }, // warmer and redder with temper
    softTexture: 256, // px
    softCore: 0.15, // the soft blot is solid out to this share of its radius
    // The mass of a head, barely there. (Fainter than 0.1, the dark eye sockets show as straight-sided bars.)
    glow: { at: [0, -6, -22], size: [92, 104], opacity: [0.12, 0.3] },
    nose: { at: [0, -9, -6], size: [9, 26], opacity: [0.02, 0.12] },
    socket: { at: [13, 0, -8], size: [30, 24], opacity: [0.6, 0.9] }, // shadow round each eye
    brow: { at: [13, 10, -6], size: [30, 9], opacity: [0.05, 0.3], lift: 3, slantDrop: 1.5, turn: 0.35 },
    cheek: { at: [13, -11, -6], size: [28, 11], opacity: [0.04, 0.18], lift: 3, perCheek: 0.12, max: 1.8 },
  },

  // --- Moods (the study's MOODS): he blends calm toward delighted or furious by temper, then toward bored ---
  // lidU/lidL: closure 0..1; slant: + angry, - worried; pupil: scale; bright: light caught; pres: how close he
  // comes; red: bloodshot; away: gaze drifts off the player; z: bulge; size; trem: tremble; dart: shifty pupils;
  // heavy: slow blinks; sag: droop.
  base: { sx: 1, sy: 1, bounce: 0, dip: 0, sway: 0, squeeze: 0, wob: 0, presAdd: 0, z: 0, size: 1, trem: 0, dart: 0, heavy: 0, sag: 0 },
  moods: {
    calm: { lidU: 0.3, lidL: 0.1, slant: 0, browY: 0, cheek: 0, pupil: 1, bright: 0.55, pres: 0.4, red: 0, away: 0, tilt: 0 },
    delighted: { lidU: 0.16, lidL: 0.16, slant: -0.25, browY: 0.7, cheek: 0.95, pupil: 1.9, bright: 0.95, pres: 0.65, red: 0, away: 0, tilt: 0.07, sy: 1.08, sx: 1.02 },
    furious: { lidU: 0.34, lidL: 0.3, slant: 1.1, browY: -0.7, cheek: 0.35, pupil: 0.25, bright: 1, pres: 1, red: 1, away: 0, tilt: 0, sy: 0.84, sx: 1.08, trem: 0.6 },
    bored: { lidU: 0.5, lidL: 0.12, slant: -0.3, browY: -0.35, cheek: 0, pupil: 1, bright: 0.25, pres: 0.1, red: 0, away: 1, tilt: -0.06, sy: 0.76, sx: 1.14, heavy: 1 },
  },
  // Between calm and fury his pupils dart (he's turning): rises over [from, from + width], falls over the next.
  turningDart: { on: [0.2, 0.15], off: [0.6, 0.15] },
  // Everything overshoots and settles, like a cartoon: [stiffness, damping], in substeps.
  springs: { shared: [170, 11], eye: [220, 14], substeps: 4 },
  blink: { every: 3, heavyEvery: 2.2, spread: 4, dur: 0.18, heavyDur: 0.62, firstAt: 3 },
  // Where his eyes go: the player (at this height), drifting away when bored, darting while scheming.
  gaze: {
    playerY: 0.8,
    away: [-60, 30, -30], awaySwing: [20, 0.3], // a point off in the dark, swinging this much at this rate
    dart: { every: [0.16, 0.22], spread: [30, 8, 12], above: 0.3 },
    sag: 22, // looking down when sad
    actY: 1, // the act's spot, at this height...
    actRise: 0.4, // ...looked at over this many seconds from the act's start, and away over its last actFall
    actFall: 0.6,
  },

  // --- Reactions (the study's react switch) ---
  // parts: each an envelope times additions to the mood (add), to each eye ([left, right]), and oscillations
  // ({ key, amp, rate, base, rect: only the positive half }). blinks: [at, length]. look: a gaze override
  // relative to the player. timeScale: 'slam' or 'drop' stretches the curves to the sim's timing.
  reactions: {
    lean: { dur: 2.6, parts: [{ env: [0, 0.4, 1.9, 2.6], add: { sy: 0.32, sx: -0.12, pupil: 0.45, z: 0.25, presAdd: 0.45, lidU: -0.2 } }] },
    nod: { dur: 1.6, parts: [{ env: [0, 0.1, 1.2, 1.5], osc: [{ key: 'dip', amp: 1.4, rate: 8, rect: true }] }], blinks: [[0, 0.6]] },
    grin: {
      dur: 1.8,
      parts: [
        { env: [0, 0.07, 0.12, 0.2], add: { sy: -0.22, sx: 0.12 } },
        { env: [0.14, 0.26, 1.4, 1.8], add: { cheek: 1.55, sx: 0.1, bounce: 0.6, presAdd: 0.1 } },
      ],
    },
    delight: {
      dur: 2.4,
      parts: [
        { env: [0, 0.1, 0.16, 0.24], add: { size: -0.14, sy: -0.22, bounce: -0.8 } },
        { env: [0.2, 0.26, 0.5, 0.78], add: { z: 1.3, size: 0.38, sy: 0.3, pupil: 1 } },
        { env: [0.6, 0.74, 1.9, 2.4], add: { cheek: 1.7, presAdd: 0.35, bright: 0.3 }, osc: [{ key: 'bounce', base: 0.6, amp: 0.9, rate: 13 }, { key: 'sway', amp: 1.2, rate: 7 }] },
      ],
      blinks: [[1.5, 0.1], [1.62, 0.1], [1.74, 0.1], [1.86, 0.1]],
    },
    wince: {
      dur: 1.9,
      parts: [
        { env: [0, 0.04, 1.3, 1.7], add: { sy: -0.18, sx: 0.12, presAdd: -0.3 }, eyes: [{ lidU: 1.2, lidL: 1 }, { lidU: 1.2, lidL: 1 }] },
        { env: [0.65, 0.8, 1.3, 1.6], eyes: [{}, { lidU: -0.85, lidL: -0.75, pupil: -0.4 }] },
      ],
    },
    laugh: { dur: 1.9, parts: [{ env: [0, 0.12, 1.3, 1.9], add: { cheek: 1.5, wob: 1, presAdd: 0.2 }, osc: [{ key: 'bounce', amp: 0.8, rate: 20 }] }] },
    skeptic: { dur: 2, parts: [{ env: [0, 0.2, 1.6, 2], add: { tilt: 0.1 }, eyes: [{ lidU: 0.5, lidL: 0.4, sy: -0.18 }, { lidU: -0.3, sy: 0.22, sx: -0.06, pupil: -0.25 }] }] },
    doubletake: {
      dur: 1.6,
      parts: [{ env: [0.48, 0.53, 0.9, 1.3], add: { sy: 0.4, sx: -0.12, z: 0.9, pupil: -0.35, size: 0.12 } }],
      look: { env: [0.05, 0.1, 0.38, 0.44], at: [-45, 6, -10] },
      blinks: [[0.44, 0.08]],
    },
    awe: { dur: 2.4, parts: [{ env: [0, 0.6, 1.8, 2.4], add: { size: 0.4, pupil: 0.9, presAdd: 0.3, lidU: -0.25, sy: 0.1 } }] },
    sad: { dur: 3.2, parts: [{ env: [0, 0.7, 2.6, 3.2], add: { sag: 1.1, sy: 0.14, sx: -0.08, lidU: 0.18, presAdd: -0.2, slant: -0.35 } }], blinks: [[0.8, 0.7], [2.1, 0.7]] },
    // Acts (driven by the sim's act, not one-shot): the reach for a gift or a meddle, and the slam.
    reach: { dur: 3.2, timeScale: 'drop', parts: [{ env: [0, 0.5, 2.2, 2.9], add: { presAdd: 0.15 } }] },
    slam: {
      dur: 3, timeScale: 'slam',
      parts: [
        { env: [0, 0.5, 2.2, 2.9], add: { presAdd: 0.25 } },
        { env: [0.2, 0.5, 1.28, 1.36], add: { pupil: -0.7, trem: 1.2, lidU: 0.12, slant: 0.4 } }, // pinpoints and tremble: the wind-up
        { env: [1.33, 1.38, 1.5, 1.95], add: { z: 1.1, size: 0.25, sy: 0.35, lidU: -0.35 } }, // the big take on impact
      ],
    },
  },
  // Scheming (before an act): half-lidded, pupils darting, held until the act starts.
  scheme: { rise: 0.3, fall: 0.4, add: { dart: 1.2, lidU: 0.28, slant: 0.25 } },
  // The study's timings these curves were made for; the sim's rules.giant timings stretch them.
  studyTimes: { drop: 2, slam: 1.35 },

  // --- The glove: one piece of black velvet on an arm that runs back to his body ---
  glove: {
    // The study's 5.6 covered a quarter of the game's screen during a reach and hid the player; 3 still dwarfs
    // every creature.
    scale: 3,
    home: [17, -5, -26], // his right hand rests low on his right, behind the far rim, below the court's edge (world)
    shoulder: [27, -26, -6], // from his head
    upper: 46, fore: 46,
    // Which way the elbow bends. The study's [0.45, -1, 0.15] dropped the elbow, which in the game's lower view
    // sank the forearm through the court floor mid-reach; up and back keeps the whole arm above it.
    pole: [0.4, 1, -0.3],
    color: { h: 38, s: 0.18, l: 0.08 },
    sheen: [0.2, 1], // velvet sheen far from the court ... near it
    dim: 0.3, // colour far from the court
    nearCourt: [14, 14], // full sheen within this of the centre, fading over the next
    radii: [0.112, 0.12, 0.117, 0.104, 0.13], // fingers, then the thumb
    // Fingers: [base x, sideways splay, three lengths]; the thumb: base, splay, two lengths.
    fingers: [[-0.45, 0.16, [0.5, 0.4, 0.3]], [-0.15, 0.05, [0.58, 0.44, 0.33]], [0.15, -0.05, [0.55, 0.42, 0.32]], [0.45, -0.16, [0.44, 0.34, 0.26]]],
    fingerZ: 0.42,
    thumb: { base: [-0.44, -0.05, 0.15], yaw: 0.6, lens: [0.42, 0.32] },
    curls: [0.5, 0.8, 0.95], // each joint's share of the curl
    openCurl: 0.12, // fingers spread to this when the hand opens
    thumbCurl: { base: [0.35, 0.3], k: [0.4, 0.6], open: [0.1, 0] }, // its two joints, and their curl when open
    restCurl: 0.9, restPitch: 0.3,
    pitchK: 0.85, // how far the hand tips down toward the court
    visEase: 8,
    // The box the glove is traced in, round the hand and the first `arm` units of arm (hand units).
    // arm: the study's 6 showed the arm's cut end in the game's view; 16 runs it off the screen.
    box: { min: [-1.05, -2, -0.6], max: [1.05, 0.8, 2.2], pad: 1.1, arm: 16 },
    // Reaching in (a gift or a meddle): the drop happens at studyTimes.drop.
    reach: {
      vis: [0, 0.6, 2.6, 3.2], up: [0, 0.8, 2.5, 3.2], go: [0.2, 1.1, 2.3, 3.1], down: [1.6, 1.95, 2.05, 2.5], open: [1.75, 1.95, 2.2, 2.6],
      // The study hovered at 8 and dipped 6; in the game's lower view that hung the hand between the camera and the
      // player, so it works nearer the floor.
      hover: 4.5, lift: 3, dip: 2.5, curl: 0.7, pitch: [0.3, 0.9],
      shadow: { env: [0.9, 1.6, 2.05, 2.4], base: 1, grow: 2.6, opacity: 0.5 },
    },
    // The fist slam: the hit lands at studyTimes.slam.
    slam: {
      vis: [0, 0.5, 2.4, 3], go: [0, 0.8, 2.1, 3], up: [0, 0.6, 1.25, 1.4], hit: [1.33, 2.1],
      // rise: the study's 12 put the raised fist above the top of the game's 35° view; 6 keeps it on screen.
      height: 2, rise: 6, press: 1.4, curl: 1.6, pitch: [0.3, 0.1],
      shadow: { env: [0.5, 1.25, 1.4, 1.8], base: 1.5, grow: 2, opacity: 0.55 },
      // The red ring where it lands (radius: rules.giant.slamRadius), pulsing: opacity x (base + amp sin(rate t)).
      warn: { env: [0.5, 0.7, 1.3, 1.4], base: 0.55, amp: 0.45, rate: 30 },
    },
    shadowFade: 2, // per second, once the act is over
    shadowLift: 0.02, warnLift: 0.03,
    segments: { shadow: 48, warn: 64 },
    warnWidth: 0.08, // of its radius
  },

  // --- The art board's giant row (eyes calm, delighted, furious, bored; the glove open and as a fist) ---
  // The heads sit in a 2 x 2 block in the open court to the back left (at: the block's first head; gap between).
  artboard: {
    scale: 0.07, at: [-12.5, 1.3, -9], gap: [4.2, 3],
    moods: [['calm', 0, false], ['delighted', -1, false], ['furious', 1, false], ['bored', 0, true]],
    // The glove open and as a fist, in the open court to the right; its shoulder sits shoulderFrom (game units,
    // before shrinking) from the hand, off to the right.
    glove: { scale: 1.1, at: [[9.6, 1.4, -4.5], [12.2, 1.4, -4.5]], curl: [0.12, 1.6], open: [1, 0], shoulderFrom: [60, 30, -10] },
  },
};
