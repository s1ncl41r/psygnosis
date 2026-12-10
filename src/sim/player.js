// The player: plain data plus the WO2 rules (steering, jump, tackle, slide, slam, cooldowns, buffers).
// The rules decide a velocity each step; a physics body (src/sim/physics.js) carries it out, so height,
// ramps and crates come from physics. Court axes: x across, y along (toward the camera is +), z up.
// The player's z is the height of the ball's lowest point (0 standing on the court).

import { scatter, wave } from './actions.js';
import { claimSlamDunk } from './style.js';
import { trampolineUnder } from './props.js';

export const PHASE = Object.freeze({ none: 'none', tackle: 'tackle', slide: 'slide' });

export function createPlayer(W, radius, x, y) {
  const body = W.physics.addBall({
    x, y, z: radius, r: radius, mass: W.feel.playerMass, lockRotations: true, ccd: true, player: true,
  });
  return {
    id: 0,
    body,
    x, y, z: 0,
    vx: 0, vy: 0, vz: 0,
    // Radians; 0 faces +x. Starts facing away from the camera (-y).
    facing: -Math.PI / 2,
    radius,
    grounded: true,
    // Seconds since last on the ground (0 while grounded); a jump spends it so coyote time can't double-jump.
    sinceGrounded: 0,
    jumpBuffered: 0,
    // True from a jump until landing: only a jump's rise is cut by releasing the button.
    jumping: false,
    phase: PHASE.none,
    phaseLeft: 0,
    tackleDir: [0, 0],
    slamming: false,
    tackleCooldown: 0,
    slamCooldown: 0,
    // Seconds the player can't be hit (after a hit, and through a tackle lunge).
    safe: 0,
    // Defender ids already hit by this tackle.
    hitThisTackle: [],
    // Vertical speed just before the last physics step, for landing impact speed.
    fallSpeed: 0,
    // Extra jumps left in the air (double jump, bought at home in WO8); refilled on landing.
    airJumps: 0,
    // Seconds since the last stomp (a stomp-dunk needs one within rules.style.stompWindow).
    sinceStomp: Infinity,
    // Momentum movement (WO10): true while planted (skidding to a stop before reversing).
    planting: false,
    prevX: x, prevY: y, prevZ: 0,
  };
}

const approach = (v, target, grip, dt) => v + (target - v) * (1 - Math.exp(-grip * dt));

function startTackle(W, p, move) {
  const { feel, rules } = W;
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
  p.hitThisTackle = [];
  p.planting = false;
  p.safe = Math.max(p.safe, feel.tackleTime + rules.tackleSafeExtra);
  W.emit({ type: 'tackle', dir: [dir[0], dir[1]], x: p.x, y: p.y });
  // A tackle throws off anything clinging on.
  W.onTackleStart(p);
  toolCost(W);
}

function startSlam(W, p) {
  const { feel } = W;
  p.slamming = true;
  p.jumping = false;
  p.vz = -feel.slamSpeed;
  p.vx *= feel.slamCarry;
  p.vy *= feel.slamCarry;
  W.emit({ type: 'slam', height: p.z, x: p.x, y: p.y });
  toolCost(W);
}

function toolCost(W) {
  const n = Math.round(W.rules.toolCost);
  if (n > 0 && scatter(W, n) > 0) W.emit({ type: 'drop', x: W.player.x, y: W.player.y, reason: 'toolCost' });
}

// The tackle button: tackle on the ground, slam in the air, otherwise a denied press.
function pressTackle(W, p, move) {
  const { feel } = W;
  if (p.phase !== PHASE.none) {
    W.emit({ type: 'denied', action: 'tackle' });
  } else if (p.grounded) {
    if (p.tackleCooldown > 0) W.emit({ type: 'denied', action: 'tackle' });
    else startTackle(W, p, move);
  } else if (p.slamming || p.slamCooldown > 0 || p.z <= feel.slamMinHeight) {
    W.emit({ type: 'denied', action: 'slam' });
  } else {
    startSlam(W, p);
  }
}

