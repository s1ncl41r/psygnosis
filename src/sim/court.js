// The court's shape, and the only place that knows it. Everything else asks these helpers.
// Shapes: 'circle' (rules.courtRadius) and 'rect' (looks.courtSize; shelved, kept working).
// (WO19) The pitch is a 'rect' too, rules.pitch.length by rules.pitch.width, with pitch: true; everything that asks
// these helpers (walls, put-back, spots, exits at the four corners, the floor, the shadows, the fog) just works.
// Plain math, no imports: the renderer uses it too, so drawing and sim agree.

const DEG = Math.PI / 180;

// mode: the world's mode ('pitch' makes the pitch; WO21: 'down' makes Downward's floors, a disc of
// rules.down.radius with open: true, which means no walls, no floor slab and no putting things back).
export function makeCourt(rules, looks, mode) {
  const [w, d] = looks.courtSize;
  const pitch = mode === 'pitch';
  const down = mode === 'down';
  return {
    shape: pitch ? 'rect' : down ? 'circle' : rules.courtShape,
    pitch,
    open: down,
    // (WO24) The arena is a bigger circle.
    radius: down ? rules.down.radius : mode === 'arena' ? rules.arena.courtRadius : rules.courtRadius,
    halfW: pitch ? rules.pitch.length / 2 : w / 2,
    halfD: pitch ? rules.pitch.width / 2 : d / 2,
    segments: rules.wallSegments,
    wallOverlap: rules.wallOverlap,
  };
}

// How far (x, y) is inside the edge: positive inside, 0 on the edge, negative outside.
export function insideBy(court, x, y) {
  if (court.shape === 'rect') return Math.min(court.halfW - Math.abs(x), court.halfD - Math.abs(y));
  return court.radius - Math.hypot(x, y);
}

// The unit direction from (x, y) straight out through the nearest edge.
export function outward(court, x, y) {
  if (court.shape === 'rect') {
    if (court.halfW - Math.abs(x) < court.halfD - Math.abs(y)) return [Math.sign(x) || 1, 0];
    return [0, Math.sign(y) || 1];
  }
  const m = Math.hypot(x, y);
  return m > 0 ? [x / m, y / m] : [1, 0];
}

// A seeded random spot at least `margin` inside the edge, evenly spread over the floor.
// margin: a number, or [across, along] for the rectangle (a circle uses the larger).
// Takes exactly two numbers from rng either way.
export function randomSpot(court, rng, margin) {
  const [mx, my] = Array.isArray(margin) ? margin : [margin, margin];
  if (court.shape === 'rect') {
    const x = rng.range(-court.halfW + mx, court.halfW - mx);
    const y = rng.range(-court.halfD + my, court.halfD - my);
    return [x, y];
  }
  const a = rng.range(0, Math.PI * 2);
  const r = (court.radius - Math.max(mx, my)) * Math.sqrt(rng.next());
  return [Math.cos(a) * r, Math.sin(a) * r];
}

// Exit spots, [[x, y], ...]. Circle: rules.exitCount evenly round the rim from rules.exitFirstAngle (degrees,
// from +x toward +y), each rules.exitInset in from the rim. Rectangle: one per corner, exitInset in on each axis.
export function exitSpots(court, rules) {
  const i = rules.exitInset;
  if (court.shape === 'rect') {
    const { halfW: w, halfD: d } = court;
    return [[-w + i, -d + i], [w - i, -d + i], [-w + i, d - i], [w - i, d - i]];
  }
  const out = [];
  const r = court.radius - i;
  for (let k = 0; k < rules.exitCount; k++) {
    const a = (rules.exitFirstAngle + (360 * k) / rules.exitCount) * DEG;
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

// The furthest any point of the floor is from the centre.
export function courtReach(court) {
  return court.shape === 'rect' ? Math.hypot(court.halfW, court.halfD) : court.radius;
}
