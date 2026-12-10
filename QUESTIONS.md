# Questions

## Test with the next big work order
- Particles, rings, floating words, camera shake and hit-stop feel (WO3): look at each event once. A check can't judge these.
- Rumble on a real pad (WO2, WO3): land, tackle, slam landing, denied, hit, tackle hit, bank, dunk. Needs a pad.
- How the sounds sound (WO3): sound.mjs proves each one plays; only a person can say if it's good.
- Creatures in motion (WO6): creatures.mjs proves each state shows the right expression; only playing shows whether the legs, the tumble and stand-up, the latched hugger and the bank burst look right. Also: a defender in the air hangs its legs down long, like stilts.
- Legs at game speed (WO7): legs.mjs proves the feet stay within reach and lead by at most 0.3 of it; only playing shows whether the player's fast scurry, the swept-back dive in the tackle and charge, and the step back down afterwards read well.
- Court brightness (WO7): with the fog off the court, the floor shows in its own violet-blue instead of near-black. Look at whether that's the court you want.
- The loop's feel (WO8): whether 60-second rounds, the buzzer's pop-off, the home panel and the six prices make a fun economy is for playing. Every number is on the Loop sliders.
- The home with a real pad (WO8): shop.mjs drives it with a faked pad (stick, south, Start); try the d-pad and the stick's step threshold (feel.menuStick 0.55) on real hardware.
- New sounds and effects (WO8): tick, buzzer, lost, style, buy, doubleJump, trampoline; the style word, the magnet ring, the trampoline ring. sound.mjs proves each plays; only a person can judge them.
- The draft and its prices (WO9): whether 3 picks, Patch up's rising price (6, 10, 14...), the reroll (4, +3) and the seven new prices make each home visit a real choice is for playing. All are on the Loop sliders.
- Pal in play (WO9): items.mjs proves Pal makes a carrying grabber drop; only playing shows whether it reads as a friend, keeps up, and is useful or a nuisance (it follows 1.7 behind and 0.9 to the left).
- Twists in play (WO9): twists.mjs proves each works; whether greedy grabbers, the moving hole, the short clock and the bumper herd feel fair from round 4 on is for playing. The trampoline (fixed beside the centre) can end up inside the moving hole's path.
- New sounds and effects (WO9): reroll, decoyPop, pal; the decoy pop burst, the Pal save burst, the "fake!", "got it!" and "pal down" words. sound.mjs proves each plays.
- Full suite with WO10 (momentum movement): only momentum.mjs and move.mjs ran. tuning.mjs (8 new sliders and the checkbox) and sound.mjs (the plant id) were updated but not run.
- Bumper aim lead vs momentum (WO10): bumpers may land more hits when the player can't swerve. Compare tell.mjs's hit count with momentum on and off.
- momentum.mjs and tuning.mjs after WO11: momentum.mjs now also checks that a 90 degree cut ends at 0.5 to 0.8 of top speed (top speed with the cut cost off); tuning.mjs expects the 2 new Momentum sliders. Neither was run.
- Frame time on other machines (WO6): measured only on an M5 Pro (1.9 ms in the heavy scene). A slower GPU may want fewer creatures.furShells.

## For Sinclair
- Grabber grace (WO3): a grabber steals from within touching range, so in the greybox's rules it would drop the block on the very next step. I added rules.grabber.stealGrace (0.35 s) during which touching it doesn't count. Keep it, change it, or remove it?
- Dunk height (WO3): rules.dunkMinHeight (1.5) is measured at the ball's centre, as in the greybox (so the ball's lowest point must clear 1.0).
- Palette (WO3): the court now uses the greybox's darker greys with amber loot and red danger, in place of WO1's lighter grey.
- Shelved rectangle (WO5): with courtShape 'rect', court.mjs fails: pushed into a flat wall the player's surface sinks 0.1 into it (0 on the round court). The rectangle's wall code is unchanged; fix only if it comes back.
- Player height (WO6): the player creature stands about 1.6 tall on a collision ball 1.0 high. It is fitted by width, and its long legs add height. The stack starts on its crown, so a stack sits 0.6 higher than the ball the bumpers hit. Shrink it, or keep the look?
- Slam-dunk (WO8): a dunk fires the moment you enter the hoop's circle in the air, and then drives you straight down, so being "already slamming" at that moment means pressing slam a fraction of a second before reaching the circle. I also count a tackle press within rules.style.slamWindow (0.25 s) after the dunk as a slam-dunk (the player then slams the rest of the way down). Keep the window, or change what a slam-dunk is?
- Patch up at full health (WO8): it is refused ("health full") rather than spending loot for nothing. Right?
- Pal's cling (WO9): when Pal reaches a carrying grabber, the grabber drops the block and is dazed at once; Pal shows its cling face for 0.6 s rather than hanging on. A longer, physical cling would need Pal to ride the grabber. Fine for now?
- Decoy colour (WO9): decoys are pale violet, not amber, so the player can tell them from loot (they can't be picked up). Grabbers still go for them. If decoys should fool the player too, they'd need to look like loot.
- Carrying and momentum (WO10): with weightSlows, accel, brake and plantBrake scale by the same factor as top speed, so a loaded reversal is not slower: carrying 10, it crosses zero at 0.200 s and skids 0.72, against 0.217 s and 1.00 empty. Turns do get slower (a 90 degree turn takes 0.45 s against 0.33 s), because turn rates scale but angles don't. momentum.mjs checks the turn, not the reversal. If loaded stops should feel heavier, scale the brakes by the factor squared, or leave top speed out of it.- Twists when the pool runs out (WO9): with four twists, the last one arrives in round 13; after that no more come. More twists, or repeat ones that stack harder?
- Magnet slam strength (WO8): rules.shop.magnetSlam.pull 8 brought all 4 test blocks (3 units away) onto the stack. Strong; tune by playing.
- Legs that fan forward (WO7): the bumper's and grabber's front feet stand 0.24 of their reach ahead of the hip at rest. legs.mjs measures the lead beyond that (at most 0.3); counted from the hip itself, a front foot gets 0.55 ahead. Fine, or should forward-fanned legs lead less?
