// Colours, sizes, light, camera and effect numbers. Grey-box only: no art direction yet.
// The palette is the greybox's (reference/greybox.html): neutral greys, amber for loot, red for danger.
export const looks = {
  // WO6: draw the approved creatures (src/tuning/creatures.js) and the creature lab's scene. false draws the
  // grey-box shapes and lights instead: shelved, not deleted.
  creatureArt: true,
  // (WO27) The look: 'gummy' (wet and smooth; the default again since WO29) or 'clay' (plasticine creatures with a
  // stop-motion feel, from the Psygnosis clay lab): the shelved WO27-28 experiment, kept whole. #clay picks it at
  // boot; the front end's Look row writes it.
  style: 'gummy',
  styles: ['gummy', 'clay'],
  // (WO30) The generated player model (reference/model-lab.html): a Tripo GLB from public/models/, dressed over the
  // player creature. on: shown (false: the gummy player). The creature's own eyes sit in its sockets; its legs are
  // bones found from the mesh and driven by the game's stepping; its stalks wobble on springs. Every length below is
  // a share of the model's own height (sy) or width (sx), so another model needs only new numbers. Downward's bomb
  // is never dressed.
  // Parked Dec 12, 2026 (Sinclair: 'leave this style where it is for now'); switch on to see it.
  playerModel: {
    on: false,
    file: 'models/red-walker.glb', // under the build's base URL
    // Eyes: centre at height of sy, spacing of sx either side; radius size of sy; pushed back into the socket by depth
    // of the radius from where a ray from the front first hits the model (missDepth of the model's depth if none).
    // lidRest: the lab's lid opening (0 shut, 1 hidden), between the lab's lid angles labLid [shut, open] (radians,
    // on its half-sphere lid); the game's lid at rest is that same edge on its own lid (creatures.eyes.lidArc), and
    // each expression's lid is shifted by the same amount from its rest. iris: hue in degrees. lidShade: the lids
    // are the model's average skin colour times this.
    eyes: { height: 0.65, spacing: 0.225, size: 0.079, depth: 0.35, lidRest: 0.68, iris: 48, labLid: [1.6208, -1.55], lidShade: 0.9, missDepth: 0.4 },
    // Legs: the hip line at hip of sy; the knee at knee of the way from hip to ankle; bend 1 bends the knee forward
    // (-1 back). crouch: the body is held this share of the leg's length below straight-legged. reach: a foot target
    // past this share of the leg's length lowers the model inside the body until it reaches; dropEase: how fast (a
    // second) it eases back up.
    legs: { hip: 0.3, knee: 0.5, bend: 1, crouch: 0.04, reach: 0.97, dropEase: 1 },
    // (WO31) How much of the body's lean and squash the model shows (the dash leans the body about 1.1 radians and
    // squashes it; in full, the model tipped and pancaked from its base).
    body: {
      leanKeep: 0.35, // share of the body's lean shown: 1 is the full lean (WO30), 0 stays upright
      squashKeep: 0.6, // share of the body's squash shown, upright and keeping its volume: 1 is all of it, 0 none
      centreAt: 0.6, // it squashes about this share of the way up its body, from the feet to the stalk base
    },
    // Stalks: the model's points above base of sy, one per side, bending from the base (more toward the tip) on a
    // spring (stiffness, damping). wobble scales all of it. pull: tips pulled back (radians, of wobble) at pullAt units
    // a second or faster. sway: idle sway forward [amount of wobble, rate], side [amount, rate]. kick: radians a second
    // per unit a second the body's up speed changes in a frame (bounce, landings, jumps), at most kickMax. surprised:
    // these expressions stand them up [forward, outward]; angry: these lean them forward by angry.tilt of wobble.
    stalks: {
      base: 0.9, wobble: 0.6, stiffness: 90, damping: 7, pull: 0.35, pullAt: 9, sway: [0.08, 1.3], side: [0.12, 0.9],
      kick: 0.25, kickMax: 4,
      surprised: { exprs: ['hit', 'scare'], tilt: [0.05, -0.05] },
      angry: { exprs: ['windup', 'lunge'], tilt: 0.35 },
    },
    // Finding the bones (the lab's rigBuild), as shares of sy (heights) and sx (widths); depth limits of sz.
    //  hipBand / ankleBand: the hips average the points this far below the hip line, the ankles the points this high
    //    above the floor; both on their side, within middle of sx of the middle and depth of sz front to back.
    //  legR: points within this of the hip-to-ankle line are the leg's (t, from 0 at the hip to 1 at the ankle, within
    //    tRange); the leg's points reach up to legTop above the hip line.
    //  kneeBlend: thigh to shin over this either side of the knee. foot: points within footBand above the ankle and
    //    footR of it move with the foot; footFrom: the foot blends in over t from footFrom[0] to footFrom[1].
    //    bodyBlend: points near the top of the leg stay partly with the body, over t from bodyBlend[0] to [1].
    //  stalkBand: the stalk's base is the average of the points this far above the base line.
    find: {
      hipBand: [0.01, 0.05], ankleBand: [0.035, 0.07], middle: 0.25, depth: 0.3, legR: 0.075, tRange: [-0.2, 1.08], legTop: 0.03,
      kneeBlend: 0.12, footBand: 0.012, footR: 0.15, footFrom: [0.88, 1.02], bodyBlend: [-0.16, 0.1], stalkBand: 0.02,
    },
  },
  // (WO27) The clay look. Every number it draws with; none in render code.
  clay: {
    // Two clocks: travel (position, height, turning, the camera) updates every frame; only poses step. timing:
    // 'mixed' (each creature at its recipe's clay.rate, in 24ths of a second: 2 is 12 poses a second, 3 is 8, 4 is
    // 6), 'twos' (everyone at 2) or 'smooth' (no stepping: a control). fps: the 24ths.
    timing: 'mixed',
    timings: ['smooth', 'twos', 'mixed'],
    fps: 24,
    // Between poses: 'glide' (the creature's root follows the sim every frame; its body pose, face and clay are held,
    // and its legs and antennae ride with the root) or 'hold' (pure stop motion: the whole creature steps, position
    // included; shelved, a choice in the Clay group).
    between: 'glide',
    betweens: ['glide', 'hold'],
    // The player's own rate (24ths). 1 is every frame: the escape hatch if its stepping reads as lag.
    playerRate: 2,
    // Global multipliers: the boil (the per-pose wobble of the clay) and the prints (thumb presses, drags, smoothing).
    boil: 1,
    prints: 1,
    // Dents fade over this many seconds (the lab's "Dents last" slider), and squash eases back at 3 / dentsLast.
    dentsLast: 3,
    easeBack: 3,
    // Exposure and key light shift by up to this share between poses (the stop-motion photograph flicker). Off when
    // the timing is 'smooth'.
    flicker: true,
    flickerAmount: 0.03,
    // On each new pose: a tiny random tilt (radians) and shift (lab units), times boil.
    nudge: 0.014,
    // The material: base roughness, emissive share of the colour (raised a little by a creature's tell glow:
    // tellGlow times the glow), the dent radius (lab units).
    material: { rough: 0.78, emissive: 0.05, tellGlow: 0.12, dentR: 0.5, mot: 1 },
    // Finishes per creature (its recipe's clay.finish): lumps, thumb prints, drags, score lines.
    finishes: {
      smooth: { lump: 0.025, print: 0.7, drag: 0.6, score: 0 },
      thumbed: { lump: 0.045, print: 1.6, drag: 1.3, score: 0 },
      scored: { lump: 0.03, print: 0.3, drag: 0.3, score: 1.7 },
    },
    // Skins with no clay equivalent: furry becomes this finish; translucent (the grabber) becomes opaque, this one.
    furryAs: 'scored',
    translucentAs: 'thumbed',
    // Limbs (legs, arms, antennae, knobs, spines, skirt) are thumb-light.
    limb: { lump: 0.008, print: 0.4, drag: 0.4, score: 0 },
    // Colours as HSL (h is a shift on the recipe's hue, of a turn; s; l). accent uses the recipe's accent hue.
    colors: {
      body: [0, 0.6, 0.52], shell: [0.02, 0.55, 0.36], limb: [0, 0.55, 0.4], ink: [-0.02, 0.45, 0.08],
      arm: [0, 0.6, 0.3], socket: [-0.03, 0.55, 0.3], accent: [0.45, 0.24],
    },
    // Eyes: cream clay balls with a glossy bead pupil and a small white glint; lids in body clay times lidOfBody.
    eye: { white: 0xefe6cf, whiteRough: 0.42, pupil: 0x1a222c, pupilRough: 0.16, glint: 0xffffff, lidOfBody: 0.9 },
    // Teeth (recipe parts.teeth): three blunt cream clay teeth under the top lip (lab units: size of each, spread
    // round the mouth in radians, how far they hang below the mouth line).
    teeth: { color: 0xefe6cf, rough: 0.5, count: 3, size: [0.07, 0.085, 0.05], spread: 0.16, drop: 0.05 },
    // Mouths are replaced, never blended. Each shape: w, h (of the open mouth's scale; a line has h 0), curve (the
    // line's bend), teeth (shown with it). Which shape each expression shows; the player's bank reaction shows wide.
    // jitter: on each new pose the open shapes change by up to this share in width and height.
    mouths: {
      jitter: 0.12,
      shapes: {
        smile: { line: true, curve: 0.9, w: 1.1 },
        grit: { w: 0.26, h: 0.05, teeth: true },
        wide: { w: 0.3, h: 0.2, teeth: true },
        o: { w: 0.13, h: 0.17 },
        oh: { w: 0.18, h: 0.22 },
      },
      byExpression: { windup: 'grit', stomp: 'grit', lunge: 'wide', steal: 'wide', hit: 'o', scare: 'oh', cling: 'smile' },
      banked: 'wide',
    },
    // Plastic, not elastic: squash snaps in at snap and eases back with no bounce; a reaction's spring kick becomes
    // a squash of kickSquash per unit of kick.
    // (WO28) Clay barely flattens: every squash or stretch target is pulled toward 1 by amount (target = 1 + (gummy
    // target - 1) x amount), kicks too. It comes back at `back` a second (not on the dents' clock); the held squash
    // from kicks never goes deeper than holdMax below 1; squash stays between min and maxStretch. A splat ignores
    // amount and min (it squashes to splat.squash).
    squash: { snap: 22, kickSquash: 0.05, amount: 0.4, back: 8, holdMax: 0.12, min: 0.8, maxStretch: 1.03 },
    // (WO28) "Springs (gummy motion)": true moves clay creatures as in WO27 (every gummy spring, full squash depths,
    // the slow ease-back). false: clay motion (the squash above; the walking bob, antennae and fuse critically
    // damped; no breathing, hugger pulse or cling wobble; the player's WO2 spring not used).
    springs: false,
    // (WO28) Breathing in clay: a multiplier on creatures.breath.amount (0: off; the boil is the clay's life).
    breath: 0,
    // (WO28) The set under clay creatures: 'old' (the gummy look's court, rim, markings, floor, fog and background;
    // no stone wall) or 'clay' (the WO27 clay court, clay floor, plum fog and stone wall; shelved, kept whole).
    set: 'old',
    sets: ['old', 'clay'],
    // (WO28) The studio light (warm key, cool rim, hemisphere fill) the clay was matched under. false: the old lights.
    studioLight: true,
    // Dents: four slots per creature; a hit dents a random side, a stomp the top (lab units deep).
    dents: { slots: 4, hit: 0.17, stomp: 0.24 },
    // Splat and reform: knocked dizzy by a dunk or slam wave (or the player out, or a run's end), the creature is
    // squashed into a lump, its parts tucked away over tuck seconds; a clay splat in its colour times colorMul lands on
    // the floor; it reforms (parts back over reform seconds, dents smoothed) when the dizzy ends.
    splat: { squash: 0.6, tuck: 0.1, reform: 0.2, colorMul: 0.55, max: 30, radius: [0.7, 1.1], points: 11, jag: 0.35, lift: 0.012, thick: 0.03 },
    // A smear for speed (no motion blur): a stretched clay blob trailing the body for `poses` poses, `length` times
    // the body's length (the lab's smear lathe); the body stretches `stretch` along its travel meanwhile.
    // (WO28) Shelved (on: false): it read as something pulling the opposite way on a dash. Off: no blob, no stretch.
    smear: { on: false, poses: 2, length: 1.5, stretch: 1.2, width: 0.55, points: 12 },
    // The grabber holds a stolen sphere in front of its belly at this height (of its body) and this far out (of its
    // radius), instead of glowing inside.
    gut: { at: 0.33, out: 1.05 },
    // Craft effects, stepped at fxRate a second (travel of thrown pieces still integrates every frame).
    fx: {
      rate: 12,
      gravity: 14,
      // Thrown pieces start this high above the court (game units) and tumble at spin (radians a second, x and y).
      throwFrom: 0.25,
      spin: [9, 7],
      // Cotton-wool puffs: blobs of teased cotton (clay at score 2.2, lump 0.2) that grow by swapping, drift up and are
      // pulled away. size: a blob's radius range (game units); grow: how much bigger by the end; rise, drift (units/s).
      puff: { color: 0xf1ebde, score: 2.2, lump: 0.2, print: 0.3, drag: 0.3, blobs: [5, 7], life: [0.75, 1.1], size: [0.12, 0.22], grow: 1.8, rise: 0.9, drift: 0.8, spread: 0.35 },
      // Which events puff, and how many puffs (a slam landing: a ring of 4).
      puffs: { jump: 1, land: 1, plant: 1, airDash: 1, dashCharge: 1, slamLand: 4, leap: 1, hop: 1, chargeJump: 2, shootRelease: 1 },
      ringRadius: 0.7,
      // Clay stars: a flat 7-point star beside the impact, facing the camera, small, big, then turned.
      star: { color: 0xf3d36b, points: 7, inner: 0.45, life: 0.26, size: [0.25, 0.55, 0.45], turn: 0.5, thick: 0.05, offset: 0.4, up: 0.6 },
      stars: ['hit', 'tackleHit', 'bonk', 'stomp', 'swat', 'blocked', 'bowled'],
      // Crumbs: small clay chips in the hit thing's colour, thrown out, landing and staying flat for life seconds.
      crumb: { size: [0.07, 0.13], speed: [1.5, 3.5], up: [2, 4.5], life: [7, 10], max: 160 },
      crumbs: { hit: 7, stomp: 5, splat: 12 },
      // Worm confetti: short rolled clay worms, thrown up, staying where they land for life seconds.
      worm: { colors: [0xe8573c, 0xf2b632, 0x3aa6d8, 0x7cc24a, 0xd65aa8, 0xf3ead6], length: [0.18, 0.3], radius: 0.035, speed: [2, 5], up: [4, 8], life: [8, 11], max: 240 },
      worms: { bank: 8, dunk: 16, perSphere: 1, max: 30 },
      // Floor splats in the clay look keep this many at once; the oldest goes.
      floorSplats: 30,
    },
    // The set: the court floor slab in clay (HSL; print, drag, scale, rough; no lump or boil), the rim a darker clay,
    // markings as rolled clay strips (tube radius), a clay floor round and under the court.
    court: { hsl: [0.2, 0.16, 0.3], print: 1, drag: 1.4, scale: 0.6, rough: 0.85, rimL: 0.6, strip: 0.06, stripHsl: [0.17, 0.2, 0.5], pad: [0.78, 0.12, 0.1] },
    surround: { hsl: [0.78, 0.1, 0.17], radius: 60, depth: 0.25, print: 0.6, drag: 0.8, scale: 0.3 },
    // A painted stone wall on a cylinder outside the court (round modes); on the pitch it runs along both long sides,
    // `pitchGap` beyond them. Stones: size (game units), shade variation, mortar width (of a stone), colours.
    wall: { radius: 32, height: 22, segments: 96, pitchGap: 9, stone: 0x6e6378, mortar: 0x1d1822, size: 1.6, vary: 0.35, mortarW: 0.08, rough: 0.92 },
    // Light: a warm studio key with soft shadows, a cool rim, a hemisphere fill. Intensities are physical (today's
    // three.js), matched to the lab by eye under Neutral tone mapping.
    light: {
      key: { color: 0xffe0bd, intensity: 2.3, from: [-7, 12, 6] },
      rim: { color: 0x9fb6ff, intensity: 0.55, from: [5, 6, -9] },
      hemi: { sky: 0x8c7fa8, ground: 0x2b2118, intensity: 0.75 },
      exposure: 1.0,
      background: 0x120f16,
      fog: 0x120f16,
    },
  },
  // The creature lab's scene (reference/creature-lab.html), used while creatureArt is on.
  labScene: {
    background: 0x07060b,
    // WO7: fog starts margin (game units) past the court's farthest point from the camera, and is full depth
    // units after that. Shelved: the lab's own near 16, far 44 (for the lab's closer camera), which fogged the court.
    fog: { color: 0x07060b, margin: 1.5, depth: 25, shelved: { near: 16, far: 44 } },
    court: 0x1d1829, courtRoughness: 0.72, courtEnv: 0.25,
    rim: 0x2a2338, line: 0x3a3150, dark: 0x0b0910,
    // WO7: Khronos PBR Neutral keeps saturated colours as they get bright. Shelved: 'ACESFilmic' (the lab's),
    // which drained them; set the key back to use it.
    toneMapping: 'Neutral', toneMappingShelved: ['ACESFilmic'], exposure: 1.05,
    // The lab's light intensities are in three.js r128's legacy units; today's three.js lights are physical, so
    // the same numbers come out this many times dimmer. Every lab light below is multiplied by it.
    legacyLightScale: Math.PI,
    key: { color: 0xfff1dc, intensity: 1.0, from: [-7, 11, 6] }, // soft key light, up and to the left
    rimLight: { color: 0x6fa8ff, intensity: 0.85, from: [4, 5, -9] }, // cool rim from behind
    hemi: { sky: 0x2b2542, ground: 0x050408, intensity: 0.3 }, // low fill
    // Soft-box reflections: code-made glowing panels, blurred into an environment map once (PMREM).
    // Each: colour, brightness, position, width, height. The last is the floor bounce.
    panels: [
      { color: 0xfff1dc, k: 3.2, at: [-7, 9, 6], size: [9, 6] },
      { color: 0x6fa8ff, k: 2.2, at: [5, 4, -9], size: [7, 9] },
      { color: 0x8a7ab0, k: 0.5, at: [9, 2, 5], size: [7, 7] },
      { color: 0x241d33, k: 1, at: [0, -6, 0], size: [40, 40] },
    ],
    envBackground: 0x020203,
    envBlur: 0.04,
    // Drifting specks in the air.
    specks: { count: 260, color: 0x8f86b8, size: 0.05, opacity: 0.5, spread: [40, 14, 40], drift: [0.05, 0.12], wrap: 14 },
  },
  // The art board's camera (distance, and where along the court it looks), and with creature art the grid of
  // every creature in every expression behind the swatches: first row's z, row and column gaps.
  artboard: {
    // (WO14) The board keeps the old steep tilt, so its rows stay laid out as before when the game camera came down.
    camTiltDeg: 55,
    camDistance: 22, lookAt: 1,
    // (WO17) Where the bounce burst sits, in the row of WO12-WO13 bursts (x).
    bounceX: -0.6,
    creatureCamDistance: 31, creatureLookAt: -3,
    grid: { z: -8.7, row: 1.45, col: 1.35 },
    skinSwatches: { x: -11.5, z: -5.2, gap: 1.2, radius: 0.4, segments: [32, 16] },
    maxFrame: 0.1, // the board's animation ignores frame time beyond this
    // (WO16) A row of the glass loot (amber, decoy), the pick's orbs (mutation, heal) and every pickup, between
    // the skin swatches and the defenders: where it starts (x, z), the gap between items; the effect rings sit
    // ringsDz in front of it, the frozen pick bursts burstsDz behind.
    wo16: { x: -14.6, z: -2.6, gap: 1.1, ringsDz: 1.2, burstsDz: -1.3 },
    // (WO19) The pitch's markings: a short start line and a faint formation line side by side (x, z, gap, length).
    pitchLines: { x: 13.2, z: 1.6, gap: 0.8, length: 3 },
    // (WO20) Three touches: a touch ring (at a bumper's size), and the out and medal-load bursts frozen beside it.
    wo20: { x: 13.4, z: 4.2, ringR: 0.7, gap: 1.8 },
    // (WO21) Downward and the charged jump, a front row: a patch of floor tiles (cols x rows) with an eye on it (the
    // glow colour, then the ready amber), and the charge ring empty, half and full (x, z, gaps).
    wo21: { x: -9, z: 10.4, tiles: [5, 3], eyeGap: 7, ringX: 6, ringGap: 2.2 },
    // (WO25) The shot's aim arc, amber (off target) and white (on target), beside the charge rings: from x, each
    // `len` long with its apex, gap apart along z.
    wo25: { x: 13, z: 9.2, len: 5, apex: 2, gap: 2.4, startZ: 0.5 },
    // (WO22) The bomb's row: load is the spheres carried in its "big load" and "ready" columns.
    wo22: { load: 12 },
    // (WO27) The clay look's pieces, left of the creature grid: from (x, z), perRow items gap apart, rows rowGap
    // apart (z). Swatch balls (radius, segments); the mouth set on a bumper; a reforming splat at reformAt (0..1);
    // thrown pieces settle for `settle` seconds; the star sits starAt high; the stone wall patch is wall [w, h].
    wo27: {
      x: -18, z: -17.5, perRow: 10, gap: 1.2, rowGap: 2.6, swatchR: 0.4, segments: [48, 24],
      // The mouth set is shown on the player (its face is in view from the board's camera; the bumper's is under
      // its shell).
      mouths: ['rest', 'smile', 'grit', 'wide', 'o', 'oh', 'none'], mouthsOn: 'player',
      reformAt: 0.5, settle: 2, starAt: 0.5, wall: [2.4, 1.6],
    },
  },
  // Soft blob shadows under creatures (they cast no shadow-map shadows). size: of the creature's footprint;
  // shrink: per unit of height; maxShrink; opacity; texture: canvas size (px); solid: inner fraction at full dark.
  blobShadow: { size: 2.5, shrink: 0.22, maxShrink: 0.6, opacity: 0.6, lift: 0.02, texture: 64, solid: 0.15 },
  // Court: width (x) by depth (y in the sim), in units. Only the shelved rect court uses it; the round court's
  // size is rules.courtRadius.
  courtSize: [32, 20],
  courtThickness: 0.2,
  rimHeight: 0.6,
  rimWidth: 0.4,
  courtCurveSegments: 96, // how smooth the round floor and rim are drawn
  // Court markings: a ring around the bank, dark exit pads on the rim (the rect court adds a centre line).
  markRingRadius: 6, // (WO12, was 5)
  markWidth: 0.1,
  exitRadius: 1,
  markLift: 0.01,
  // (WO19) The pitch's markings: a start line across the pitch `startLine` past rules.pitch.start, and a faint
  // line (the moving hole's faint material) across it at each of the team's formation lines, markWidth wide.
  // No centre ring or centre line: the pitch has one end to get to.
  pitch: { startLine: 2 },

  playerRadius: 0.5,
  playerSegments: 32,
  // The facing dot: radius, and how far its centre sits inside the sphere's surface.
  dotRadius: 0.11,
  dotInset: 0.02,
  dotSegments: 16,
  // Forward lean (radians) during the tackle lunge and the slide (greybox).
  tackleLean: 1.1,
  slideLean: 0.6,
  // (WO13) Leaning back (negative) during the dash wind-up, grey-box ball.
  windupLean: -0.25,
  // After a hit the player blinks this many times a second while it can't be hit again.
  safeBlinkRate: 40,

  colors: {
    background: 0x1b1d20,
    court: 0x2f3338,
    rim: 0x4a4f57,
    line: 0x4a4f57,
    dark: 0x17191b,
    player: 0xffffff,
    playerDot: 0x17191b,
    loot: 0xf2b63c,
    lootDim: 0xc9962f,
    bumper: 0x7c838d,
    grabber: 0x8d949e,
    hugger: 0x6b717a,
    huggerClinging: 0xb9bfc8,
    base: 0x555b64,
    white: 0xe9eaec,
    danger: 0xef5350,
    dangerGlow: 0x5a1512,
    bankRing: 0x6b717a,
    bankRingLit: 0xf2b63c,
    bankRingGlow: 0x6b4a08,
    hoop: 0xe9eaec,
    hoopFlash: 0xf2b63c,
    sunLight: 0xffffff,
    fillSky: 0xdde4ee,
    fillGround: 0x33363b,
    impactRing: 0xe9eaec,
    // (WO9)
    decoy: 0xb48cf2, // pale violet: reads as "not loot" to the player
    decoyGlow: 0x2a1650,
    pal: 0xe9a49a, // grey-box Pal: a pale version of the player's red
    holeTrack: 0xe9eaec,
    leaper: 0x6fbfa6, // (WO12) grey-box Leaper: a muted version of its creature's teal (hue 165)
    // (WO24) Grey-box arena creatures, muted versions of their creatures' hues (spitter 48, splitter 285,
    // shielder 25, mite 120); the spitter's spit (blob, ring, puddle); the shielder's warm metal shield.
    spitter: 0xc9b25a,
    splitter: 0x9a6fb4,
    shielder: 0xb97a4a,
    mite: 0x7fbf6f,
    spit: 0x7ed957,
    spitRing: 0xb8ff7a,
    shield: 0xd2a27a,
    giantShadow: 0x000000, // (WO14) the giant's hand's shadow on the court
    // (WO16) The pick's orb cores: a mutation's violet, the heal's red-pink.
    mutation: 0x9b6bff,
    heal: 0xff5c8a,
    // (WO16) Glass: the loot spheres' rim and highlight, the bits a shattering orb breaks into.
    glass: 0xdff3ff,
    // (WO22) A spark off the bomb's fuse: warm white to orange (its glow is lootCore's, coreGlow).
    spark: 0xffa040,
    // (WO16) Freeze's icy tint over the defenders.
    ice: 0x9fe4ff,
    // (WO16) Each pickup's colour (its shape, burst, ring and HUD line).
    pickup: {
      health: 0xff5c8a,
      stamina: 0x7dff9b,
      magnet: 0xff6b3d,
      moon: 0xd9dcff,
      bowling: 0xffd23f,
      freeze: 0x9fe4ff,
    },
    // (WO19) The pitch's medals: the HUD's marks and the screens' medal names.
    medal: { bronze: 0xc98a4b, silver: 0xc8ccd4, gold: 0xf2c94c },
  },
  // (WO16) Glass loot: a fresnel fake (no real transmission). rim: fresnel strength and power; base: opacity in
  // the middle; spec: the highlight's strength and sharpness. core: the glowing core's radius (of the sphere)
  // and glow. segments: the sphere's detail. light: where the highlight's light comes from, in view space
  // (x right, y up, z toward the camera): up and to the left, like the key light.
  glassLoot: {
    rim: 1.1, rimPower: 2.4, base: 0.12, spec: 1.4, specPower: 48, light: [-0.45, 0.75, 0.5],
    core: 0.45, coreGlow: 1.6,
    segments: 20, coreSegments: 12,
  },
  // (WO16) A picked-up sphere flies into the player's centre and shrinks to nothing over `time` seconds.
  absorb: { time: 0.12 },
  // (WO16) A bank: the spheres stream out of the player into the hole, `gap` seconds apart, each flying `time`.
  bankStream: { gap: 0.03, time: 0.22, arc: 1.2 },
  // (WO16) The pick's orbs: bob height and rate, spin, the thin ring under each, the labels (px), hung under the
  // orb's ring, `below` units toward the camera from the orb; the twist label over the hole.
  pickOrb: {
    bob: 0.12, bobRate: 2.2, spin: 0.8, segments: 28,
    ring: { radius: 0.95, width: 0.05, opacity: 0.6, lift: 0.03 },
    label: { below: 1, width: 150, nameSize: 15, descSize: 11, nameColor: '#ffffff', descColor: '#c8ccd2' },
    twist: { at: 3.2, size: 14 },
  },
  // (WO16) Pickups: spin and bob, the soft ring under each, the blink rate in their last seconds, their shapes'
  // sizes (of rules.pickups.radius), and the effect rings round the player's feet (outside the stamina ring).
  pickupLook: {
    spin: 2.2, bob: 0.1, bobRate: 3,
    ring: { radius: 0.75, width: 0.06, opacity: 0.35, lift: 0.025 },
    blinkRate: 14,
    glow: 0.6,
    plus: { arm: 0.9, thick: 0.32 },
    horseshoe: { tube: 0.2, arc: 0.72 },
    ring2: { tube: 0.18, radial: 10, round: 28 }, // torus detail (also the horseshoe's)
    crescent: { cut: 0.55, depth: 0.3 },
    cylinder: { radius: 0.85, height: 0.6, segments: 24 },
    star: { inner: 0.45, depth: 0.3 },
    effectRing: { first: 1.0, gap: 0.14, width: 0.06, opacity: 0.75, lift: 0.035, segments: 40 },
    iceShell: { scale: 1.25, opacity: 0.35, segments: 14 },
  },
  // (WO14) The giant's marks on the court: the hand's shadow and the fist's red warning ring, at full strength.
  giantMarks: { shadow: 0.5, warn: 0.8 },
  // (WO12) The stamina ring round the player's feet: an arc showing what's left. White with enough for a jump,
  // danger red without. Hidden once full for hideAfter seconds; flashes red for flashTime after a winded denial.
  stamina: { radius: 0.8, width: 0.09, lift: 0.03, segments: 48, opacity: 0.8, hideAfter: 0.6, flashTime: 0.35 },
  // Default roughness for the library's solid materials, and the few that differ.
  roughness: {
    default: 0.85,
    player: 0.55,
    court: 0.95,
    spit: 0.15, // (WO24) the spitter's glossy spit
    metal: 0.35, // (WO24) the grey-box shielder's shield
  },
  // (WO24) The spit's faint glow (of its colour), the grey-box shield's metalness, and the glow a shield block flashes.
  spitGlow: 0.25,
  shieldMetal: 0.7,
  shieldFlashGlow: 0x7a4a20,

  // Key light: direction it comes from in three.js axes (x, up, toward camera), normalized at use (greybox).
  sunFrom: [9, 24, 12],
  sunDistance: 30,
  sunIntensity: 2.4,
  shadowMapSize: 2048,
  shadowRadius: 4,
  shadowBias: -0.0005,
  shadowNormalBias: 0.02,
  // Extra margin around the court that the shadow camera covers.
  shadowMargin: 2,
  shadowNear: 0.1,
  fillIntensity: 1.1,

  // Camera: distance from its target, tilt down from horizontal (degrees), vertical field of view (degrees).
  // (WO14) The camera comes down so the giant beyond the far rim can be seen, and pulls back a little so the
  // court stays readable at the lower angle.
  camDistance: 19, // (WO15: back from WO14's 22; WO12 was 17)
  camTiltDeg: 55, // (WO15: back from WO14's 35)
  // (WO15) The WO14 camera that shows the giant, shelved: used only by #giant.
  camGiant: { tiltDeg: 35, distance: 22 },
  camFov: 45,
  camNear: 0.1,
  camFar: 200,
  // How fast the camera eases after the player (per second, exponential approach).
  camFollow: 4,
  // Seconds of player velocity the camera leads by.
  camLookAhead: 0.15,
  // (WO19) On the pitch the camera's focus leads this far toward the goal (+x), so you see more of what's ahead.
  pitchCam: { lead: 6 },
  // (WO24) The arena's camera sits further back (camDistance elsewhere), for its bigger court.
  arenaCam: { distance: 21 },
  // (WO24) The spitter's blob, its landing ring and its puddle. blob: radius, segments, trail balls (each smaller,
  // trailing by `gap` of the flight); ring: grows from `from` to the hit radius over the flight, its width and
  // opacity, its lift off the court; puddle: lift, segments, the share of its time spent shrinking away at the end.
  spit: {
    blob: { radius: 0.24, segments: 14, trail: 4, trailShrink: 0.72, gap: 0.05 },
    ring: { from: 0.2, width: 0.08, opacity: 0.85, lift: 0.04, segments: 40 },
    puddle: { lift: 0.02, segments: 36, shrinkFrom: 0.25, opacity: 0.8 },
  },
  // (WO24) How long the shielder's shield flashes on a block (seconds).
  shieldFlash: 0.25,
  // (WO24) The grey-box shielder's shield plate: width and height (of its radius) and thickness (units).
  greyShield: [2.2, 1.6, 0.12],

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
    // (WO13) During the dash wind-up: crouched, ready to spring.
    windupRest: 0.82,
    // (WO21) While charging a jump: squashed down, loaded.
    chargeRest: 0.7,
    aimRest: 0.8, // (WO25) crouched while aiming a shot
    shotKickPer: 0.25, // (WO26) the release's stretch: this x the launch speed
    chargeJumpKick: 9, // (WO21) the charged jump's launch: a bigger stretch than a jump
    // Kicks to the spring's speed: stretch on jump; squash on landing, per unit of impact speed.
    jumpKick: 5,
    landKickPerSpeed: 0.55,
    slamLandKickPerSpeed: 0.3,
    tackleKick: -4,
    stompKick: 4,
    trampolineKick: 7, // (WO8) launched off the trampoline
    absorbKick: 2, // (WO16) a sphere absorbed (squash: the kick pushes s down)
    pickedKick: 4, // (WO16) touching a pick orb
    // Limits on s.
    min: 0.55,
    max: 1.4,
    // The spring runs in substeps of at most subStep seconds, and ignores frame time beyond maxFrame.
    subStep: 1 / 120,
    maxFrame: 0.1,
  },

  // Expanding rings on the court. from/to: radius; width; time: seconds; opacity at the start.
  rings: {
    // Landings at or above this impact speed (units per second) show the small ring.
    hardLandSpeed: 9,
    land: { from: 0.4, to: 1.6, width: 0.12, time: 0.3, opacity: 0.55 },
    slamLand: { from: 0.5, to: 4.6, width: 0.28, time: 0.45, opacity: 0.8 },
    bank: { from: 1, to: 9, width: 0.5, time: 0.4, opacity: 0.9 },
    dunk: { from: 1, to: 12, width: 0.7, time: 0.55, opacity: 1 },
    dunkInner: { from: 1, to: 6, width: 0.4, time: 0.3, opacity: 1 },
    trampoline: { from: 0.6, to: 2, width: 0.16, time: 0.3, opacity: 0.7 }, // (WO8)
    magnet: { from: 4.6, to: 0.8, width: 0.2, time: 0.35, opacity: 0.8 }, // (WO8) closes in: the pull
    giantSlam: { from: 0.9, to: 13, width: 0.5, time: 0.75, opacity: 0.8 }, // (WO14) the giant's fist: the study's shockwave
    segments: 48,
    // Lifts the ring off the court so it never flickers into it.
    lift: 0.08,
  },

  // Loot blocks.
  lootSize: 0.44,
  // Scattered blocks that will expire blink, faster in the last fastBelow seconds (greybox).
  blink: { slow: 12, fast: 26, fastBelow: 2 },
  // The swaying stack: each block chases the one below; higher blocks lag more (greybox).
  stack: { chase: 26, chaseDropPerBlock: 1.6, chaseMinus: 16, rise: 18, lean: 0.9, twist: 0.25 },
  // A stolen block spins above its grabber this fast.
  stolenSpin: 3,

  // Defenders.
  bumperFace: [0.5, 0.25, 0.08], // the dark face plate, and how high it sits
  bumperFaceUp: 0.1,
  // The bumper's wind-up tell. With creature art: its own glow pulses windupFlashRate times a second, between
  // windupPulse[0] and windupPulse[1] times its wind-up glow (smooth, no strobe). Grey-box (shelved): the body
  // strobes white and red greyWindupFlashRate times a second.
  windupFlashRate: 4,
  // How long a copy button says "Copied" before its label comes back (milliseconds).
  copiedLabelMs: 1500,
  // How long a home item flashes "Bought!" or "Not yet" (milliseconds, WO8).
  homeFlashMs: 700,
  windupPulse: [0.55, 1.6],
  greyWindupFlashRate: 40,
  windupShake: 0.06, // random sideways shake while winding up
  grabberLength: 2.6, // cone length as a multiple of radius
  huggerEye: 0.09,
  huggerEyeSpread: 0.2,
  huggerEyeUp: 0.15,
  huggerPulse: 0.1, // squash wobble while walking
  stars: { count: 3, size: 0.09, radius: 0.6, above: 0.5, spin: 7 },

  // Bank and hoop.
  bankRingTube: 0.09,
  bankRingLift: 0.1,
  bankPulse: 0.03, // the lit ring breathes by this fraction...
  bankPulseRate: 8, // ...this fast
  hoopScale: 0.92, // of the bank radius
  hoopTube: 0.08,
  hoopFlashTime: 0.5,
  hoopFlashGrow: 0.5,
  postRadius: 0.05,
  postAngles: [0.6, 2.54],
  // (WO9) The moving hole's path: a faint dashed circle (dashes round it, each `fill` of its share; width).
  holeTrack: { dashes: 24, fill: 0.55, width: 0.08, segments: 6, opacity: 0.28 },
  // (WO9) The second stolen block (greedy grabbers) sits this far above the first, in block sizes.
  secondLootUp: 1.1,
  // The wall of banked blocks behind the bank (greybox): columns per layer, arc, distance.
  wall: { max: 160, perLayer: 11, size: 0.42, layer: 0.43, radius: 3.1, arcStart: 1.08, arcSpan: 0.84, twist: 0.3 },

  // Props.
  propSegments: 24,
  // The trampoline (WO8): the bright mat on top, as a fraction of the pad's radius, and its thickness.
  trampoline: { matScale: 0.82, matThickness: 0.04 },

  // Particles: small cubes that fly, fall and vanish.
  particles: {
    max: 90,
    size: 0.14,
    gravity: 26,
    up: [3, 9],
    life: [0.4, 0.9],
    spin: [9, 7],
    floor: 0.07,
    trailLife: 0.25,
    trailSpread: 1,
    trailUp: [1, 3],
    trailMax: 80,
  },
  // Bursts per event: count (plus perUnit x the event's n or speed), material, speed.
  bursts: {
    jump: { count: 5, mat: 'rim', speed: 3, at: 0.15 },
    land: { count: 3, perSpeed: 0.5, maxCount: 12, mat: 'rim', speed: 2, speedPerSpeed: 0.25, at: 0.12, minSpeed: 3 },
    slamLand: { count: 16, mat: 'rim', speed: 9, at: 0.3 },
    bank: { count: 10, perBlock: 4, mat: 'loot', speed: 11, at: 0.5 },
    dunk: { count: 26, perBlock: 4, mat: 'loot', speed: 15, at: 2 },
    hit: { count: 14, mat: 'danger', speed: 7, at: 0.6 },
    bonk: { count: 6, mat: 'rim', speed: 5, at: 0.6 },
    tackleHit: { count: 8, mat: 'white', speed: 7, at: 0.8 },
    stomp: { count: 6, mat: 'white', speed: 5, at: 0 },
    // (WO17) A bounce off a head while carrying (Rift rules): a smaller puff than a stomp.
    bounce: { count: 3, mat: 'white', speed: 3, at: 0 },
    expire: { count: 5, mat: 'rim', speed: 3, at: 0.3 },
    // The loop (WO8).
    lost: { count: 7, mat: 'loot', speed: 4, at: 0 }, // each carried block popping off at the buzzer
    style: { count: 4, perBlock: 4, mat: 'white', speed: 9, at: 1.5 }, // perBlock: per point of style value
    doubleJump: { count: 6, mat: 'white', speed: 3, at: 0 },
    trampoline: { count: 8, mat: 'loot', speed: 5, at: 0.2 },
    // (WO9)
    decoyPop: { count: 12, mat: 'decoy', speed: 7, at: 0 },
    palSave: { count: 8, mat: 'white', speed: 5, at: 0 },
    // (WO10) The momentum plant's skid dust, thrown backward from the direction of travel within spread (radians).
    plant: { count: 6, mat: 'white', speed: 4, at: 0.1, spread: 1.2 },
    // (WO12) The air dash's puff, thrown backward (spread as the plant's); a Leaper's leap; a swat.
    airDash: { count: 6, mat: 'white', speed: 3, at: 0, spread: 1.2 },
    // (WO25) A shot's release: dust at the feet, thrown back from its line.
    shootRelease: { count: 8, mat: 'white', speed: 4, at: 0, spread: 1.2 },
    // (WO13) The dash wind-up: a little dust at the feet as the player digs in.
    dashCharge: { count: 3, mat: 'white', speed: 2, at: 0 },
    leap: { count: 6, mat: 'white', speed: 4, at: 0.1 },
    swat: { count: 10, mat: 'white', speed: 6, at: 0.6 },
    // (WO14) The giant's gift landing, a defender he drops, and his fist hitting the court.
    giantGift: { count: 10, mat: 'loot', speed: 4, at: 0.5 },
    giantDrop: { count: 6, mat: 'rim', speed: 3, at: 0.3 },
    giantSlam: { count: 24, mat: 'rim', speed: 12, at: 0.3 },
    // (WO16) The target reached: each defender and sphere left vanishes with a small pop (the bank's burst, small).
    vanish: { count: 4, mat: 'loot', speed: 4, at: 0.3 },
    // (WO16) The pick: the taken orb bursts in its core's colour; the others shatter into glass bits.
    pickedMutation: { count: 18, mat: 'mutation', speed: 8, at: 1.1 },
    pickedHeal: { count: 18, mat: 'heal', speed: 8, at: 1.1 },
    shatter: { count: 10, mat: 'glass', speed: 5, at: 1.1 },
    // (WO16) A pickup taken: a burst in its colour (mat: the pickup's own, set at use).
    pickup: { count: 10, speed: 5, at: 0.9 },
    // (WO20) Three touches: out (bigger than a hit), and the carried load reaching a medal's load.
    out: { count: 30, mat: 'danger', speed: 10, at: 0.6 },
    medalLoad: { count: 6, mat: 'loot', speed: 3, at: 1.2 },
    // (WO21) The charged jump's launch dust; Downward: the floor breaking (on top of the shatter), a bomb, a creature
    // falling off the edge (at its last spot), the next floor reached (at the feet).
    chargeJump: { count: 12, mat: 'white', speed: 6, at: 0 },
    breakthrough: { count: 30, perBlock: 2, mat: 'loot', speed: 14, at: 0.3 },
    bomb: { count: 22, perBlock: 2, mat: 'loot', speed: 12, at: 0.3 },
    knockout: { count: 6, mat: 'white', speed: 3, at: 0 },
    floorReached: { count: 12, mat: 'rim', speed: 6, at: 0.1 },
    // (WO24) The arena's creatures: a spit blob landing (green drops), a splitter popping in two, a splitling or a
    // mite popping for good, a shield's block (sparks), a shove, spheres knocked loose (a bump or a nibble), a
    // newcomer's arrival.
    splat: { count: 10, mat: 'spit', speed: 4, at: 0.1 },
    split: { count: 14, mat: 'splitter', speed: 6, at: 0.5 },
    pop: { count: 6, mat: 'white', speed: 3, at: 0.2 },
    blocked: { count: 10, mat: 'shield', speed: 6, at: 0.6 },
    shove: { count: 8, mat: 'white', speed: 5, at: 0.1 },
    knocked: { count: 4, mat: 'loot', speed: 3, at: 0.6 },
    newCreature: { count: 12, mat: 'white', speed: 4, at: 0.2 },
  },
  // (WO21) The charged jump's ring round the feet: radius, line width, opacity; it fills white to amber (the
  // colours below) as the charge builds, and flashes white for flashTime seconds when full.
  charge: { radius: 0.9, width: 0.1, opacity: 0.8, lift: 0.04, segments: 48, empty: 0xffffff, full: 0xf2b63c, flashTime: 0.25, flashGrow: 0.35 },
  // (WO25) The shot's aim: an arc of dashes from the player to where it lands, and a ring there. Amber, turning
  // bright white and pulsing while the landing point is on the hole. dashLen: share of each dash's slot drawn;
  // ring: its radius and width; pulse: per second, and how far the opacity dips; lean: how far the player leans
  // toward the hole (radians).
  shoot: {
    arc: { dashes: 20, width: 0.08, color: 0xf2b63c, opacity: 0.8, dashLen: 0.55, lift: 0.05 },
    ring: { radius: 0.6, width: 0.08, segments: 40 },
    onColor: 0xffffff,
    pulse: { rate: 6, dip: 0.35 },
    lean: 0.25,
    // (WO26) The arc's dashes flow toward the landing point at min..max dashes a second with the hold.
    flow: { min: 0.5, max: 3 },
    // (WO26) The release's dust: burst count x (countBase + countPerF x the hold), speed likewise. The streak behind
    // a shot in flight: particles a frame at its launch speed per streakPer (more, so longer, when faster).
    release: { countBase: 0.5, countPerF: 1, speedBase: 0.6, speedPerF: 0.8 },
    streakPer: 6,
  },
  // (WO21) Downward. camFall: how fast (per second) the camera's height eases to the current floor (or after a
  // falling player). Tiles: a gap between drawn tiles (a hairline of seam, so the floor reads as tiles). The eye: a
  // glowing ring (tube), its pulse (rate per second, size), its glow colours, and the cracks in the tiles under it
  // (how many, how far out as multiples of its radius, line width). Debris: the broken tiles' pieces (per tile,
  // size, speeds, seconds before they're gone).
  down: {
    camFall: 6,
    tileSeam: 0.04,
    eye: { tube: 0.12, lift: 0.06, pulseRate: 3, pulse: 0.06, cracks: 9, crackReach: [0.9, 2.1], crackWidth: 0.07, glow: 0xff7a45, ready: 0xf2b63c },
    debris: { perTile: 3, size: [0.35, 0.8], speed: [1, 5], up: [2, 7], spin: 6, gravity: 26, life: 2.2 },
    // (WO22) The player is a bomb here (a creature recipe in src/tuning/creatures.js); everywhere else, 'player'.
    playerRecipe: 'bomb',
    // (WO22) The bomb shows its charge (drawing only; the collision radius never changes).
    //  spark: the fuse's spark size, as a multiple: base empty-handed, plus perSphere per sphere carried, up to max.
    //    The spark rate (sparks a second at size 1) is sparkRate times that size.
    //  burn / minLength: the fuse shortens by burn of its length per sphere, down to minLength.
    //  swell / swellMax: the body swells by swell per sphere, up to swellMax; it eases there at swellRate a second
    //    and snaps back to empty on a bomb or a breakthrough.
    //  cracks: glowing cracks in the shell once a dunk in the eye would break the floor: how many, glow (opacity
    //    peak), pulse (per second); they open and close at cracksRate a second.
    //  chargeFlare: the spark's size at full charge of a charged jump, times the above.
    //  burstSparks: sparks the fuse throws on a bomb or a breakthrough. gutter: seconds the spark gutters (to
    //    gutterSize of its size) after a hurt.
    bomb: {
      spark: { base: 0.6, perSphere: 0.08, max: 2 },
      sparkRate: 10,
      burn: 0.04,
      minLength: 0.45,
      swell: 0.015,
      swellMax: 0.18,
      swellRate: 6,
      cracks: { count: 9, glow: 1.4, pulse: 3 },
      cracksRate: 8,
      chargeFlare: 1.8,
      burstSparks: 18,
      gutter: 0.3,
      gutterSize: 0.15,
    },
  },
  // (WO20) The pitch's three touches. touchRing: a faint ring on the court under each defender that hurts to touch,
  // at its body radius plus rules.touchReach (opacity, line width in units; not under grabbers, which only steal).
  // outFlash: the short red flash over the screen on out (colour, peak opacity, seconds to fade).
  sudden: {
    touchRing: { opacity: 0.18, width: 0.05 },
    outFlash: { color: '#ef5350', opacity: 0.35, time: 0.45 },
  },
  // (WO16) The HUD's carried count (px), its pop on a pickup and its shake on a loss (milliseconds).
  // (WO21) powerBarSpan: Downward's power bar runs to this many times the floor's strength (the mark is at 1).
  // (WO24) newcomerSecs: how long the arena's newest creature is named under the score.
  hud: { carrySize: 40, popMs: 160, shakeMs: 380, powerBarSpan: 1.5, newcomerSecs: 4 },

  // Camera shake: amount per event, and how fast it fades (per second).
  shake: {
    decay: 2.2,
    max: 1.1,
    hit: 0.6,
    slamLand: 0.45,
    tackleHit: 0.3,
    bonk: 0.2,
    oof: 0.2,
    bank: 0.3,
    dunk: 0.7,
    perBlock: 0.05,
    hardLand: 0.12,
    hardLandSpeed: 14,
    buzzer: 0.5, // (WO8)
    lost: 0.08,
    decoyPop: 0.15, // (WO9)
    swat: 0.35, // (WO12)
    giantSlam: 0.9, // (WO14)
    targetReached: 0.5, // (WO16)
    picked: 0.25,
    out: 0.7, // (WO20)
    breakthrough: 1.0, // (WO21) Downward
    bomb: 0.6,
    split: 0.15, // (WO24)
    blocked: 0.2,
    shove: 0.3,
  },

  // Floating words over the action: colour, size (px), seconds, how high above the thing (units).
  words: {
    rise: 1.1,
    plain: { color: '#9aa0a8', size: 13, ttl: 0.9, up: 1.2 },
    danger: { color: '#ef5350', size: 16, ttl: 0.9, up: 1.5 },
    alert: { color: '#ef5350', size: 22, ttl: 0.5, up: 1.4 },
    points: { color: '#f2b63c', size: 32, ttl: 1.2, at: 3 },
    streak: { color: '#e9eaec', size: 16, ttl: 1.2, at: 4.4 },
    dunk: { color: '#ffffff', size: 40, ttl: 1.4, at: 5.6 },
    // (WO8) A style bank: grows perValue px per point of the move's style value.
    style: { color: '#8fd3ff', size: 16, perValue: 4, ttl: 1.4, at: 6.8 },
    // (WO16) A pickup's name as you take it.
    pickup: { color: '#e9eaec', size: 18, ttl: 1, up: 1.6 },
    // (WO16) The round's target reached.
    target: { color: '#f2b63c', size: 36, ttl: 1.4, at: 4 },
    // (WO17) Rift rules: a bank's value toward the target, small and plain for a walk-in, big for a dunk (where
    // the points word went); "MONSTER!" over a big dunk, above "DUNK!".
    riftWalk: { color: '#9aa0a8', size: 16, ttl: 1, at: 3 },
    riftDunk: { color: '#f2b63c', size: 44, ttl: 1.4, at: 3 },
    monster: { color: '#ff7a45', size: 46, ttl: 1.6, at: 7.8 },
  },
};
