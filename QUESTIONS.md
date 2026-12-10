# Questions

## Test with the next big work order
- Sound (WO3): every recipe plays on its event, starts on the first key or button press, volume slider works.
- Particles, rings, floating words, camera shake and hit-stop feel (WO3): look at each event once.
- Tuning panel (WO3): every slider changes the game live; "Copy settings" and "Copy run stats" copy.
- Sandbox buttons (WO3): each adds or removes what it says, in both modes; caps hold (14 defenders, 60 blocks, 40 prop bodies).
- Mode switch and run-over screen (WO3): run rules show health, a charge hit costs 1, the run ends at 0, stats show and copy.
- Rumble on a real pad (WO2, WO3): land, tackle, slam landing, denied, hit, tackle hit, bank, dunk.
- tackle.mjs range changed to 4.5 to 7 for WO4, not run.

## For Sinclair
- Grabber grace (WO3): a grabber steals from within touching range, so in the greybox's rules it would drop the block on the very next step. I added rules.grabber.stealGrace (0.35 s) during which touching it doesn't count. Keep it, change it, or remove it?
- Dunk height (WO3): rules.dunkMinHeight (1.5) is measured at the ball's centre, as in the greybox (so the ball's lowest point must clear 1.0).
- Palette (WO3): the court now uses the greybox's darker greys with amber loot and red danger, in place of WO1's lighter grey.
