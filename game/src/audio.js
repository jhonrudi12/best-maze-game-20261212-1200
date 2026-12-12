// audio.js — synthesized WebAudio: soft chimes, door groans, sentinel stings, a low drone pad.
// Everything is guarded; the game is fully playable silent and never blocks on audio.
let ctx = null, master = null, muted = false, droneNodes = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startDrone();
  } catch { ctx = null; }
}

export function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  } catch { /* silent */ }
}

function noise(dur, { gain = 0.12, freq = 800, delay = 0 } = {}) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  } catch { /* silent */ }
}

function startDrone() {
  if (!ctx || droneNodes) return;
  try {
    const g = ctx.createGain(); g.gain.value = 0.028; g.connect(master);
    const oscs = [55, 82.4, 110.3].map(f => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(g); o.start(); return o;
    });
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07; lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(g.gain); lfo.start();
    droneNodes = { g, oscs, lfo };
  } catch { /* silent */ }
}

export const sfx = {
  step() { noise(0.05, { gain: 0.025, freq: 500 }); },
  gem() { tone(1318, 0.18, { gain: 0.10 }); tone(1760, 0.24, { gain: 0.08, delay: 0.05 }); },
  relic() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.35, { gain: 0.11, delay: i * 0.07 })); },
  key() { tone(1046, 0.2, { type: 'triangle', gain: 0.14 }); tone(1568, 0.3, { type: 'triangle', gain: 0.12, delay: 0.08 }); },
  door() { noise(0.7, { gain: 0.16, freq: 240 }); tone(73, 0.8, { type: 'sawtooth', gain: 0.05, slide: -20 }); },
  locked() { tone(196, 0.14, { type: 'square', gain: 0.06 }); tone(185, 0.18, { type: 'square', gain: 0.06, delay: 0.1 }); },
  power() { [659, 880, 1108].forEach((f, i) => tone(f, 0.28, { gain: 0.10, delay: i * 0.06 })); },
  hurt() { tone(220, 0.3, { type: 'sawtooth', gain: 0.14, slide: -140 }); noise(0.2, { gain: 0.1, freq: 900 }); },
  alert() { tone(1568, 0.16, { type: 'square', gain: 0.05 }); tone(1568, 0.16, { type: 'square', gain: 0.05, delay: 0.18 }); },
  teleport() { tone(440, 0.4, { gain: 0.1, slide: 660 }); tone(880, 0.4, { gain: 0.07, slide: -440, delay: 0.08 }); },
  dash() { noise(0.16, { gain: 0.07, freq: 1600 }); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.11 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, { type: 'triangle', gain: 0.12, delay: i * 0.16 })); },
  click() { tone(740, 0.07, { type: 'triangle', gain: 0.07 }); },
  crumble() { noise(0.35, { gain: 0.13, freq: 380 }); },
};
