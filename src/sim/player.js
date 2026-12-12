// The player: plain data plus the WO2 rules (steering, jump, tackle, slide, slam, cooldowns, buffers).
// The rules decide a velocity each step; a physics body (src/sim/physics.js) carries it out, so height,
// ramps and crates come from physics. Court axes: x across, y along (toward the camera is +), z up.
// The player's z is the height of the ball's lowest point (0 standing on the court).

import { cancelDashWindup, scatter, wave } from './actions.js';
import { claimSlamDunk } from './style.js';
import { trampolineUnder } from './props.js';
import { pressShoot, shotLanded, shotVelocity, updateAim } from './shoot.js';
import { disarmed, effectOn, playerGravityScale, touchHurtsOn } from './owned.js';

// windup (WO13): the short charge between the dash press and the tackle.
export const PHASE = Object.freeze({ none: 'none', windup: 'windup', tackle: 'tackle', slide: 'slide' });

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
    // (WO21) A jump from a short charged-jump release isn't cut (the jump button was never held).
    noCut: false,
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
    // (WO12) Stamina, and seconds before it starts to refill (after landing or spending).
    stamina: W.feel.stamina.max,
    staminaWait: 0,
    // (WO12) Air dashes left this trip off the ground; seconds left in the current one, its direction and the
    // upward speed it holds.
    airDashes: W.feel.airDash.perJump,
    airDashLeft: 0,
    airDashDir: [0, 0],
    airDashVz: 0,
    // (WO12) Swatted by a Leaper: no double jump or air dash until landing; and seconds safe from Leapers.
    swatted: false,
    leaperSafe: 0,
    // (WO21) The charged jump: whether it's charging, and how full (0..1); whether the full ping has played.
    charging: false,
    charge: 0,
    chargeFullSent: false,
    // (WO21) The highest z since leaving the ground (Downward's slam power uses it); 0 on the ground.
    peak: 0,
    // (WO23) The 'x' layout: seconds the jump button has been held since a press on the ground that hasn't yet
    // become a jump or a charge (-1: none pending); held: the press outlasted tapTime but couldn't charge, so its
    // release is a full normal jump.
    pressT: -1,
    pressHeld: false,
    // (WO25) Shoot: the aim while B is held on the ground, and the committed flight after the release (shoot.js).
    aim: null,
    shot: null,
    prevX: x, prevY: y, prevZ: 0,
  };
}

// (WO21) Start charging a jump (the slam button on the ground): only standing, not dashing; charging can't start
// with less stamina than the charged jump costs (it is paid on release).
function startCharge(W, p) {
  const { feel } = W;
  if (p.charging) return;
  if (p.phase !== PHASE.none || p.slamming) {
    W.emit({ type: 'denied', action: 'slam' });
    return;
  }
  // (WO24) Stuck in a spitter's puddle: no jumps, charged or not.
  if (p.inPuddle) {
    W.emit({ type: 'denied', action: 'jump', why: 'puddle', x: p.x, y: p.y });
    return;
  }
  if (!effectOn(W, 'stamina') && p.stamina < feel.stamina.chargeJump) {
    W.stats.winded++;
    W.emit({ type: 'denied', action: 'chargeJump', winded: true, x: p.x, y: p.y });
    return;
  }
  p.charging = true;
  p.charge = 0;
  p.chargeFullSent = false;
  p.planting = false;
  W.emit({ type: 'chargeStart', x: p.x, y: p.y });
}

