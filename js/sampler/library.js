/**
 * Sample-Bibliothek: verwaltet alle Takes, ordnet sie Slots (Note × Velocity-Layer) zu,
 * sortiert jeden Slot nach Qualität (rr1 = bester Take) und vergibt saubere Namen:
 *   <Instrument>_<Note>[_<Pad>]_v<Layer>_rr<Nr>
 */
import { t } from '../i18n/i18n.js';
import { bus } from '../core/eventbus.js';
import { fileNoteName, setMiddleC } from '../core/notes.js';
import { GM_DRUMS } from '../config.js';

let nextId = 1;

export function safeName(s) {
  return (s || 'Instrument').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'Instrument';
}

export const slotKey = (note, layer) => note * 16 + layer;

export class Library {
  constructor(app) {
    this.app = app;
    this.store = app.store;
    this._cache = null;
    bus.on('settings', ({ path, value }) => {
      if (path === 'instrument.layers') this.relayer();
      if (path === 'instrument.middleC') { setMiddleC(value); this.changed(); }
      if (path === 'instrument.type') this.changed();
    });
    bus.on('project:name', () => this.changed());
  }

  get all() { return this.store.samples; }
  get layers() { return this.store.settings.instrument.layers; }

  bound(l) { return Math.round(l * 127 / this.layers); }
  layerFor(v) {
    for (let l = 0; l < this.layers; l++) if (v <= this.bound(l + 1)) return l;
    return this.layers - 1;
  }
  layerRange(l) { return [this.bound(l) + 1, this.bound(l + 1)]; }
  layerCenter(l) { const [a, b] = this.layerRange(l); return Math.round((a + b) / 2); }

  add(s, { silent = false } = {}) {
    if (!s.id) s.id = nextId++;
    else nextId = Math.max(nextId, s.id + 1);
    if (!s.fixedLayer || s.layer == null || s.layer >= this.layers) s.layer = this.layerFor(s.velocity);
    this.store.samples.push(s);
    if (!silent) this.changed();
    return s;
  }

  get(id) { return this.all.find(s => s.id === id); }

  remove(id) {
    const i = this.all.findIndex(s => s.id === id);
    if (i >= 0) { this.all.splice(i, 1); this.changed(); }
  }

  removeWhere(fn, { silent = false } = {}) {
    const before = this.all.length;
    this.store.samples = this.all.filter(s => !fn(s));
    if (this.all.length !== before && !silent) this.changed();
    return before - this.all.length;
  }

  setNote(id, note) {
    const s = this.get(id);
    if (!s) return;
    s.note = s.rootNote = Math.max(0, Math.min(127, note));
    s.noteSource = 'manual';
    this.changed();
  }

  relayer() {
    const hadInterp = this.removeWhere(s => s.source === 'interp', { silent: true });
    for (const s of this.all) s.layer = this.layerFor(s.velocity);
    this.changed();
    if (hadInterp) bus.emit('status', { msg: t('Layer-Anzahl geändert – interpolierte Töne wurden entfernt, bitte neu auffüllen.'), kind: 'warn' });
  }

  changed() {
    this._cache = null;
    this.renumber();
    this.store.dirty = true;
    bus.emit('samples');
  }

  isDrum() { return !this.store.instrument().pitched; }

  label(note) {
    return this.isDrum() ? `${fileNoteName(note)}_${GM_DRUMS[note] || 'Pad'}` : fileNoteName(note);
  }

  /** {slots: Map(key -> Sample[] nach Qualität), notesByLayer: Array<number[]>} */
  index() {
    if (this._cache) return this._cache;
    const slots = new Map();
    for (const s of this.all) {
      const k = slotKey(s.note, s.layer);
      if (!slots.has(k)) slots.set(k, []);
      slots.get(k).push(s);
    }
    const notesByLayer = Array.from({ length: this.layers }, () => []);
    for (const [k, arr] of slots) {
      arr.sort((a, b) => b.quality - a.quality || a.created - b.created);
      const layer = k % 16;
      if (layer < this.layers) notesByLayer[layer].push(Math.floor(k / 16));
    }
    notesByLayer.forEach(a => a.sort((x, y) => x - y));
    this._cache = { slots, notesByLayer };
    return this._cache;
  }

  slot(note, layer) { return this.index().slots.get(slotKey(note, layer)) || []; }

  renumber() {
    this._cache = null;
    const base = safeName(this.store.name);
    for (const arr of this.index().slots.values()) {
      arr.forEach((s, i) => { s.rr = i; s.name = `${base}_${this.label(s.note)}_v${s.layer + 1}_rr${i + 1}`; });
    }
  }

  /** Für die Vorschau: passenden Slot zu Note+Velocity finden (nächster Ton im Layer). */
  pick(note, vel) {
    const { notesByLayer, slots } = this.index();
    const L = this.layers;
    const want = this.layerFor(vel);
    const order = [want];
    for (let d = 1; d < L; d++) { if (want - d >= 0) order.push(want - d); if (want + d < L) order.push(want + d); }
    for (const l of order) {
      let best = null, bd = 1e9;
      for (const n of notesByLayer[l]) {
        const d = Math.abs(n - note);
        if (d < bd || (d === bd && n < note)) { bd = d; best = n; }
      }
      if (best != null && bd <= 24) return { samples: slots.get(slotKey(best, l)), shift: note - best, layer: l };
    }
    return null;
  }

  stats() {
    let rec = 0, interp = 0;
    const notes = new Set();
    for (const s of this.all) { s.source === 'interp' ? interp++ : rec++; notes.add(s.note); }
    return { rec, interp, notes: notes.size, slots: this.index().slots.size };
  }

  coverage() {
    const m = new Map();  // note -> 'rec' | 'interp'
    for (const s of this.all) {
      if (s.source === 'rec') m.set(s.note, 'rec');
      else if (!m.has(s.note)) m.set(s.note, 'interp');
    }
    return m;
  }
}
