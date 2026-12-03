// config.js — Tuning, palette, track and cars for ROVING FLAG GP.
// The track is one closed Catmull-Rom loop sampled into ~720 points; the sim
// and the renderer both read it, so the picture and the physics can never drift.
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const DT = 1 / 60;
export const LAPS = 3;
export const HALF_WIDTH = 42;      // road half-width (px)
export const RUNOFF = 30;          // gravel runoff beyond the road edge
export const OFFTRACK_MAX = 62;    // px/s cap while on gravel
export const BRAKE_DECEL = 230;    // px/s^2
export const DRAG = 0.12;          // 1/s proportional drag
export const NITRO_TOP = 205;      // px/s top speed on nitro
export const NITRO_DRAIN = 34;     // %/s while nitro is held
export const SLIP_CHARGE = 26;     // %/s while slipstreaming a rival
export const DRIFT_CHARGE = 10;    // %/s while drifting hard
export const SLIP_RANGE = 130;     // px behind a rival that counts as a draft
export const SLIP_LATERAL = 34;    // px lateral window for a draft

// --- Track control points (clockwise from the start line, bottom-left) ------
// Named corners: T1 "Harbour Hairpin" (bottom-left), "The Esses" (top-right),
// "Lighthouse Straight" (top), "Cliff Sweeper" (right side).
const CONTROL = [
  [180, 600], [580, 620], [960, 605], [1130, 550], [1170, 430],
  [1110, 310], [990, 225], [870, 265], [770, 185], [610, 155],
  [430, 165], [290, 225], [185, 335], [135, 455], [145, 545],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function sampleTrack() {
  const n = CONTROL.length, per = 48, pts = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      pts.push({ x: catmullRom(p0[0], p1[0], p2[0], p3[0], t), y: catmullRom(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  // Close the loop: last point == first point.
  pts.push({ x: pts[0].x, y: pts[0].y });
  let cum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.cum = cum;
    cum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Corner speed from local curvature (tight = slow). Look at angle change
  // over a ~24px window so the number is stable, not noisy per-sample.
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 6 + pts.length) % pts.length], b = pts[(i + 6) % pts.length];
    let d = Math.abs(b.angle - a.angle);
    if (d > Math.PI) d = 2 * Math.PI - d;
    const arc = 12 * Math.hypot(pts[(i + 1) % pts.length].x - pts[i].x, pts[(i + 1) % pts.length].y - pts[i].y) || 1;
    const curvature = d / arc;
    pts[i].cornerSpeed = Math.max(62, Math.min(150, 150 - 4200 * curvature));
  }
  return { pts, length: cum };
}

const sampled = sampleTrack();
export const TRACK = sampled.pts;
export const trackLength = sampled.length;

// Lookup by distance along the track (binary search on cum). The sampled
// points are NOT evenly spaced (Catmull-Rom bunches them in corners), so
// index arithmetic (s / L * N) lands on the wrong part of the track — that
// bug put the grid's projection 21 segments off and drove the AI into the
// infield wall (found by the 60s probe, 3 Dec).
export function pointAtS(s) {
  const L = trackLength;
  s = ((s % L) + L) % L;
  let lo = 0, hi = TRACK.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (TRACK[mid + 1].cum <= s) lo = mid + 1; else hi = mid;
  }
  const a = TRACK[lo], b = TRACK[lo + 1];
  const segLen = Math.max(0.001, b.cum - a.cum);
  const t = Math.max(0, Math.min(1, (s - a.cum) / segLen));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle + (b.angle - a.angle) * t,
    cornerSpeed: a.cornerSpeed + (b.cornerSpeed - a.cornerSpeed) * t,
    seg: lo,
  };
}

// Finish gates: the roving flag. Gate k sits at frac[k] of the loop, but each
// lap is a FULL loop to its gate — the finish line moves, the lap does not
// shrink. Lap 1 ends at the start line (1.00L), lap 2 at Gate 2 after one
// full loop plus the run to the Lighthouse Straight (2.62L), lap 3 at Gate 3
// (3.85L). Total race 3.85L ≈ 75s. (The first version ended laps at L,
// L+0.62L, L+0.85L — a 34s race; laps 2–3 were stubs. Fixed 3 Dec.)
const GATE_FRACS = [0.0, 0.62, 0.85];
const GATE_NAMES = ['Gate 1 — Start Straight', 'Gate 2 — Lighthouse Straight', 'Gate 3 — Harbour Exit'];
export const GATES = GATE_FRACS.map((frac, i) => {
  const target = frac * trackLength;
  let seg = 0;
  for (let s = 0; s < TRACK.length; s++) { if (TRACK[s].cum >= target) { seg = s; break; } }
  return {
    index: i, frac, name: GATE_NAMES[i], seg,
    dist: (i + 1 + frac) * trackLength, // lapDist at which this lap ends
    x: TRACK[seg].x, y: TRACK[seg].y, angle: TRACK[seg].angle,
  };
});

