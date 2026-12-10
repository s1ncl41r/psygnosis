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
