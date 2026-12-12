# Modes and switches

Every mode and variant of Psygnosis, the hash words that choose them, and what the front end writes. Keep this page current with every work order that adds or shelves a mode. (Started in WO21.)

Published pages can only take a `#hash`, so every switch is a hash word. Words combine with `+`, for example `#run+classic+grip`.

## The front end (WO21)

A page with no hash opens the front end: a menu of the modes, their variants and the options. Choosing a mode writes its words as the hash and reloads.

- `#menu` opens the front end from a link.
- The pause menu's **Front end** item clears the hash and reloads, which opens it.
- Pages with `?check` (the check harness) or `?mode=` never show it.

## Modes

| Mode | Front end name | Hash word | Notes |
|---|---|---|---|
| `sandbox` | Sandbox | `sandbox` | Every toy and creature, no rules. The sandbox bar spawns things. |
| `run` | The run (round court) | `run` | Rounds on a round court, a pick between rounds (WO16 target rounds). |
| `pitch` | The pitch | `pitch` | Attack a team's defence, end to end; a ladder of five teams (WO19-WO20). |
| `arena` | The arena (endless) | `arena` | WO24: one big round arena (radius 20), one hole, Rift rules, pickups on. No rounds, target, pick, mutations or twists; the run ends when health runs out. A bank scores spheres x (1 + 0.5 x style value) x streak. Bests saved under `psy.arena`. |

The mode button cycles sandbox, run, pitch, arena.

A mode word in the hash wins over `?mode=`.

### The arena's roster (WO24)

Creatures join over time (`rules.arena.roster`, seconds since the start). Each can be switched off or moved in the tuning panel's Arena group, so the mix can be curated.

| Creature | Joins at | Draw weight | Plays |
|---|---|---|---|
| bumper | 0 | 3 | Charges after a wind-up. Costs health. |
| grabber | 0 | 3 | Steals a sphere and runs to an exit. |
| hugger | 30 | 2 | Clings on and slows you. |
| leaper | 60 | 2 | Swats you out of the air. |
| spitter | 90 | 2 | Keeps its distance and lobs blobs: a ring shows where each lands; a direct hit costs health; a puddle slows you and stops jumps. |
| splitter | 120 | 2 | Bumps spheres off you; knocked down, it splits into two fast splitlings. |
| shielder | 150 | 2 | Blocks hits from its front and shoves carriers; go round or over it. Takes a lane post. |
| swarm | 180 | 1 | Seven mites that nibble spheres off you; any hit pops the ones it reaches. Counts as two slots. |

The base count starts at 3 and adds one every 25 s up to 12; what you carry adds more (heat) up to 16; the arena holds at most 18.

(WO25) Touch hurts in the arena (`rules.arena.touchHurts`): every creature but a grabber costs 1 health on touch, unless the touch is your attack (empty-handed dash or slam), a landing on its head, or it's dizzy. A hit scatters 4 spheres. Grabbers only scavenge loose spheres (`grabberSteals` off). A mite that touches you pops and the rest of its swarm flees. Bumpers hunt instead of taking posts (`bumpersHunt`). All three switches off is the WO24 arena; they're checkboxes in the Arena group.

## Shelved modes

Not on the front end or the mode button; their code and tuning are kept.

| Mode | Hash word | Notes |
|---|---|---|
| `down` | `down` | Downward (WO21, shelved in WO23): dunk through the floor; go deeper. The player is drawn as a bomb here (WO22, `looks.down.playerRecipe`). Its own rule stays with it: a slam while carrying is never disarmed. |
| `endless` | none; `?mode=endless` | The old run rules from WO3: one endless round, health, heat. |

## Shelved looks

| Look | Hash word | Notes |
|---|---|---|
| The clay look (WO27–28) | `clay` | Plasticine creatures with stepped poses, craft effects, and its own Clay tuning group. Sinclair: everything looks like it's sliding around; not an improvement. Still on the front end's Look row. |

## Controls (WO23)

`feel.controls` is `'x'`: the jump button jumps; in the air a press slams, or double-jumps if one is left. (WO25) The charged jump is shelved (`feel.chargeJump.on` false; a checkbox in Feel brings back hold-to-charge). The old slam button (pad east, K) is now shoot: hold to aim at the hole, release to launch; it needs spheres. It is still "back" on menus. `'split'` (WO12-22: slam and charge on east / K) is shelved, and the tuning panel's Feel group can switch to it for comparison.

## Variants

The first variant of each mode is its default and writes no word.

| Mode | Variant | Word | What it is |
|---|---|---|---|
| run | Rift rules | (default) | WO17-WO18: carrying disarms you, the defence takes posts round the hole, dunks count big. |
| run | Classic | `classic` | The WO16 game without Rift rules. |
| run | Timed with the shop | `timed` | The shelved WO8-WO9 loop: a round timer, the buzzer, the home panel and its shop. |
| pitch | Three touches | (default) | WO20: three touches and one score, medals by load. |
| pitch | Trips and a clock | `trips` | WO19: trips, a match clock, five health, a score to beat. |

## Options (every mode)

| Option | Values | Word |
|---|---|---|
| Movement | Momentum (default) / Grip | `grip` |
| Giant | Off (default) / On | `giant` (shelved in WO15: brings him back with his lower camera) |
| Look | Gummy (default) / Clay | `clay` (WO27-28, shelved in WO29). `gummy`, WO27's word for gummy, still works and means the default. |

## Other words

| Word | What it does |
|---|---|
| `dev` | Opens the Dev input screen and the tuning panel. |
| `artboard` (or `?artboard`) | Shows the art board instead of the game. |
| `momentum` | Momentum movement. It is the default since WO17, so this changes nothing unless the tuning says grip. |

## Query parameters (checks and tools)

| Parameter | What it does |
|---|---|
| `?check` | Installs the check hook (`window.__psy`) and holds real time. Skips the front end. |
| `?seed=n` | The world's seed (default 1). |
| `?scene=empty` | An empty court for checks. |
| `?mode=run` / `pitch` / `arena` / `down` / `endless` | Starts in that mode when the hash names none. |
| `?team=<id>` | The pitch's team. |