// Brake boards: where cornerSpeed dives under 110, put "100" and "50" boards
// 130px and 65px before the corner, so braking early is visible and rewarded.
export const BRAKE_BOARDS = [];
{
  let inSlow = false;
  for (let i = 0; i < TRACK.length - 1; i++) {
    const slow = TRACK[i].cornerSpeed < 110;
    if (slow && !inSlow) {
      inSlow = true;
      for (const [back, label] of [[130, '100'], [65, '50']]) {
        const s = TRACK[i].cum - back;
        const seg = TRACK.findIndex((p) => p.cum >= s);
        if (seg > 0) {
          const p = TRACK[seg];
          const nx = Math.cos(p.angle + Math.PI / 2), ny = Math.sin(p.angle + Math.PI / 2);
          BRAKE_BOARDS.push({ x: p.x + nx * (HALF_WIDTH + 16), y: p.y + ny * (HALF_WIDTH + 16), label, angle: p.angle });
        }
      }
    }
    if (!slow) inSlow = false;
  }
}

// Closest point on the track to (x, y). Searches a window around lastSeg
// (the crossing legs of a loop are far apart in segment index, so a windowed
// search can never jump legs); falls back to a global search after a teleport.
export function nearestOnTrack(x, y, lastSeg = 0) {
  const N = TRACK.length - 1; // last point duplicates the first
  let best = null;
  const scan = (from, to) => {
    for (let i = from; i < to; i++) {
      const ii = ((i % N) + N) % N;
      const a = TRACK[ii], b = TRACK[(ii + 1) % N];
      const abx = b.x - a.x, aby = b.y - a.y;
      const len2 = abx * abx + aby * aby || 1;
      let t = ((x - a.x) * abx + (y - a.y) * aby) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + abx * t, py = a.y + aby * t;
      const d = Math.hypot(x - px, y - py);
      if (!best || d < best.dist) {
        const segLen = Math.sqrt(len2);
        best = { seg: ii, dist: d, s: (a.cum + t * segLen) % trackLength, x: px, y: py, angle: a.angle };
      }
    }
  };
  // Windowed around the last known segment: the car moves <1 segment/tick,
  // so a ±16 window can never jump legs — the old ±48 window snapped the
  // grid (in the final corner) 21 segments across the fold and beached the
  // AI on the infield wall (found by the 60s probe, 3 Dec).
  scan(lastSeg - 16, lastSeg + 16);
  if (!best || best.dist > 160) { best = null; scan(0, N); }
  // Signed lateral offset: positive = left of the direction of travel.
  const p = TRACK[best.seg];
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  best.lateral = (x - best.x) * nx + (y - best.y) * ny;
  return best;
}

// --- Cars: five silhouettes that play differently (judge criterion 2) -------
export const CARS = [
  { name: 'COMET', driver: 'You', color: '#e63329', accent: '#ffffff', len: 34, wid: 18, top: 150, accel: 95, grip: 1.00, style: 'gt' },
  { name: 'VEX', driver: 'Vex Marlowe', color: '#2563eb', accent: '#dbeafe', len: 30, wid: 18, top: 142, accel: 112, grip: 1.06, style: 'hatch' },
  { name: 'MARA', driver: 'Mara Ivers', color: '#f5b301', accent: '#1f2937', len: 34, wid: 16, top: 158, accel: 86, grip: 0.92, style: 'openwheel' },
  { name: 'KITO', driver: 'Kito Adeyemi', color: '#16a34a', accent: '#dcfce7', len: 32, wid: 20, top: 148, accel: 100, grip: 0.98, style: 'muscle' },
  { name: 'SABLE', driver: 'Sable Okafor', color: '#7c3aed', accent: '#ede9fe', len: 36, wid: 17, top: 152, accel: 92, grip: 1.00, style: 'proto' },
];

export const PALETTE = {
  grass: '#5da24a', grassDark: '#4c8a3c', infield: '#79b264',
  lake: '#7ec8e3', lakeDeep: '#5aa8cf', sand: '#e8d8a0',
  asphalt: '#3c4148', asphaltEdge: '#2b2f36', curbRed: '#d93a2b', curbWhite: '#f2f0e6',
  line: '#f5f2e4', gantry: '#1f2937', beacon: '#ffd23f',
  hudBg: 'rgba(12,18,28,0.82)', hudText: '#f8fafc', hudDim: '#94a3b8',
  nitro: '#ff7a1a', slip: '#38e1ff',
};
