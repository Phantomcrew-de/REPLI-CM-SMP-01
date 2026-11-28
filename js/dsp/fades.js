/** Fade-In/Fade-Out (Viertelsinus, klickfrei). Arbeitet in-place. */
export function applyFades(chs, sr, f) {
  const n = chs[0].length;
  if (f.inOn && f.inMs > 0) {
    const L = Math.min(n, Math.round(f.inMs * sr / 1000));
    for (const c of chs) for (let i = 0; i < L; i++) c[i] *= Math.sin(0.5 * Math.PI * i / L);
  }
  if (f.outOn && f.outMs > 0) {
    const L = Math.min(n, Math.round(f.outMs * sr / 1000));
    const s = n - L;
    for (const c of chs) for (let i = 0; i < L; i++) c[s + i] *= Math.cos(0.5 * Math.PI * (i + 1) / L);
  }
  return chs;
}
