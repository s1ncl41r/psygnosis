# reference/

Behaviour and look references. Nothing in `src/` imports these files, and the checks and the cycles script ignore them. Read them to see exactly how something behaved or looked; do not copy their structure. Where one disagrees with a work order, the work order wins.

## greybox.html
The throwaway toy Sinclair played on Dec 9, 2026 and called fun. The behaviour spec for WO3.
- One file with no sim and render split, unseeded randomness and an old physics library.
- It uses three.js axes (x across, z along the court, y up). The game's sim uses x across, y along the court, z up.

## creature-lab.html
The "Psygnosis creature lab" page, as Sinclair approved it on Dec 9, 2026 ("this works for now"). The look spec for WO6.
- Four creatures: Player, Bumper, Grabber, Hugger. Their recipes are in `presets()`.
- How a creature is built from its recipe: `build()`. Materials: `gummy()` (smooth and translucent skin) and `furMat()` (fur shells).
- How it moves and emotes: `update()` (legs, antennae, eyes, arms, jelly spring, nucleus, fur lag, glow) and the expression table `EX`.
- Lighting and scene: the top of the script (key, rim, hemisphere, soft-box reflections, tone mapping, fog, blob shadows, drifting specks).
- It loads three.js r128 from a CDN. The game uses a much newer three.js, so shader chunk names and colour handling may differ.
- Its creatures wander on their own. In the game, the sim decides where they go and what state they are in.

## giant-study.html
The "Psygnosis giant study" page, study 9 (Dec 10, 2026), which Sinclair asked to bring into the game. The look and acting spec for WO14.
- The giant is a pair of huge eyes in the dark, a blur of a face behind them, and one black velvet glove on an arm that runs back to his body. There is no head geometry.
- Eyes: `scleraTexture()` and `irisTexture()` draw the textures in code; `aperture()` cuts the eye opening into the eye's own surface (upper and lower edges, slant, droop, smile arch); the eye loop at the end of `frame()` drives it.
- Face blur: the `sprite(...)` calls under "the face": soft light and shadow shapes, never solid forms.
- Acting: `MOODS` (calm, delighted, furious, bored), the reaction switch in `frame()` (each reaction's curves), the springs (shared and per eye), the blink queue (`addBlink`), pupil darts and gaze overrides.
- Glove: `gloveFS` is a signed distance field traced in a box that follows the hand (palm, five fingers, wrist, forearm, upper arm). `fingerJoints()` bends the fingers. The arm is solved from his shoulder in the frame (`UPPER`, `FORE`, the pole, the elbow).
- It is a free-standing page: its own court, camera, clock and randomness (`Math.random`-free but unseeded by the game). Its numbers are in world units of its own scene.
- It loads three.js r128 from a CDN. The game uses a much newer three.js, so shader chunk names, `linearToOutputTexel`, `gl_FragDepthEXT` and colour handling will differ.

## model-lab.html
The 'Psygnosis model lab' page (Dec 12, 2026): a generated GLB model beside the lab creatures, with the game's eyes in its sockets, leg bones found from the mesh and driven by stepping, and spring stalks. The behaviour spec for WO30. Its opening-mouth code is shelved.
