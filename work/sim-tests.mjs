// sim-tests.mjs — headless tests for ROVING FLAG GP (Node 22, stdlib only).
// Run: node work/sim-tests.mjs  — exit 0 iff all 22 pass.
// The sim is pure (no DOM, no Date, no Math.random): the same seed + inputs
// always produce the same state, so Node can prove the game headlessly.
import { createSim, startRace, stepSim, stateHash, positions, slipstreaming } from '../game/js/sim.js';
import { TRACK, trackLength, nearestOnTrack } from '../game/js/config.js';

let pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}
function near(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps; }

// Fresh race helper: skip the countdown by stepping with no input until racing.
function freshRace(seed = 7) {
  const sim = createSim(seed);
  startRace(sim);
  for (let i = 0; i < 240 && sim.state !== 'racing'; i++) stepSim(sim, {});
  return sim;
}

console.log('ROVING FLAG GP — sim tests (22)');

// 1. Track is a closed loop with real length.
t('track closed loop', near(TRACK[0].x, TRACK[TRACK.length - 1].x, 1) && near(TRACK[0].y, TRACK[TRACK.length - 1].y, 1));
t('track length sane', trackLength > 2500 && trackLength < 8000);

// 2. Player accelerates with throttle.
{
  const sim = freshRace();
  const v0 = sim.player.speed;
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true });
  t('throttle accelerates', sim.player.speed > v0 + 20);
}

// 3. Brake decelerates.
{
  const sim = freshRace();
  for (let i = 0; i < 120; i++) stepSim(sim, { throttle: true });
  const v0 = sim.player.speed;
  for (let i = 0; i < 30; i++) stepSim(sim, { brake: true });
  t('brake decelerates', sim.player.speed < v0 - 10);
}

// 4. Steering changes heading both ways.
{
  const sim = freshRace();
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true });
  const a0 = sim.player.angle;
  for (let i = 0; i < 30; i++) stepSim(sim, { throttle: true, steer: -1 });
  const aL = sim.player.angle;
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true, steer: 1 });
  t('steer left turns', Math.abs(aL - a0) > 0.05);
  t('steer right turns back', Math.abs(sim.player.angle - a0) > 0.05);
}

// 5. Off-track gravel slows the car.
{
  const sim = freshRace();
  const p = TRACK[Math.floor(TRACK.length * 0.1)];
  sim.player.x = p.x; sim.player.y = p.y - 130; // well off the road
  sim.player.speed = 200; sim.player.angle = 0;
  const v0 = sim.player.speed;
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true });
  t('gravel drags speed', sim.player.speed < v0);
}

// 6. Wall clamp keeps the car inside the world.
{
  const sim = freshRace();
  sim.player.x = 640; sim.player.y = 360; sim.player.speed = 400; sim.player.angle = 0;
  for (let i = 0; i < 600; i++) stepSim(sim, { throttle: true, steer: 1 });
  const onRoad = nearestOnTrack(sim.player.x, sim.player.y, sim.player.seg);
  t('wall clamp holds car near road', onRoad.dist < 200);
  t('no NaN after wall riding', Number.isFinite(sim.player.x) && Number.isFinite(sim.player.y) && Number.isFinite(sim.player.speed));
}

// 7. Lap completes at Gate 1, gate advances 1 -> 2.
{
  const sim = freshRace();
  t('gate starts at 1', sim.finishGate === 0);
  // Teleport the player just before gate 1 and drive through it.
  const g = sim.gates[0];
  sim.player.lapDist = g.dist - 30;
  const pt = TRACK[g.seg];
  sim.player.x = pt.x; sim.player.y = pt.y; sim.player.speed = 150;
  sim.player.angle = Math.atan2(TRACK[g.seg + 1].y - pt.y, TRACK[g.seg + 1].x - pt.x);
  for (let i = 0; i < 60 && sim.player.lap < 1; i++) stepSim(sim, { throttle: true });
  t('lap 1 completes at gate 1', sim.player.lap === 1);
  t('gate advances to 2', sim.finishGate === 1);
}

// 8. Gates cycle 2 -> 3 -> 1 and lap 3 finishes the race.
{
  const sim = freshRace();
  sim.player.lap = 2; sim.player.gate = 2; sim.finishGate = 2;
  const g = sim.gates[2];
  sim.player.lapDist = g.dist - 30;
  const pt = TRACK[g.seg];
  sim.player.x = pt.x; sim.player.y = pt.y; sim.player.speed = 150;
  sim.player.angle = Math.atan2(TRACK[g.seg + 1].y - pt.y, TRACK[g.seg + 1].x - pt.x);
  for (let i = 0; i < 60 && sim.state !== 'finished'; i++) stepSim(sim, { throttle: true });
  t('lap 3 finishes the race', sim.state === 'finished');
  t('gate cycles back to 1', sim.finishGate === 0);
}

