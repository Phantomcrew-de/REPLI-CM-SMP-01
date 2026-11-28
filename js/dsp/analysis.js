/** Pegel- und Signalanalyse. Reine Funktionen auf Float32Arrays. */

export const toDb = x => 20 * Math.log10(Math.max(x, 1e-10));
export const powDb = p => 10 * Math.log10(Math.max(p, 1e-20));
export const fromDb = d => Math.pow(10, d / 20);

export function mixMono(chs) {
  if (chs.length === 1) return chs[0];
  const a = chs[0], b = chs[1], o = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = (a[i] + b[i]) * 0.5;
  return o;
}

export function removeDC(c) {
  let m = 0;
  for (let i = 0; i < c.length; i++) m += c[i];
  m /= c.length || 1;
  if (Math.abs(m) < 1e-6) return c;
  const o = new Float32Array(c.length);
  for (let i = 0; i < c.length; i++) o[i] = c[i] - m;
  return o;
}

export function rmsDb(x, start = 0, end = x.length) {
  let s = 0;
  for (let i = start; i < end; i++) s += x[i] * x[i];
  return powDb(s / Math.max(1, end - start));
}

export function peakAbs(chs) {
  let m = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > m) m = a; }
  return m;
}

export function clipCount(chs, thr = 0.999) {
  let n = 0;
  for (const c of chs) for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) >= thr) n++;
  return n;
}

/**
 * Anschlagslautheit: maximaler RMS in 10-ms-Fenstern innerhalb der ersten 250 ms.
 * Robuster als der Spitzenpegel und Grundlage für die Velocity-Erkennung.
 */
export function attackLoudnessDb(mono, sr, spanSec = 0.25) {
  const win = Math.max(16, Math.round(sr * 0.01));
  if (mono.length <= win) return rmsDb(mono);
  const hop = win >> 1;
  const end = Math.min(mono.length - win, Math.round(sr * spanSec));
  let best = -200;
  for (let s = 0; s <= end; s += hop) {
    const d = rmsDb(mono, s, s + win);
    if (d > best) best = d;
  }
  return best;
}

/** RMS-Hüllkurve in dB, Blockgröße bs Samples. */
export function envelopeDb(mono, bs) {
  const n = Math.ceil(mono.length / bs);
  const env = new Float32Array(n);
  for (let b = 0; b < n; b++) env[b] = rmsDb(mono, b * bs, Math.min(mono.length, (b + 1) * bs));
  return env;
}

/**
 * Entfernt Stille vor dem Anschlag und Rauschen nach dem Ausklingen.
 * preRollMs bleibt vor dem Anschlag erhalten.
 */
export function trimSilence(chs, sr, noiseDb, preRollMs = 5) {
  const mono = mixMono(chs);
  const bs = Math.max(8, Math.round(sr * 0.002));
  const env = envelopeDb(mono, bs);
  const nf = Math.max(noiseDb, -96);
  const startTh = Math.max(nf + 10, -80);
  const endTh = Math.max(nf + 3, -86);
  let sb = -1;
  for (let i = 0; i < env.length; i++) if (env[i] > startTh) { sb = i; break; }
  if (sb < 0) return null;
  let eb = sb;
  for (let i = env.length - 1; i >= sb; i--) if (env[i] > endTh) { eb = i; break; }
  const start = Math.max(0, sb * bs - Math.round(sr * preRollMs / 1000));
  const end = Math.min(mono.length, (eb + 1) * bs + Math.round(sr * 0.015));
  return chs.map(c => c.slice(start, end));
}

export function median(arr) {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
