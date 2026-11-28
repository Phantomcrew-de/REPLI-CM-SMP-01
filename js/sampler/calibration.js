/**
 * Kalibrierung vor der Aufnahme:
 *   1. Stille   – Grundrauschen messen (2,5 s)
 *   2. Leise    – N sehr leise Anschläge
 *   3. Laut     – N sehr laute Anschläge
 * Ergebnis: Rauschpegel, Lautstärke-Spanne -> Trigger-Schwelle & Velocity-Mapping.
 */
import { t } from '../i18n/i18n.js';
import { bus } from '../core/eventbus.js';
import { Segmenter } from '../audio/segmenter.js';
import { mixMono, attackLoudnessDb, peakAbs, powDb, median, removeDC } from '../dsp/analysis.js';

const HITS = 4;
const NOISE_SEC = 2.5;

/** Anschlagslautheit (dB) -> MIDI-Velocity 1..127 */
export function velocityFromDb(d, cal, curve = 1) {
  let v;
  if (!cal) {
    v = 127 + (d + 6) * 3;                    // grobe Schätzung ohne Kalibrierung
  } else {
    const t = (d - cal.softDb) / Math.max(3, cal.loudDb - cal.softDb);
    v = t >= 0 ? 12 + 115 * Math.pow(Math.min(t, 1.1), curve) : 12 + t * 40;
  }
  return Math.max(1, Math.min(127, Math.round(v)));
}

export class Calibrator {
  constructor(app) {
    this.app = app;
    this.phase = null;
    this.seg = new Segmenter({ onSegment: s => this.onSeg(s), retrigger: false });
  }

  get active() { return this.phase != null; }

  start() {
    const { engine, session } = this.app;
    if (!engine.running) { bus.emit('status', { msg: t('Bitte zuerst Audio starten.'), kind: 'warn' }); return; }
    this.sr = engine.sampleRate;
    this.phase = 'noise';
    this.acc = 0; this.cnt = 0;
    this.soft = []; this.loud = []; this.peakMax = 0;
    session.setState('calibrating');
    this.progress(t('STILLE: Bitte nicht spielen – Grundrauschen wird gemessen …'));
  }

  cancel() {
    if (!this.phase) return;
    this.phase = null;
    this.app.session.setState('idle');
    this.progress(t('Kalibrierung abgebrochen.'));
  }

  progress(text) {
    bus.emit('cal:progress', {
      phase: this.phase, text, soft: this.soft?.length || 0, loud: this.loud?.length || 0, needed: HITS,
      noiseProgress: this.phase === 'noise' ? this.cnt / (this.sr * NOISE_SEC) : 1,
    });
  }

  push(chs) {
    if (this.phase === 'noise') {
      for (const c of chs) for (let i = 0; i < c.length; i++) this.acc += c[i] * c[i];
      this.cnt += chs[0].length;
      if (this.cnt % 8192 < chs[0].length) this.progress(t('STILLE: Bitte nicht spielen – Grundrauschen wird gemessen …'));
      if (this.cnt >= this.sr * NOISE_SEC) {
        this.noiseDb = Math.max(-100, powDb(this.acc / (this.cnt * chs.length)));
        const nf = Math.max(this.noiseDb, -90);
        this.seg.reset();
        this.seg.configure({ sampleRate: this.sr, onDb: nf + 10, offDb: nf + 5, holdMs: 150, maxLength: 4, preRollMs: 5 });
        this.phase = 'soft';
        this.progress(t('LEISE: Spiele {n}× so leise, wie du später aufnehmen willst.', { n: HITS }));
      }
      return;
    }
    if (this.phase === 'soft' || this.phase === 'loud') this.seg.push(chs);
  }

  onSeg(seg) {
    const mono = mixMono(seg.channels.map(removeDC));
    const d = attackLoudnessDb(mono, seg.sampleRate);
    if (d < this.noiseDb + 8) return;
    if (this.phase === 'soft') {
      this.soft.push(d);
      if (this.soft.length >= HITS) {
        this.phase = 'loud';
        this.progress(t('LAUT: Jetzt {n}× so laut wie möglich (ohne Übersteuerung).', { n: HITS }));
      } else this.progress(t('LEISE: {i}/{n} – weiter leise spielen …', { i: this.soft.length, n: HITS }));
    } else if (this.phase === 'loud') {
      this.loud.push(d);
      this.peakMax = Math.max(this.peakMax, peakAbs(seg.channels));
      if (this.loud.length >= HITS) this.finish();
      else this.progress(t('LAUT: {i}/{n} – weiter laut spielen …', { i: this.loud.length, n: HITS }));
    }
  }

  finish() {
    const softDb = median(this.soft), loudDb = median(this.loud);
    if (loudDb < softDb + 6) {
      this.loud = [];
      this.progress(t('Laut und leise liegen zu nah beieinander (< 6 dB). Bitte die lauten Töne noch einmal deutlich lauter spielen.'));
      return;
    }
    const { store, session } = this.app;
    store.calibration = {
      noiseDb: Math.round(this.noiseDb * 10) / 10,
      softDb: Math.round(softDb * 10) / 10,
      loudDb: Math.round(loudDb * 10) / 10,
      peakMax: this.peakMax,
      sampleRate: this.sr,
      date: new Date().toISOString(),
    };
    store.dirty = true;
    this.phase = null;
    session.setState('idle');
    bus.emit('calibration', store.calibration);
    this.progress(t('Kalibrierung abgeschlossen. Du kannst jetzt aufnehmen.'));
    if (this.peakMax >= 0.99) bus.emit('status', { msg: t('Achtung: Die lauten Töne haben übersteuert – Eingangspegel am Interface reduzieren und neu kalibrieren.'), kind: 'warn' });
    else if (loudDb - this.noiseDb < 35) bus.emit('status', { msg: t('Kalibriert – Rauschabstand gering (< 35 dB). Mehr Pegel oder leiseren Raum verwenden.'), kind: 'warn' });
    else bus.emit('status', { msg: t('Kalibriert: Rauschen {n} dB · leise {s} dB · laut {l} dB', { n: store.calibration.noiseDb, s: store.calibration.softDb, l: store.calibration.loudDb }), kind: 'ok' });
  }
}
