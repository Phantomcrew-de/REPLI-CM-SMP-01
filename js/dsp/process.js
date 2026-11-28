/**
 * Verarbeitungskette für einen aufgenommenen Take:
 *   DC entfernen -> Trimmen -> Analyse (Lautheit, Clipping)
 *   -> Tonhöhe erkennen -> (Modus „ungestimmt“: per Varispeed auf nächsten Ton pitchen)
 *   -> Velocity aus Kalibrierung -> Fades -> Qualitätsscore
 */
import { mixMono, attackLoudnessDb, peakAbs, clipCount, toDb, trimSilence, removeDC, rmsDb } from './analysis.js';
import { detectPitch } from './pitch.js';
import { resample } from './resample.js';
import { applyFades } from './fades.js';
import { scoreQuality } from './quality.js';
import { freqToMidi, midiToFreq, clampNote } from '../core/notes.js';
import { velocityFromDb } from '../sampler/calibration.js';

export function processTake(seg, { store }) {
  const st = store.settings;
  const inst = store.instrument();
  const cal = store.calibration;
  const sr = seg.sampleRate;
  const noiseDb = cal?.noiseDb ?? -65;

  let chs = seg.channels.map(removeDC);
  if (st.capture.trim) chs = trimSilence(chs, sr, noiseDb, st.capture.preRollMs);
  if (!chs || chs[0].length < sr * 0.03) return null;

  let mono = mixMono(chs);
  const attackDb = attackLoudnessDb(mono, sr);
  if (attackDb < noiseDb + 6) return null;
  const clips = clipCount(chs);
  const peakDb = toDb(peakAbs(chs));
  const startClean = rmsDb(mono, 0, Math.max(1, Math.round(sr * 0.001))) < attackDb - 18;

  let note = null, freq = null, cents = 0, origCents = 0, conf = 0, stab = 0, retuned = false;
  let noteSource = 'pad';
  if (st.instrument.detectPitch) {
    const p = detectPitch(mono, sr, { minHz: inst.minHz, maxHz: inst.maxHz });
    if (p && p.conf >= 0.4) {
      freq = p.freq;
      const m = freqToMidi(freq);
      note = clampNote(m);
      origCents = Math.round((m - note) * 1000) / 10;
      conf = p.conf; stab = p.stability;
      noteSource = 'detected';
      if (st.instrument.mode === 'untuned' && Math.abs(origCents) > 0.3) {
        const ratio = midiToFreq(note) / freq;
        chs = chs.map(c => resample(c, ratio));
        retuned = true;
        cents = 0;
      } else {
        cents = origCents;
      }
    } else {
      noteSource = 'fallback';
    }
  }
  if (note == null) note = st.instrument.padNote;

  applyFades(chs, sr, st.fades);

  const velocity = velocityFromDb(attackDb, cal, st.instrument.velCurve);
  const q = scoreQuality({
    attackDb, noiseDb, clips, endReason: seg.reason,
    pitched: st.instrument.detectPitch, pitchConf: conf, pitchStab: stab, noteSource, startClean,
  });

  return {
    id: 0,
    source: 'rec',
    note, rootNote: note,
    freq, cents, origCents, retuned,
    pitchConf: conf, pitchStab: stab, noteSource,
    velocity, attackDb, peakDb, clips,
    endReason: seg.reason,
    quality: q.score, qd: q.parts,
    channels: chs,
    sampleRate: sr,
    duration: chs[0].length / sr,
    created: Date.now(),
  };
}
