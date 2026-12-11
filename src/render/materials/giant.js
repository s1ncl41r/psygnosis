// The giant's materials for the material library (WO14), from the giant study: the eye (sclera, iris, pupil
// and cornea, each cut by the eye opening patched in by chunk name), the glint, the soft face sprites, and the
// velvet glove (a traced distance field). Textures are drawn in code from seeded streams. None of them take
// fog: the game's fog starts just past the court and would swallow him. Every number is in src/tuning/giant.js.
import * as THREE from 'three';
import { makeRng } from '../../rng.js';
import { patch } from './skins.js';
import { EYE_FRAGMENT, EYE_VERTEX } from './glsl/giantEye.glsl.js';
import { GLOVE_FRAGMENT, GLOVE_VERTEX } from './glsl/glove.glsl.js';

// Every eye patch made so far: compiles, patches applied, and any chunk that was not found.
export const giantPatchReport = { compiles: 0, applied: 0, missing: [] };
export const GIANT_PATCHES_PER_COMPILE = EYE_VERTEX.length + EYE_FRAGMENT.length;

const TAU = Math.PI * 2;
// Colours the study gave in sRGB hue, saturation and lightness.
export const hsl = (h, s, l) => new THREE.Color().setHSL(((h % 1) + 1) % 1, s, l, THREE.SRGBColorSpace);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function colourTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Iris: fibres, crypts, a collarette ring, flecks, a dark limbal ring, a soft dark pupil edge.
function irisTexture(E) {
  const N = E.irisTexture;
  const k = N / 1024; // the study drew at 1024 px
  const [cv, g] = canvas(N, N);
  const R = makeRng(E.textureSeeds.iris);
  const r = () => R.next();
  const hue = E.irisHue;
  const c = (l, a, s) => `hsla(${hue},${s == null ? 70 : s}%,${l}%,${a})`;
  const base = g.createRadialGradient(N / 2, N / 2, N * 0.08, N / 2, N / 2, N / 2);
  base.addColorStop(0, c(16, 1)); base.addColorStop(0.3, c(40, 1)); base.addColorStop(0.55, c(50, 1)); base.addColorStop(0.8, c(34, 1)); base.addColorStop(1, c(10, 1));
  g.fillStyle = base;
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) {
    const a = r() * TAU; const r0 = N * (0.1 + r() * 0.1); const r1 = N * (0.28 + r() * 0.2); const w = a + (r() - 0.5) * 0.05;
    g.strokeStyle = r() < 0.55 ? c(62 + r() * 22, 0.12 + r() * 0.25) : c(10 + r() * 12, 0.15 + r() * 0.3);
    g.lineWidth = (0.5 + r() * 1.6) * k;
    g.beginPath();
    g.moveTo(N / 2 + Math.cos(a) * r0, N / 2 + Math.sin(a) * r0);
    g.quadraticCurveTo(N / 2 + Math.cos(a + 0.03) * (r0 + r1) / 2, N / 2 + Math.sin(a + 0.03) * (r0 + r1) / 2, N / 2 + Math.cos(w) * r1, N / 2 + Math.sin(w) * r1);
    g.stroke();
  }
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU; const rr = N * (0.2 + r() * 0.24);
    g.fillStyle = c(8, 0.35 + r() * 0.3);
    g.beginPath();
    g.ellipse(N / 2 + Math.cos(a) * rr, N / 2 + Math.sin(a) * rr, (4 + r() * 10) * k, (2 + r() * 4) * k, a, 0, TAU);
    g.fill();
  }
  g.strokeStyle = c(70, 0.35);
  g.lineWidth = 6 * k;
  g.beginPath();
  for (let q = 0; q <= 120; q++) {
    const a = (q / 120) * TAU; const rr = N * (0.2 + Math.sin(a * 9) * 0.012 + Math.sin(a * 23) * 0.006);
    if (q) g.lineTo(N / 2 + Math.cos(a) * rr, N / 2 + Math.sin(a) * rr);
    else g.moveTo(N / 2 + Math.cos(a) * rr, N / 2 + Math.sin(a) * rr);
  }
  g.stroke();
  for (let i = 0; i < 40; i++) {
    const a = r() * TAU; const rr = N * (0.15 + r() * 0.3);
    g.fillStyle = c(75, 0.5, 40);
    g.beginPath();
    g.arc(N / 2 + Math.cos(a) * rr, N / 2 + Math.sin(a) * rr, (1 + r() * 2.5) * k, 0, TAU);
    g.fill();
  }
  const limb = g.createRadialGradient(N / 2, N / 2, N * 0.38, N / 2, N / 2, N / 2);
  limb.addColorStop(0, 'rgba(0,0,0,0)'); limb.addColorStop(0.7, 'rgba(0,0,0,.6)'); limb.addColorStop(1, 'rgba(0,0,0,.95)');
  g.fillStyle = limb;
  g.fillRect(0, 0, N, N);
  const pup = g.createRadialGradient(N / 2, N / 2, N * 0.06, N / 2, N / 2, N * 0.16);
  pup.addColorStop(0, 'rgba(0,0,0,.7)'); pup.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = pup;
  g.fillRect(0, 0, N, N);
  return colourTexture(cv);
}

