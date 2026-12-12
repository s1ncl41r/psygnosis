// Sound: silent until the first real key press, then every permanent sound id plays from its event,
// real play makes sounds, and the tuning panel's volume slider at 0 silences everything.
// (Whether the sounds are any good is for a person to judge.)
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';

const IDS = [
  'jump', 'land', 'pickup', 'bank', 'dunk', 'hit', 'bonk', 'whoosh', 'smack', 'slam', 'stomp', 'steal', 'wind', 'hug', 'drop', 'denied',
  // WO8
  'tick', 'buzzer', 'lost', 'style', 'buy', 'doubleJump', 'trampoline',
  // WO9
  'reroll', 'decoyPop', 'pal',
  // WO10
  'plant',
  // WO12 ('winded' plays for a move denied for lack of stamina)
  'airDash', 'winded', 'coil', 'leap', 'swat',
  // WO13
  'dashCharge',
  // WO14 (the giant: a nod hums, a laugh laughs, fury growls, a reach sweeps in)
  'giantHum', 'giantLaugh', 'giantGrowl', 'giantReach', 'giantGift', 'giantSlam',
  // WO16 (the target, the pick, pickups: health, stamina and the four fun kinds each have their own)
  'targetReached', 'orbsAppear', 'picked', 'pickGone', 'pickupHealth', 'pickupStamina', 'pickupFun', 'effectEnd', 'pickupGone',
  // WO17 (Rift rules: the defence's whistle, disarmed and armed, a bounce off a head while carrying)
  'defenceSet', 'disarmed', 'armed', 'bounce',
  // WO19 (the pitch: the match's whistle, a trip's end and start, the match won or lost, a chime per medal)
  'matchStart', 'tripEnd', 'tripStart', 'matchWon', 'matchLost', 'medal',
  // WO20 (three touches: out, a new attempt, the carried load reaching a medal's load)
  'out', 'retry', 'medalLoad',
  // WO24 (the arena's creatures; the swarm's buzz plays from the world each frame, not from an event)
  'spitWind', 'spit', 'splat', 'puddleStep', 'splitWarn', 'split', 'splitlingPop', 'bump', 'clang', 'shove', 'nibble', 'mitePop', 'newCreature',
];

export default async function sound(game) {
  const { page, errors } = await openGame(game);
  try {
    // Before any real press: a jump makes no sound.
    const before = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.feed({ jump: true }, 1);
      psy.advance(60);
      return { started: psy.audioStarted(), sounds: psy.sounds() };
    });

    // A real key press (one the game doesn't use) starts sound.
    await page.keyboard.press('KeyQ');
    const r = await page.evaluate((ids) => {
      const psy = globalThis.__psy;
      const started = psy.audioStarted();
      // Every event type that makes a sound, made up and handed to the sound module.
      psy.clearSounds();
      // (WO12) plus a move denied for lack of stamina; (WO14) the giant's nod and laugh, and his reach.
      psy.hearEvents(psy.soundEvents.map((type) => ({ type, n: 3, speed: 12 })).concat([
        { type: 'denied', winded: true },
        { type: 'giantReact', react: 'nod' }, { type: 'giantReact', react: 'laugh' }, { type: 'giantAct', kind: 'gift' },
        // (WO16) a health and a stamina pickup (other kinds play pickupFun)
        { type: 'pickupTaken', kind: 'health' }, { type: 'pickupTaken', kind: 'stamina' },
        // (WO19) a match won (a lost one is the made-up matchOver above)
        { type: 'matchOver', beaten: true, medal: 'bronze' },
      ]));
      const fromEvents = psy.sounds();
      const missing = ids.filter((id) => !fromEvents.includes(id));
      const recipes = Object.keys(psy.tuning().sound.recipes);
      const noRecipe = ids.filter((id) => !recipes.includes(id));
      // Real play: a jump and its landing, and a pickup.
      psy.clearSounds();
      const half = psy.tuning().rules.lootRadius; // (WO16) spheres
      const p = psy.state().player;
      psy.command({ type: 'addBlocks', at: [p.x + 1.6, p.y, half + 0.01] });
      // (WO23) A full jump: held through the tap window, not long enough to make it a charged jump.
      psy.feed({ jump: true }, Math.ceil(psy.tuning().feel.chargeJump.tapTime * psy.stepsPerSecond) + 2);
      psy.advance(90);
      psy.feed({ stick: [1, 0] });
      psy.advance(30);
      psy.feed({});
      return { started, missing, noRecipe, played: psy.sounds() };
    }, IDS);

    // Volume slider to 0 through the panel: nothing plays. Back up: sound again.
    await page.click(`#tuneBtn`);
    const slider = 'input[data-table="sound"][data-key="volume"]';
    const setSlider = (v) => page.$eval(slider, (el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
    await setSlider(0);
    const muted = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.clearSounds();
      psy.hearEvents([{ type: 'jump' }, { type: 'bank', n: 3 }]);
      return { volume: psy.tuning().sound.volume, sounds: psy.sounds() };
    });
    await setSlider(0.6);
    const unmuted = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.clearSounds();
      psy.hearEvents([{ type: 'jump' }]);
      return psy.sounds();
    });
    await settle(page);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(!before.started && before.sounds.length === 0, `sound ran before any key press (${before.sounds.join(', ')})`);
    expect(r.started, 'a key press did not start sound');
    expect(r.noRecipe.length === 0, `no recipe for: ${r.noRecipe.join(', ')}`);
    expect(r.missing.length === 0, `no event plays: ${r.missing.join(', ')}`);
    for (const id of ['jump', 'land', 'pickup']) expect(r.played.includes(id), `real play never played "${id}" (played: ${r.played.join(', ')})`);
    expect(muted.volume === 0 && muted.sounds.length === 0, `volume slider at 0 left volume ${muted.volume}, played ${muted.sounds.join(', ')}`);
    expect(unmuted.includes('jump'), 'turning the volume back up did not bring sound back');
    return `starts on a key press; all ${IDS.length} ids play from events; real play: ${[...new Set(r.played)].join(', ')}; volume 0 silences`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, sound);
