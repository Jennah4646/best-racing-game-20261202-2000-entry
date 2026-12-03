// render.js — The picture of ROVING FLAG GP.
//
// Top-down, whole track visible: the 1280x720 view IS the world, no camera.
// Everything is drawn from the sim state, so the picture and the physics
// can never drift. Scenery is placed once from a fixed seed — deterministic
// across runs, and the screenshot frames are pixel-identical every time.
import {
  WORLD_W, WORLD_H, TRACK, trackLength, GATES, BRAKE_BOARDS, HALF_WIDTH,
  PALETTE,
} from './config.js';
import { mulberry32 } from './rng.js';

// --- Deterministic scenery (seed 99, placed once at load) ------------------
// Trees and bushes live in the infield and outside the loop, never on the
// road: each candidate is rejected if any sampled track point is near it.
const TREES = [];
const BUSHES = [];
{
  const rng = mulberry32(99);
  const nearTrack = (x, y, d) => {
    for (let i = 0; i < TRACK.length; i += 3) {
      const dx = TRACK[i].x - x, dy = TRACK[i].y - y;
      if (dx * dx + dy * dy < d * d) return true;
    }
    return false;
  };
  let guard = 0;
  while (TREES.length < 46 && guard++ < 800) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    if (nearTrack(x, y, 95)) continue;
    // Keep the lake clear.
    const ldx = x - 850, ldy = y - 420;
    if (ldx * ldx / (150 * 150) + ldy * ldy / (85 * 85) < 1.2) continue;
    TREES.push({ x, y, r: 9 + rng() * 9, shade: rng() });
  }
  guard = 0;
  while (BUSHES.length < 70 && guard++ < 800) {
    const x = 40 + rng() * (WORLD_W - 80);
    const y = 40 + rng() * (WORLD_H - 80);
    if (nearTrack(x, y, 88)) continue;
    BUSHES.push({ x, y, r: 3 + rng() * 4 });
  }
}

const CORNER_LABELS = [
  { x: 265, y: 525, text: 'HARBOUR HAIRPIN' },
  { x: 700, y: 305, text: 'THE ESSES' },
  { x: 500, y: 205, text: 'LIGHTHOUSE STRAIGHT' },
  { x: 1010, y: 435, text: 'CLIFF SWEEPER' },
];

function trackPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(TRACK[0].x, TRACK[0].y);
  for (let i = 1; i < TRACK.length; i++) ctx.lineTo(TRACK[i].x, TRACK[i].y);
  ctx.closePath();
}

function drawGrass(ctx) {
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Mow stripes: alternating bands, subtle enough to read as grass.
  ctx.fillStyle = PALETTE.grassDark;
  for (let x = 0; x < WORLD_W; x += 160) ctx.fillRect(x, 0, 80, WORLD_H);
  // The lake, inside the loop.
  ctx.fillStyle = PALETTE.lakeDeep;
  ctx.beginPath(); ctx.ellipse(850, 420, 150, 85, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.lake;
  ctx.beginPath(); ctx.ellipse(850, 420, 138, 74, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.ellipse(810, 395, 52, 18, 0.15, 0, Math.PI * 2); ctx.fill();
  // Sand trap beside the hairpin.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(255, 470, 42, 26, -0.4, 0, Math.PI * 2); ctx.fill();
  // Bushes, then trees.
  ctx.fillStyle = 'rgba(60,120,50,0.55)';
  for (const b of BUSHES) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
  for (const t of TREES) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.shade > 0.5 ? '#2f6b2a' : '#3a7d33';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2); ctx.fill();
  }
  // Grandstand along the start straight, outside the loop.
  ctx.fillStyle = '#5b6470';
  ctx.fillRect(300, 662, 240, 26);
  ctx.fillStyle = '#39404c';
  for (let x = 308; x < 532; x += 18) ctx.fillRect(x, 666, 12, 8);
  ctx.fillStyle = '#e8e4d8';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('GRANDSTAND', 380, 682);
  // Corner names, painted on the infield grass.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  for (const l of CORNER_LABELS) ctx.fillText(l.text, l.x, l.y);
  ctx.textAlign = 'left';
}

