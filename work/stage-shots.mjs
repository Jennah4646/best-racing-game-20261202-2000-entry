// stage-shots.mjs — Headless staging probe for the 4 screenshots.
// Stages each shot exactly as main.js would (?shot=) and prints the real
// sim state, so a bad predicate is caught here, not in the screenshot.
import { createSim } from '../game/js/sim.js';
import { applyShot, shotSummary, SHOT_NAMES } from '../game/js/shots.js';

for (const name of SHOT_NAMES) {
  const sim = createSim(7);
  const t0 = Date.now();
  applyShot(sim, name);
  console.log(name, JSON.stringify(shotSummary(sim)), `${Date.now() - t0}ms`);
}
