# reference/

`greybox.html` is the throwaway toy Sinclair played on Dec 9, 2026 and called fun. It is a behaviour reference only.

- Read it to see exactly how something behaved: defender rules, the loot stack, bank and dunk, sounds, numbers.
- Do not copy its structure. It is one file with no sim and render split, unseeded randomness and an old physics library.
- It is not part of the game: nothing in `src/` imports it, and the checks and the cycles script ignore it.
- It uses three.js axes (x across, z along the court, y up). The game's sim uses x across, y along the court, z up.
- Where it disagrees with a work order, the work order wins.
