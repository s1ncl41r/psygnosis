// Leaper (WO12): the air is no longer safe. It prowls a ring round the player, never touching you on the ground.
// Near a grounded player it coils: stops, crouches and glows (its tell, shown before you jump). If you leave the
// ground while it's coiled, it leaps at where you'll be and swats you down (contacts.js). Stay grounded and it
// gives up. After a leap it stands still to recover, open to stomps and tackles.
// States: 'prowl' -> 'coiled' -> 'leap' -> 'recover' -> 'prowl'. Dizzy and stomped are shared (actions.js);
// coming out of them (st 'stalk') it prowls.

import { freezeScale, steer } from './common.js';
import { playerGravityScale } from '../owned.js';
import { postOf, steerToPost } from './defence.js';

export const LEAPER_STATES = ['prowl', 'coiled', 'leap', 'recover'];

const groundedNow = (W, d) => d.z < d.r + W.rules.groundSteerHeight;

// Off the ground by its own move: a jump, double jump, trampoline or stomp bounce; not a tackle's hop.
const playerAirborne = (p) => !p.grounded && p.phase === 'none';

function brake(W, d, rate) {
  const k = Math.max(0, 1 - rate * W.dt);
  d.vx *= k;
  d.vy *= k;
  W.physics.setVel(d.body, d.vx, d.vy, d.vz);
}

export function updateLeaper(W, d, ctx) {
  const L = W.rules.leaper;
  const p = W.player;
  const dt = W.dt;
  if (!LEAPER_STATES.includes(d.st)) d.st = 'prowl';
  const dx = ctx.px - d.x;
  const dy = ctx.py - d.y;
  const m = Math.hypot(dx, dy) || 1;

  if (d.st === 'prowl') {
    d.yaw = Math.atan2(dy, dx);
    // The spot on a ring keepAt round the player, on the Leaper's side; (WO17) under Rift rules, its post
    // (the rim, or the zone's ring).
    const post = postOf(W, d);
    if (post) steerToPost(W, d, post, ctx.speed * L.prowlSpeed, L.grip);
    else steer(W, d, ctx.px - (dx / m) * L.keepAt, ctx.py - (dy / m) * L.keepAt, ctx.speed * L.prowlSpeed, L.grip);
    if (m < L.coilRange && d.cd <= 0 && p.grounded && groundedNow(W, d)) {
      d.st = 'coiled';
      d.tm = 0;
      d.trigger = -1;
      W.emit({ type: 'coil', id: d.id, x: d.x, y: d.y, z: d.z });
    }
  } else if (d.st === 'coiled') {
    d.yaw = Math.atan2(dy, dx);
    brake(W, d, L.coilBrake);
    d.tm += dt;
    // The player left the ground nearby: leap after the reaction time.
    // (The countdown starts the next step, so the reaction is never shorter than `reaction`.)
    if (d.trigger < 0) {
      if (playerAirborne(p) && m < L.coilRange) d.trigger = L.reaction;
      else if (d.tm >= L.coilMax) giveUp(W, d);
    } else {
      d.trigger -= dt;
      if (d.trigger <= 0) leap(W, d);
    }
  } else if (d.st === 'leap') {
    d.tm += dt;
    if (d.tm > L.leapMinTime && groundedNow(W, d) && d.vz <= 0) {
      d.st = 'recover';
      d.tm = W.rngDefenders.range(L.recover[0], L.recover[1]);
    }
  } else if (d.st === 'recover') {
    brake(W, d, L.coilBrake);
    d.tm -= dt;
    if (d.tm <= 0) d.st = 'prowl';
  }
}

// The player stayed grounded: it gives up with a small hop, and rests before it can coil again.
function giveUp(W, d) {
  const L = W.rules.leaper;
  d.st = 'prowl';
  d.cd = L.rest;
  d.vz = L.giveUpHop;
  W.physics.setVel(d.body, d.vx, d.vy, d.vz);
  W.emit({ type: 'uncoil', id: d.id, x: d.x, y: d.y });
}

// Aim at where the player will be in leapTime (their velocity, and gravity on their height), and launch:
// horizontal = gap / leapTime; vertical = gap / leapTime + gravity x leapTime / 2; capped at leapMax.
// (WO16) Freeze: a slow leap, leapTime / freezeScale long (still aimed; the player's own gravity counts the moon).
function leap(W, d) {
  const L = W.rules.leaper;
  const p = W.player;
  const T = L.leapTime / freezeScale(W);
  const g = W.feel.gravity;
  // (WO26) A shot in flight falls faster (shoot.gravityScale).
  const pg = g * playerGravityScale(W) * (p.shot ? W.feel.shoot.gravityScale : 1);
  const tx = p.x + p.vx * T;
  const ty = p.y + p.vy * T;
  const tz = Math.max(p.radius, p.z + p.radius + p.vz * T - (pg * T * T) / 2);
  let vx = (tx - d.x) / T;
  let vy = (ty - d.y) / T;
  let vz = (tz - d.z) / T + (g * T) / 2;
  const v = Math.hypot(vx, vy, vz);
  if (v > L.leapMax) {
    const k = L.leapMax / v;
    vx *= k;
    vy *= k;
    vz *= k;
  }
  d.vx = vx;
  d.vy = vy;
  d.vz = vz;
  d.yaw = Math.atan2(vy, vx);
  d.st = 'leap';
  d.tm = 0;
  W.physics.setVel(d.body, vx, vy, vz);
  W.emit({ type: 'leap', id: d.id, x: d.x, y: d.y });
}
