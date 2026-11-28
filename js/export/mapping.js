/**
 * Baut aus der Bibliothek eine formatneutrale Zuordnung (Regions mit Key-/Velocity-Bereichen,
 * Round-Robins und Dateipfaden). SFZ- und Ableton-Writer arbeiten nur auf diesem Mapping.
 */
import { peakAbs } from '../dsp/analysis.js';
import { safeName } from '../sampler/library.js';
import { noteName } from '../core/notes.js';
import { t } from '../i18n/i18n.js';

export function buildMapping(app, { drum }) {
  const st = app.store.settings;
  const ex = st.export;
  const lib = app.library;
  const { slots } = lib.index();
  const L = st.instrument.layers;

  // 1) Auswahl: pro Slot beste Takes (rr1 = beste Qualität). Der beste bleibt immer erhalten.
  const chosen = new Map();
  for (const [key, arr] of slots) {
    const ok = arr.filter((s, i) => i === 0 || s.quality >= ex.minQuality).slice(0, Math.max(1, ex.maxRR));
    chosen.set(key, ok);
  }

  // 2) Globale Normalisierung (Dynamik zwischen den Layern bleibt erhalten)
  let gain = 1;
  if (ex.normalize) {
    let pk = 0;
    for (const arr of chosen.values()) for (const s of arr) pk = Math.max(pk, peakAbs(s.channels));
    if (pk > 0) gain = Math.pow(10, -0.3 / 20) / pk;
  }

  // 4) Velocity-Bereiche
  const presentLayers = [...new Set([...chosen.keys()].map(k => k % 16))].filter(l => l < L).sort((a, b) => a - b);
  const contiguous = layers => {
    const out = new Map();
    layers.forEach((l, i) => {
      const lo = i === 0 ? 1 : lib.layerRange(layers[i - 1])[1] + 1;
      const hi = i === layers.length - 1 ? 127 : lib.layerRange(l)[1];
      out.set(l, [lo, hi]);
    });
    return out;
  };
  const globalVel = contiguous(presentLayers);

  const regions = [];
  const { low, high } = st.interp;

  if (drum) {
    // pro Pad eigene Velocity-Aufteilung, keine Key-Streckung
    const byNote = new Map();
    for (const key of chosen.keys()) {
      const n = Math.floor(key / 16);
      if (!byNote.has(n)) byNote.set(n, []);
      byNote.get(n).push(key % 16);
    }
    for (const [n, layers] of byNote) {
      layers.sort((a, b) => a - b);
      const vel = contiguous(layers);
      for (const l of layers) pushSlot(n, l, n, n, vel.get(l));
    }
  } else {
    for (const l of presentLayers) {
      const notes = [...chosen.keys()].filter(k => k % 16 === l).map(k => Math.floor(k / 16)).sort((a, b) => a - b);
      notes.forEach((n, i) => {
        const lokey = i === 0 ? Math.max(0, Math.min(n, low)) : Math.floor((notes[i - 1] + n) / 2) + 1;
        const hikey = i === notes.length - 1 ? Math.min(127, Math.max(n, high)) : Math.floor((n + notes[i + 1]) / 2);
        pushSlot(n, l, lokey, hikey, globalVel.get(l));
      });
    }
  }

  function pushSlot(note, layer, lokey, hikey, [lovel, hivel]) {
    const arr = chosen.get(note * 16 + layer);
    arr.forEach((s, i) => {
      regions.push({
        sample: s, file: `${s.name}.wav`, root: note, lokey, hikey, lovel, hivel,
        rr: i, rrCount: arr.length,
        tune: ex.fineTune && !s.retuned && s.cents ? -Math.round(s.cents) : 0,
        layer, pad: lib.label(note),
      });
    });
  }

  const inst = app.store.instrument();
  return {
    name: app.store.name,
    safe: safeName(app.store.name),
    drum,
    oneShot: !!inst.oneShot,
    release: inst.release || 0.3,
    veltrack: ex.veltrack,
    gain,
    bitDepth: ex.bitDepth,
    layers: L,
    regions,
    instrumentLabel: t(inst.label),
    mode: st.instrument.mode,
    noteLabel: noteName,
    labelOf: n => lib.label(n),
  };
}

/** Unterordner für ein Sample je nach gewählter Ordnerstruktur */
export function sampleFolder(map, s, layout) {
  if (layout === 'velocity') return `v${s.layer + 1}/`;
  if (layout === 'note') return `${map.labelOf(s.note)}/`;
  return '';
}
