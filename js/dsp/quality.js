/**
 * Qualitätsbewertung eines Takes (0–100) aus mehreren Kriterien.
 * Gewichte hier zentral anpassbar.
 */
export const QUALITY_WEIGHTS = { snr: 0.32, clip: 0.25, pitch: 0.18, decay: 0.15, start: 0.10 };

const clamp01 = v => Math.max(0, Math.min(1, v));

export function scoreQuality({ attackDb, noiseDb, clips, endReason, pitched, pitchConf, pitchStab, noteSource, startClean }) {
  const parts = {
    snr: clamp01((attackDb - noiseDb - 20) / 40),                // 20 dB -> 0, 60 dB -> 1
    clip: clips === 0 ? 1 : clips < 8 ? 0.35 : 0,
    pitch: !pitched ? 1 : noteSource !== 'detected' ? 0 : clamp01(pitchConf) * clamp01(1 - pitchStab / 30),
    decay: endReason === 'silence' || endReason === 'stop' ? 1 : endReason === 'retrigger' ? 0.55 : 0.7,
    start: startClean ? 1 : 0.55,
  };
  let score = 0;
  for (const k of Object.keys(QUALITY_WEIGHTS)) score += QUALITY_WEIGHTS[k] * parts[k];
  score *= 100;
  if (clips > 0) score = Math.min(score, 60);
  return { score: Math.round(score * 10) / 10, parts };
}

export function grade(q) {
  return q >= 85 ? 'A' : q >= 70 ? 'B' : q >= 50 ? 'C' : 'D';
}

export function qualityColor(q) {
  return q >= 85 ? '#5fd36f' : q >= 70 ? '#b5e05a' : q >= 50 ? '#ffb43b' : '#ff5a4a';
}
