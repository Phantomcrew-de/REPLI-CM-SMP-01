/** DSP-Tests: Tonhöhe, Resampling, Segmentierung, Take-Verarbeitung, Velocity, Interpolation. */
import { check, summary, tone, m2f, sr, makeApp } from './helpers.mjs';
import { detectPitch } from '../js/dsp/pitch.js';
import { resample } from '../js/dsp/resample.js';
import { Segmenter } from '../js/audio/segmenter.js';
import { processTake } from '../js/dsp/process.js';
import { velocityFromDb } from '../js/sampler/calibration.js';
import { planFill, renderJob } from '../js/sampler/interpolate.js';

// Tonhöhe über den Klavierumfang (+13 Cent verstimmt)
for (const m of [24, 28, 40, 52, 60, 69, 81, 96, 105]) {
  const p = detectPitch(tone(m2f(m), 1.2, 0.5, 13), sr, { minHz: 26, maxHz: 4400 });
  const err = (69 + 12 * Math.log2(p.freq / 440) - m) * 100;
  check(Math.abs(err - 13) < 3, `Pitch MIDI ${m}: ${err.toFixed(1)} ct`);
}

// Varispeed +2 Halbtöne
const r = resample(tone(440, 1), Math.pow(2, 2 / 12));
const p2 = detectPitch(r, sr, { minHz: 30, maxHz: 4000 });
check(Math.abs(69 + 12 * Math.log2(p2.freq / 440) - 71) < 0.02, 'Resampling +2 HT exakt');

// Segmenter: 3 getrennte Töne + 2 direkt aufeinanderfolgende (Retrigger)
const noise = () => (Math.random() * 2 - 1) * 0.0005;
const parts = [new Float32Array(sr * 0.5).map(noise), tone(220, 1, 0.3), new Float32Array(sr * 0.6).map(noise),
  tone(330, 1, 0.05), new Float32Array(sr * 0.6).map(noise), tone(440, 0.6, 0.05), tone(494, 0.8, 0.5), new Float32Array(sr * 0.6).map(noise)];
const S = new Float32Array(parts.reduce((a, b) => a + b.length, 0));
let o = 0; for (const x of parts) { S.set(x, o); o += x.length; }
const segs = [];
const seg = new Segmenter({ sampleRate: sr, onDb: -50, offDb: -60, holdMs: 250, maxLength: 8, retrigger: true, onSegment: s => segs.push(s) });
for (let i = 0; i < S.length; i += 1024) seg.push([S.subarray(i, Math.min(S.length, i + 1024))]);
seg.flush();
check(segs.length === 4 && segs[2].reason === 'retrigger', `Segmenter: 4 Takes inkl. Retrigger (${segs.map(s => s.reason).join(',')})`);

// Modus „ungestimmt“: +30 ct werden exakt auf den Halbton gezogen
const app = makeApp({ notes: [60], amps: [0.5], takes: 1 });
app.store.settings.instrument.mode = 'untuned';
const t = processTake({ channels: [tone(m2f(60), 1, 0.4, 30)], sampleRate: sr, reason: 'silence' }, app);
const pp = detectPitch(t.channels[0], sr, {});
check(t.note === 60 && t.retuned && Math.abs((69 + 12 * Math.log2(pp.freq / 440) - 60) * 100) < 1, 'Ungestimmt: auf ±1 ct korrigiert');

// Velocity-Mapping monoton und begrenzt
const cal = { noiseDb: -66, softDb: -30, loudDb: -8 };
const v = [-50, -30, -20, -8, 0].map(d => velocityFromDb(d, cal));
check(v.every((x, i) => i === 0 || x >= v[i - 1]) && v[0] >= 1 && v[4] <= 127, `Velocity monoton: ${v}`);

// Interpolation füllt Lücken, Tape-LFO verändert Signal, bleibt in Grenzen
const a2 = makeApp({ notes: [55, 60, 64], amps: [0.5], takes: 1, layers: 1 });
a2.store.settings.interp.low = 50; a2.store.settings.interp.high = 70;
const jobs = planFill(a2);
check(jobs.length === 15 && !jobs.some(j => [50, 69, 70].includes(j.note)) && jobs.every(j => Math.abs(j.shift) <= 4), `Interpolation: ${jobs.length} Lücken innerhalb ±4 HT`);
a2.store.settings.interp.tapeAmount = 60;
const tj = renderJob(jobs[0], a2);
check(tj.channels[0].every(Number.isFinite) && Math.max(...tj.channels[0].map(Math.abs)) <= 1, 'Tape-LFO: Ausgabe gültig');
const pj = detectPitch(renderJob(jobs.find(j => j.note === 57), { ...a2, store: { ...a2.store, settings: { ...a2.store.settings, interp: { ...a2.store.settings.interp, tapeAmount: 0 } } } }).channels[0], sr, {});
check(Math.abs(pj.midi - 57 - 0.17) < 0.05, 'Interpolierter Ton hat korrekte Tonhöhe (inkl. Original-Cent)');

summary('DSP');
