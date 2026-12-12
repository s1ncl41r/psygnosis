// Sound: listens to sim events, the same way rumble does; the sim never calls it.
// Every sound is synthesised from the recipes in src/tuning/sound.js. Starts on the first key or button
// press (browsers require a gesture); until then events are ignored.
import { makeRng } from '../rng.js';

// Which sound each sim event plays, and the n / speed it passes to the recipe.
const EVENT_SOUNDS = {
  jump: () => ['jump'],
  land: (e, s) => (e.speed >= s.landMinSpeed ? ['land', 0, e.speed] : null),
  pickup: (e) => ['pickup', e.n],
  bank: (e) => ['bank', e.n],
  // (WO25) A shot caught by the hoop is the dunk with a swish (shotIn).
  dunk: (e) => [e.shot ? 'shotIn' : 'dunk', e.n],
  hit: () => ['hit'],
  bonk: () => ['bonk'],
  tackle: () => ['whoosh'],
  slam: () => ['whoosh'],
  tackleHit: () => ['smack'],
  slamLand: () => ['slam'],
  stomp: () => ['stomp'],
  steal: () => ['steal'],
  windup: () => ['wind'],
  hug: () => ['hug'],
  drop: () => ['drop'],
  // (WO12) A move denied for lack of stamina sighs instead.
  // (WO25) Shoot with nothing carried clicks dry.
  denied: (e) => [e.winded ? 'winded' : e.action === 'shoot' && e.why === 'empty' ? 'shootEmpty' : 'denied'],
  // The loop (WO8).
  tick: () => ['tick'],
  buzzer: () => ['buzzer'],
  lost: () => ['lost'],
  // A walk-in (value 0) earns no style and plays nothing extra.
  style: (e, s) => ((e.value ?? 1) > 0 ? ['style', (e.value ?? 1) * s.styleStep] : null),
  bought: () => ['buy'],
  doubleJump: () => ['doubleJump'],
  trampoline: () => ['trampoline'],
  // (WO9)
  rerolled: () => ['reroll'],
  decoyPop: () => ['decoyPop'],
  palSave: () => ['pal'],
  // (WO10)
  plant: () => ['plant'],
  // (WO12)
  airDash: () => ['airDash'],
  dashCharge: () => ['dashCharge'],
  coil: () => ['coil'],
  leap: () => ['leap'],
  swat: () => ['swat'],
  // (WO14) The giant: reactions the sim decided (a nod or a grin hums, a laugh laughs), his temper crossing into
  // fury, an act starting (the slam's wind-up growls, a reach sweeps in), a gift, a dropped defender, the slam.
  giantReact: (e) => (e.react === 'nod' || e.react === 'grin' ? ['giantHum'] : e.react === 'laugh' ? ['giantLaugh'] : null),
  giantFury: () => ['giantGrowl'],
  giantAct: (e) => [e.kind === 'slam' ? 'giantGrowl' : 'giantReach'],
  giantGift: () => ['giantGift'],
  giantDrop: () => ['drop'],
  giantSlam: () => ['giantSlam'],
  // (WO16) The target loop: the round's target banked, the pick's orbs, the one taken and the others shattering.
  targetReached: (e, s) => ['targetReached', s.targetArp],
  orbsAppear: () => ['orbsAppear'],
  picked: () => ['picked'],
  pickGone: () => ['pickGone'],
  // (WO16) Pickups: taken (health, stamina, or one of the fun ones), an effect running out, one vanishing.
  pickupTaken: (e, s) => (e.kind === 'health' ? ['pickupHealth'] : e.kind === 'stamina' ? ['pickupStamina'] : ['pickupFun', s.pickupArp]),
  effectEnd: () => ['effectEnd'],
  pickupGone: () => ['pickupGone'],
  // (WO17) Rift rules.
  defenceSet: () => ['defenceSet'],
  disarmed: () => ['disarmed'],
  armed: () => ['armed'],
  bounce: () => ['bounce'],
  // (WO19) The pitch: the match's whistle, a trip's end (an arpeggio of its spheres) and start, the match won or
  // lost, and a chime per medal earned (each medalGap after the last). The clock uses tick and buzzer.
  matchStart: () => ['matchStart'],
  tripEnd: (e) => ['tripEnd', e.n],
  tripStart: () => ['tripStart'],
  matchOver: (e, s) => (e.beaten ? ['matchWon', s.matchWonArp] : ['matchLost']),
  medal: (e, s) => ['medal', 0, 0, ((e.i ?? 0) + 1) * s.medalGap],
  // (WO20) Three touches: out, a new attempt, the load reaching a medal's.
  out: () => ['out'],
  retry: () => ['retry'],
  medalLoad: () => ['medalLoad'],
  // (WO21) The charged jump: starting to charge (a rising tone), full, the launch. Downward: the floor breaking
  // (sound id breakthrough), a bomb, the next floor reached (an arpeggio), a creature falling off the edge.
  chargeStart: () => ['charge'],
  chargeFull: () => ['chargeFull'],
  chargeJump: () => ['chargeJump'],
  breakthrough: () => ['breakthrough'],
  bomb: () => ['bomb'],
  floorReached: (e) => ['floorReached', 5],
  knockout: () => ['knockout'],
  // (WO24) The arena's creatures: a spitter's wind-up, spit, landing and puddle; a splitter's warning crackle, its
  // split and a splitling popping, and its bump knocking spheres loose; a shield's clang and a shove; a mite's nibble
  // and pop; a new creature joining. (The swarm's buzz plays from the world each frame: swarmBuzz below.)
  spitWind: () => ['spitWind'],
  spit: () => ['spit'],
  splat: () => ['splat'],
  puddleStep: () => ['puddleStep'],
  splitWarn: () => ['splitWarn'],
  split: () => ['split'],
  splitlingPop: () => ['splitlingPop'],
  bump: () => ['bump'],
  blocked: () => ['clang'],
  shove: () => ['shove'],
  nibble: () => ['nibble'],
  mitePop: () => ['mitePop'],
  newCreature: () => ['newCreature'],
  // (WO25) Shoot, and a swarm fleeing.
  aim: () => ['aim'],
  onTarget: () => ['onTarget'],
  // (WO26) Louder with the hold: volume x (base + perF x f).
  shootRelease: (e, s) => ['shootRelease', 0, 0, 0, s.shootReleaseGain.base + s.shootReleaseGain.perF * (e.f ?? 1)],
  swarmFlees: () => ['swarmFlees'],
};

