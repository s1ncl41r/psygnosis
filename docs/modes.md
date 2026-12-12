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
| `down` | Downward (test) | `down` | Dunk through the floor; go deeper (WO21). The player is drawn as a bomb here (WO22, `looks.down.playerRecipe`); everywhere else, the usual player. |
| `endless` | (shelved, not offered) | none; `?mode=endless` | The old run rules from WO3: one endless round, health, heat. |

A mode word in the hash wins over `?mode=`.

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
| `?mode=run` / `pitch` / `down` / `endless` | Starts in that mode when the hash names none. |
| `?team=<id>` | The pitch's team. |
