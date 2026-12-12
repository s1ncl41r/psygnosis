// (WO24) Shielder: defends up close. A slow, heavy blocker with a shield on its front that turns toward the player
// at turnRate. Hits from inside the shield's arc bounce off (actions.js block); it shoves a carrier who touches its
// front (contacts.js). It never charges: it body-blocks. Under Rift rules it takes a lane post like a bumper; in the
// zone it stands on the ring between the player and the hole. With no post it holds keepAt in front of the player,
// between them and the hole.

import { defendedHole, postOf, steerToPost } from './defence.js';

export function updateShielder(W, d, ctx) {
  const S = W.rules.shielder;
  const dt = W.dt;
  d.shoveCd = Math.max(0, (d.shoveCd ?? 0) - dt);
  // Turn toward the player, no faster than turnRate.
  const want = Math.atan2(ctx.py - d.y, ctx.px - d.x);
  const diff = Math.atan2(Math.sin(want - d.yaw), Math.cos(want - d.yaw));
  const step = S.turnRate * dt;
  d.yaw += Math.max(-step, Math.min(step, diff));
  const post = postOf(W, d);
  if (post) {
    steerToPost(W, d, post, ctx.speed * S.speed, S.grip);
    return;
  }
  const H = defendedHole(W);
  const ux = H.x - ctx.px;
  const uy = H.y - ctx.py;
  const L = Math.hypot(ux, uy) || 1;
  const k = Math.min(S.keepAt, L);
  steerToPost(W, d, { x: ctx.px + (ux / L) * k, y: ctx.py + (uy / L) * k }, ctx.speed * S.speed, S.grip);
}
