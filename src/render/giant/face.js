// The giant's face (WO14, from the giant study): never solid, only blurred light and shadow round the eyes.
// Soft sprites: the barely-there mass of a head, a hint of a nose bridge, a shadow round each eye, brows and
// cheeks catching light. Brighter as he comes forward, warmer and redder with temper.
import * as THREE from 'three';
import { hsl } from '../materials/giant.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// head: the group they hang on. G: src/tuning/giant.js. gm: the giant's materials.
export function buildFace(head, G, gm) {
  const F = G.face;
  const warm = hsl(F.hue / 360, F.s, F.l);
  const angry = hsl(F.angry.h / 360, F.angry.s, F.angry.l);
  const sprite = (spec, color, x = spec.at[0]) => {
    const s = new THREE.Sprite(gm.sprite(color.clone(), spec.opacity[1]));
    s.position.set(x, spec.at[1], spec.at[2]);
    s.scale.set(spec.size[0], spec.size[1], 1);
    s.renderOrder = 0;
    head.add(s);
    return s;
  };
  const glow = sprite(F.glow, warm);
  const nose = sprite(F.nose, warm);
  const black = new THREE.Color(0x000000);
  const sides = [-1, 1].map((s) => ({
    s,
    socket: sprite(F.socket, black, s * F.socket.at[0]),
    brow: sprite(F.brow, warm, s * F.brow.at[0]),
    cheek: sprite(F.cheek, warm, s * F.cheek.at[0]),
  }));
  const wc = new THREE.Color();

  return {
    // M: the acting pose's mood values; pres: how far out of the dark; light: 0..1 light caught.
    update(M, pres, light) {
      const red = clamp(M.red, 0, 1);
      wc.copy(warm).lerp(angry, red * F.angry.mix);
      glow.material.color.copy(wc);
      glow.material.opacity = lerp(F.glow.opacity[0], F.glow.opacity[1], pres);
      nose.material.color.copy(wc);
      nose.material.opacity = lerp(F.nose.opacity[0], F.nose.opacity[1], pres) * light;
      const c = clamp(M.cheek, 0, F.cheek.max);
      const gap = G.eyes.spacing / F.socket.at[0];
      for (const q of sides) {
        q.socket.position.x = q.s * F.socket.at[0] * gap;
        q.socket.material.opacity = lerp(F.socket.opacity[0], F.socket.opacity[1], pres);
        q.brow.material.color.copy(wc);
        q.brow.position.set(q.s * F.brow.at[0] * gap, F.brow.at[1] + M.browY * F.brow.lift - Math.max(0, M.slant) * F.brow.slantDrop, F.brow.at[2]);
        q.brow.material.rotation = q.s * M.slant * F.brow.turn;
        q.brow.material.opacity = lerp(F.brow.opacity[0], F.brow.opacity[1], light);
        q.cheek.material.color.copy(wc);
        q.cheek.position.set(q.s * F.cheek.at[0] * gap, F.cheek.at[1] + c * F.cheek.lift, F.cheek.at[2]);
        q.cheek.material.opacity = lerp(F.cheek.opacity[0], F.cheek.opacity[1], light) + c * F.cheek.perCheek;
      }
    },
  };
}
