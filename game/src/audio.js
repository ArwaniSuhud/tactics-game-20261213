// audio.js — tiny WebAudio synth: every sound is generated, no files to load.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.07),
  move: () => tone(220, 0.12, 'triangle', 0.06, 330),
  swing: () => tone(900, 0.14, 'sawtooth', 0.05, 240),
  hit: () => { tone(160, 0.16, 'square', 0.1, 70); tone(90, 0.2, 'sine', 0.14, 45); },
  miss: () => tone(500, 0.16, 'sine', 0.06, 900),
  crit: () => { tone(1200, 0.1, 'square', 0.08); tone(180, 0.25, 'square', 0.12, 60, 0.05); },
  heal: () => { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.12); },
  nova: () => tone(140, 0.45, 'sawtooth', 0.13, 40),
  poison: () => tone(340, 0.2, 'sine', 0.07, 180),
  death: () => tone(300, 0.5, 'triangle', 0.1, 60),
  turn: () => tone(440, 0.1, 'triangle', 0.06),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.1, null, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.16)),
};
