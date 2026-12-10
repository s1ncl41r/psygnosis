// The player as plain data, and the rule that moves it one fixed step.
// Court coordinates: x across (right is +), y along the court (toward the camera is +). Origin at court centre.

export function createPlayer(radius) {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    // Radians; 0 faces +x. Starts facing away from the camera (-y).
    facing: -Math.PI / 2,
    radius,
    // Position before the last step, so the renderer can blend between steps.
    prevX: 0,
    prevY: 0,
  };
}

// move: [x, y], length 0..1. court: { halfW, halfD }. feel: the feel tuning table. dt: seconds.
export function stepPlayer(p, move, court, feel, dt) {
  p.prevX = p.x;
  p.prevY = p.y;

  const targetVx = move[0] * feel.playerSpeed;
  const targetVy = move[1] * feel.playerSpeed;
  // Exponential approach: frame-rate independent, and never overshoots.
  const k = 1 - Math.exp(-feel.groundGrip * dt);
  p.vx += (targetVx - p.vx) * k;
  p.vy += (targetVy - p.vy) * k;

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Stay on the court: the whole ball stays inside the rim.
  const maxX = court.halfW - p.radius;
  const maxY = court.halfD - p.radius;
  if (p.x > maxX) { p.x = maxX; if (p.vx > 0) p.vx = 0; }
  if (p.x < -maxX) { p.x = -maxX; if (p.vx < 0) p.vx = 0; }
  if (p.y > maxY) { p.y = maxY; if (p.vy > 0) p.vy = 0; }
  if (p.y < -maxY) { p.y = -maxY; if (p.vy < 0) p.vy = 0; }

  if (Math.hypot(p.vx, p.vy) > feel.faceMinSpeed) {
    p.facing = Math.atan2(p.vy, p.vx);
  }
}