// (WO21) Each step while charging: fill while the slam button is held (slower the more you carry); let go to
// launch. Leaving the ground loses it. A release under minCharge is a normal jump.
function updateCharge(W, p, actions, jumpFactor) {
  if (!p.charging) return;
  const { feel } = W;
  const C = feel.chargeJump;
  if (!C.on || !p.grounded || p.phase !== PHASE.none || p.slamming || p.inPuddle) {
    p.charging = false;
    p.charge = 0;
    W.emit({ type: 'chargeLost', x: p.x, y: p.y });
    return;
  }
  if (actions.slam) {
    p.charge = Math.min(1, p.charge + W.dt / (C.fill * (1 + C.loadSlow * W.chain.length)));
    if (p.charge >= 1 && !p.chargeFullSent) {
      p.chargeFullSent = true;
      W.emit({ type: 'chargeFull', x: p.x, y: p.y });
    }
    return;
  }
  const charge = p.charge;
  p.charging = false;
  p.charge = 0;
  if (charge < C.minCharge) {
    // A normal jump, at its own cost (tryJump fires it later this step); the jump button isn't held, so it isn't
    // cut to a hop: the full normal jump.
    p.jumpBuffered = feel.jumpBuffer;
    p.noCut = true;
    return;
  }
  if (!spend(W, p, 'chargeJump', feel.stamina.chargeJump)) return;
  const mag = Math.hypot(actions.move[0], actions.move[1]);
  const dir = mag > 0 ? [actions.move[0] / mag, actions.move[1] / mag] : [Math.cos(p.facing), Math.sin(p.facing)];
  p.vz = feel.jumpPower * jumpFactor * (1 + C.up * charge);
  p.vx += dir[0] * C.forward * charge;
  p.vy += dir[1] * C.forward * charge;
  p.grounded = false;
  // Not cut by the jump button (it isn't the button that launched it): the full arc.
  p.jumping = false;
  p.jumpBuffered = 0;
  W.stats.chargeJumps++;
  W.emit({ type: 'chargeJump', charge, x: p.x, y: p.y });
  W.onJump(p);
}

// (WO12) Spend stamina on a move. Too little left: the move doesn't happen ('denied', winded) and false.
function spend(W, p, action, cost) {
  // (WO16) The stamina pickup: moves cost nothing while it runs.
  if (effectOn(W, 'stamina')) return true;
  if (p.stamina < cost) {
    W.stats.winded++;
    W.emit({ type: 'denied', action, winded: true, x: p.x, y: p.y });
    return false;
  }
  p.stamina -= cost;
  p.staminaWait = W.feel.stamina.regenDelay;
  return true;
}

// (WO12) Refill only on the ground, after the delay. A smaller max (the tuning slider) clips what's left.
function refill(W, p, dt) {
  const S = W.feel.stamina;
  p.stamina = Math.min(p.stamina, S.max);
  if (!p.grounded) return;
  p.staminaWait = Math.max(0, p.staminaWait - dt);
  if (p.staminaWait <= 0) p.stamina = Math.min(S.max, p.stamina + S.regen * dt);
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
  // (WO20) On the pitch's three touches a disarmed dash (carrying) is only a dodge: it isn't safe from touches.
  // (WO25) The same in the arena, where touch hurts too.
  if (!(touchHurtsOn(W) && disarmed(W))) p.safe = Math.max(p.safe, feel.tackleTime + rules.tackleSafeExtra);
  W.emit({ type: 'tackle', dir: [dir[0], dir[1]], x: p.x, y: p.y });
  // A tackle throws off anything clinging on.
  W.onTackleStart(p);
  toolCost(W);
}

