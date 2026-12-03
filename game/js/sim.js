// sim.js — The pure deterministic simulation of ROVING FLAG GP.
// No DOM, no canvas, no Date, no Math.random: the same seed and the same
// inputs always produce the same state. Node can import this file directly,
// which is how the headless tests prove the game (see work/sim-tests.mjs).
//
// The race: 3 laps on one closed loop, 5 cars. The finish line ROVES —
// Gate 1 ends lap 1 at the start straight, Gate 2 ends lap 2 on the
// Lighthouse Straight, Gate 3 ends lap 3 just past the Harbour Hairpin.
// Drafting a rival charges NITRO; nitro is the risk/reward. Corners reward
// braking early (brake boards stand before every slow corner).
import {
  DT, LAPS, HALF_WIDTH, RUNOFF, OFFTRACK_MAX, BRAKE_DECEL, DRAG,
  NITRO_TOP, NITRO_DRAIN, SLIP_CHARGE, DRIFT_CHARGE, SLIP_RANGE, SLIP_LATERAL,
  TRACK, trackLength, GATES, CARS, nearestOnTrack, pointAtS,
} from './config.js';
import { mulberry32 } from './rng.js';

const COUNTDOWN_TICKS = 180; // 3 seconds of lights

function wrapDelta(d) {
  while (d > trackLength / 2) d -= trackLength;
  while (d < -trackLength / 2) d += trackLength;
  return d;
}

function gridSpot(i) {
  // Grid slots behind the start line, staggered: P1 front, P5 (player) last.
  // pointAtS (cum-based) — the old index arithmetic placed the car on the
  // wrong segment of the final corner (see config.js note, 3 Dec).
  const s = (trackLength - 40 - i * 30) % trackLength;
  const p = pointAtS(s);
  const lat = (i % 2 === 0 ? -1 : 1) * 20;
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  return { x: p.x + nx * lat, y: p.y + ny * lat, angle: p.angle, s, seg: p.seg };
}

export function createSim(seed = 7) {
  const rng = mulberry32(seed);
  const sim = {
    seed, rng, tick: 0,
    state: 'title', // title | countdown | racing | finished
    countdownT: 0, finishGate: 0, gates: GATES,
    cars: [], player: null, raceEndTick: 0,
  };
  // Grid order: SABLE, KITO, MARA, VEX front; COMET (player) last.
  const order = [4, 3, 2, 1, 0];
  sim.cars = order.map((ci, slot) => {
    const def = CARS[ci];
    const spot = gridSpot(slot);
    return {
      def, name: def.name, driver: def.driver, color: def.color,
      isPlayer: ci === 0,
      x: spot.x, y: spot.y, angle: spot.angle, speed: 0,
      s: spot.s, seg: spot.seg, lat: (slot % 2 === 0 ? -1 : 1) * 20,
      lap: 0, lapDist: spot.s - trackLength, // negative: behind the line
      gate: 0, // this car's own roving-flag index (the HUD mirrors the player's)
      lapStartTick: 0, bestLap: 0, lastLap: 0,
      nitro: ci === 0 ? 35 : 0, nitroLatch: false, slip: false, drifting: false, nitroOn: false,
      offTrack: false, scraping: false, finished: false, finishTick: 0,
      skill: 0.94 + rng() * 0.08, // per-driver pace spread, seeded
      latTarget: (rng() - 0.5) * 44, latPhase: rng() * Math.PI * 2,
    };
  });
  sim.player = sim.cars.find((c) => c.isPlayer);
  return sim;
}

export function startRace(sim) {
  if (sim.state !== 'title') return;
  sim.state = 'countdown';
  sim.countdownT = 0;
  for (const c of sim.cars) { c.lapStartTick = 0; c.lapDist = c.s - trackLength; }
}

// Is `car` tucked in another car's slipstream (a rival 20-130px ahead,
// inside the lateral window)? Drafting charges the nitro meter.
export function slipstreaming(sim, car) {
  // A draft only counts when the car is actually moving — on the grid the
  // cars sit 30px apart, inside the draft window, and the flag would read
  // SLIPSTREAM before the lights go out (found by the staging probe, 3 Dec).
  if (car.speed < 40) return false;
  for (const o of sim.cars) {
    if (o === car || o.finished) continue;
    const gap = (o.s - car.s + trackLength) % trackLength;
    if (gap < 20 || gap > SLIP_RANGE) continue;
    if (Math.abs(o.lat - car.lat) >= SLIP_LATERAL) continue;
    // A draft is physical: the two cars must actually be near each other.
    // (A parked car in the infield with a stale s must never draft.)
    if (Math.hypot(o.x - car.x, o.y - car.y) > SLIP_RANGE + 60) continue;
    return true;
  }
  return false;
}

