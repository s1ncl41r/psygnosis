// The player as plain data, and the rules that move it one fixed step.
// Court coordinates: x across (right is +), y along the court (toward the camera is +), z up.
// Origin at court centre; z is the height of the ball's lowest point, 0 on the ground.

export const PHASE = Object.freeze({ none: 'none', tackle: 'tackle', slide: 'slide' });

export function createPlayer(radius) {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    // Radians; 0 faces +x. Starts facing away from the camera (-y).
    facing: -Math.PI / 2,
    radius,
    grounded: true,
    // Seconds since last on the ground (0 while grounded); a jump spends it so coyote time can't double-jump.
    sinceGrounded: 0,
    // Seconds a buffered jump press has left.
    jumpBuffered: 0,
    // True from a jump until landing: only a jump's rise is cut by releasing the button.
    jumping: false,
    phase: PHASE.none,
    // Seconds left in the current tackle or slide phase.
    phaseLeft: 0,
    tackleDir: [0, 0],
    slamming: false,
    // Seconds until the next tackle / slam is allowed.
    tackleCooldown: 0,
    slamCooldown: 0,
    // Position before the last step, so the renderer can blend between steps.
    prevX: 0,
    prevY: 0,
    prevZ: 0,
  };
}

const approach = (v, target, grip, dt) => v + (target - v) * (1 - Math.exp(-grip * dt));

function startTackle(p, move, feel, emit) {
  const mag = Math.hypot(move[0], move[1]);
  const dir = mag > 0 ? [move[0] / mag, move[1] / mag] : [Math.cos(p.facing), Math.sin(p.facing)];
  p.tackleDir = dir;
  p.phase = PHASE.tackle;
  p.phaseLeft = feel.tackleTime;
  p.vx = dir[0] * feel.tackleSpeed;
  p.vy = dir[1] * feel.tackleSpeed;
  p.vz = feel.tackleHop;
  p.grounded = false;
  p.facing = Math.atan2(dir[1], dir[0]);
  emit({ type: 'tackle', dir: [dir[0], dir[1]] });
}

function startSlam(p, feel, emit) {
  p.slamming = true;
  p.jumping = false;
  p.vz = -feel.slamSpeed;
  p.vx *= feel.slamCarry;
  p.vy *= feel.slamCarry;
  emit({ type: 'slam', height: p.z });
}

// The tackle button: tackle on the ground, slam in the air, otherwise a denied press.
function pressTackle(p, move, feel, emit) {
  if (p.phase !== PHASE.none) {
    emit({ type: 'denied', action: 'tackle' });
  } else if (p.grounded) {
    if (p.tackleCooldown > 0) emit({ type: 'denied', action: 'tackle' });
    else startTackle(p, move, feel, emit);
  } else if (p.slamming || p.slamCooldown > 0 || p.z <= feel.slamMinHeight) {
    emit({ type: 'denied', action: 'slam' });
  } else {
    startSlam(p, feel, emit);
  }
}

function steer(p, move, feel, dt) {
  const tx = move[0] * feel.playerSpeed;
  const ty = move[1] * feel.playerSpeed;
  if (p.phase === PHASE.tackle || p.slamming) return; // no steering
  let grip;
  if (p.phase === PHASE.slide) grip = feel.slideGrip;
  else if (p.grounded) grip = feel.groundGrip;
  else grip = feel.airControl;
  p.vx = approach(p.vx, tx, grip, dt);
  p.vy = approach(p.vy, ty, grip, dt);
}

function advancePhase(p, feel, dt, emit) {
  if (p.phase === PHASE.none) return;
  p.phaseLeft -= dt;
  if (p.phaseLeft > 0) return;
  if (p.phase === PHASE.tackle) {
    p.phase = PHASE.slide;
    p.phaseLeft = feel.slideTime;
    emit({ type: 'slide' });
  } else {
    p.phase = PHASE.none;
    p.phaseLeft = 0;
    p.tackleCooldown = feel.tackleCooldown;
    emit({ type: 'slideEnd' });
  }
}

function fall(p, actions, feel, dt, emit) {
  if (p.grounded) return;
  if (p.jumping && p.vz > 0 && !actions.jump) p.vz *= Math.exp(-feel.jumpCut * dt);
  p.vz -= feel.gravity * dt;
  p.z += p.vz * dt;
  p.sinceGrounded += dt;
  if (p.z > 0) return;
  const speed = -p.vz;
  p.z = 0;
  p.vz = 0;
  p.grounded = true;
  p.sinceGrounded = 0;
  p.jumping = false;
  if (p.slamming) {
    p.slamming = false;
    p.slamCooldown = feel.slamCooldown;
    emit({ type: 'slamLand', speed });
  } else {
    emit({ type: 'land', speed });
  }
}

function tryJump(p, feel, emit) {
  if (p.jumpBuffered <= 0) return;
  if (p.phase !== PHASE.none || p.slamming) return;
  const canCoyote = !p.jumping && p.sinceGrounded <= feel.coyoteTime;
  if (!p.grounded && !canCoyote) return;
  p.jumpBuffered = 0;
  p.vz = feel.jumpPower;
  p.grounded = false;
  p.jumping = true;
  emit({ type: 'jump' });
}

// actions: from src/input.js. court: { halfW, halfD }. feel: the feel tuning table. emit: adds a sim event.
export function stepPlayer(p, actions, court, feel, dt, emit) {
  p.prevX = p.x;
  p.prevY = p.y;
  p.prevZ = p.z;

  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.slamCooldown = Math.max(0, p.slamCooldown - dt);
  p.jumpBuffered = actions.jumpPressed ? feel.jumpBuffer : Math.max(0, p.jumpBuffered - dt);

  if (actions.tacklePressed) pressTackle(p, actions.move, feel, emit);
  steer(p, actions.move, feel, dt);
  advancePhase(p, feel, dt, emit);

  fall(p, actions, feel, dt, emit);
  // After landing, so a buffered press fires on the landing step.
  tryJump(p, feel, emit);

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Stay on the court: the whole ball stays inside the rim.
  const maxX = court.halfW - p.radius;
  const maxY = court.halfD - p.radius;
  if (p.x > maxX) { p.x = maxX; if (p.vx > 0) p.vx = 0; }
  if (p.x < -maxX) { p.x = -maxX; if (p.vx < 0) p.vx = 0; }
  if (p.y > maxY) { p.y = maxY; if (p.vy > 0) p.vy = 0; }
  if (p.y < -maxY) { p.y = -maxY; if (p.vy < 0) p.vy = 0; }

  if (p.phase === PHASE.none && Math.hypot(p.vx, p.vy) > feel.faceMinSpeed) {
    p.facing = Math.atan2(p.vy, p.vx);
  }
}
