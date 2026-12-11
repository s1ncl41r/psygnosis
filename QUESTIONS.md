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
- Bumper aim lead vs momentum (WO10): bumpers may land more hits when the player can't swerve. tell.mjs's player stands still, so it can't show this: it needs a moving, swerving player compared with momentum on and off.
- Stamina, the air dash and the Leaper in play (WO12): buttons.mjs, stamina.mjs and leaper.mjs prove the rules; only playing shows whether three jumps then a wait feels right, whether the air dash is useful without being too strong, and whether a coiled Leaper reads as "don't jump here" in time.
- New sounds and effects (WO12): airDash, winded, coil, leap, swat; the air dash puff, the leap and swat bursts, "Swatted!", the stamina ring and its red flash. sound.mjs proves each plays; only a person can judge them. Rumble for airDash and swat needs a real pad.
- The dash wind-up in play (WO13): only playing shows whether 0.12 s reads as a charge or as lag. Its sound, dust, crouch and lean-back are unjudged.
- Checks after WO15 (giant shelved, camera back up), none run:
  - giant.mjs now opens its page with #giant (unshelved, his camera) and checks that #giant did both.
  - tell.mjs runs the bumper part on the game as played (giant shelved: no acts), and its giant part on a second #giant page, so it takes about twice as long.
  - tuning.mjs expects no Giant controls in the panel (1 + 8 fewer) and keeps the Camera tilt slider.
  - The check harness takes a hash (openGame's new `hash` option).
- The shelved switch (WO15): with rules.giant.shelved on, the sim gives him no mood, acts or events; the view doesn't build him; the sandbox bar, tuning panel and run stats hide his parts; the art board still shows his row. Not looked at on screen.
- #giant (WO15): sets shelved off and the WO14 camera (looks.camGiant: 35°, distance 22) at boot, and combines with other words (#dev+giant). Not tried in a browser.
- The wind-up stat row (WO15): "Seconds winding up" should now show a number instead of "Seconds stats.state.windup: NaN s". Not looked at.
- Frame time on other machines (WO6): measured only on an M5 Pro (1.9 ms in the heavy scene). A slower GPU may want fewer creatures.furShells.

## Shelved
- The giant (WO14, shelved in WO15; #giant brings him back for a look). For when he returns:
  - In play: giant.mjs proves his mood, acts, timings and where his eyes sit; only playing shows whether the scheming eyes read as a warning in time, whether the reach and the fist hide too much of the court, and whether his reactions (nod, grin, wince, laugh, skeptic, double take, awe, sad) land at the right moments. His six sounds (giantHum, giantLaugh, giantGrowl, giantReach, giantGift, giantSlam) are unjudged, and rumble for giantSlam and giantGift needs a real pad.
  - The WO14 notes under "For Sinclair" (his row on screen, how rarely he gets delighted or furious, the look changes from the study, his reactions) still stand.

## For Sinclair
- Grabber grace (WO3): a grabber steals from within touching range, so in the greybox's rules it would drop the block on the very next step. I added rules.grabber.stealGrace (0.35 s) during which touching it doesn't count. Keep it, change it, or remove it?
- Dunk height (WO3): rules.dunkMinHeight (1.5) is measured at the ball's centre, as in the greybox (so the ball's lowest point must clear 1.0).
- Palette (WO3): the court now uses the greybox's darker greys with amber loot and red danger, in place of WO1's lighter grey.
- Shelved rectangle (WO5): with courtShape 'rect', court.mjs fails: pushed into a flat wall the player's surface sinks 0.1 into it (0 on the round court). The rectangle's wall code is unchanged; fix only if it comes back.
- Player height (WO6): the player creature stands about 1.6 tall on a collision ball 1.0 high. It is fitted by width, and its long legs add height. The stack starts on its crown, so a stack sits 0.6 higher than the ball the bumpers hit. Shrink it, or keep the look?
- Slam-dunk (WO8): a dunk fires the moment you enter the hoop's circle in the air, and then drives you straight down, so being "already slamming" at that moment means pressing slam a fraction of a second before reaching the circle. I also count a slam press (WO12: the slam button; before, the tackle button) within rules.style.slamWindow (0.25 s) after the dunk as a slam-dunk (the player then slams the rest of the way down). Keep the window, or change what a slam-dunk is?
- Patch up at full health (WO8): it is refused ("health full") rather than spending loot for nothing. Right?
- Pal's cling (WO9): when Pal reaches a carrying grabber, the grabber drops the block and is dazed at once; Pal shows its cling face for 0.6 s rather than hanging on. A longer, physical cling would need Pal to ride the grabber. Fine for now?
- Decoy colour (WO9): decoys are pale violet, not amber, so the player can tell them from loot (they can't be picked up). Grabbers still go for them. If decoys should fool the player too, they'd need to look like loot.
- Carrying and momentum (WO10): with weightSlows, accel, brake and plantBrake scale by the same factor as top speed, so a loaded reversal is not slower: carrying 10, it crosses zero at 0.200 s and skids 0.72, against 0.217 s and 1.00 empty. Turns do get slower (a 90 degree turn takes 0.45 s against 0.33 s), because turn rates scale but angles don't. momentum.mjs checks the turn, not the reversal. If loaded stops should feel heavier, scale the brakes by the factor squared, or leave top speed out of it.
- Twists when the pool runs out (WO9): with four twists, the last one arrives in round 13; after that no more come. More twists, or repeat ones that stack harder?
- Magnet slam strength (WO8): rules.shop.magnetSlam.pull 8 brought all 4 test blocks (3 units away) onto the stack. Strong; tune by playing.
- Legs that fan forward (WO7): the bumper's and grabber's front feet stand 0.24 of their reach ahead of the hip at rest. legs.mjs measures the lead beyond that (at most 0.3); counted from the hip itself, a front foot gets 0.55 ahead. Fine, or should forward-fanned legs lead less?
- What sets a Leaper off (WO12): it coils only while you're on the ground, and leaps if you leave the ground by your own move or the court's (a jump, double jump, trampoline or stomp bounce). A dash's small hop doesn't set it off (it can't reach the swat height anyway). A player already in the air when it comes close is safe until they land and jump again. Right?
- After a leap (WO12): the Leaper stands still to recover, then prowls and can coil again straight away (only giving up has the rest time). Add a rest after a leap too?
- Leaper numbers WO12 didn't name: rules.leaper.giveUpHop 3 (its hop when it gives up), coilBrake 8 (how fast it stops to coil and to recover), leapMinTime 0.15 (a leap counts as landed only after this); looks.stamina.flashTime 0.35 (the ring's red flash).
- The default sandbox now starts with a Leaper too (it starts with one of each defender type).
- Air dash details (WO12): a double jump during an air dash ends the dash and jumps; a swat during a slam keeps the slam going down. The tuning panel's tackle sliders now say "Dash" (speed, lunge, cooldown) to match the HUD and hint.
- Dash wind-up details (WO13): a cancelled wind-up (leaving the ground, a charge hit, a swat, a hugger latching on) starts no dash cooldown, so the player can dash again at once if they have the stamina. The player keeps facing the way they were moving while winding up; the tackle turns to the stick when it goes. A bank during the wind-up doesn't stop it, and a bank in the wind-up isn't a dash-in (only the lunge and slide are). The air dash has no wind-up, as the work order chose.
- The giant's row on screen (WO14): at the 35° tilt and camera distance 22, the court's far rim sits about 13% down the screen, above WO14's 16% row, with less than one eye's height between it and the screen's top. I lifted him to peek over the rim: the bottom of each eye stays behind it (giant.place.clearRim 0.8, minFromTop 0.065). That hides the lower lids, so his delighted crescents (the lower lid arching up) barely show. To see his whole eyes, tilt the camera down to about 30° (the new Camera tilt slider) or pull the camera back; or let the court cover more of him.
- The giant rarely gets delighted or furious (WO14): temper drifts back to calm at 0.04 a second. A dunk with 2 blocks in the run pleases him by 0.07, which drifts away in under 2 s, so reaching delightAt (-0.6) takes a burst of big style banks or a long tall stack. Boredom sours him by 0.06 a second against the 0.04 drift, so after 10 s with no bank he climbs 0.02 a second: about 37 s more to reach furyAt (0.75). In a 90 s still-player sandbox run he made 5 acts (meddles, then 2 slams). Tune by playing: drift, delightAt and furyAt are on the Giant sliders.
- Giant look changes from the study, for the game's lower camera (WO14):
  - The glove is scale 3 (the study's 5.6 covered a quarter of the screen and hid the player).
  - The reach works nearer the floor (it hovers at 4.5, not 8).
  - The raised fist rises 6 above the court, not 12, which was above the top of the view.
  - The elbow bends up and back (the study's downward elbow sank the forearm through the court floor).
  - The face's head glow is a little stronger (fainter than about 0.1, the dark eye sockets showed as straight-sided bars).
  - His eyes glow from their own texture instead of the study's point light, which would have lit the court too.
- Giant reactions the sim decides (WO14): in the run a dunk's grin waits for its style move (a slam-dunk or stomp-dunk gives delight instead); outside the run a dunk grins at once. A hit by his own fist draws no wince or laugh. "Streak reaches 10" fires on the bank whose streak is exactly 10. A near miss is a charging bumper that came within 1 unit (surface to surface) and hit nothing.
- Ramp grounding fix (WO14): the player was never grounded on a ramp. Climbing a 17° ramp rises about 2.8 units a second, and the "rising off the ground after a jump" test took that for a jump once the ramp's lip had bounced the player. Rising is now measured against the surface underneath, so on flat ground nothing changes. Found by buttons.mjs (a WO13 check that hadn't run). On a ramp the player now steers with ground grip, refills stamina and can jump and dash.
- Court check (WO12): on the bigger court the player overlaps the wall by 0.055 on the step it hits it at full speed (one physics step's contact; at radius 14 that step happened to land within 0.01). court.mjs now allows one step's travel (0.15) on impact and still requires the player to end inside.