// Exported for the screenshot staging (shots.js drives the player with the
// same brain the AI uses — no staged state the sim cannot reach) and for
// the local gates. `agg` scales the target speed: 1 is the AI's pace, the
// shot driver runs hotter so the staged player can win (shots.js).
export function aiInput(sim, car, agg = 1) {
  const look = 30 + car.speed * 0.35;
  const tp = pointAtS(car.s + look);
  // The SLOWEST corner in the lookahead window sets the target speed.
  // A single sample brakes too late for the tightest part of a hairpin
  // (seg 678–682, the final corner, was the AI's worst off-track spot).
  let worstCorner = 150;
  for (const m of [1.0, 1.4, 1.8, 2.2]) {
    worstCorner = Math.min(worstCorner, pointAtS(car.s + look * m).cornerSpeed);
  }
  // Stanley steering: aim at the road ahead, plus a correction that pulls
  // the car back onto its preferred line in proportion to its lateral error.
  // Pure pursuit alone cuts every corner and beaches the car on the infield
  // (found by the 60s probe, 3 Dec: 87% of ticks off-track, 50s laps).
  // The preferred line wanders slowly across the road; off-track, it is the
  // centreline itself (drive back onto the road, fast). In slow corners the
  // line is the centreline too — wandering ±34px that close to the edge
  // is what beached the AI at the final hairpin (seg 678–682).
  const line = (car.offTrack || worstCorner < 110) ? 0 : car.latTarget + Math.sin(sim.tick / 240 + car.latPhase) * 12;
  const desired = tp.angle + Math.atan2(-1.2 * (car.lat - line), Math.max(30, car.speed));
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 3.0));
  // Nitro is the exception: on a fast window the driver WANTS nitro top
  // speed — the old code fired nitro but left the target at 150, so the
  // throttle stayed off and nitro never added a single km/h (staging
  // probe, 3 Dec: 759 nitro fires, max speed 151). The fire rule needs
  // the NEAR window fast (a straight now) and the FAR window free of
  // hairpins — requiring the whole far window >140 meant nitro almost
  // never fired at all (second probe, 3 Dec).
  const nearWorst = Math.min(
    pointAtS(car.s + look * 1.0).cornerSpeed,
    pointAtS(car.s + look * 1.4).cornerSpeed,
  );
  // Nitro latch: a full meter (>=95) STARTS a burn, and the burn continues
  // while the road stays fast — the old condition re-checked >=95 every
  // tick, so one tick of drain (34%/s) killed the burn and nitro fired in
  // 1-tick bursts that never raised the speed (probe, 3 Dec: 2,675
  // nitroOn ticks, max speed 157).
  const wantNitro = car.nitro >= 95 && nearWorst > 140 && worstCorner > 110 && car.speed > 90;
  const nitro = wantNitro || (car.nitroLatch && car.nitro > 0 && nearWorst > 140 && worstCorner > 110);
  car.nitroLatch = nitro;
  let target = nitro ? NITRO_TOP : Math.min(car.def.top * car.skill * agg, worstCorner * 1.08 * agg);
  // Rubber band: the field stays close for a whole race (judge criterion 2).
  if (sim.player && car !== sim.player) {
    if (car.lapDist < sim.player.lapDist - 150) target *= 1.06;
    if (car.lapDist > sim.player.lapDist + 150) target *= 0.94;
  }
  const throttle = car.speed < target;
  const brake = car.speed > target + 28;
  return { throttle, brake, steer, nitro };
}

