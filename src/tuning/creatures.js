// Creature art (WO6): the approved creature lab's recipes, body shapes, expressions and every number its
// builder and animator use, plus which expression each sim state shows. Plain data: no imports, no logic.
// Source: reference/creature-lab.html (presets, SHAPES, EX, build, update). Lengths are in "lab units": a
// creature is built at the lab's size and then scaled to fit its collision shape (fit, below).
export const creatures = {
  // --- Recipes: the lab's presets(), exactly ---
  recipes: {
    player: {
      name: 'Player', seed: 0,
      body: { shape: 'egg', hue: 5, size: 1, skin: 'smooth', wet: 0.75, accent: 168 },
      legs: { count: 2, style: 'wiry', length: 1 },
      eyes: { count: 2, size: 0.26, height: 0.56, spacing: 0.68, rimmed: false, lids: false, iris: 28 },
      mouth: { width: 1.9, curve: 0.4 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: true, knobs: true, arms: true },
      // (WO27) The clay look: its finish (looks.clay.finishes) and its pose rate in 24ths of a second.
      clay: { finish: 'smooth', rate: 2 },
    },
    // Heavy charger: a shell cap is its ram; four wide wiry legs plant for the wind-up; low grumpy face.
    bumper: {
      name: 'Bumper', seed: 0,
      body: { shape: 'dome', hue: 212, size: 1.25, skin: 'smooth' },
      legs: { count: 4, style: 'wiry', length: 0.85 },
      eyes: { count: 2, size: 0.13, height: 0.34, spacing: 0.66, rimmed: true, lids: true },
      mouth: { width: 1.3, curve: -0.35 },
      // (WO27) teeth: three blunt clay teeth, shown with the rest line and the grit and wide mouths (clay look).
      parts: { shell: true, antennae: true, skirt: false, spines: false, fuzz: false, knobs: false, arms: false, teeth: true },
      clay: { finish: 'thumbed', rate: 4 },
    },
    // Light, fast thief: see-through, so the block it steals glows inside it; six skittering legs; long arms.
    grabber: {
      name: 'Grabber', seed: 0,
      body: { shape: 'ball', hue: 96, size: 0.75, skin: 'translucent' },
      legs: { count: 6, style: 'wiry', length: 1.15 },
      eyes: { count: 2, size: 0.22, height: 0.58, spacing: 0.5, rimmed: false, lids: false },
      mouth: { width: 1 },
      parts: { shell: false, antennae: true, skirt: false, spines: false, fuzz: false, knobs: false, arms: true },
      clay: { finish: 'thumbed', rate: 2 },
    },
    // Slow and cuddly: furry ball on two stubby soft legs, arms to wrap you, a contented smile.
    hugger: {
      name: 'Hugger', seed: 0,
      body: { shape: 'ball', hue: 322, size: 1.05, skin: 'furry' },
      legs: { count: 2, style: 'soft', length: 0.6 },
      eyes: { count: 2, size: 0.24, height: 0.64, spacing: 0.46, rimmed: false, lids: true },
      mouth: { width: 1.2, curve: 0.5 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: true },
      clay: { finish: 'scored', rate: 3 },
    },
    // (WO9) Pal: the hugger's recipe in the player's hue (5), with a seed of its own.
    pal: {
      name: 'Pal', seed: 9,
      body: { shape: 'ball', hue: 5, size: 1.05, skin: 'furry' },
      legs: { count: 2, style: 'soft', length: 0.6 },
      eyes: { count: 2, size: 0.24, height: 0.64, spacing: 0.46, rimmed: false, lids: true },
      mouth: { width: 1.2, curve: 0.5 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: true },
      clay: { finish: 'scored', rate: 3 },
    },
    // (WO12) Leaper: a spiny egg on two long wiry legs that fold deep to coil, and straighten to spring.
    leaper: {
      name: 'Leaper', seed: 4,
      body: { shape: 'egg', hue: 165, size: 0.95, skin: 'smooth' },
      legs: { count: 2, style: 'wiry', length: 1.35 },
      eyes: { count: 2, size: 0.2, height: 0.82, spacing: 0.42, rimmed: false, lids: true },
      mouth: { width: 0.8, curve: 0.15 },
      parts: { shell: false, antennae: false, skirt: false, spines: true, fuzz: false, knobs: false, arms: false },
      clay: { finish: 'smooth', rate: 2 },
    },
    // (WO22) Bomb: the player in Downward. A near-black lacquered ball (body s and l override color.body), big
    // white eyes with lids, a cocky grin, stubby soft legs, small arms; a copper cap on top with a lit fuse.
    bomb: {
      name: 'Bomb', seed: 0,
      body: { shape: 'ball', hue: 230, s: 0.12, l: 0.13, size: 1, skin: 'smooth', wet: 0.9, accent: 30 },
      legs: { count: 2, style: 'soft', length: 0.5 },
      eyes: { count: 2, size: 0.3, height: 0.58, spacing: 0.62, rimmed: false, lids: true, iris: 40 },
      mouth: { width: 1.6, curve: 0.35 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: true, cap: true, fuse: true },
      clay: { finish: 'smooth', rate: 2 },
    },
    // (WO24) Spitter: defends at range. A tall mustard capsule on four wiry legs, one big eye, and a snout (a short
    // tube mouth) that puffs out on the wind-up and recoils on the spit.
    spitter: {
      name: 'Spitter', seed: 2,
      body: { shape: 'capsule', hue: 48, size: 1, skin: 'smooth', wet: 0.6 },
      legs: { count: 4, style: 'wiry', length: 0.9 },
      eyes: { count: 1, size: 0.3, height: 0.74, spacing: 0, rimmed: true, lids: true, iris: 120 },
      mouth: { width: 0.6, curve: 0 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: false, snout: true },
      clay: { finish: 'smooth', rate: 3 },
    },
    // (WO24) Splitter: hunts. A round, striped purple body on two soft legs, a wide grin, and a seam down its
    // middle that glows when it's about to split.
    splitter: {
      name: 'Splitter', seed: 5,
      body: { shape: 'banded', hue: 285, size: 1.1, skin: 'smooth' },
      legs: { count: 2, style: 'soft', length: 0.7 },
      eyes: { count: 2, size: 0.2, height: 0.62, spacing: 0.5, rimmed: false, lids: false },
      mouth: { width: 1.8, curve: 0.45 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: false, seam: true },
      clay: { finish: 'thumbed', rate: 3 },
    },
    // (WO24) Splitling: the splitter's recipe at half size.
    splitling: {
      name: 'Splitling', seed: 6,
      body: { shape: 'banded', hue: 285, size: 0.55, skin: 'smooth' },
      legs: { count: 2, style: 'soft', length: 0.7 },
      eyes: { count: 2, size: 0.2, height: 0.62, spacing: 0.5, rimmed: false, lids: false },
      mouth: { width: 1.8, curve: 0.45 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: false, seam: true },
      clay: { finish: 'thumbed', rate: 3 }, // the splitter's own
    },
    // (WO24) Shielder: defends up close. A squat burnt-orange dome with a shell, four short wiry legs, small
    // grumpy lidded eyes, and a curved, dented metal shield plate on its front that flashes when it blocks.
    shielder: {
      name: 'Shielder', seed: 7,
      body: { shape: 'dome', hue: 25, size: 1.25, skin: 'smooth', accent: 30 },
      legs: { count: 4, style: 'wiry', length: 0.6 },
      eyes: { count: 2, size: 0.11, height: 0.4, spacing: 0.6, rimmed: true, lids: true },
      mouth: { width: 1, curve: -0.4 },
      parts: { shell: true, antennae: false, skirt: false, spines: false, fuzz: false, knobs: false, arms: false, shield: true },
      clay: { finish: 'thumbed', rate: 4 },
    },
    // (WO24) Mite: one of a swarm. Cheap on purpose: a tiny fuzzy green ball with two big eyes and no legs; it
    // hops as it moves (a bob, not walking).
    mite: {
      name: 'Mite', seed: 8,
      body: { shape: 'ball', hue: 120, size: 1, skin: 'smooth' },
      legs: { count: 0, style: 'soft', length: 0 },
      eyes: { count: 2, size: 0.34, height: 0.6, spacing: 0.56, rimmed: false, lids: false },
      mouth: { width: 0.7, curve: 0.3 },
      parts: { shell: false, antennae: false, skirt: false, spines: false, fuzz: true, knobs: false, arms: false },
      clay: { finish: 'scored', rate: 2 },
    },
  },

  // --- Body shapes: the lab's SHAPES. Profile r(t) = W * (4u(1-u))^q, u = t^p; H tall; optional bands. ---
  shapes: {
    ball: { p: 1, q: 0.5, W: 1, H: 2, bands: 0 },
    dome: { p: 0.6, q: 0.5, W: 1.1, H: 1.6, bands: 0 },
    capsule: { p: 0.9, q: 0.28, W: 0.8, H: 2.4, bands: 0 },
    banded: { p: 0.8, q: 0.35, W: 0.92, H: 2.2, bands: 4 },
    egg: { p: 0.86, q: 0.5, W: 0.98, H: 2.25, bands: 0 },
  },
  bandDepth: 0.06,

  // --- Expressions: the lab's EX, all nine rows. What each state does to arms, lids, eyes, mouth, antennae
  // and glow. arm/elb: shoulder and elbow angles; lid: lid angle (negative: wide open); eye, eyeY: eye scale;
  // pupil: pupil scale; mw, mh: open mouth width and height; ant: antenna sweep back; spread: antenna spread.
  expressions: {
    rest: { arm: 0.45, elb: 0.5, lid: 0.12, eye: 1, eyeY: 1, pupil: 1, mw: 0.16, mh: 0.012, ant: 0.3, spread: 0.35, glow: 0 },
    windup: { arm: 0.9, elb: 1.5, lid: 0.6, eye: 1, eyeY: 1, pupil: 1.1, mw: 0.26, mh: 0.03, ant: 1.3, spread: 0.3, glow: 0.85 },
    lunge: { arm: 1.2, elb: 0.2, lid: 0, eye: 1.25, eyeY: 1, pupil: 0.7, mw: 0.24, mh: 0.12, ant: 1.5, spread: 0.25, glow: 0.6 },
    hit: { arm: 2.1, elb: 0.3, lid: -0.6, eye: 1.45, eyeY: 1, pupil: 0.45, mw: 0.22, mh: 0.2, ant: -0.6, spread: 0.7, glow: 0.7 },
    scare: { arm: 2.5, elb: 0.2, lid: -0.7, eye: 1.5, eyeY: 1, pupil: 0.35, mw: 0.1, mh: 0.13, ant: -0.2, spread: 0.55, glow: 0.1 },
    carry: { arm: 2.75, elb: 0.5, lid: 0, eye: 1.1, eyeY: 1, pupil: 0.9, mw: 0.2, mh: 0.018, ant: 0.5, spread: 0.95, glow: 0.5 },
    steal: { arm: 1.6, elb: 1.2, lid: -0.3, eye: 1.3, eyeY: 1, pupil: 0.6, mw: 0.22, mh: 0.14, ant: -0.4, spread: 0.8, glow: 0.6 },
    cling: { arm: 0.35, elb: 1.5, lid: 0.85, eye: 1, eyeY: 0.8, pupil: 1, mw: 0.24, mh: 0.02, ant: 0.2, spread: 0.4, glow: 0.4 },
    stomp: { arm: 1.5, elb: 0.1, lid: 1.15, eye: 1.2, eyeY: 0.6, pupil: 0.6, mw: 0.3, mh: 0.04, ant: 1.6, spread: 0.9, glow: 0.3 },
  },

  // --- What each sim state shows (change 5). Edit freely: values are expression names above. ---
  states: {
    player: {
      rest: 'rest', // standing or running
      carry: 'carry', // carrying a stack: arms up, steadying it
      tackle: 'lunge',
      slide: 'lunge',
      slamFall: 'windup', // slam on its way down...
      slamLand: 'stomp', // ...and landing (a reaction, below)
      hit: 'hit', // hit by a charge (a reaction)
      hugged: 'scare', // a hugger clinging on
      banked: 'hit', // bank or dunk: a short burst of manic face, then back to the state underneath
      charging: 'windup', // (WO22) the bomb charging a jump: lids down, a squint
      shootEmpty: 'scare', // (WO25) a shoot press with nothing carried: a small shrug (a reaction)
    },
    bumper: { stalk: 'rest', wind: 'windup', charge: 'lunge', dizzy: 'hit', stomped: 'stomp' },
    grabber: { rest: 'rest', holding: 'steal', dizzy: 'hit', stomped: 'stomp' },
    hugger: { rest: 'rest', latched: 'cling', dizzy: 'hit', stomped: 'stomp' },
    // (WO9) Pal: walking with you, running at a grabber, clinging on as it makes it drop (a reaction), knocked down.
    pal: { rest: 'rest', chase: 'lunge', saving: 'cling', dizzy: 'hit' },
    // (WO12) Leaper: the coiled wind-up glow is its tell.
    leaper: { prowl: 'rest', coiled: 'windup', leap: 'lunge', recover: 'hit', dizzy: 'hit', stomped: 'stomp' },
    // (WO24) The arena's creatures. Spitter: the wind-up (its tell), the snout recoiling after a spit. Splitter:
    // about to split (its tell, seam glowing). Shielder: a block shows on its face. Mite: always busy.
    spitter: { stalk: 'rest', wind: 'windup', spit: 'lunge', dizzy: 'hit', stomped: 'stomp' },
    splitter: { stalk: 'rest', splitting: 'windup', dizzy: 'hit', stomped: 'stomp' },
    splitling: { stalk: 'lunge', dizzy: 'hit', stomped: 'stomp' },
    shielder: { stalk: 'rest', blocked: 'windup', dizzy: 'hit', stomped: 'stomp' },
    mite: { stalk: 'lunge', dizzy: 'hit', stomped: 'stomp' },
  },
  // How long a reaction shows, seconds (the lab's state lengths; 'banked' chosen for WO6; 'palSave' for WO9).
  // (WO24) blocked: a shielder's face on a block.
  // (WO25) shootEmpty: the shrug on a shoot press with nothing carried.
  reactions: { hit: 0.7, stomp: 0.9, banked: 0.45, palSave: 0.6, blocked: 0.35, shootEmpty: 0.3 },

  // --- Fitting to the sim ---
  // Each creature is scaled so its body's widest point matches its collision shape's width:
  // scale = collision half-width / (shape W * recipe size * shellScale if shelled).
  fitBy: 'width',
  // Extra forward lean (radians) on the player creature's body during the tackle lunge and the belly slide, on
  // top of the lunge expression's own lean (the WO2 lean, re-tuned for a creature rather than a ball).
  // windup (WO13): leaning back (negative) while the dash winds up.
  playerLean: { tackle: 0.35, slide: 0.8, windup: -0.25, aim: 0.25 }, // (WO25) aim: toward the hole while aiming a shot
  groundedBelow: 0.06, // a defender whose collision shape is this close to the floor (game units) counts as on it
  // While dizzy, the drawn body follows the physics rotation; when the sim stands it upright again the drawing
  // turns back upright over this many seconds and the feet step back down from where they flailed to.
  uprightTime: 0.25,
  // Flailing legs: speed (radians/s), swing (of leg reach), lift (of stand height), each leg's phase offset,
  // how high the feet ride (of body height), and how much faster they bob than swing.
  flail: { rate: 13, reach: 0.55, lift: 0.4, legPhase: 1.7, ride: 0.2, bobRate: 1.3 },
  antennaFlail: 0.6, // extra antenna whip while tumbling
  // A latched hugger is drawn against the player's front, facing it; a second or third fans out round the sides.
  cling: { gap: 0.15, height: 0.45, fan: 0.7 }, // gap (game units), body-centre height (of player height), fan (radians)
  // A stolen block sits in the grabber's gut, at the nucleus, at this size (lab units, times shape W).
  gutSize: 0.34,
  gutSpin: [1.3, 0.9], // radians per second about x and y
  // The stack starts on the player's crown: the crown is the top of the body (lab t = 1).
  crownT: 1,

  // --- Build (the lab's build()) ---
  shellCut: 0.36, // the shell cap covers t above this...
  shellScale: 1.07, // ...and stands this far proud of the body
  lathePoints: 64,
  latheSegments: 56,
  lipDrop: 0.03, // the shell's lip tucks this far under its edge
  lipIn: 0.985,
  color: {
    body: { s: 0.88, l: 0.56 },
    bodyShelled: { s: 0.5, l: 0.74 },
    shell: { hueShift: 0.02, s: 0.9, l: 0.45 },
    rim: { s: 0.8, l: 0.36 },
    ink: { s: 0.45, l: 0.09 },
    warmBelow: 0.13, // hues below this or above warmAbove count as warm, and get pale feet
    warmAbove: 0.9,
    footWarm: 0xf3e2c4,
    footCool: 0xff8a3c,
    back: { s: 0.9, l: 0.34 }, // the far wall of a see-through body
    nucleus: { hueShift: 0.97, s: 0.85, l: 0.22 },
    speck: 0xfff6dc,
    hair: { s: 0.5, l: 0.14 },
    arm: { s: 0.8, l: 0.24 },
    accent: { s: 0.55, l: 0.1 },
    legWiry: { s: 0.6, l: 0.14 },
    sclera: 0xefe7d8,
    iris: { s: 0.9, l: 0.5 },
    irisAuto: { hueShift: 0.42, s: 0.65, l: 0.4 }, // when the recipe names no iris hue
    pupil: 0x050507,
    glint: 0xffffff,
    socket: { hueShift: 0.97, s: 0.75, l: 0.3 },
    lidDim: 0.85,
    // (WO22) A recipe whose body.l is below darkBody is "dark": its limbs follow the body's own colour (limbOfBody
    // times its lightness) instead of the bright rim colour, and its mouth and its soft feet are drawn in the
    // accent hue (inkOnDark, feetAccent) so the grin reads on a near-black body.
    darkBody: 0.25,
    limbOfBody: 1.4,
    inkOnDark: { s: 0.75, l: 0.5 },
    feetAccent: { s: 0.55, l: 0.42 },
    capMetal: { s: 0.6, l: 0.48 }, // the copper cap
    fuse: { s: 0.15, l: 0.1 }, // the cord: dark
    sparkCore: 0xffa040, // the glowing tip (times spark.glow)
    crack: 0xff7a30, // the glowing cracks in a ready bomb's shell
    // (WO24) The splitter's seam (dark in its own hue, glowing hot when it's about to split), the shielder's warm
    // metal shield and its flash on a block.
    seam: { s: 0.4, l: 0.16 },
    seamGlow: 0xff9a3c,
    shieldMetal: { s: 0.35, l: 0.55 },
    shieldFlash: 0xffc07a,
  },
  // (WO33, a look test) Every creature built in this skin instead of its recipe's body.skin: the player, every
  // defender, the splitlings, the mites and Downward's bomb. 'translucent' is the grabber's see-through body (furry
  // creatures lose their fur; shells stay solid over it). null uses each recipe's own skin. Live in the tuning panel
  // ("Everyone see-through"), which rebuilds every creature on the court.
  skinAll: 'translucent',
  // The gummy skin's defaults and each part's settings (rough: roughness; amp: lumpiness; br: breathing
  // ripple; glass: see-through amount; bump: fine bumps; fleck: fleck density; env: reflection strength).
  skin: {
    defaults: { rough: 0.46, amp: 0.07, br: 0, bump: 0.1, fleck: 13, env: 0.8, metal: 0, emissive: 0.2 },
    rimColor: { sAdd: 0.05, lMul: 0.5 }, // the darker edge colour, from the base colour
    deepColor: { hueShift: 0.965, sAdd: 0.1, lMul: 0.7 }, // the mottling and shadow-side colour
    nucleusAt: 0.42, // nucleus height, of H
    rim: { rough: 0.4, amp: 0.02 },
    limb: { rough: 0.4, amp: 0.016 },
    body: { amp: 0.008, br: 0.02, wetDefault: 0.3, wetRough: 0.5, nucleusOfW: 0.5, glass: 0.2, darkEnv: 0.3 },
    back: { amp: 0.008, br: 0.02, glass: 0.5 },
    nucleus: { amp: 0.03, br: 0.03, rough: 0.35, scale: [0.36, 0.32, 0.36] },
    shell: { rough: 0.28, metal: 0.35, amp: 0.008, br: 0.02, bump: 0.12, fleck: 26, env: 1.2 },
    legWiry: { rough: 0.55, amp: 0.007, bump: 0.5, fleck: 40, env: 0.6 },
    footWiry: { rough: 0.5, amp: 0.004, bump: 0.4, fleck: 40 },
    arm: { rough: 0.45, amp: 0.006 },
    ink: { rough: 0.35 },
    speck: { emissive: 0.5, rough: 0.3 },
    sclera: { emissive: 0.26, rough: 0.14 },
    iris: { emissive: 0.25, rough: 0.12 },
    pupil: { rough: 0.06 },
    socket: { rough: 0.4 },
    lid: { emissive: 0.15, rough: 0.4 },
    hair: { rough: 0.6 },
    metal: { rough: 0.28, metal: 0.9, env: 1.3 }, // (WO22) the metal look (the bomb's cap)
    fuse: { rough: 0.95 }, // (WO22) the fuse cord
    feet: { rough: 0.35, amp: 0.01 }, // (WO22) accent-coloured soft feet
    wet: 0.3, // scene wetness (the lab's slider)
  },
  specks: { count: 26, t: [0.15, 0.85], r: [0.25, 0.8], size: [0.018, 0.053] }, // inside a see-through body
  // Fur: shells stacked outward. furShells is the heaviest knob in the frame budget (change 9).
  furShells: 18,
  fur: { len: 0.2, density: 34, rough: 0.9, env: 0.3 },
  eyes: {
    singleScale: 1.9, // one eye is this much bigger than a pair's
    inset: 0.4, // sunk into the body by this fraction of its radius
    socketScale: 1.17, socketBack: 0.28,
    iris: 0.46, glint: 0.3, glintOut: 0.6, glintOffset: [-0.35, 0.4, 0],
    lidRadius: 1.08, lidArc: 0.4, // of PI
    sphere: [24, 18], lidSegments: [22, 10],
  },
  mouth: {
    below: [1.15, 0.13], // the mouth sits eye radius x below[0] plus below[1] under the eyes...
    minT: 0.07, // ...but no lower than this
    onSurface: 0.99, lineOnSurface: 1.005,
    halfWidth: 0.256, maxArc: 1.2, // line half-width (x width x W / surface radius), capped (radians)
    points: 14, curve: [0.075, 0.03], curveScale: 1.6, tube: 0.024, tubeSegments: 28, tubeSides: 6,
    shutBelow: 0.025, // an open mouth shorter than this shows the line instead
    scale: 1.6, depth: 0.07,
  },
  skirt: { count: 14, t: 0.13, scale: [0.11, 0.2, 0.11], drop: 0.1, inset: 0.97 },
  spines: { count: 34, t: [0.42, 0.97], radius: 0.035, length: 0.3, faceClear: [0.9, 0.2], scale: [0.7, 1.4] },
  fuzz: { count: 70, t: [0.12, 0.98], radius: 0.007, faceClear: [0.95, 0.2], jitter: 0.5, length: [0.1, 0.3], inset: 0.98 },
  knobs: { max: 9, tries: 80, t: [0.6, 0.92], faceClear: [1.15, 0.3], stalk: [0.045, 0.095, 0, 0.4], length: [0.1, 0.17], bulb: 0.065, inset: 0.97, bulbUp: 0.02 },
  arms: {
    at: 0.4, out: 0.93, forward: 0.12, length: 0.42,
    upper: [0.032, 0.05, 0.2, 0], lower: [0.026, 0.032, 0.1, 0], lowerLength: 0.9,
    hand: [0.06, 0.07, 0.05], handAt: 0.03, finger: [0.02, 0.045, 0.02], fingerSpread: 0.045, fingerAt: 0.1, fingerFan: 0.45,
  },
  // (WO22) The bomb's parts, in lab units. cap: a metal collar on the crown (radius, height), with a raised rim
  // (rim: tube radius; sides: segments round). fuse: a cord out of the cap curving up and over to one side
  // (length, radius, bend: how far it curls sideways, of its length; segments along it), swaying on the
  // antennae's tip spring; spark: the glowing tip's radius, and how far its sparks fly (speed, lab units a second)
  // and how long they live (seconds).
  // plug: the dark top inside the collar sits this far up it.
  cap: { radius: 0.32, height: 0.18, rim: 0.035, sides: 24, sink: 0.04, plug: 0.8 },
  // (WO24) The spitter's snout: a tube (radius at the face, at the tip), its length, lip, the dark hole's share of
  // the tip, how far out on the face it starts; puff: its length on the wind-up (x, at full wind-up), recoil: on the
  // spit (x, easing back over rules.spitter.recoil).
  snout: { radius: [0.17, 0.13], length: 0.42, lip: 0.035, hole: 0.8, sides: 18, inset: 0.92, puff: 1.6, recoil: 0.55 },
  // (WO24) The splitter's seam: a tube down the middle from t[0] to t[1] and back over the crown, standing out
  // from the surface; glow: its emissive at rest and about to split, and the shudder (lab units, per second).
  seam: { t: [0.06, 0.98], points: 16, radius: 0.025, sides: 5, out: 1.01, glow: [0, 2.2], shudder: [0.05, 38] },
  // (WO24) The shielder's shield: a plate round the front (radius of W, height of H, its centre at `at` of H),
  // arcDefault degrees when the sim's isn't given; dents pressed into it; a rim along its top; flash: its emissive
  // on a block.
  shield: {
    out: 1.25, height: 0.34, at: 0.24, arcDefault: 120, sides: 20, rows: 6, rim: 0.03,
    dents: 3, dentDepth: 0.05, dentSize: 0.22, flash: 1.4,
  },
  // (WO24) A legless mite hops as it moves (a bob, not walking): height (lab units) and hops per lab unit moved.
  hop: { height: 0.35, rate: 1.1 },
  fuse: { length: 0.9, radius: 0.05, bend: 0.6, segments: 12, sides: 6, sway: 0.6 },
  spark: { core: 0.09, glow: 2.5, flicker: [23, 0.25], speed: 1.6, burstSpeed: 3, up: 1.2, life: [0.15, 0.35] },
  // (WO22) The cracks shell over a ready bomb: a texture made in code (size px, line width px, steps per line,
  // jitter of each step; each crack starts anywhere round the body and at height area[0] plus up to area[1] up
  // it), on a copy of the body this much larger.
  crackTex: { size: 256, width: 6, steps: 7, jitter: 0.09, area: [0.12, 0.76], shell: 1.012 },
  antennae: {
    at: 0.9, out: 0.55, forward: 0.25, length: 0.95, droop: 0.12,
    base: [0.02, 0.036], tip: [0.006, 0.02], bulb: 0.038, bristle: [0.006, 0.14], bristles: 5, sides: 6,
    bristleFrom: -0.3, bristleStep: 0.17, bristleTilt: 1, bristleSize: [0.5, 0.5],
    midSpring: [260, 18], tipSpring: [120, 9], // stiffness, damping
    scareShake: [40, 0.12], // rate, amount
  },
  legs: {
    lengthWiryBiped: 0.8, lengthWiry: 1.25, lengthSoft: 0.7,
    upperWiry: 0.6, upperSoft: 0.52, lowerWiry: 0.7, lowerSoft: 0.52, tarsus: 0.3,
    hipWiry: 0.14, hipOther: 0.05, hipIn: 0.8, hipPairWiry: 0.42, hipPairSoft: 0.55,
    reachWiry: 0.55, reachPairs: 0.95,
    standBiped: 0.93, standBipedTarsus: 0.3, standWiry: 0.42, standSoft: 0.88,
    stepWiry: 0.35, stepSoft: [0.4, 0.08], stepTimeWiry: 0.11, stepTimeSoft: 0.15, lift: 0.28,
    radiiBiped: [0.085, 0.055, 0.042, 0.03], radiiWiry: [0.095, 0.052, 0.03, 0.011], radiiSoft: [0.21, 0.15, 0.11],
    thinMany: 0.75, // soft legs on a creature with more than four are this much thinner
    fanFrom: 0.7, // legs fan from this angle off the front to PI minus it
    profile: 14, sides: 10, lowerTaper: 0.92, shadowShare: 0.35, bulgeWiry: 0.5, bulgeSoft: 0.28, flare: 0.45, lowerBulgeWiry: 0.12, lowerBulgeSoft: 0.22,
    tarsusBiped: [0.95, 1.25, 0.25], tarsusWiry: 0.9,
    kneeBiped: 1.12, kneeWiry: 1.4, kneeSoft: 1.12, footWiry: 1.5, footSoft: 1.25, ankle: 1.35,
    bristles: 5, bristle: [0.009, 0.17], bristleFrom: -0.4, bristleStep: 0.19, bristleJitter: 0.05, bristleTilt: [0.9, 0.5], bristleSize: [0.6, 0.6],
    toes: [[-0.5, 0.82], [0, 1], [0.5, 0.82]], toeScale: 0.4, toeDrop: 0.15,
    // Animation: where a foot wants to be leads the body by lead seconds of velocity; a foot steps when it
    // trails more than its step length (otherWait times that while the other group is mid-step).
    // WO7: the lead is capped at leadMaxOfReach of the leg's reach (l1 + l2); the stride grows with speed past
    // walkRef (the lab's walking speed, lab units a second) up to strideMaxOfReach of reach, and the step time
    // shrinks as walkRef / speed, down to stepTimeMin. A planted foot past maxStretchOfReach of reach from its
    // hip steps at once. Above runAbove (lab units a second), and always in the player's tackle and slide and
    // the bumper's charge, the feet stop stepping: they sweep back sweep of reach behind the hips, tucked up
    // sweepTuck of stand height, keeping sweepSpread of their sideways spread.
    leadMaxOfReach: 0.3, strideMaxOfReach: 0.7, walkRef: 2.3, stepTimeMin: 0.06, maxStretchOfReach: 0.9,
    runAbove: 24, sweep: 0.45, sweepTuck: 0.35, sweepSpread: 0.5,
    landWithin: 0.95, // a step lands no farther than this share of maxStretchOfReach from the hip
    // (WO32) Standing still (grounded, not tumbling, slower than walkSpeedMin), a stretched planted foot doesn't
    // step (only a trailing one does), and isn't lifted toward its hip until its leg is standOverReach of reach past
    // maxStretchOfReach. The player stands right on that limit, so breathing and each landing's bob set off the
    // next step and its feet tapped in place. stretchStepsStanding true gives the old behaviour back.
    stretchStepsStanding: false,
    standOverReach: 0.08,
    snapBeyondOfReach: 2, // a foot this far from its hip (a teleport, a restart) goes straight home
    lead: 0.12, otherWait: 2.2, tuck: 20, tuckHeight: 0.85, settle: 8, landDecay: 7, landBob: 0.5,
    footLand: [0.3, 0.45], footShape: [1.25, 0.6, 1.55],
    bipedFoot: [0.3, 0.7, 0.25], wiryFoot: [0.82, 0.42], softFoot: 0.45,
    poleWiry: 0.5, poleBiped: 0.25, poleSoft: 0.6, poleForward: 0.35, poleUp: 0.1,
    splay: { stomp: 1.7, windup: 0.85 },
    maxReach: 0.999,
  },

  // --- Animate (the lab's update()) ---
  // The springs (jelly, bob, antennae, nucleus) run in substeps of at most subStep seconds and ignore frame
  // time beyond maxFrame, so a slow frame can't make them blow up.
  subStep: 1 / 120,
  maxFrame: 0.1,
  blend: { rest: 6, other: 18 }, // how fast the face eases into a new expression (per second)
  jelly: { stiffness: 180, damping: 14, min: 0.3, max: 1.6, targets: { stomp: 0.42, windup: 0.8, lunge: 1.12 } },
  // Legs fold (body drops) for a stomp and a wind-up. coilStand (WO12): a coiled Leaper sits this low, its long
  // legs folded; on the leap they straighten fully.
  stand: { rate: 14, stomp: 0.3, windup: 0.6, coilStand: 0.55 },
  bob: { stiffness: 120, damping: 10, walk: 0.004, walkRate: 5 },
  // Radians, positive forward. plant (WO10): the momentum test's skid, leaning back by 0.35.
  lean: { rate: 12, windup: -0.28, lunge: 0.4, cling: 0.3, clingWobble: [9, 0.05], steal: 0.18, moving: 0.07, plant: -0.35 },
  kicks: { hit: -5, stomp: -2.5, land: -3.5, landSpeed: 2, nucleusHit: [3, 1] }, // spring kicks on reactions
  breath: { rate: 1.6, amount: 0.03, minSquash: 0.2 },
  blink: { every: [1.4, 5.2], speed: 7 },
  glance: { every: [0.8, 2.8], spread: [1.6, 0.5, 0.4], rate: 12, walking: [0, -0.1, 1] },
  stare: ['windup', 'lunge', 'hit'], // expressions that stare at the camera
  pupil: { base: 0.32, iris: 0.63, out: 1.12, gaze: 0.8 },
  lid: { open: -1.25, closed: 1.6 }, // lid angle with no lids drawn, and shut
  armSwing: { walk: 0.5, idle: [0.06, 1.3], cling: -1.35, windup: -0.9, hit: [30, 0.3] },
  glow: { rest: 0.2, scale: 0.95, carryPulse: [4, 0.15], lid: 0.75 }, // rest: the resting glow
  nucleus: { stiffness: 70, damping: 5, fall: 0.03, squash: 0.3, back: 0.09 },
  speckSpin: { rate: 0.25, wobbleRate: 0.4, wobble: 0.2, follow: 0.6 },
  furLag: { fall: 0.012, back: 0.045, rate: 6 },
  pearl: 0.35, // shell shimmer
  everyOtherSpine: true, // at play distance only every other spine is drawn
  walkSpeedMin: 0.05, // below this (lab units per second) a creature counts as standing
};
