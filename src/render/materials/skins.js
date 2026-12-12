// Creature skins for the material library (WO6), from the creature lab: gummy() (smooth and see-through
// flesh) and fur() (one shell of fur). Both are MeshStandardMaterial with GLSL patched in by chunk name
// (src/render/materials/glsl/). Every patch is counted: a chunk name three.js no longer has is reported, and
// in the Dev build it throws, so a material is never drawn silently wrong.
import * as THREE from 'three';
import { GUMMY_FRAGMENT, GUMMY_VERTEX } from './glsl/gummy.glsl.js';
import { FUR_FRAGMENT, FUR_VERTEX } from './glsl/fur.glsl.js';

// Every patch made so far, by every skin: applied, and any chunk that was not found.
export const patchReport = { compiles: { gummy: 0, fur: 0 }, applied: 0, missing: [] };

// report: where the patches are counted (WO14: the giant's eyes keep their own, src/render/materials/giant.js).
export function patch(source, list, label, report = patchReport) {
  let out = source;
  for (const [chunk, code] of list) {
    if (!out.includes(chunk)) {
      report.missing.push(`${label}: ${chunk}`);
      const msg = `shader patch failed: three.js has no "${chunk}" in the ${label} shader`;
      console.error(msg);
      if (import.meta.env?.DEV) throw new Error(msg);
      continue;
    }
    out = out.replace(chunk, code);
    report.applied++;
  }
  return out;
}

// The number of patches one compile of each skin should apply.
export const PATCHES_PER_COMPILE = {
  gummy: GUMMY_VERTEX.length + GUMMY_FRAGMENT.length,
  fur: FUR_VERTEX.length + FUR_FRAGMENT.length,
};

// tuning: src/tuning/creatures.js. Returns the skin makers and the uniforms every skin shares (time, the key
// light's direction in view space, wetness), which the view updates each frame.
export function createSkins(tuning) {
  const shared = {
    uTime: { value: 0 },
    uKeyV: { value: new THREE.Vector3(0, 1, 0) },
    uWet: { value: tuning.skin.wet },
  };
  const D = tuning.skin.defaults;

  // color: a THREE.Color. phase: the creature's own noise offset. o: the lab's options (rough, metal, amp, br,
  // H, nuc, rim, deep, glass, back, bump, fleck, env).
  function gummy(color, phase, o = {}) {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: D.emissive,
      roughness: o.rough ?? D.rough, metalness: o.metal ?? D.metal,
      side: THREE.DoubleSide, envMapIntensity: o.env ?? D.env,
    });
    const hsl = {};
    color.getHSL(hsl);
    const R = tuning.skin.rimColor;
    const Dp = tuning.skin.deepColor;
    const rim = o.rim ?? new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s + R.sAdd), hsl.l * R.lMul);
    const deep = o.deep ?? new THREE.Color().setHSL((hsl.h + Dp.hueShift) % 1, Math.min(1, hsl.s + Dp.sAdd), hsl.l * Dp.lMul);
    const H = o.H ?? 1;
    m.userData.u = {
      uBr: { value: o.br ?? D.br }, uGlass: { value: o.glass ?? -1 }, uBump: { value: o.bump ?? D.bump },
      uFleck: { value: o.fleck ?? D.fleck }, uPhase: { value: phase }, uAmp: { value: o.amp ?? D.amp },
      uH: { value: H }, uRimCol: { value: rim }, uDeep: { value: deep }, uDetail: { value: 0 }, uPearl: { value: 0 },
      uNuc: { value: new THREE.Vector3(0, H * tuning.skin.nucleusAt, 0) }, uNucR: { value: o.nuc ?? 0 },
      uCamObj: { value: new THREE.Vector3(0, 0, 5) },
    };
    if (o.glass != null) {
      m.transparent = true;
      m.side = o.back ? THREE.BackSide : THREE.FrontSide;
      m.depthWrite = !o.back;
    }
    m.onBeforeCompile = (s) => {
      patchReport.compiles.gummy++;
      Object.assign(s.uniforms, shared, m.userData.u);
      s.vertexShader = patch(s.vertexShader, GUMMY_VERTEX, 'gummy vertex');
      s.fragmentShader = patch(s.fragmentShader, GUMMY_FRAGMENT, 'gummy fragment');
    };
    m.userData.skin = 'gummy';
    return m;
  }

  // One fur shell. shell: 0 (the skin) to 1 (the tips). u: uniforms shared by one creature's shells
  // ({ len, lag, faceY, dens }).
  function fur(color, phase, shell, u) {
    const F = tuning.fur;
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: D.emissive, roughness: F.rough,
      side: THREE.DoubleSide, envMapIntensity: F.env,
    });
    m.userData.u = { uDetail: { value: 0 } };
    m.onBeforeCompile = (s) => {
      patchReport.compiles.fur++;
      Object.assign(s.uniforms, {
        uTime: shared.uTime, uPhase: { value: phase }, uShell: { value: shell },
        uLen: u.len, uLag: u.lag, uFaceY: u.faceY, uDens: u.dens,
      });
      s.vertexShader = patch(s.vertexShader, FUR_VERTEX, 'fur vertex');
      s.fragmentShader = patch(s.fragmentShader, FUR_FRAGMENT, 'fur fragment');
    };
    m.userData.skin = 'fur';
    return m;
  }

  // (WO22) The metal look: polished and reflective (the bomb's copper cap). o: { rough, metal, env }.
  function metal(color, o) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough, metalness: o.metal, envMapIntensity: o.env });
    m.userData.skin = 'metal';
    return m;
  }

  return { shared, gummy, fur, metal };
}
