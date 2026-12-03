// audio.js — Synthesised sound for ROVING FLAG GP (WebAudio, no files).
//
// Engine hum follows the player's speed, a filtered noise burst is the
// skid, short blips mark the countdown, the lap chime and the finish
// fanfare. Everything is created on the first user gesture; M mutes.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let noiseSrc = null;
let noiseGain = null;
let muted = false;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    engineOsc.connect(lp).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Looping white noise for the skid, silent until a drift starts.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = buf;
    noiseSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1400;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noiseSrc.connect(bp).connect(noiseGain).connect(ctx.destination);
    noiseSrc.start();
  } catch (_) { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (engineGain) engineGain.gain.value = 0;
  if (noiseGain) noiseGain.gain.value = 0;
}
export function isMuted() { return muted; }

// Called every frame with the player's live state.
export function engineSound(speed, throttle, drifting) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speed * 0.85, t, 0.05);
  engineGain.gain.setTargetAtTime(throttle ? 0.045 : 0.02, t, 0.08);
  noiseGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
}

export function blip(freq, ms, type = 'square', gain = 0.05) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + ms / 1000);
}

export function lapChime() {
  blip(660, 120, 'sine', 0.06);
  setTimeout(() => blip(880, 160, 'sine', 0.06), 110);
}

export function finishFanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 220, 'sine', 0.07), i * 150));
}