function drawTrack(ctx) {
  // Gravel runoff band, then asphalt, then edge lines and the centre dash.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9b183';
  ctx.lineWidth = (HALF_WIDTH + 30) * 2;
  trackPath(ctx); ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = HALF_WIDTH * 2;
  trackPath(ctx); ctx.stroke();
  // Red/white curbs on the slow sections, both edges.
  for (let i = 0; i < TRACK.length - 1; i += 3) {
    const p = TRACK[i];
    if (p.cornerSpeed >= 110) continue;
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    const red = (Math.floor(i / 3) % 2) === 0;
    ctx.fillStyle = red ? PALETTE.curbRed : PALETTE.curbWhite;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(p.x + nx * side * (HALF_WIDTH + 2), p.y + ny * side * (HALF_WIDTH + 2));
      ctx.rotate(p.angle);
      ctx.fillRect(-7, -4, 14, 8);
      ctx.restore();
    }
  }
  // Edge lines.
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < TRACK.length; i++) {
      const p = TRACK[i];
      const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
      const x = p.x + nx * side * (HALF_WIDTH - 3), y = p.y + ny * side * (HALF_WIDTH - 3);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
  }
  // Centre dashed line.
  ctx.strokeStyle = 'rgba(245,242,228,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 22]);
  trackPath(ctx); ctx.stroke();
  ctx.setLineDash([]);
  // Brake boards: "100" then "50" before every slow corner.
  for (const b of BRAKE_BOARDS) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-13, -9, 26, 18);
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, 0, 4);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

function drawGate(ctx, gate, isFinish, timeMs) {
  const { x, y, angle } = gate;
  const nx = -Math.sin(angle), ny = Math.cos(angle);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Checkered finish strip across the road at the current gate.
  if (isFinish) {
    for (let i = -5; i < 5; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = ((i + j) % 2 === 0) ? '#111827' : '#f8fafc';
        ctx.fillRect(i * 8.4, -8 + j * 8, 8.4, 8);
      }
    }
  }
  // Gantry: two posts + a beam over the road.
  ctx.fillStyle = PALETTE.gantry;
  ctx.fillRect(-4, -HALF_WIDTH - 8, 8, 10);
  ctx.fillRect(-4, HALF_WIDTH - 2, 8, 10);
  ctx.fillRect(-6, -HALF_WIDTH - 8, 12, (HALF_WIDTH + 8) * 2);
  // Beam face: the finish gate carries the chequer + a yellow beacon.
  if (isFinish) {
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = (i % 2 === 0) ? '#111827' : '#f8fafc';
      ctx.fillRect(-6 + i * 1.2, -HALF_WIDTH - 8, 1.2, 6);
    }
    const pulse = 0.6 + 0.4 * Math.sin(timeMs / 240);
    ctx.fillStyle = `rgba(255,210,63,${pulse.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(0, -HALF_WIDTH - 14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 0, -HALF_WIDTH - 26);
  } else {
    ctx.fillStyle = '#e8e4d8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`GATE ${gate.index + 1}`, 0, -HALF_WIDTH - 14);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawCar(ctx, car, timeMs) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 3, def.len * 0.55, def.wid * 0.62, car.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(car.angle);
  // Nitro flame behind the car.
  if (car.nitroOn) {
    const f = 10 + 6 * Math.sin(timeMs / 60);
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-def.len / 2, -5); ctx.lineTo(-def.len / 2 - f, 0); ctx.lineTo(-def.len / 2, 5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(-def.len / 2, -3); ctx.lineTo(-def.len / 2 - f * 0.6, 0); ctx.lineTo(-def.len / 2, 3);
    ctx.closePath(); ctx.fill();
  }
  // Drift smoke: three puffs trailing the rear wheels.
  if (car.drifting) {
    for (let k = 0; k < 3; k++) {
      const a = 0.16 - k * 0.04;
      ctx.fillStyle = `rgba(230,230,225,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(-def.len / 2 - 6 - k * 9, (k % 2 === 0 ? -1 : 1) * (def.wid / 2 - 2), 6 + k * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Body by silhouette.
  const L = def.len, W = def.wid;
  ctx.fillStyle = def.color;
  if (def.style === 'openwheel') {
    // Narrow body, four exposed wheels.
    ctx.fillStyle = '#111827';
    for (const [wx, wy] of [[-L / 3, -W / 2 - 2], [L / 3, -W / 2 - 2], [-L / 3, W / 2 - 2], [L / 3, W / 2 - 2]]) {
      ctx.fillRect(wx - 4, wy, 8, 5);
    }
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.ellipse(0, 0, L / 2, W / 2 - 2, 0, 0, Math.PI * 2); ctx.fill();
  } else if (def.style === 'hatch') {
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 7);
    ctx.fill();
  } else if (def.style === 'muscle') {
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 4);
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L / 2 + 4, -2, L * 0.45, 4);
  } else if (def.style === 'proto') {
    ctx.beginPath();
    ctx.moveTo(L / 2, 0); ctx.lineTo(L / 2 - 8, -W / 2); ctx.lineTo(-L / 2, -W / 2 + 2);
    ctx.lineTo(-L / 2, W / 2 - 2); ctx.lineTo(L / 2 - 8, W / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L / 2 + 2, -1.5, L * 0.5, 3);
  } else {
    // GT: long nose, cockpit, rear wing.
    ctx.beginPath();
    ctx.roundRect(-L / 2, -W / 2, L, W, 5);
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-L / 2 + 5, -1.5, L * 0.4, 3);
  }
  // Windshield + roof number.
  ctx.fillStyle = 'rgba(20,28,40,0.85)';
  ctx.fillRect(L * 0.05, -W / 2 + 3, L * 0.22, W - 6);
  ctx.fillStyle = def.accent;
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(def.name[0], -L * 0.18, 3);
  ctx.textAlign = 'left';
  // Headlights.
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(L / 2 - 2, -W / 2 + 2, 2, 3);
  ctx.fillRect(L / 2 - 2, W / 2 - 5, 2, 3);
  ctx.restore();
  // Player ring + YOU tag (drawn unrotated).
  if (car.isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(car.x, car.y, L * 0.68, W * 0.85, car.angle, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOU', car.x, car.y - W - 6);
    ctx.textAlign = 'left';
  }
}

