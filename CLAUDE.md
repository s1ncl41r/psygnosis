# Psygnosis

A 3D action-survival game with the pace and fun of basketball. Browser prototype in three.js, controller first, art fully procedural. Sinclair makes every design call; work arrives as work orders (WO1, WO2, ...).

## Pillars
Draft until Sinclair approves them. Every change is checked against these.
- Moving is fun on an empty court. Running, jumping, tackling and dunking feel good before any rule or enemy exists.
- Carrying makes you the target. The more you hold, the more the court comes for you.
- Chaos you can read. Physics and goofy defenders may surprise you, but nothing hurts you without a tell.
- Every tool has a cost you can say out loud: a cooldown or a price, in one sentence a player could repeat.
- Nothing is feedback-free. Every action gets a sound and a visible response, even in grey-box.

## Art: procedural only
- No asset files of any kind: no models, textures, images or fonts beyond the system fonts. Every shape, material and effect is code.
- Exception (WO30): generated creature models (GLB files) in `public/models/`. Everything else stays code: the eyes, the leg and stalk motion, effects and every other material.
- All colours, sizes and timings live in src/tuning/ (looks.js for the art). No magic numbers in game code.
- One material library (src/render/materials/): reuse a real material before making a new one.
- The debug "art board" (Dev build) shows every material, shape and effect at once. Anything new appears there.

## Testing rules
- While iterating: run only the checks for what you're changing.
- Full suite: once, right before a commit, for gameplay changes only. Never for docs, copy or tuning.
- Small work orders (looks, colours, copy, tuning, a tweak Sinclair judges by playing) run no checks. List what was left untested in QUESTIONS.md under "Test with the next big work order".
- A small visual change takes one close-up screenshot of the thing changed, in its key states. Look at it, describe it in the report, delete it.
- Update a check to new behaviour; never bend behaviour to fit a check.
- Never install the check browser without asking.

## Running checks
- `npm run check`: the full suite. `npm run check -- <names>`: only those.
- `SEED=n node scripts/checks/<name>.mjs` replays a failing check.

## Controller and portability
- Controller first: all input goes through src/input.js, which maps pad and keyboard to game actions. No game code reads a button directly. Dead zones, curves and rumble live in tuning.
- Built to move to an engine later: gameplay rules and tuning are plain data, the simulation never reads the renderer, and art follows the written rules in tuning.

## Determinism
- All gameplay randomness comes from seeded streams (src/rng.js), never Math.random. Looks may use their own streams.
- Physics runs on a fixed timestep, so the same seed and inputs give the same run.

## Module layers
- Imports point down only. `node scripts/cycles.mjs src` must report 0 cycles.

## Content
- Nothing is deleted. Cut content is shelved: listed in tuning as shelved, never offered, its code kept.
- Every player-facing string lives in src/i18n/en.json with `where` and `note`. Sound ids never change once they exist.

## File reads and writes
- Read files with the Read tool. Never read a file through Bash.
- Search with the Grep and Glob tools where the session has them. Where it doesn't (Claude Code on macOS and Linux leaves them out by default), search with read-only `grep` and `find` through Bash.
- Otherwise Bash is for npm, node, git -C and the checks only. Never cd.
- Write and edit with the Write and Edit tools only: no heredocs, sed, awk or shell edits.
- Simple single commands: no chaining, pipes or subshells. Long commit messages go in a file, then `git commit -F`.

## Each work order
- Commit, push, and report in plain words: the hash, what changed, what you chose where the work order left it open, and what didn't run.
