/**
 * Aufnahme-Session: verteilt die Eingangsblöcke an Meter, Kalibrierung, Segmenter
 * und Live-Stimmgerät und verarbeitet jedes erkannte Segment zu einem Take.
 */
import { t } from '../i18n/i18n.js';
import { bus } from '../core/eventbus.js';
import { Segmenter } from '../audio/segmenter.js';
import { processTake } from '../dsp/process.js';
import { detectPitch } from '../dsp/pitch.js';
import { freqToMidi, noteName } from '../core/notes.js';

export class Session {
  constructor(app) {
    this.app = app;
    this.state = 'idle';            // idle | armed | calibrating
    this.padCount = 0;
    this.segmenter = new Segmenter({
      onSegment: s => this.handleSegment(s),
      onState: s => bus.emit('rec:state', s),
    });
    this.tuneBuf = new Float32Array(8192);
    this.tunePos = 0;
    this.tuneT = 0;

    bus.on('settings', ({ path }) => {
      if (path.startsWith('capture.') || path === 'input.route') this.configure();
      if (path === 'instrument.padNote') this.padCount = 0;
    });
    bus.on('calibration', () => this.configure());
    bus.on('engine:state', ({ running }) => {
      this.configure();
      if (!running && this.state !== 'idle') this.setState('idle');
    });
  }

  setState(s) {
    this.state = s;
    bus.emit('session:state', s);
  }

  thresholds() {
    const cal = this.app.store.calibration;
    const c = this.app.store.settings.capture;
    const noise = Math.max(cal?.noiseDb ?? -60, -90);
    let on = noise + c.triggerMargin;
    if (cal) on = Math.min(on, cal.softDb - 6);
    on = Math.max(on, noise + 6);
    return { noise, on, off: noise + 5 };
  }

  configure() {
    const c = this.app.store.settings.capture;
    const t = this.thresholds();
    this.segmenter.configure({
      sampleRate: this.app.engine.sampleRate,
      onDb: t.on, offDb: t.off,
      holdMs: c.holdMs, maxLength: c.maxLength, preRollMs: Math.max(10, c.preRollMs + 5),
      retrigger: c.retrigger,
    });
  }

  onChunk(chs) {
    const peaks = chs.map(c => {
      let m = 0;
      for (let i = 0; i < c.length; i++) { const a = c[i] < 0 ? -c[i] : c[i]; if (a > m) m = a; }
      return m;
    });
    bus.emit('meter', peaks);
    if (this.state === 'calibrating') { this.app.calibrator.push(chs); return; }
    if (this.state === 'armed') {
      this.segmenter.push(chs);
      this.tuner(chs);
    }
  }

  arm() {
    const { engine, store } = this.app;
    if (!engine.running) { bus.emit('status', { msg: t('Bitte zuerst Audio starten (Panel INPUT).'), kind: 'warn' }); return false; }
    if (!store.calibration) { bus.emit('status', { msg: t('Bitte zuerst kalibrieren – leise und laute Töne einspielen.'), kind: 'warn' }); return false; }
    this.configure();
    this.segmenter.reset();
    this.setState('armed');
    bus.emit('rec:state', 'listen');
    bus.emit('status', { msg: t('Aufnahme bereit – einfach spielen. Jeder Ton wird automatisch erkannt.'), kind: 'ok' });
    return true;
  }

  stop() {
    if (this.state === 'armed') this.segmenter.flush();
    if (this.state === 'calibrating') this.app.calibrator.cancel();
    this.setState('idle');
    bus.emit('rec:state', 'idle');
    bus.emit('tuner', null);
  }

  tuner(chs) {
    const st = this.app.store.settings;
    if (!st.instrument.detectPitch) return;
    const c = chs[0];
    const buf = this.tuneBuf, N = buf.length;
    if (c.length >= N) { buf.set(c.subarray(c.length - N)); this.tunePos = 0; }
    else {
      const first = Math.min(c.length, N - this.tunePos);
      buf.set(c.subarray(0, first), this.tunePos);
      if (first < c.length) buf.set(c.subarray(first), 0);
      this.tunePos = (this.tunePos + c.length) % N;
    }
    const now = performance.now();
    if (now - this.tuneT < 110) return;
    this.tuneT = now;
    if (this.segmenter.lastDb < this.thresholds().on - 6) { bus.emit('tuner', null); return; }
    const lin = new Float32Array(N);
    lin.set(buf.subarray(this.tunePos));
    lin.set(buf.subarray(0, this.tunePos), N - this.tunePos);
    const inst = this.app.store.instrument();
    const p = detectPitch(lin, this.app.engine.sampleRate, { minHz: Math.max(inst.minHz, 35), maxHz: inst.maxHz, maxFrames: 1 });
    bus.emit('tuner', p && p.conf > 0.5 ? { midi: freqToMidi(p.freq), conf: p.conf } : null);
  }

  handleSegment(seg) {
    const { store, library } = this.app;
    let s;
    try { s = processTake(seg, this.app); }
    catch (e) { console.error(e); bus.emit('status', { msg: t('Fehler bei der Verarbeitung: {msg}', { msg: e.message }), kind: 'error' }); return; }
    if (!s) { bus.emit('status', { msg: t('Take verworfen (zu leise oder zu kurz).'), kind: 'warn' }); return; }
    library.add(s);
    bus.emit('take', s);

    const info = `${noteName(s.note)}${s.noteSource === 'detected' ? '' : ' (' + t('Pad') + ')'} · Vel ${s.velocity} · Layer ${s.layer + 1} · Q ${Math.round(s.quality)}`;
    const warn = s.clips > 0 ? ' · ' + t('ÜBERSTEUERT!') : s.noteSource === 'fallback' ? ' · ' + t('Tonhöhe unsicher') : '';
    bus.emit('status', { msg: t('Take: {info}', { info: info + warn }), kind: warn ? 'warn' : 'ok' });

    const adv = store.settings.instrument.autoAdvance;
    if (adv > 0 && s.noteSource !== 'detected') {
      this.padCount++;
      if (this.padCount >= adv) store.set('instrument.padNote', Math.min(127, store.settings.instrument.padNote + 1));
    }
  }

  discardLast() {
    const lib = this.app.library;
    const recs = lib.all.filter(s => s.source === 'rec');
    if (!recs.length) return;
    const last = recs.reduce((a, b) => (b.created > a.created ? b : a));
    lib.remove(last.id);
    if (this.padCount > 0) this.padCount--;
    bus.emit('status', { msg: t('Letzter Take verworfen.'), kind: 'info' });
  }
}
