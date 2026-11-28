/**
 * Vorschau-Sampler: spielt das aufgenommene Instrument über QWERTY/MIDI/Maus.
 * Fehlende Töne werden zur Vorschau per playbackRate vom Nachbarton abgeleitet.
 */
import { bus } from '../core/eventbus.js';
import { slotKey } from './library.js';

export class VoicePlayer {
  constructor(app) {
    this.app = app;
    this.cache = new WeakMap();
    this.voices = new Map();
    this.rr = new Map();
  }

  buffer(sample) {
    let b = this.cache.get(sample);
    if (b) return b;
    const ctx = this.app.engine.getContext();
    b = ctx.createBuffer(sample.channels.length, sample.channels[0].length, sample.sampleRate);
    sample.channels.forEach((c, i) => b.copyToChannel(c, i));
    this.cache.set(sample, b);
    return b;
  }

  gainFor(vel) {
    const vt = this.app.store.settings.export.veltrack / 100;
    const v = vel / 127;
    return (1 - vt) + vt * v * v;
  }

  /** Einzelnen Take direkt abspielen (Liste / Waveform). */
  playSample(sample) {
    this.stopAll(0.02);
    const ctx = this.app.engine.getContext();
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(sample);
    const g = ctx.createGain();
    src.connect(g); g.connect(this.app.engine.master);
    src.start();
    this.voices.set('audition', { src, g });
    src.onended = () => { if (this.voices.get('audition')?.src === src) this.voices.delete('audition'); };
  }

  noteOn(note, vel = 100) {
    bus.emit('note:on', { note, vel });
    const hit = this.app.library.pick(note, vel);
    if (!hit) return;
    const ctx = this.app.engine.getContext();
    const key = slotKey(note - hit.shift, hit.layer);
    const n = (this.rr.get(key) || 0);
    this.rr.set(key, n + 1);
    const sample = hit.samples[n % hit.samples.length];

    this.release(note, 0.03);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(sample);
    let rate = Math.pow(2, hit.shift / 12);
    if (this.app.store.settings.export.fineTune && !sample.retuned && sample.cents) rate *= Math.pow(2, -sample.cents / 1200);
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = this.gainFor(vel);
    src.connect(g); g.connect(this.app.engine.master);
    src.start();
    const voice = { src, g };
    this.voices.set(note, voice);
    src.onended = () => { if (this.voices.get(note) === voice) this.voices.delete(note); };
  }

  noteOff(note) {
    bus.emit('note:off', { note });
    const inst = this.app.store.instrument();
    if (inst.oneShot) return;
    this.release(note, inst.release || 0.3);
  }

  release(key, time) {
    const v = this.voices.get(key);
    if (!v) return;
    const ctx = this.app.engine.ctx;
    const t = ctx.currentTime;
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.setTargetAtTime(0, t, time / 4);
    v.src.stop(t + time * 1.5);
    this.voices.delete(key);
  }

  stopAll(time = 0.05) {
    for (const k of [...this.voices.keys()]) this.release(k, time);
  }
}