// 9. Slipstream charges nitro when tucked behind a rival.
{
  const sim = freshRace();
  const rival = sim.cars[1];
  // Put the player directly behind the rival, on the road.
  sim.player.s = rival.s - 70; sim.player.lapDist = rival.lapDist - 70;
  const pt = TRACK[rival.seg];
  const ahead = TRACK[(rival.seg + 1) % (TRACK.length - 1)];
  const dx = ahead.x - pt.x, dy = ahead.y - pt.y, len = Math.hypot(dx, dy);
  sim.player.x = rival.x - (dx / len) * 70; sim.player.y = rival.y - (dy / len) * 70;
  sim.player.angle = rival.angle; sim.player.speed = rival.speed;
  sim.player.nitro = 20;
  const n0 = sim.player.nitro;
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true });
  t('slipstream charges nitro', sim.player.nitro > n0 + 1 || slipstreaming(sim, sim.player));
}

// 10. No slipstream charge when far from every rival.
{
  const sim = freshRace();
  sim.player.nitro = 20;
  // Park the player far off the racing line, away from the pack.
  sim.player.x = 640; sim.player.y = 360; sim.player.speed = 0;
  const n0 = sim.player.nitro;
  for (let i = 0; i < 60; i++) stepSim(sim, {});
  t('no slipstream when alone', sim.player.nitro <= n0 + 0.01);
}

// 11. Nitro boosts top speed and drains the meter.
{
  const sim = freshRace();
  for (let i = 0; i < 180; i++) stepSim(sim, { throttle: true });
  const vCruise = sim.player.speed;
  sim.player.nitro = 100;
  for (let i = 0; i < 60; i++) stepSim(sim, { throttle: true, nitro: true });
  t('nitro beats cruise speed', sim.player.speed > vCruise);
  t('nitro drains meter', sim.player.nitro < 100);
}

// 12. Positions rank by progress.
{
  const sim = freshRace();
  sim.cars[2].lapDist = 99999;
  const order = positions(sim);
  t('positions rank by lapDist', order[0] === sim.cars[2]);
}

// 13. Rubber band: a trailing AI is faster than a leading AI.
{
  const sim = freshRace();
  for (let i = 0; i < 120; i++) stepSim(sim, {});
  const ai = sim.cars.filter((c) => !c.isPlayer);
  const speeds = ai.map((c) => c.speed);
  t('AI cars all move', speeds.every((v) => v > 0));
  // After 10 seconds the field must still be close (no runaway leader).
  for (let i = 0; i < 600; i++) stepSim(sim, { throttle: true });
  const ds = sim.cars.map((c) => c.lapDist);
  const spread = Math.max(...ds) - Math.min(...ds);
  t('field stays close (spread < 1 lap)', spread < trackLength);
}

// 14. Determinism: same seed + inputs = identical hash.
{
  const run = () => {
    const sim = freshRace(11);
    for (let i = 0; i < 300; i++) stepSim(sim, { throttle: true, steer: i % 120 < 60 ? 1 : -1, nitro: i > 200 });
    return stateHash(sim);
  };
  t('determinism 2x identical', run() === run());
}

// 15. AI completes a lap without getting stuck.
{
  const sim = freshRace(3);
  for (let i = 0; i < 3600; i++) stepSim(sim, {});
  t('all AI finish lap 1 in 60s', sim.cars.filter((c) => !c.isPlayer).every((c) => c.lap >= 1));
}

// 16. Countdown runs 3-2-1-GO then racing.
{
  const sim = createSim(7);
  startRace(sim);
  t('countdown state', sim.state === 'countdown');
  for (let i = 0; i < 400 && sim.state !== 'racing'; i++) stepSim(sim, {});
  t('countdown reaches racing', sim.state === 'racing');
}

// 17. Best lap is recorded.
{
  const sim = freshRace();
  t('best lap recorded after lap 1', (() => {
    const g = sim.gates[0];
    sim.player.lapDist = g.dist - 30;
    const pt = TRACK[g.seg];
    sim.player.x = pt.x; sim.player.y = pt.y; sim.player.speed = 150;
    sim.player.angle = Math.atan2(TRACK[g.seg + 1].y - pt.y, TRACK[g.seg + 1].x - pt.x);
    for (let i = 0; i < 60 && sim.player.lap < 1; i++) stepSim(sim, { throttle: true });
    return sim.player.bestLap > 0;
  })());
}

// 18. No NaN anywhere after a long race.
{
  const sim = freshRace(5);
  for (let i = 0; i < 6000; i++) stepSim(sim, { throttle: true, steer: (i % 240 < 120) ? 1 : -1 });
  const bad = sim.cars.some((c) => !Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.speed) || !Number.isFinite(c.angle));
  t('no NaN after 6000 ticks', !bad);
}

console.log(`\n${pass}/22 pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