// (WO13) The dash wind-up: the player digs in and slows; the tackle goes when it ends, aimed by the stick then.
function startDashWindup(W, p, move) {
  const mag = Math.hypot(move[0], move[1]);
  const dir = mag > 0 ? [move[0] / mag, move[1] / mag] : [Math.cos(p.facing), Math.sin(p.facing)];
  p.phase = PHASE.windup;
  p.phaseLeft = W.feel.dashWindup.time;
  p.planting = false;
  W.emit({ type: 'dashCharge', x: p.x, y: p.y, dirX: dir[0], dirY: dir[1] });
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

// (WO12) The air dash: a short flat burst toward the stick (or facing), gravity paused, no steering.
function startAirDash(W, p, move) {
  const A = W.feel.airDash;
  const mag = Math.hypot(move[0], move[1]);
  const dir = mag > 0 ? [move[0] / mag, move[1] / mag] : [Math.cos(p.facing), Math.sin(p.facing)];
  p.airDashes--;
  p.airDashLeft = A.time;
  p.airDashDir = dir;
  p.airDashVz = Math.max(p.vz, A.lift);
  p.jumping = false;
  p.facing = Math.atan2(dir[1], dir[0]);
  W.stats.airDashes++;
  W.emit({ type: 'airDash', x: p.x, y: p.y, z: p.z, dirX: dir[0], dirY: dir[1] });
}

// The dash button (WO12): the tackle on the ground, the air dash in the air, otherwise a denied press.
// (The slam moved to its own button.)
function pressDash(W, p, move) {
  const S = W.feel.stamina;
  if (p.phase !== PHASE.none) {
    W.emit({ type: 'denied', action: 'tackle' });
  } else if (p.grounded) {
    if (p.tackleCooldown > 0) W.emit({ type: 'denied', action: 'tackle' });
    else if (spend(W, p, 'tackle', S.dash)) {
      // (WO13) Stamina is spent at the press; a wind-up of 0 gives the old instant dash.
      if (W.feel.dashWindup.time > 0) startDashWindup(W, p, move);
      else startTackle(W, p, move);
    }
  } else if (p.slamming || p.airDashLeft > 0 || p.airDashes <= 0 || p.swatted) {
    W.emit({ type: 'denied', action: 'airDash' });
  } else if (spend(W, p, 'airDash', S.airDash)) {
    startAirDash(W, p, move);
  }
}

// The slam button (WO12): the slam in the air (cancelling an air dash), denied on the ground.
// (WO21) On the ground it charges a jump instead (feel.chargeJump.on).
function pressSlam(W, p) {
  const { feel } = W;
  if (p.grounded && feel.chargeJump.on) {
    startCharge(W, p);
    return;
  }
  // (WO17) Disarmed by Rift rules (carrying): no slam. (A slam-dunk still counts: you're empty after the dunk.)
  // (WO21) Downward: the slam is how the charge (what you carry) is spent, so carrying never disarms it.
  if (disarmed(W) && W.mode !== 'down') {
    W.emit({ type: 'denied', action: 'slam', why: 'carrying' });
    return;
  }
  if (p.grounded || p.phase !== PHASE.none || p.slamming || p.slamCooldown > 0 || p.z <= feel.slamMinHeight) {
    W.emit({ type: 'denied', action: 'slam' });
    return;
  }
  p.airDashLeft = 0;
  startSlam(W, p);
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

// (WO25) Aiming a shot, or charging a jump: brake hard toward target (a velocity), at a rate that stops a full-speed
// run within feel.shoot.stopTime, whatever the movement model and the load.
function hardStop(W, p, tx, ty, dt) {
  const rate = W.feel.playerSpeed / Math.max(1e-3, W.feel.shoot.stopTime);
  const dx = tx - p.vx;
  const dy = ty - p.vy;
  const m = Math.hypot(dx, dy);
  const k = m > rate * dt ? (rate * dt) / m : 1;
  p.vx += dx * k;
  p.vy += dy * k;
}

function steer(W, p, move, speedFactor0, dt) {
  const { feel } = W;
  // (WO21) Charging a jump roots you: you can turn but barely move.
  const speedFactor = p.charging ? speedFactor0 * feel.chargeJump.rooted : speedFactor0;
  // (WO25) The shot's flight is committed: it holds its line (gravity does the rest). (WO26) Eased in over the kick.
  if (p.shot) {
    p.planting = false;
    shotVelocity(W, p);
    return;
  }
  // (WO25) Aiming stops you dead; charging a jump stops you to its rooted crawl (the WO21 brake was scaled by
  // rooted under momentum, so a full-speed run slid through the whole charge).
  if ((p.aim || p.charging) && p.grounded && p.phase === PHASE.none) {
    p.planting = false;
    const k = p.aim ? 0 : feel.playerSpeed * speedFactor;
    hardStop(W, p, move[0] * k, move[1] * k, dt);
    return;
  }
  // A plant lasts only on the ground, outside a tackle, slide or slam.
  const momentum = feel.moveModel === 'momentum' && p.grounded && p.phase === PHASE.none && !p.slamming;
  if (!momentum) p.planting = false;
  // (WO12) The air dash holds its burst: no steering, and its upward speed held each step (gravity paused).
  if (p.airDashLeft > 0) {
    const A = feel.airDash;
    p.vx = p.airDashDir[0] * A.speed;
    p.vy = p.airDashDir[1] * A.speed;
    // Physics takes a step of gravity off before moving; adding it back holds airDashVz exactly.
    p.vz = p.airDashVz + feel.gravity * playerGravityScale(W) * dt;
    return;
  }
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
  // (WO13) Winding up: brake toward a share of the stick's target speed, digging in rather than stopping dead.
  const keep = p.phase === PHASE.windup ? feel.dashWindup.keep : 1;
  const tx = move[0] * feel.playerSpeed * speedFactor * keep;
  const ty = move[1] * feel.playerSpeed * speedFactor * keep;
  let grip;
  if (p.phase === PHASE.windup) grip = feel.dashWindup.grip;
  else if (p.phase === PHASE.slide) grip = feel.slideGrip;
  else if (p.grounded) grip = feel.groundGrip;
  else grip = feel.airControl;
  p.vx = approach(p.vx, tx, grip, dt);
  p.vy = approach(p.vy, ty, grip, dt);
}

function advancePhase(W, p, move, dt) {
  if (p.phase === PHASE.none) return;
  p.phaseLeft -= dt;
  if (p.phaseLeft > 0) return;
  if (p.phase === PHASE.windup) {
    startTackle(W, p, move);
  } else if (p.phase === PHASE.tackle) {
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
  if (p.phase !== PHASE.none || p.slamming || p.charging) return;
  const canCoyote = !p.jumping && p.sinceGrounded <= feel.coyoteTime;
  if (!p.grounded && !canCoyote) {
    // Double jump: a fresh press in the air spends an air jump (none after a Leaper's swat, WO12).
    if (!pressedNow || p.airJumps <= 0 || p.swatted) return;
    // (WO12) Out of stamina: denied, and the press is used up (a held jump never retries).
    p.jumpBuffered = 0;
    if (!spend(W, p, 'doubleJump', feel.stamina.doubleJump)) return;
    p.airJumps--;
    p.airDashLeft = 0;
    p.vz = feel.jumpPower * jumpFactor * W.rules.shop.doubleJump.power;
    p.jumping = true;
    W.emit({ type: 'doubleJump', x: p.x, y: p.y, z: p.z });
    W.onJump(p);
    return;
  }
  p.jumpBuffered = 0;
  // (WO24) Stuck in a spitter's puddle: the jump is denied (nothing spent).
  if (p.inPuddle) {
    W.emit({ type: 'denied', action: 'jump', why: 'puddle', x: p.x, y: p.y });
    return;
  }
  if (!spend(W, p, 'jump', feel.stamina.jump)) return;
  p.vz = feel.jumpPower * jumpFactor;
  p.grounded = false;
  p.jumping = true;
  W.emit({ type: 'jump', x: p.x, y: p.y });
  W.onJump(p);
}

// (WO23) The 'x' layout: everything on the jump button. Turns this step's raw actions into what the rest of
// playerIntent reads (jumpPressed and jump for the jump, slamPressed for the slam, slam for holding a charge); the
// old slam button does nothing in play.
//  On the ground a press waits: released within tapTime it's a jump (fired on the release, so the jump cut makes
//  it the short hop); still held at tapTime it starts the charged jump, whose release launches it. If the charge
//  can't start (out of stamina, mid-dash), the release is a full normal jump.
//  In the air a press claims a pending slam-dunk, else double-jumps if one is left (and the stamina is there to
//  pay for it), else slams; ignored while
//  still rising in the first slamAfter seconds off the ground; too low to slam and falling, it is buffered as a
//  jump for the landing (as before).
//  Inside coyote time (just walked off) a press jumps at once.
function xControls(W, p, a) {
  const { feel } = W;
  const C = feel.chargeJump;
  const out = { ...a, jumpPressed: false, slamPressed: false, slam: false };
  const delay = C.on && C.tapTime > 0;
  if (p.charging) {
    out.slam = a.jump;
    out.jump = false;
    return out;
  }
  if (p.pressT >= 0) {
    const offGround = !p.grounded && !(!p.jumping && p.sinceGrounded <= feel.coyoteTime);
    if (p.phase !== PHASE.none || p.slamming || offGround) {
      p.pressT = -1; // a dash took over, or the ground went (a hit, a ramp's top) before it was decided
      p.pressHeld = false;
    } else if (!a.jump) {
      out.jumpPressed = true;
      p.pressT = -1;
      if (p.pressHeld) { p.pressHeld = false; out.jumpNoCut = true; }
      out.jump = false;
      return out;
    } else {
      p.pressT += W.dt;
      if (p.pressT >= C.tapTime && !p.pressHeld && p.grounded) {
        startCharge(W, p);
        if (p.charging) { p.pressT = -1; out.slam = true; } else p.pressHeld = true;
      }
      out.jump = false;
      return out;
    }
  }
  if (!a.jumpPressed) return out;
  const canCoyote = !p.jumping && p.sinceGrounded <= feel.coyoteTime;
  if (p.grounded) {
    if (!delay) { out.jumpPressed = true; return out; }
    p.pressT = 0;
    p.pressHeld = false;
    out.jump = false;
    return out;
  }
  if (canCoyote) { out.jumpPressed = true; return out; }
  if (claimSlamDunk(W)) return out;
  // A double jump only if it can be paid for: out of stamina, the press slams instead of being refused.
  const canPay = effectOn(W, 'stamina') || p.stamina >= feel.stamina.doubleJump;
  if (p.airJumps > 0 && !p.swatted && !p.slamming && p.phase === PHASE.none && canPay) { out.jumpPressed = true; return out; }
  if (p.vz > 0 && p.sinceGrounded < feel.slamAfter) return out;
  if (!p.slamming && p.vz <= 0 && p.z <= feel.slamMinHeight) { out.jumpPressed = true; return out; }
  out.slamPressed = true;
  return out;
}

// Before the physics step: decide what the player wants and hand the velocity to its body.
// speedFactor and jumpFactor come from the world (carried weight, clinging huggers).
export function playerIntent(W, raw, speedFactor, jumpFactor) {
  const p = W.player;
  const { feel } = W;
  const dt = W.dt;
  // (WO23) The 'x' layout reads the jump button for the jump, the charge and the slam; 'split' (WO12-22,
  // shelved) keeps the slam and the charge on their own button.
  const actions = { ...(feel.controls === 'split' ? raw : xControls(W, p, raw)) };
  // (WO25) In the 'x' layout the old slam button (B / K) is shoot.
  const shootPressed = feel.controls !== 'split' && !!raw.slamPressed;
  const shootHeld = feel.controls !== 'split' && !!raw.slam;
  // (WO25) The shot's flight is committed: no air dash, double jump or slam. Aiming: no move, jump or dash.
  if (p.shot || p.aim) {
    const why = p.shot ? 'shot' : 'aim';
    if (actions.tacklePressed) W.emit({ type: 'denied', action: p.shot ? 'airDash' : 'tackle', why });
    if (actions.jumpPressed || actions.slamPressed) W.emit({ type: 'denied', action: actions.slamPressed ? 'slam' : 'jump', why });
    actions.tacklePressed = false;
    actions.jumpPressed = false;
    actions.slamPressed = false;
    p.jumpBuffered = 0;
  }
  p.prevX = p.x;
  p.prevY = p.y;
  p.prevZ = p.z;

  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.slamCooldown = Math.max(0, p.slamCooldown - dt);
  p.safe = Math.max(0, p.safe - dt);
  p.leaperSafe = Math.max(0, p.leaperSafe - dt);
  p.airDashLeft = Math.max(0, p.airDashLeft - dt);
  p.sinceStomp += dt;
  p.jumpBuffered = actions.jumpPressed ? feel.jumpBuffer : Math.max(0, p.jumpBuffered - dt);
  // (WO21) A real jump press is cut as usual when let go. (WO23) Unless it was held past tapTime without charging.
  if (actions.jumpPressed) p.noCut = !!actions.jumpNoCut;
  if (!p.grounded) p.sinceGrounded += dt;
  refill(W, p, dt);
  // (WO13) Leaving the ground (a ramp, a hit, a trampoline) ends a wind-up with no tackle.
  if (!p.grounded) cancelDashWindup(W);

  // (WO12) Dash and slam are separate buttons. A slam press just after a dunk makes it a slam-dunk (WO8)
  // instead of slamming.
  // (WO21) No dash while charging a jump.
  if (actions.tacklePressed) {
    if (p.charging) W.emit({ type: 'denied', action: 'tackle' });
    else pressDash(W, p, actions.move);
  }
  if (actions.slamPressed && !claimSlamDunk(W)) pressSlam(W, p);
  // (WO25) Shoot: a B press starts the aim; held it grows, let go it launches.
  if (shootPressed) pressShoot(W, p);
  updateAim(W, p, shootHeld, (action, cost) => spend(W, p, action, cost));
  updateCharge(W, p, actions, jumpFactor);
  steer(W, p, actions.move, speedFactor, dt);
  advancePhase(W, p, actions.move, dt);
  if (p.jumping && !p.noCut && p.vz > 0 && !actions.jump) p.vz *= Math.exp(-feel.jumpCut * dt);
  tryJump(W, p, jumpFactor, actions.jumpPressed);

  // While planted the player keeps facing the way they were moving, so the skid reads as a skid.
  // (WO25) Aiming faces the hole (shoot.js).
  if (p.phase === PHASE.none && !p.slamming && !p.planting && !p.aim && Math.hypot(p.vx, p.vy) > feel.faceMinSpeed) {
    p.facing = Math.atan2(p.vy, p.vx);
  }
  // (WO16) The moon pickup: the player's body falls with less gravity.
  // (WO26) A shot in flight falls at shoot.gravityScale on top.
  const gScale = playerGravityScale(W) * (p.shot ? feel.shoot.gravityScale : 1);
  W.physics.setGravityScale(p.body, gScale);
  p.fallSpeed = -(p.vz - feel.gravity * gScale * dt);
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
  // Rising off the ground (jump or hop) isn't grounded even while the contact lingers for a step. "Rising" is
  // measured against the surface underneath (WO14 fix): running up a ramp climbs with it, and on the 17° ramp
  // that is about 2.8 units/s up, which the old flat test took for a jump, so the player was never grounded on a
  // ramp once its lip had bounced them. On flat ground this is the same test as before.
  const n = W.physics.groundNormal(p.body);
  const slopeVz = n ? -(p.vx * n.x + p.vy * n.y) / n.z : 0;
  p.grounded = n !== null && !(p.vz - slopeVz > 0.5 && !wasGrounded);
  // (WO21) The highest point since leaving the ground (read at a slam's landing, then reset on the ground).
  if (!p.grounded) p.peak = Math.max(p.peak, p.z);
  if (p.grounded && !wasGrounded) land(W, p, Math.max(0, p.fallSpeed));
  if (p.grounded) {
    p.peak = 0;
    p.sinceGrounded = 0;
    p.airJumps = airJumpsOwned(W);
    p.airDashes = W.feel.airDash.perJump;
  }
  // On a trampoline (bought at home, WO8): launched high, whatever the jump button says.
  if (p.grounded && W.props.length && trampolineUnder(W, p.x, p.y, p.z)) {
    p.vz = W.feel.jumpPower * W.rules.builds.trampoline.launch;
    p.grounded = false;
    p.jumping = false;
    p.airJumps = airJumpsOwned(W);
    p.airDashes = W.feel.airDash.perJump;
    W.physics.setVel(p.body, p.vx, p.vy, p.vz);
    W.emit({ type: 'trampoline', id: 0, x: p.x, y: p.y });
  }
}

function land(W, p, speed) {
  p.sinceGrounded = 0;
  p.jumping = false;
  // (WO12) Landing ends an air dash and a swat, and stamina waits regenDelay before refilling.
  p.airDashLeft = 0;
  p.swatted = false;
  p.staminaWait = W.feel.stamina.regenDelay;
  // (WO25) Landing from a shot the hoop didn't catch: a miss, still carrying.
  shotLanded(W, p);
  if (p.slamming) {
    p.slamming = false;
    p.slamCooldown = W.feel.slamCooldown;
    W.emit({ type: 'slamLand', speed, x: p.x, y: p.y });
    // (WO21) Downward decides what a slam carrying spheres does (a breakthrough or a bomb); otherwise the wave.
    if (!W.onSlamLand?.(p.x, p.y)) wave(W, p.x, p.y);
  } else {
    W.emit({ type: 'land', speed, x: p.x, y: p.y });
  }
}

// The player's state name, for run stats.
export function playerState(p, clinging) {
  // (WO25)
  if (p.shot) return 'shooting';
  if (p.aim) return 'aiming';
  if (p.slamming) return 'slam';
  if (p.charging) return 'charging';
  if (p.phase !== PHASE.none) return p.phase;
  if (p.planting) return 'planting';
  if (clinging > 0) return 'hugged';
  if (!p.grounded) return 'air';
  return Math.hypot(p.vx, p.vy) > 0.5 ? 'run' : 'still';
}
