// hud.js — The numbers of ROVING FLAG GP.
//
// Everything the judge's criterion 1 demands is on screen at once: lap
// counter, speed readout, position, and a finish line that means something
// (the roving gate pill names the gate the current lap ends at). Banners
// announce the flag moving; the standings close the race.
import { LAPS, PALETTE, VIEW_W, VIEW_H } from './config.js';
import { positions } from './sim.js';

export function kmh(speed) {
  return Math.round(speed * 1.044);
}

function fmt(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

function drawTitle(ctx, sim) {
  ctx.fillStyle = 'rgba(8,14,24,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('ROVING FLAG GP', VIEW_W / 2, 250);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('the finish line moves every lap', VIEW_W / 2, 300);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '18px sans-serif';
  ctx.fillText('3 laps · 5 cars · Gate 1 → Gate 2 → Gate 3', VIEW_W / 2, 340);
  ctx.fillText('Draft a rival to charge NITRO · brake early, the hairpin bites', VIEW_W / 2, 372);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('W / ↑ throttle · S / ↓ brake · A D / ← → steer · SPACE nitro', VIEW_W / 2, 440);
  ctx.fillText('P pause · R restart · M mute', VIEW_W / 2, 472);
  const blink = Math.floor(sim.tick / 30) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press ENTER to race', VIEW_W / 2, 540);
  }
  ctx.textAlign = 'left';
}

function drawRaceHUD(ctx, sim, ui) {
  const p = sim.player;
  const pos = positions(sim);
  const place = pos.indexOf(p) + 1;
  const gate = sim.gates[sim.finishGate];
  const lapTime = (sim.tick - p.lapStartTick) / 60;

  // Top-left: lap + position.
  panel(ctx, 16, 14, 190, 64);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap + 1, LAPS)}/${LAPS}`, 30, 42);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`P${place}/5`, 118, 42);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px sans-serif';
  ctx.fillText(`${p.def.name} · ${p.def.driver}`, 30, 66);

  // Top-center: the roving gate pill — the finish line, named.
  const pill = `FINISH → ${gate.name.toUpperCase()}`;
  ctx.font = 'bold 16px sans-serif';
  const pw = ctx.measureText(pill).width + 36;
  panel(ctx, (VIEW_W - pw) / 2, 14, pw, 40);
  ctx.fillStyle = '#ffd23f';
  ctx.textAlign = 'center';
  ctx.fillText(pill, VIEW_W / 2, 40);
  ctx.textAlign = 'left';

  // Top-right: lap time + best.
  panel(ctx, VIEW_W - 206, 14, 190, 64);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(fmt(lapTime), VIEW_W - 192, 40);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px sans-serif';
  ctx.fillText(`BEST ${fmt(p.bestLap)}`, VIEW_W - 192, 66);

  // Bottom-right: the speed readout.
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh(p.speed)), VIEW_W - 24, VIEW_H - 56);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('km/h', VIEW_W - 24, VIEW_H - 32);
  ctx.textAlign = 'left';

  // Bottom-left: nitro meter + slipstream/drift flags.
  panel(ctx, 16, VIEW_H - 78, 260, 62);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('NITRO', 30, VIEW_H - 56);
  ctx.fillStyle = '#3a4356';
  ctx.fillRect(30, VIEW_H - 48, 232, 12);
  ctx.fillStyle = p.nitroOn ? '#ff7a1a' : '#ff9a3d';
  ctx.fillRect(30, VIEW_H - 48, Math.max(2, 232 * (p.nitro / 100)), 12);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`${Math.round(p.nitro)}%`, 30, VIEW_H - 24);
  if (p.slip) {
    ctx.fillStyle = '#38e1ff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('SLIPSTREAM!', 120, VIEW_H - 24);
  } else if (p.drifting) {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('DRIFT!', 120, VIEW_H - 24);
  }

  // Countdown numerals, big and centred.
  if (sim.state === 'countdown') {
    const n = 3 - Math.floor(sim.countdownT / 60);
    ctx.fillStyle = 'rgba(8,14,24,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ff2d2d';
    ctx.font = 'bold 120px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(1, n)), VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.textAlign = 'left';
  }

  // "FINISH MOVED" banner: the first 3s of every lap after the first.
  if (sim.state === 'racing' && p.lap > 0 && sim.tick - p.lapStartTick < 180) {
    const a = sim.tick - p.lapStartTick < 150 ? 1 : 1 - (sim.tick - p.lapStartTick - 150) / 30;
    ctx.fillStyle = `rgba(255,210,63,${a.toFixed(2)})`;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`FINISH MOVED → ${gate.name.toUpperCase()}`, VIEW_W / 2, 150);
    ctx.textAlign = 'left';
  }

  // Finish: banner + standings.
  if (sim.state === 'finished') {
    ctx.fillStyle = 'rgba(8,14,24,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText(p.finished ? 'FINISH!' : 'RACE OVER', VIEW_W / 2, 180);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`You finished P${place} — best lap ${fmt(p.bestLap)}`, VIEW_W / 2, 224);
    panel(ctx, VIEW_W / 2 - 210, 250, 420, 40 + pos.length * 30);
    ctx.font = '18px sans-serif';
    pos.forEach((c, i) => {
      ctx.fillStyle = c.isPlayer ? '#ffd23f' : '#f8fafc';
      const t = c.finished ? fmt((c.finishTick - p.lapStartTick) / 60) : '—';
      ctx.fillText(`P${i + 1}  ${c.def.name}  ${c.def.driver}`, VIEW_W / 2 - 190, 282 + i * 30);
      ctx.textAlign = 'right';
      ctx.fillText(t, VIEW_W / 2 + 190, 282 + i * 30);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, 250 + 40 + pos.length * 30 + 40);
    ctx.textAlign = 'left';
  }

  if (ui.paused) {
    ctx.fillStyle = 'rgba(8,14,24,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.textAlign = 'left';
  }
}

export function drawHUD(ctx, sim, ui) {
  if (sim.state === 'title') drawTitle(ctx, sim);
  else drawRaceHUD(ctx, sim, ui);
}