// onPlay(id): optional; told each sound id that actually plays (the check hook keeps a log of them).
export function createAudio(sound, onPlay = null) {
  let ctx = null;
  let noiseBuf = null;
  const rng = makeRng('sound');

  const note = (n) => sound.base * 2 ** (sound.scale[Math.min(n, sound.scale.length - 1)] / 12);

  // swell: (WO26) optional; the volume grows to vol x swell over the tone (to sound.swellAt of it), then fades.
  function tone(f, d, wave, vol, slide, delay = 0, swell = 0) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(sound.minFreq, f * slide), t + d);
    g.gain.setValueAtTime(vol * sound.volume, t);
    if (swell) g.gain.linearRampToValueAtTime(vol * swell * sound.volume, t + d * sound.swellAt);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + d + sound.release);
  }

  function noise(d, vol, freq, delay = 0) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const a = noiseBuf.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = rng.range(-1, 1);
    }
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(sound.minFilter, freq * sound.filterFall), t + d);
    g.gain.setValueAtTime(vol * sound.volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t, rng.range(0, 0.5), d + sound.release * 2);
  }

  // Play a recipe by sound id. n: stack height or blocks banked. speed: impact speed. at: (WO19) seconds from now
  // to start (the medal chimes follow one another). gain: (WO26) scales every layer's volume (a shot's release
  // with its hold).
  function play(id, n = 0, speed = 0, at = 0, gain = 1) {
    if (!ctx || sound.volume <= 0) return;
    const recipe = sound.recipes[id];
    if (!recipe) return;
    onPlay?.(id);
    for (const L of recipe) {
      // (WO22) volPerSphere: louder with n (the fuse's hiss with the load).
      const vol = gain * Math.min(L.volMax ?? Infinity, L.vol + (L.volPerSpeed ?? 0) * speed + (L.volPerSphere ?? 0) * n);
      const delay = at + (L.delay ?? 0);
      if (L.tone !== undefined) tone(L.tone, L.d, L.wave, vol, L.slide, delay, L.swell);
      else if (L.noise !== undefined) noise(L.noise, vol, L.freq, delay);
      else if (L.note !== undefined) tone(note((L.absolute ? 0 : n) + L.note) * (L.mult ?? 1), L.d, L.wave, vol, L.slide, delay);
      else if (L.arp !== undefined) {
        const k = Math.min(n, L.arp);
        for (let i = 0; i < k; i++) tone(note(i), L.d, L.wave, vol, 0, at + i * L.gap);
        // (WO16) The held last note is optional: pickupFun's arp has none.
        if (L.tailD !== undefined) tone(note(k), L.tailD, L.tailWave, L.tailVol, 0, at + k * L.gap);
      }
    }
  }

  // (WO22) The bomb's sounds, from the world each frame (not sim events): the fuse hisses while carrying (every
  // fuseHissEvery seconds, louder with the load; silent while paused or over), and the cracks open once each time
  // ready (a dunk in the eye would break the floor) turns on.
  let hissT = 0;
  let wasReady = false;
  function bomb(W, ready, dt) {
    const live = W.mode === 'down' && !W.paused && !W.over;
    const n = W.chain.length;
    if (live && n > 0) {
      hissT -= dt;
      if (hissT <= 0) {
        hissT = sound.fuseHissEvery;
        play('fuseHiss', n);
      }
    } else hissT = 0;
    if (live && ready && !wasReady) play('cracksOpen');
    wasReady = live && ready;
  }

  // (WO24) The swarm's buzz, from the world each frame: retriggered every buzzEvery seconds while a mite is within
  // buzzRange of the player, louder the closer the nearest (n: closeness in buzzSteps steps). Silent while paused.
  let buzzT = 0;
  function swarmBuzz(W, dt) {
    let near = Infinity;
    if (!W.paused && !W.over) {
      const p = W.player;
      for (const d of W.defenders) if (d.type === 'mite' && !d.popped) near = Math.min(near, Math.hypot(d.x - p.x, d.y - p.y));
    }
    if (near >= sound.buzzRange) {
      buzzT = 0;
      return;
    }
    buzzT -= dt;
    if (buzzT > 0) return;
    buzzT = sound.buzzEvery;
    play('buzz', Math.ceil(sound.buzzSteps * (1 - near / sound.buzzRange)));
  }

  return {
    bomb,
    swarmBuzz,
    // Call from a key or button press.
    start() {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!ctx && AC) {
        try {
          ctx = new AC();
        } catch {
          ctx = null;
        }
      }
      if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
    },
    get started() {
      return !!ctx;
    },
    onEvents(events) {
      if (!ctx) return;
      for (const e of events) {
        const pick = EVENT_SOUNDS[e.type]?.(e, sound);
        if (pick) play(...pick);
      }
    },
    play,
  };
}

// The sim event types that make a sound (for checks: each permanent sound id must be reachable from one).
export const SOUND_EVENTS = Object.keys(EVENT_SOUNDS);
