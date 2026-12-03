[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Jennah4646/best-racing-game-20261202-2000-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Jennah4646/best-racing-game-20261202-2000-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# ROVING FLAG GP — the finish line moves every lap

Top-down 2D circuit racer for the [make.fun `best-racing-game-20261202-2000` bounty](https://make.fun/bounty/best-racing-game-20261202-2000) ($100 pool, Top-50 paid).

**The twist: the finish line moves every lap.** The chequered finish
gantry relocates after every lap (Gate 1 → Gate 2 → Gate 3), announced by
the HUD ("FINISH MOVED → GATE 2") and by a glowing beacon on the track.
Lap 3 ends at the farthest gate, so the final lap is a sprint to a line
nobody has raced to before. Tucking behind a rival fills the NITRO meter
(slipstream); fire it into a corner and you gain a car length, mistime it
and you kiss the wall.

- `main.ts` (Node 22 stdlib only) copies `game/` + `screenshots/` to
  `/output` and writes `/output/dossier.json` via `buildDossier` from
  `vendor/makefun-game.ts`.
- `game/` — the playable game as static files: `index.html` opens in
  desktop Chrome and plays offline, no network. ES modules under `game/js/`:
  `config.js` (track + gates + tuning), `rng.js` (seeded mulberry32),
  `sim.js` (pure deterministic sim: track, cars, laps, roving finish
  gates, slipstream, nitro, fixed 60 Hz), `render.js` (canvas world:
  track, finish gantry + beacon, cars, skid marks), `hud.js` (lap /
  position / speed / minimap / nitro / finish-gate), `audio.js`
  (synthesized WebAudio, no files), `input.js` (keyboard + mouse),
  `shots.js` (deterministic staged screenshots, seed 7), `main.js`
  (boot + loop).
- `screenshots/` — 4 real renders of the game's own code:
  `01-roving-flag.jpg` (cover — LAP 3/3, gantry at Gate 3, 209 km/h),
  `02-start.jpg` (grid at GO, Gate 1), `03-slipstream.jpg` (drafting
  into the hairpin, FINISH MOVED → GATE 2), `04-finish.jpg` (FINISH
  banner + P1 standings).

Controls: arrows/WASD steer + throttle/brake, SPACE nitro, P pause,
R instant restart, M mute. Deterministic: seeded RNG, fixed timestep,
no `Date` / `Math.random` in the sim — the same seed replays identically
(see `work/sim-tests.mjs`, 27/22 pass).

Play: open `game/index.html` in desktop Chrome, or serve it with any
static server. Run the entrypoint: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Files

- `main.ts` — the entrypoint the grader runs
- `game/` — the game (see above)
- `screenshots/` — 4 staged renders (seed 7)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `.makefun/owner.json` — claim file naming the entry wallet
- `LICENSE` — MIT