function drawSlipstream(ctx, sim) {
  for (const car of sim.cars) {
    if (!car.slip) continue;
    // Find the car being drafted: smallest positive s-gap under the range.
    let ahead = null, bestGap = 1e9;
    for (const o of sim.cars) {
      if (o === car) continue;
      const gap = (o.s - car.s + trackLength) % trackLength;
      if (gap > 0 && gap < bestGap) { bestGap = gap; ahead = o; }
    }
    if (!ahead) continue;
    ctx.strokeStyle = 'rgba(56,225,255,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(car.x, car.y);
    ctx.lineTo(ahead.x, ahead.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawScene(ctx, sim, timeMs) {
  drawGrass(ctx);
  drawTrack(ctx);
  for (const gate of sim.gates) {
    drawGate(ctx, gate, gate.index === sim.finishGate, timeMs);
  }
  drawSlipstream(ctx, sim);
  // Cars in race order, player on top.
  const order = [...sim.cars].sort((a, b) => a.lapDist - b.lapDist);
  for (const car of order) drawCar(ctx, car, timeMs);
  // Start lights over the start straight while the countdown runs.
  if (sim.state === 'countdown') {
    const g = sim.gates[0];
    const nx = -Math.sin(g.angle), ny = Math.cos(g.angle);
    const cx = g.x + nx * 0, cy = g.y + ny * 0;
    ctx.save();
    ctx.translate(cx - 60, cy - 70);
    ctx.fillStyle = 'rgba(12,18,28,0.9)';
    ctx.fillRect(-8, -14, 116, 28);
    for (let i = 0; i < 3; i++) {
      const lit = sim.countdownT > i * 60;
      ctx.fillStyle = lit ? '#ff2d2d' : 'rgba(255,45,45,0.25)';
      ctx.beginPath(); ctx.arc(8 + i * 36, 0, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Speed streaks at the frame edges when the player is flat out.
  if (sim.player && sim.player.speed > 170) {
    const a = Math.min(0.35, (sim.player.speed - 170) / 100);
    ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const y = 60 + i * 140;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(46, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1280, y + 40); ctx.lineTo(1234, y + 40); ctx.stroke();
    }
  }
}
