// The giant's acting (WO14, from the giant study): moods blended by temper and boredom, one-shot reactions
// (the sim decides which), the act in progress (driven by the sim's act clock), scheming, springs that overshoot
// and settle like a cartoon, blinks, darting pupils and gaze overrides. Pure numbers: no three.js objects.
// Randomness (blink timing, darts) comes from a looks stream.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (t) => t * t * (3 - 2 * t);
// An envelope [start, full, holdEnd, end]: rises, holds, falls.
export const env = (t, [a, b, c, d]) => (t < a ? 0 : t < b ? sm((t - a) / (b - a)) : t < c ? 1 : t < d ? 1 - sm((t - c) / (d - c)) : 0);

const EYE_KEYS = ['lidU', 'lidL', 'sx', 'sy', 'pupil'];
const zeroEye = () => Object.fromEntries(EYE_KEYS.map((k) => [k, 0]));

// G: src/tuning/giant.js. rng: a looks stream (src/rng.js).
export function createActing(G, rng) {
  const moods = Object.fromEntries(Object.entries(G.moods).map(([k, m]) => [k, { ...G.base, ...m }]));
  const KEYS = Object.keys(moods.calm);
  const cur = { ...moods.calm };
  const vel = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const PE = [0, 1].map(() => ({ c: zeroEye(), v: zeroEye() }));
  const active = []; // one-shot reactions: { name, t }
  const blinks = []; // { at, dur }
  let time = 0;
  let nextBlink = G.blink.firstAt;
  let boredT = 0;
  let pres = moods.calm.pres;
  let scheme = 0;
  let dartAt = 0;
  const dartOff = [0, 0, 0];

  function moodTarget(temper) {
    const A = temper < 0 ? moods.delighted : moods.furious;
    const t = Math.abs(temper);
    const o = {};
    for (const k of KEYS) o[k] = lerp(lerp(moods.calm[k], A[k], t), moods.bored[k], boredT);
    // Turning toward fury, his pupils dart.
    const D = G.turningDart;
    o.dart += sm(clamp((temper - D.on[0]) / D.on[1], 0, 1)) * (1 - sm(clamp((temper - D.off[0]) / D.off[1], 0, 1)));
    return o;
  }

  // One reaction's curves at time t into it, added to the shared targets T and the per-eye targets P.
  function applyReaction(R, t, T, P) {
    for (const part of R.parts) {
      const e = env(t, part.env);
      if (e <= 0) continue;
      for (const [k, v] of Object.entries(part.add ?? {})) T[k] += v * e;
      for (const o of part.osc ?? []) {
        const s = Math.sin(t * o.rate);
        T[o.key] += (o.rect ? Math.max(0, s) * o.amp : (o.base ?? 0) + s * o.amp) * e;
      }
      (part.eyes ?? []).forEach((add, i) => { for (const [k, v] of Object.entries(add)) P[i][k] += v * e; });
    }
  }

  return {
    // A one-shot reaction by name (G.reactions). The same one again restarts it.
    react(name) {
      const R = G.reactions[name];
      if (!R) return;
      for (let i = active.length - 1; i >= 0; i--) if (active[i].name === name) active.splice(i, 1);
      active.push({ name, t: 0 });
      for (const [at, dur] of R.blinks ?? []) blinks.push({ at: time + at, dur });
    },
    get time() {
      return time;
    },
    // s: { temper, bored, scheming, act: { kind, t } (the act proper, from the sim) or null, scale: { drop, slam }
    // (the sim's timings over the study's) }. Returns this frame's pose.
    update(dt, s) {
      time += dt;
      boredT = lerp(boredT, s.bored ? 1 : 0, 1 - Math.exp(-dt * G.boredEase));
      const T = moodTarget(s.temper);
      const P = [zeroEye(), zeroEye()];
      let look = null;
      for (let i = active.length - 1; i >= 0; i--) {
        const a = active[i];
        a.t += dt;
        const R = G.reactions[a.name];
        applyReaction(R, a.t, T, P);
        if (R.look) {
          const w = env(a.t, R.look.env);
          if (w > 0) look = { at: R.look.at, w };
        }
        if (a.t >= R.dur) active.splice(i, 1);
      }
      // Scheming: held while he schemes, then let go.
      scheme = s.scheming ? Math.min(1, scheme + dt / G.scheme.rise) : Math.max(0, scheme - dt / G.scheme.fall);
      const se = sm(scheme);
      for (const [k, v] of Object.entries(G.scheme.add)) T[k] += v * se;
      // The act proper, on the sim's clock, stretched from the study's timing to the sim's.
      let actT = null;
      if (s.act) {
        const R = G.reactions[s.act.kind === 'slam' ? 'slam' : 'reach'];
        actT = s.act.t / (R.timeScale === 'slam' ? s.scale.slam : s.scale.drop);
        applyReaction(R, actT, T, P);
      }
      // Springs: everything overshoots and settles.
      const S = G.springs;
      const n = S.substeps;
      const h = dt / n;
      for (const k of KEYS) {
        for (let j = 0; j < n; j++) {
          vel[k] += ((T[k] - cur[k]) * S.shared[0] - vel[k] * S.shared[1]) * h;
          cur[k] += vel[k] * h;
        }
      }
      PE.forEach((E, i) => {
        for (const k of EYE_KEYS) {
          for (let j = 0; j < n; j++) {
            E.v[k] += ((P[i][k] - E.c[k]) * S.eye[0] - E.v[k] * S.eye[1]) * h;
            E.c[k] += E.v[k] * h;
          }
        }
      });
      const M = cur;
      pres = lerp(pres, clamp(M.pres + M.presAdd, 0, 1), 1 - Math.exp(-dt * G.presenceEase));
      // Blinks: his own, slower when heavy-lidded, plus any a reaction asked for.
      const B = G.blink;
      const heavy = M.heavy > 0.5;
      if (time > nextBlink) {
        blinks.push({ at: time, dur: heavy ? B.heavyDur : B.dur });
        nextBlink = time + (heavy ? B.heavyEvery : B.every) + rng.next() * B.spread;
      }
      let blink = 0;
      for (let i = blinks.length - 1; i >= 0; i--) {
        const b = blinks[i];
        const u = (time - b.at) / b.dur;
        if (u > 1) { blinks.splice(i, 1); continue; }
        if (u > 0) blink = Math.max(blink, Math.sin(u * Math.PI));
      }
      // Darting pupils.
      const DG = G.gaze.dart;
      if (M.dart > DG.above && time > dartAt) {
        dartAt = time + DG.every[0] + rng.next() * DG.every[1];
        for (let k = 0; k < 3; k++) dartOff[k] = (rng.next() - 0.5) * DG.spread[k];
      }
      return {
        M,
        P: PE.map((E) => E.c),
        blink,
        look,
        dart: M.dart > DG.above ? Math.min(1, M.dart) : 0,
        dartOff,
        pres,
        actT,
        time,
      };
    },
  };
}
