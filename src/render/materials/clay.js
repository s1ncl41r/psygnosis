// (WO27) The plasticine material for the material library: clayMat(color, opts), used for every creature surface
// in the clay look, the court and the craft effects; and stoneMat(), the painted stone wall round the set. Both are
// MeshStandardMaterial with GLSL patched in by chunk name (./glsl/clay.glsl.js), counted like the creature skins:
// a chunk three.js no longer has is reported, and in the Dev build it throws.
import * as THREE from 'three';
import { patch } from './skins.js';
import { CLAY_FRAGMENT, CLAY_VERTEX, STONE_FRAGMENT, STONE_VERTEX } from './glsl/clay.glsl.js';

// Every clay and stone patch made so far: compiles, patches applied, and any chunk that was not found.
export const clayPatchReport = { compiles: { clay: 0, stone: 0 }, applied: 0, missing: [] };
export const CLAY_PATCHES_PER_COMPILE = {
  clay: CLAY_VERTEX.length + CLAY_FRAGMENT.length,
  stone: STONE_VERTEX.length + STONE_FRAGMENT.length,
};

// looks: src/tuning/looks.js. Returns the makers and the uniforms every clay material shares (the global print
// and boil multipliers, which sync() reads from looks.clay each frame, so the Clay sliders work live).
export function createClay(looks) {
  const C = looks.clay;
  const shared = { uPrintG: { value: C.prints }, uBoilG: { value: C.boil } };

  // color: a THREE.Color or hex. o: { seed, lump, boil, print, score, drag, scale, rough, dentR, mot, emissive }.
  // m.userData.u holds its own uniforms: uBoil (re-seeded per pose) and uDents (four vec4: xyz, depth) animate.
  function clayMat(color, o = {}) {
    const M = C.material;
    const col = new THREE.Color(color);
    const m = new THREE.MeshStandardMaterial({
      color: col, emissive: col, emissiveIntensity: o.emissive ?? M.emissive,
      roughness: o.rough ?? M.rough, metalness: 0,
    });
    const u = {
      uSeed: { value: o.seed ?? 0 }, uBoil: { value: 0 }, uLump: { value: o.lump ?? 0.03 }, uBoilA: { value: o.boil ?? 1 },
      uPrintK: { value: o.print ?? 1 }, uScore: { value: o.score ?? 0 }, uDrag: { value: o.drag ?? 1 }, uScale: { value: o.scale ?? 1 },
      // Four empty dents: depth (w) 0. (A bare Vector4() has w 1: a full-depth dent at the centre.)
      uDents: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
      uDentR: { value: o.dentR ?? M.dentR }, uMot: { value: o.mot ?? M.mot },
    };
    m.userData.u = u;
    m.userData.skin = 'clay';
    m.onBeforeCompile = (s) => {
      clayPatchReport.compiles.clay++;
      Object.assign(s.uniforms, u, shared);
      s.vertexShader = patch(s.vertexShader, CLAY_VERTEX, 'clay vertex', clayPatchReport);
      s.fragmentShader = patch(s.fragmentShader, CLAY_FRAGMENT, 'clay fragment', clayPatchReport);
    };
    return m;
  }

  // The stone wall. flat: laid on a flat wall's x and y (the pitch) instead of round a cylinder of radius.
  function stoneMat(flat = false) {
    const W = C.wall;
    const m = new THREE.MeshStandardMaterial({ color: W.stone, roughness: W.rough, metalness: 0, side: THREE.DoubleSide });
    const u = {
      uStone: { value: new THREE.Color(W.stone) }, uMortar: { value: new THREE.Color(W.mortar) }, uSize: { value: W.size },
      uVary: { value: W.vary }, uMortarW: { value: W.mortarW }, uRadius: { value: W.radius }, uFlat: { value: flat ? 1 : 0 },
    };
    m.userData.u = u;
    m.userData.skin = 'stone';
    m.onBeforeCompile = (s) => {
      clayPatchReport.compiles.stone++;
      Object.assign(s.uniforms, u);
      s.vertexShader = patch(s.vertexShader, STONE_VERTEX, 'stone vertex', clayPatchReport);
      s.fragmentShader = patch(s.fragmentShader, STONE_FRAGMENT, 'stone fragment', clayPatchReport);
    };
    return m;
  }

  return {
    shared,
    clayMat,
    stoneMat,
    // A finish's settings by name (looks.clay.finishes), for clayMat's opts.
    finish: (name) => C.finishes[name] ?? C.finishes.smooth,
    sync() {
      shared.uPrintG.value = C.prints;
      shared.uBoilG.value = C.boil;
    },
  };
}