const DEG = Math.PI / 180;
// Signed smallest angle from a to b, in radians (-PI..PI).
const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// The momentum movement test (WO10), on the ground only: speed builds and bleeds off at fixed rates, the
// direction of travel turns at a limited rate (fast when slow, slow when fast), and a stick pointed far
// behind at speed plants the feet: a straight skid stop, then the new direction.
function steerMomentum(W, p, move, speedFactor, dt) {
  const { feel } = W;
  const m = feel.momentum;
  const k = m.weightSlows ? speedFactor : 1;
  const mag = Math.min(1, Math.hypot(move[0], move[1]));
  const target = mag * feel.playerSpeed * speedFactor;
  const stickDir = Math.atan2(move[1], move[0]);
  let speed = Math.hypot(p.vx, p.vy);
  let dir = speed > 1e-6 ? Math.atan2(p.vy, p.vx) : mag > 0 ? stickDir : p.facing;

  if (p.planting) {
    speed = Math.max(0, speed - m.plantBrake * k * dt);
    if (speed < m.plantExit) {
      p.planting = false;
      if (mag > 0) dir = stickDir;
    }
  } else if (mag > 0 && Math.abs(angleTo(dir, stickDir)) > m.plantAngle * DEG && speed > m.plantMinSpeed) {
    p.planting = true;
    W.emit({ type: 'plant', x: p.x, y: p.y, dirX: Math.cos(dir), dirY: Math.sin(dir) });
    speed = Math.max(0, speed - m.plantBrake * k * dt);
  } else {
    if (mag > 0) {
      const blend = target > 0 ? Math.min(1, speed / target) : 1;
      const rate = (m.turnSlow + (m.turnFast - m.turnSlow) * blend) * DEG * k;
      const turn = angleTo(dir, stickDir);
      const turned = Math.min(Math.abs(turn), rate * dt);
      dir += Math.sign(turn) * turned;
      // WO11: cutting costs speed, for every radian actually turned (not scaled by weightSlows).
      speed *= Math.exp(-m.turnSpeedLoss * turned);
    }
    // Speed up only once lined up with the stick; slowing down always applies.
    // Stick released: keep the direction and brake (target is 0).
    const linedUp = mag === 0 || Math.abs(angleTo(dir, stickDir)) <= m.lineUpAngle * DEG;
    if (speed < target) {
      if (linedUp) speed = Math.min(target, speed + m.accel * k * dt);
    } else speed = Math.max(target, speed - m.brake * k * dt);
  }
  p.vx = Math.cos(dir) * speed;
  p.vy = Math.sin(dir) * speed;
}

function steer(W, p, move, speedFactor, dt) {
  const { feel } = W;
  // A plant lasts only on the ground, outside a tackle, slide or slam.
  const momentum = feel.moveModel === 'momentum' && p.grounded && p.phase === PHASE.none && !p.slamming;
  if (!momentum) p.planting = false;
  if (momentum) {
    steerMomentum(W, p, move, speedFactor, dt);
    return;
  }
  if (p.phase === PHASE.tackle) {
    p.vx = p.tackleDir[0] * feel.tackleSpeed;
    p.vy = p.tackleDir[1] * feel.tackleSpeed;
    return;
  }
  if (p.slamming) return; // no steering until landing
  const tx = move[0] * feel.playerSpeed * speedFactor;
  const ty = move[1] * feel.playerSpeed * speedFactor;
  let grip;
  if (p.phase === PHASE.slide) grip = feel.slideGrip;
  else if (p.grounded) grip = feel.groundGrip;
  else grip = feel.airControl;
  p.vx = approach(p.vx, tx, grip, dt);
  p.vy = approach(p.vy, ty, grip, dt);
}

function advancePhase(W, p, dt) {
  if (p.phase === PHASE.none) return;
  p.phaseLeft -= dt;
  if (p.phaseLeft > 0) return;
  if (p.phase === PHASE.tackle) {
    p.phase = PHASE.slide;
    p.phaseLeft = W.feel.slideTime;
    W.emit({ type: 'slide' });
  } else {
    p.phase = PHASE.none;
    p.phaseLeft = 0;
    p.tackleCooldown = W.feel.tackleCooldown;
    W.emit({ type: 'slideEnd' });
  }
}

// Air jumps the player gets per trip off the ground (double jump, bought at home).
function airJumpsOwned(W) {
  const n = W.run?.owned.doubleJump ?? 0;
  return n * W.rules.shop.doubleJump.airJumps;
}