// Sclera on the sphere's own UVs (the front of the eye is at u 0.25): veins creeping in from the edges, warmer and
// darker towards the lids, shadowed top and bottom where the lids sit.
function scleraTexture(E) {
  const [W, H] = E.scleraTexture;
  const k = H / 1024; // the study drew at 2048 x 1024
  const [cv, g] = canvas(W, H);
  const R = makeRng(E.textureSeeds.sclera);
  const r = () => R.next();
  const cx = W * 0.25; const cy = H / 2; const ir = H * (0.55 / Math.PI);
  g.fillStyle = '#e6e1d6';
  g.fillRect(0, 0, W, H);
  const edge = g.createRadialGradient(cx, cy, ir * 1.1, cx, cy, H * 0.55);
  edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(150,105,80,.55)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  const top = g.createLinearGradient(0, cy - H * 0.32, 0, cy + H * 0.32);
  top.addColorStop(0, 'rgba(40,20,20,.75)'); top.addColorStop(0.28, 'rgba(40,20,20,0)'); top.addColorStop(0.75, 'rgba(40,20,20,0)'); top.addColorStop(1, 'rgba(40,20,20,.55)');
  g.fillStyle = top;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) {
    let a = r() * TAU; const rr = ir * (2 + r() * 1.4); let x = cx + Math.cos(a) * rr; let y = cy + Math.sin(a) * rr;
    g.strokeStyle = `rgba(${(150 + r() * 60) | 0},${(20 + r() * 30) | 0},${(25 + r() * 25) | 0},${0.15 + r() * 0.35})`;
    const w = (0.6 + r() * 1.8) * k;
    g.beginPath();
    g.moveTo(x, y);
    const steps = (10 + r() * 14) | 0;
    for (let q = 0; q < steps; q++) {
      a += (r() - 0.5) * 0.6;
      const towards = Math.atan2(cy - y, cx - x);
      a = a * 0.6 + towards * 0.4;
      x += Math.cos(a) * 9 * k;
      y += Math.sin(a) * 9 * k;
      if (Math.hypot(x - cx, y - cy) < ir * 1.15) break;
      g.lineTo(x, y);
    }
    g.lineWidth = w;
    g.stroke();
  }
  return colourTexture(cv);
}

// A soft round blot: solid out to `core`, fading to nothing at the edge.
function softTexture(size, core) {
  const [cv, g] = canvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(core, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(cv);
}

// Patch the eye opening into a material. U: that eye's opening uniforms { ap, top, bot, k, arch, droop }.
function aperture(m, U, kind) {
  m.onBeforeCompile = (s) => {
    giantPatchReport.compiles++;
    Object.assign(s.uniforms, { uAp: U.ap, uTop: U.top, uBot: U.bot, uK: U.k, uArch: U.arch, uDroop: U.droop });
    s.vertexShader = patch(s.vertexShader, EYE_VERTEX, `giant eye ${kind} vertex`, giantPatchReport);
    s.fragmentShader = patch(s.fragmentShader, EYE_FRAGMENT, `giant eye ${kind} fragment`, giantPatchReport);
  };
  m.customProgramCacheKey = () => 'giant-eye-' + kind;
  return m;
}

// G: src/tuning/giant.js. Textures are drawn once and shared by every giant (the game's and the art board's).
export function createGiantMaterials(G) {
  const E = G.eyes;
  const F = G.face;
  const tex = {
    sclera: scleraTexture(E),
    iris: irisTexture(E),
    soft: softTexture(F.softTexture, F.softCore),
  };
  const glint = new THREE.MeshBasicMaterial({ color: E.glintColor, transparent: true, fog: false });

  // One eye's four materials, each cut by its opening.
  function eye(U) {
    const S = E.sclera;
    return {
      sclera: aperture(new THREE.MeshPhysicalMaterial({
        map: tex.sclera, emissiveMap: tex.sclera, emissive: 0xffffff, emissiveIntensity: E.scleraGlow[0],
        roughness: S.rough, clearcoat: S.clearcoat, clearcoatRoughness: S.clearcoatRough, envMapIntensity: S.env, fog: false,
      }), U, 'sclera'),
      iris: aperture(new THREE.MeshStandardMaterial({
        map: tex.iris, emissiveMap: tex.iris, emissive: 0xffffff, emissiveIntensity: E.iris.emissive[0], roughness: E.iris.rough, fog: false,
      }), U, 'iris'),
      pupil: aperture(new THREE.MeshBasicMaterial({ color: 0x010102, fog: false }), U, 'pupil'),
      cornea: aperture(new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: E.cornea.opacity, roughness: 0, clearcoat: 1, clearcoatRoughness: 0,
        envMapIntensity: E.cornea.env, depthWrite: false, fog: false,
      }), U, 'cornea'),
    };
  }

  // A soft sprite of the face: never solid.
  function sprite(color, opacity) {
    return new THREE.SpriteMaterial({ map: tex.soft, color, transparent: true, opacity, depthWrite: false, fog: false });
  }

  // One glove's material and its uniforms (each glove has its own).
  function glove() {
    const U = {
      uCam: { value: new THREE.Vector3() },
      uJ: { value: Array.from({ length: 20 }, () => new THREE.Vector3()) },
      uR: { value: G.glove.radii.slice() },
      uSheen: { value: G.glove.sheen[1] },
      uCol: { value: new THREE.Color() },
      uLight: { value: new THREE.Vector3(0, 1, 0) },
      uM: { value: new THREE.Matrix4() },
      uPV: { value: new THREE.Matrix4() },
      uE: { value: new THREE.Vector3(0, 0, -6) },
      uS: { value: new THREE.Vector3(0, 0, -12) },
      uBoxC: { value: new THREE.Vector3() },
      uBoxS: { value: new THREE.Vector3(1, 1, 1) },
      uMaxT: { value: 10 },
    };
    const material = new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLOVE_VERTEX, fragmentShader: GLOVE_FRAGMENT, fog: false });
    return { material, uniforms: U };
  }

  return { tex, glint, eye, sprite, glove };
}
