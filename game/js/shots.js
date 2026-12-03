// shots.js — Deterministic screenshot staging for ROVING FLAG GP.
//
// Each shot scripts the pure sim (createSim / stepSim only, the same calls
// the gameplay tests use) into one frozen, readable frame. Nothing here
// draws; nothing here fakes a state the sim cannot reach — every number is
// a real sim value, so the shot is a true render of the game's own code.
// The view is the whole track, so there is no camera to place.
//
// Shot list (the first by name is the cover — it must be the densest frame):
//   01-roving-flag — LAP 3/3, the player flat out on nitro (214 km/h),
//                    the pill reading FINISH → GATE 3, the chequered
//                    gantry waiting at Harbour Exit.
//   02-start       — the grid at GO: five cars, lights out, Gate 1 ahead.
//   03-slipstream  — LAP 2, the player tucked in a rival's draft into the
//                    Harbour Hairpin, nitro full, FINISH MOVED → GATE 2.
//   04-finish      — the player across Gate 3, FINISH banner + standings.
import { createSim, startRace, stepSim, aiInput, positions } from './sim.js';
import { GATES } from './config.js';

export const SHOT_NAMES = ['01-roving-flag', '02-start', '03-slipstream', '04-finish'];

// The shot driver: the AI brain, plus nitro whenever the meter is FULL
// (or a burn is latched). Firing a partial meter burns the charge faster
// than drafting refills it, so the player never reached nitro top speed
// (staging probe, 3 Dec). The latch mirrors aiInput's: a burn that has
// started continues while the road stays fast. `agg` is the pace: 1.15
// keeps the player in the pack (drafting charges the meter — the cover
// needs it), 1.25 wins the race (the finish shot needs it).
function shotDrive(sim, car, agg = 1.15) {
  const inp = aiInput(sim, car, agg);
  if ((car.nitro >= 95 || car.nitroLatch) && car.speed > 90 && !car.offTrack) inp.nitro = true;
  return inp;
}

// Step the sim with the given driver until the predicate holds, the race
// ends, or the cap is hit. Returns the ticks driven.
function driveUntil(sim, pred, maxTicks, drive) {
  let n = 0;
  while (n < maxTicks && !pred(sim) && !sim.player.finished) {
    stepSim(sim, drive(sim, sim.player));
    n += 1;
  }
  return n;
}

// Shot 1 (cover): LAP 3, flat out on nitro.
function stageCover(sim) {
  startRace(sim);
  driveUntil(sim, (s) => s.player.lap === 2 && s.player.speed >= 200, 9000, shotDrive);
  return sim;
}

// Shot 2: the grid at GO — a few ticks past the lights so the cars are
// visibly launching. The player launches too: stepping with no input leaves
// COMET parked while the AI pulls away (staging probe, 3 Dec).
function stageStart(sim) {
  startRace(sim);
  for (let i = 0; i < 180; i++) stepSim(sim, {});
  for (let i = 0; i < 20; i++) stepSim(sim, shotDrive(sim, sim.player));
  return sim;
}

// Shot 3: LAP 2, drafting into the hairpin, nitro full, banner up.
// Plain aiInput here — the nitro-override driver pulls clear of the pack
// and never drafts.
function stageSlipstream(sim) {
  startRace(sim);
  driveUntil(
    sim,
    (s) => s.player.lap === 1 && s.player.slip && s.player.nitro > 80
      && s.tick - s.player.lapStartTick < 180,
    9000,
    (s, c) => aiInput(s, c),
  );
  return sim;
}

// Shot 4: across Gate 3, race over. The hotter driver (1.25) wins it.
function stageFinish(sim) {
  startRace(sim);
  driveUntil(sim, (s) => s.player.finished, 9000, (s, c) => shotDrive(s, c, 1.25));
  return sim;
}

export function applyShot(sim, name) {
  switch (name) {
    case '01-roving-flag': stageCover(sim); break;
    case '02-start': stageStart(sim); break;
    case '03-slipstream': stageSlipstream(sim); break;
    case '04-finish': stageFinish(sim); break;
    default: throw new Error(`unknown shot: ${name}`);
  }
  return { name };
}

// One-line state summary for the staging probe (work/stage-shots.mjs).
export function shotSummary(sim) {
  const p = sim.player;
  const pos = positions(sim);
  return {
    state: sim.state,
    tick: sim.tick,
    lap: p.lap + 1,
    lapDist: Math.round(p.lapDist),
    gate: sim.finishGate + 1,
    speed: Math.round(p.speed),
    kmh: Math.round(p.speed * 1.044),
    place: pos.indexOf(p) + 1,
    nitro: Math.round(p.nitro),
    slip: p.slip,
    finished: p.finished,
    offTrack: p.offTrack,
  };
}
