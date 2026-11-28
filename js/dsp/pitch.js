/**
 * Tonhöhenerkennung nach dem YIN-Algorithmus (de Cheveigné & Kawahara 2002).
 * Analysiert mehrere Frames im eingeschwungenen Teil des Tons und bildet den Median.
 */
import { freqToMidi } from '../core/notes.js';

function yinFrame(x, offset, W, minTau, maxTau, thresh) {
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let s = 0;
    const o2 = offset + tau;
    for (let j = 0; j < W; j++) {
      const diff = x[offset + j] - x[o2 + j];
      s += diff * diff;
    }
    d[tau] = s;
  }
  // kumulativ-mittelwertnormierte Differenzfunktion
  const c = new Float32Array(maxTau + 1);
  c[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    run += d[tau];
    c[tau] = run > 0 ? d[tau] * tau / run : 1;
  }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (c[t] < thresh) {
      while (t + 1 <= maxTau && c[t + 1] < c[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) {
    let best = minTau;
    for (let t = minTau; t <= maxTau; t++) if (c[t] < c[best]) best = t;
    tau = best;
  }
  // parabolische Interpolation für Sub-Sample-Genauigkeit
  let bt = tau;
  if (tau > 1 && tau < maxTau) {
    const a = c[tau - 1], b = c[tau], cc = c[tau + 1];
    const den = a + cc - 2 * b;
    if (den !== 0) bt = tau + (a - cc) / (2 * den);
  }
  return { tau: bt, ap: c[tau] };
}

/**
 * @returns {null | {freq, midi, conf, stability}}  stability = Streuung in Cent
 */
export function detectPitch(mono, sr, opts = {}) {
  const { minHz = 30, maxHz = 4000, startSec = 0.05, spanSec = 0.9, maxFrames = 8, thresh = 0.15 } = opts;
  const maxTau = Math.ceil(sr / minHz);
  const minTau = Math.max(2, Math.floor(sr / maxHz));
  const W = Math.max(maxTau, Math.round(sr * 0.02));
  const need = W + maxTau + 2;
  if (mono.length < need) return null;

  let start = Math.round(startSec * sr);
  let end = Math.min(mono.length, start + Math.round(spanSec * sr) + need);
  if (end - start < need) { start = Math.max(0, mono.length - need); end = mono.length; }

  const positions = [];
  if (maxFrames === 1) positions.push(end - need);
  else {
    const span = end - need - start;
    const n = Math.max(1, Math.min(maxFrames, Math.floor(span / (W / 2)) + 1));
    for (let i = 0; i < n; i++) positions.push(start + Math.round(n > 1 ? span * i / (n - 1) : 0));
  }

  const res = [];
  for (const p of positions) {
    let e = 0;
    for (let j = p; j < p + W; j++) e += mono[j] * mono[j];
    if (e / W < 1e-9) continue; // zu leise
    const r = yinFrame(mono, p, W, minTau, maxTau, thresh);
    if (r.ap < 0.35) res.push({ midi: freqToMidi(sr / r.tau), ap: r.ap });
  }
  if (!res.length) return null;

  const midis = res.map(r => r.midi).sort((a, b) => a - b);
  const med = midis[midis.length >> 1];
  const agree = res.filter(r => Math.abs(r.midi - med) < 0.5);
  const mean = agree.reduce((a, r) => a + r.midi, 0) / agree.length;
  const sd = Math.sqrt(agree.reduce((a, r) => a + (r.midi - mean) ** 2, 0) / agree.length) * 100;
  const apMed = agree.map(r => r.ap).sort((a, b) => a - b)[agree.length >> 1];
  const conf = Math.max(0, 1 - apMed * 2) * (agree.length / Math.max(res.length, positions.length * 0.5));
  return { freq: 440 * Math.pow(2, (mean - 69) / 12), midi: mean, conf: Math.min(1, conf), stability: sd };
}
