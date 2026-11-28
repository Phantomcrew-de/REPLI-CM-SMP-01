/**
 * Analoge Tape-Färbung für interpolierte Töne:
 *  - Zufalls-LFO (Wow + Flutter) moduliert die Abspielgeschwindigkeit leicht
 *  - sanfte Sättigung (tanh) mit Lautheitsausgleich
 *  - leichter Höhenverlust wie bei Band
 * amount 0..1 (Standard 0 = aus).
 */
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function valueNoise(rnd, periodSamples) {
  let a = rnd() * 2 - 1, b = rnd() * 2 - 1, ph = rnd() * periodSamples;
  return () => {
    if (++ph >= periodSamples) { ph -= periodSamples; a = b; b = rnd() * 2 - 1; }
    const t = ph / periodSamples;
    return a + (b - a) * (1 - Math.cos(Math.PI * t)) / 2;
  };
}

/** Liefert eine Funktion, die pro Sample die Tonhöhenabweichung in Cent liefert. */
export function makeCentsLfo(sr, amount, rateHz, seed = 1) {
  const rnd = mulberry32(seed);
  const wow = valueNoise(rnd, sr / Math.max(0.05, rateHz));
  const flutter = valueNoise(rnd, sr / Math.max(0.5, rateHz * 9));
  const wowDepth = 14 * amount, flutDepth = 2.5 * amount;
  return () => wowDepth * wow() + flutDepth * flutter();
}
export const maxLfoCents = amount => 17 * amount;

export function tapeColor(chs, sr, amount) {
  if (amount <= 0) return chs;
  const drive = 1 + 2.2 * amount;
  const mix = Math.min(1, amount * 1.2);
  const fc = 20000 - 9000 * amount;
  const a = Math.exp(-2 * Math.PI * Math.min(fc, sr * 0.45) / sr);
  for (const c of chs) {
    let eIn = 0, eOut = 0, z = 0;
    for (let i = 0; i < c.length; i++) {
      const x = c[i];
      eIn += x * x;
      const sat = Math.tanh(drive * x) / drive;
      let y = x + (sat - x) * mix;
      z = (1 - a) * y + a * z;        // One-Pole-Tiefpass
      y = z;
      c[i] = y;
      eOut += y * y;
    }
    const g = eOut > 0 ? Math.sqrt(eIn / eOut) : 1;
    if (Math.abs(g - 1) > 1e-4) {
      for (let i = 0; i < c.length; i++) c[i] = Math.max(-1, Math.min(1, c[i] * g));
    }
  }
  return chs;
}
