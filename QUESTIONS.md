# Questions

## Test with the next big work order
- Particles, rings, floating words, camera shake and hit-stop feel (WO3): look at each event once. A check can't judge these.
- Rumble on a real pad (WO2, WO3): land, tackle, slam landing, denied, hit, tackle hit, bank, dunk. Needs a pad.
- How the sounds sound (WO3): sound.mjs proves each one plays; only a person can say if it's good.

## For Sinclair
- Grabber grace (WO3): a grabber steals from within touching range, so in the greybox's rules it would drop the block on the very next step. I added rules.grabber.stealGrace (0.35 s) during which touching it doesn't count. Keep it, change it, or remove it?
- Dunk height (WO3): rules.dunkMinHeight (1.5) is measured at the ball's centre, as in the greybox (so the ball's lowest point must clear 1.0).
- Palette (WO3): the court now uses the greybox's darker greys with amber loot and red danger, in place of WO1's lighter grey.
- Shelved rectangle (WO5): with courtShape 'rect', court.mjs fails: pushed into a flat wall the player's surface sinks 0.1 into it (0 on the round court). The rectangle's wall code is unchanged; fix only if it comes back.