function tryJump(W, p, jumpFactor, pressedNow) {
  const { feel } = W;
  if (p.jumpBuffered <= 0) return;
  if (p.phase !== PHASE.none || p.slamming) return;
  const canCoyote = !p.jumping && p.sinceGrounded <= feel.coyoteTime;
  if (!p.grounded && !canCoyote) {
    // Double jump: a fresh press in the air spends an air jump.
    if (!pressedNow || p.airJumps <= 0) return;
    p.airJumps--;
    p.jumpBuffered = 0;
    p.vz = feel.jumpPower * jumpFactor * W.rules.shop.doubleJump.power;
    p.jumping = true;
    W.emit({ type: 'doubleJump', x: p.x, y: p.y, z: p.z });
    W.onJump(p);
    return;
  }
  p.jumpBuffered = 0;
  p.vz = feel.jumpPower * jumpFactor;
  p.grounded = false;
  p.jumping = true;
  W.emit({ type: 'jump', x: p.x, y: p.y });
  W.onJump(p);
}

// Before the physics step: decide what the player wants and hand the velocity to its body.
// speedFactor and jumpFactor come from the world (carried weight, clinging huggers).
export function playerIntent(W, actions, speedFactor, jumpFactor) {
  const p = W.player;
  const { feel } = W;
  const dt = W.dt;
  p.prevX = p.x;
  p.prevY = p.y;
  p.prevZ = p.z;

  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.slamCooldown = Math.max(0, p.slamCooldown - dt);
  p.safe = Math.max(0, p.safe - dt);
  p.sinceStomp += dt;
  p.jumpBuffered = actions.jumpPressed ? feel.jumpBuffer : Math.max(0, p.jumpBuffered - dt);
  if (!p.grounded) p.sinceGrounded += dt;

  // A tackle press just after a dunk makes it a slam-dunk (WO8) instead of tackling or slamming.
  if (actions.tacklePressed && !claimSlamDunk(W)) pressTackle(W, p, actions.move);
  steer(W, p, actions.move, speedFactor, dt);
  advancePhase(W, p, dt);
  if (p.jumping && p.vz > 0 && !actions.jump) p.vz *= Math.exp(-feel.jumpCut * dt);
  tryJump(W, p, jumpFactor, actions.jumpPressed);

  // While planted the player keeps facing the way they were moving, so the skid reads as a skid.
  if (p.phase === PHASE.none && !p.slamming && !p.planting && Math.hypot(p.vx, p.vy) > feel.faceMinSpeed) {
    p.facing = Math.atan2(p.vy, p.vx);
  }
  p.fallSpeed = -(p.vz - feel.gravity * dt);
  W.physics.setVel(p.body, p.vx, p.vy, p.vz);
}

// After the physics step: read the body back, and work out grounded and landings.
export function playerSettle(W) {
  const p = W.player;
  const s = W.physics.read(p.body);
  p.x = s.x;
  p.y = s.y;
  p.z = s.z - p.radius;
  p.vx = s.vx;
  p.vy = s.vy;
  p.vz = s.vz;
  const wasGrounded = p.grounded;
  // Rising off the ground (jump or hop) isn't grounded even while the contact lingers for a step.
  p.grounded = W.physics.grounded(p.body) && !(p.vz > 0.5 && !wasGrounded);
  if (p.grounded && !wasGrounded) land(W, p, Math.max(0, p.fallSpeed));
  if (p.grounded) {
    p.sinceGrounded = 0;
    p.airJumps = airJumpsOwned(W);
  }
  // On a trampoline (bought at home, WO8): launched high, whatever the jump button says.
  if (p.grounded && W.props.length && trampolineUnder(W, p.x, p.y, p.z)) {
    p.vz = W.feel.jumpPower * W.rules.builds.trampoline.launch;
    p.grounded = false;
    p.jumping = false;
    p.airJumps = airJumpsOwned(W);
    W.physics.setVel(p.body, p.vx, p.vy, p.vz);
    W.emit({ type: 'trampoline', id: 0, x: p.x, y: p.y });
  }
}

function land(W, p, speed) {
  p.sinceGrounded = 0;
  p.jumping = false;
  if (p.slamming) {
    p.slamming = false;
    p.slamCooldown = W.feel.slamCooldown;
    W.emit({ type: 'slamLand', speed, x: p.x, y: p.y });
    wave(W, p.x, p.y);
  } else {
    W.emit({ type: 'land', speed, x: p.x, y: p.y });
  }
}

// The player's state name, for run stats.
export function playerState(p, clinging) {
  if (p.slamming) return 'slam';
  if (p.phase !== PHASE.none) return p.phase;
  if (p.planting) return 'planting';
  if (clinging > 0) return 'hugged';
  if (!p.grounded) return 'air';
  return Math.hypot(p.vx, p.vy) > 0.5 ? 'run' : 'still';
}
