/**
 * Fehlende Töne auffüllen: Für jeden Velocity-Layer wird jeder fehlende Ton im
 * Bereich [low, high] aus dem nächstgelegenen aufgenommenen Ton per Varispeed
 * (Sinc-Resampling, Tonhöhe + Länge ändern sich gemeinsam – wie ein Tonband)
 * neu gerendert. Optional mit Tape-LFO (Wow/Flutter + Sättigung).
 */
import { t } from '../i18n/i18n.js';
import { positionsConstant, positionsModulated, interpolateAt } from '../dsp/resample.js';
import { makeCentsLfo, maxLfoCents, tapeColor } from '../dsp/tape.js';

export function planFill(app) {
  const st = app.store.settings;
  const lib = app.library;
  const { low, high, maxDistance } = st.interp;
  const L = st.instrument.layers;
  // Ohne Tonhöhe (Drums/Pads) ist Umpitchen auf Nachbartöne nicht sinnvoll
  if (!st.instrument.detectPitch) return [];

  const byLayer = Array.from({ length: L }, () => new Map());
  for (const s of lib.all) {
    if (s.source !== 'rec' || s.layer >= L) continue;
    const cur = byLayer[s.layer].get(s.note);
    if (!cur || s.quality > cur.quality) byLayer[s.layer].set(s.note, s);
  }

  const jobs = [];
  for (let l = 0; l < L; l++) {
    let pool = byLayer[l], borrowed = false;
    if (pool.size === 0) {
      for (let d = 1; d < L && pool.size === 0; d++) {
        if (l - d >= 0 && byLayer[l - d].size) pool = byLayer[l - d];
        else if (l + d < L && byLayer[l + d].size) pool = byLayer[l + d];
      }
      borrowed = true;
    }
    if (!pool.size) continue;
    const notes = [...pool.keys()].sort((a, b) => a - b);
    for (let n = Math.min(low, high); n <= Math.max(low, high); n++) {
      if (byLayer[l].has(n)) continue;
      let best = null, bd = 1e9;
      for (const k of notes) {
        const d = Math.abs(n - k);
        if (d < bd || (d === bd && k < n)) { bd = d; best = k; }   // bei Gleichstand: Quelle unterhalb (hochpitchen)
      }
      if (bd > maxDistance) continue;
      jobs.push({ note: n, layer: l, src: pool.get(best), shift: n - best, borrowed });
    }
  }
  return jobs;
}

export function renderJob(job, app) {
  const st = app.store.settings;
  const src = job.src;
  const sr = src.sampleRate;
  const ratio = Math.pow(2, job.shift / 12);
  const amt = Math.max(0, Math.min(1, st.interp.tapeAmount / 100));
  const len = src.channels[0].length;

  let pos;
  if (amt > 0) {
    const lfo = makeCentsLfo(sr, amt, st.interp.tapeRate, job.note * 131 + job.layer * 17 + 7);
    pos = positionsModulated(len, ratio, lfo, maxLfoCents(amt) + 1);
  } else {
    pos = positionsConstant(len, ratio);
  }
  const maxRatio = ratio * Math.pow(2, maxLfoCents(amt) / 1200);
  const cutoff = Math.min(1, 1 / maxRatio) * 0.97;
  const channels = src.channels.map(c => interpolateAt(c, pos, cutoff));
  if (amt > 0) tapeColor(channels, sr, amt);

  const lib = app.library;
  return {
    id: 0,
    source: 'interp',
    note: job.note, rootNote: job.note,
    fromNote: src.note, fromId: src.id, shift: job.shift,
    freq: src.freq ? src.freq * ratio : null,
    cents: src.cents, origCents: src.cents, retuned: src.retuned,
    pitchConf: src.pitchConf, pitchStab: src.pitchStab, noteSource: 'interp',
    velocity: job.borrowed ? lib.layerCenter(job.layer) : src.velocity,
    layer: job.layer, fixedLayer: true,
    attackDb: src.attackDb, peakDb: src.peakDb, clips: src.clips, endReason: src.endReason,
    quality: Math.max(0, Math.round((src.quality * (1 - 0.03 * Math.abs(job.shift)) - (job.borrowed ? 10 : 0)) * 10) / 10),
    qd: src.qd,
    channels, sampleRate: sr,
    duration: channels[0].length / sr,
    created: Date.now(),
    tape: amt,
  };
}

/** Füllt alle Lücken. onProgress(0..1, text). Gibt Anzahl erzeugter Töne zurück. */
export async function fillMissing(app, onProgress = () => {}) {
  const lib = app.library;
  lib.removeWhere(s => s.source === 'interp', { silent: true });
  lib.changed();
  const jobs = planFill(app);
  let t0 = performance.now();
  for (let i = 0; i < jobs.length; i++) {
    lib.add(renderJob(jobs[i], app), { silent: true });
    if (performance.now() - t0 > 40) {
      onProgress(i / jobs.length, t('{i}/{n} Töne gerendert', { i: i + 1, n: jobs.length }));
      await new Promise(r => setTimeout(r, 0));
      t0 = performance.now();
    }
  }
  lib.changed();
  onProgress(1, t('{n} Töne erzeugt', { n: jobs.length }));
  return jobs.length;
}
