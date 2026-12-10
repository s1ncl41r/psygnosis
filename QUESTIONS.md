# Questions

## Test with the next big work order
- Particles, rings, floating words, camera shake and hit-stop feel (WO3): look at each event once. A check can't judge these.
- Rumble on a real pad (WO2, WO3): land, tackle, slam landing, denied, hit, tackle hit, bank, dunk. Needs a pad.
- How the sounds sound (WO3): sound.mjs proves each one plays; only a person can say if it's good.
- Creatures in motion (WO6): creatures.mjs proves each state shows the right expression; only playing shows whether the legs, the tumble and stand-up, the latched hugger and the bank burst look right. Also: a defender in the air hangs its legs down long, like stilts.
- Legs at game speed (WO7): legs.mjs proves the feet stay within reach and lead by at most 0.3 of it; only playing shows whether the player's fast scurry, the swept-back dive in the tackle and charge, and the step back down afterwards read well.
- Court brightness (WO7): with the fog off the court, the floor shows in its own violet-blue instead of near-black. Look at whether that's the court you want.
- Frame time on other machines (WO6): measured only on an M5 Pro (1.9 ms in the heavy scene). A slower GPU may want fewer creatures.furShells.

## For Sinclair
- Grabber grace (WO3): a grabber steals from within touching range, so in the greybox's rules it would drop the block on the very next step. I added rules.grabber.stealGrace (0.35 s) during which touching it doesn't count. Keep it, change it, or remove it?
- Dunk height (WO3): rules.dunkMinHeight (1.5) is measured at the ball's centre, as in the greybox (so the ball's lowest point must clear 1.0).
- Palette (WO3): the court now uses the greybox's darker greys with amber loot and red danger, in place of WO1's lighter grey.
- Shelved rectangle (WO5): with courtShape 'rect', court.mjs fails: pushed into a flat wall the player's surface sinks 0.1 into it (0 on the round court). The rectangle's wall code is unchanged; fix only if it comes back.
- Player height (WO6): the player creature stands about 1.6 tall on a collision ball 1.0 high. It is fitted by width, and its long legs add height. The stack starts on its crown, so a stack sits 0.6 higher than the ball the bumpers hit. Shrink it, or keep the look?
- Legs that fan forward (WO7): the bumper's and grabber's front feet stand 0.24 of their reach ahead of the hip at rest. legs.mjs measures the lead beyond that (at most 0.3); counted from the hip itself, a front foot gets 0.55 ahead. Fine, or should forward-fanned legs lead less?