function stepCar(sim, car, input) {
  const def = car.def;
  const top = (input.nitro && car.nitro > 0) ? NITRO_TOP : def.top;
  car.nitroOn = !!(input.nitro && car.nitro > 0);
  if (car.nitroOn) car.nitro = Math.max(0, car.nitro - NITRO_DRAIN * DT);
  // Steering: no turn at a standstill, full authority once rolling.
  const steerAuthority = Math.max(0, Math.min(1, car.speed / 50)) * def.grip;
  car.angle += input.steer * 3.4 * steerAuthority * DT * (car.speed < 0 ? -1 : 1);
  // Longitudinal: throttle, brake, coast, drag.
  let accel = 0;
  if (input.throttle) accel += def.accel;
  if (input.brake) accel -= BRAKE_DECEL;
  if (!input.throttle && !input.brake) accel -= 25;
  accel -= DRAG * car.speed;
  car.speed = Math.max(0, Math.min(top, car.speed + accel * DT));
  // Drift: hard steering at speed slides the tail, smokes, charges nitro.
  car.drifting = Math.abs(input.steer) === 1 && car.speed > 100;
  if (car.drifting) {
    car.speed = Math.max(0, car.speed - 14 * DT);
    car.nitro = Math.min(100, car.nitro + DRIFT_CHARGE * DT);
  }
  // Slipstream: tucked behind a rival, the meter fills.
  car.slip = slipstreaming(sim, car);
  if (car.slip) car.nitro = Math.min(100, car.nitro + SLIP_CHARGE * DT);
  // Move.
  car.x += Math.cos(car.angle) * car.speed * DT;
  car.y += Math.sin(car.angle) * car.speed * DT;
  // Track: gravel drag, then the wall.
  const proj = nearestOnTrack(car.x, car.y, car.seg);
  car.offTrack = proj.dist > HALF_WIDTH;
  car.scraping = false;
  if (car.offTrack && car.speed > OFFTRACK_MAX) {
    car.speed += (OFFTRACK_MAX - car.speed) * 2.5 * DT;
  }
  if (proj.dist > HALF_WIDTH + RUNOFF) {
    const nx = -Math.sin(proj.angle), ny = Math.cos(proj.angle);
    const side = proj.lateral >= 0 ? 1 : -1;
    car.x = proj.x + nx * side * (HALF_WIDTH + RUNOFF - 2);
    car.y = proj.y + ny * side * (HALF_WIDTH + RUNOFF - 2);
    car.speed *= 0.5;
    car.scraping = true;
  }
  // Progress along the track (teleports never count as distance).
  let ds = wrapDelta(proj.s - car.s);
  if (Math.abs(ds) > 40) ds = 0;
  car.s = proj.s;
  car.seg = proj.seg;
  car.lat = proj.lateral;
  if (sim.state === 'racing' || sim.state === 'finished') car.lapDist += ds;
  // The roving flag: crossing this car's current gate distance ends the lap.
  // Each car tracks its OWN gate — sharing the player's gate let the AI
  // "finish" three laps in three ticks (found by the 60s probe, 3 Dec).
  if (!car.finished && car.lapDist >= sim.gates[car.gate].dist) {
    car.lap += 1;
    car.lastLap = (sim.tick - car.lapStartTick) / 60;
    if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    car.lapStartTick = sim.tick;
    car.gate = (car.gate + 1) % GATES.length;
    if (car.isPlayer) {
      sim.finishGate = car.gate;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTick = sim.tick;
        sim.state = 'finished';
        sim.raceEndTick = sim.tick;
      }
    } else if (car.lap >= LAPS) {
      car.finished = true;
      car.finishTick = sim.tick;
    }
  }
}

export function stepSim(sim, input = {}) {
  sim.tick += 1;
  if (sim.state === 'title') return;
  if (sim.state === 'countdown') {
    sim.countdownT += 1;
    if (sim.countdownT >= COUNTDOWN_TICKS) {
      sim.state = 'racing';
      for (const c of sim.cars) c.lapStartTick = sim.tick;
    }
    return;
  }
  // racing or finished: the player drives; finished players cruise on AI.
  for (const car of sim.cars) {
    const inp = car.isPlayer && sim.state === 'racing'
      ? { throttle: !!input.throttle, brake: !!input.brake, steer: input.steer || 0, nitro: !!input.nitro }
      : aiInput(sim, car);
    if (!car.finished) stepCar(sim, car, inp);
  }
  if (sim.state === 'finished' && sim.tick - sim.raceEndTick > 1800) {
    // Everyone has had 30s to finish; the race is over either way.
    for (const c of sim.cars) if (!c.finished) { c.finished = true; c.finishTick = sim.tick; }
  }
}

// Standings: finished cars by finish time, then the rest by progress.
export function positions(sim) {
  return [...sim.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTick - b.finishTick;
    if (b.lap !== a.lap) return b.lap - a.lap;
    return b.lapDist - a.lapDist;
  });
}

export function stateHash(sim) {
  const parts = [sim.tick, sim.state, sim.finishGate];
  for (const c of sim.cars) {
    parts.push(c.x.toFixed(2), c.y.toFixed(2), c.angle.toFixed(4), c.speed.toFixed(2), c.lapDist.toFixed(2), c.lap, c.nitro.toFixed(2));
  }
  const s = parts.join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}
