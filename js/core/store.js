/**
 * Projekt-Zustand: Name, Einstellungen, Kalibrierung, Samples.
 * Einstellungen werden per Pfad gelesen/geschrieben: store.get('fades.inMs')
 */
import { DEFAULT_SETTINGS, INSTRUMENTS } from '../config.js';
import { bus } from './eventbus.js';
import { isValid, sanitizeSettings, sanitizeCalibration, cleanText } from './validate.js';

const clone = o => JSON.parse(JSON.stringify(o));

export function getDefault(path) {
  return path.split('.').reduce((o, k) => o?.[k], DEFAULT_SETTINGS);
}

export const store = {
  name: 'Mein Instrument',
  settings: clone(DEFAULT_SETTINGS),
  calibration: null,      // {noiseDb, softDb, loudDb, peakMax, date}
  samples: [],
  dirty: false,

  get(path) { return path.split('.').reduce((o, k) => o?.[k], this.settings); },

  set(path, value, { silent = false } = {}) {
    const keys = path.split('.');
    let o = this.settings;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    const last = keys[keys.length - 1];
    if (!isValid(path, value)) { console.warn('Ungültiger Wert verworfen:', path); return; }
    if (o[last] === value) return;
    o[last] = value;
    this.dirty = true;
    if (!silent) bus.emit('settings', { path, value });
  },

  setName(n) {
    this.name = cleanText(n) || 'Instrument';
    this.dirty = true;
    bus.emit('project:name', this.name);
  },

  instrument() { return INSTRUMENTS[this.settings.instrument.type] || INSTRUMENTS.custom; },

  reset() {
    this.name = 'Mein Instrument';
    this.settings = clone(DEFAULT_SETTINGS);
    this.calibration = null;
    this.samples = [];
    this.dirty = false;
  },

  /** Lädt Projektdaten (ohne Samples). Alles wird gegen das Schema validiert (nicht vertrauenswürdige Datei). */
  loadFrom(meta) {
    this.reset();
    this.name = cleanText(meta?.name) || 'Instrument';
    this.settings = sanitizeSettings(meta?.settings);
    this.calibration = sanitizeCalibration(meta?.calibration);
  },
};
