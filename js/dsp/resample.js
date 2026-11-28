/**
 * Hochwertiges Resampling (Varispeed) mit gefensterter Sinc-Interpolation.
 * ratio > 1  => schneller abspielen => höher & kürzer
 * Beim Hochpitchen wird der Tiefpass automatisch abgesenkt (Anti-Aliasing).
 */
const PHASES = 1024;
const kernels = new Map();

function getKernel(cutoff, half) {
  const key = cutoff.toFixed(4) + ':' + half;
  let k = kernels.get(key);
  if (k) return k;
  const taps = half * 2;
  k = new Float32Array((PHASES + 1) * taps);
  for (let p = 0; p <= PHASES; p++) {
    const frac = p / PHASES;
    let sum = 0;
    for (let t = 0; t < taps; t++) {
      const x = (t - half + 1) - frac;           // Abstand Stützstelle <-> Lesepunkt
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * cutoff * x) / (Math.PI * cutoff * x);
      const wx = x / half;                        // Blackman-Fenster über [-half, half]
      const w = Math.abs(wx) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * wx) + 0.08 * Math.cos(2 * Math.PI * wx);
      const v = cutoff * sinc * w;
      k[p * taps + t] = v;
      sum += v;
    }
    if (sum !== 0) for (let t = 0; t < taps; t++) k[p * taps + t] /= sum; // DC-Verstärkung = 1
  }
  if (kernels.size > 32) kernels.clear();
  kernels.set(key, k);
  return k;
}

/** Lesepositionen für konstante Rate */
export function positionsConstant(inLen, ratio) {
  const outLen = Math.max(1, Math.floor((inLen - 1) / ratio) + 1);
  const pos = new Float64Array(outLen);
  for (let n = 0; n < outLen; n++) pos[n] = n * ratio;
  return pos;
}

/** Lesepositionen mit Modulation (centsFn() liefert pro Ausgangssample Cent-Abweichung) */
export function positionsModulated(inLen, ratio, centsFn, maxCents = 50) {
  const minRate = ratio * Math.pow(2, -maxCents / 1200);
  const cap = Math.ceil(inLen / minRate) + 4;
  const pos = new Float64Array(cap);
  let p = 0, n = 0;
  while (p < inLen - 1 && n < cap) {
    pos[n++] = p;
    p += ratio * Math.pow(2, centsFn() / 1200);
  }
  return pos.subarray(0, n);
}

/** Interpoliert input an den gegebenen Positionen. */
export function interpolateAt(input, positions, cutoff = 1, half = 16) {
  const K = getKernel(Math.min(1, Math.max(0.05, cutoff)), half);
  const taps = half * 2;
  const len = input.length;
  const out = new Float32Array(positions.length);
  for (let n = 0; n < positions.length; n++) {
    const p = positions[n];
    const i0 = Math.floor(p);
    const row = Math.round((p - i0) * PHASES) * taps;
    const base = i0 - half + 1;
    let s = 0;
    if (base >= 0 && base + taps <= len) {
      for (let t = 0; t < taps; t++) s += input[base + t] * K[row + t];
    } else {
      for (let t = 0; t < taps; t++) {
        const idx = base + t;
        if (idx >= 0 && idx < len) s += input[idx] * K[row + t];
      }
    }
    out[n] = s;
  }
  return out;
}

/** Konstantes Resampling eines Kanals. */
export function resample(input, ratio, half = 16) {
  if (Math.abs(ratio - 1) < 1e-7) return input.slice();
  const cutoff = Math.min(1, 1 / ratio) * 0.97;
  return interpolateAt(input, positionsConstant(input.length, ratio), cutoff, half);
}
