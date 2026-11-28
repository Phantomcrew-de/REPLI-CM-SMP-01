/**
 * Eingabevalidierung (OWASP ASVS V5 / V12): Alles, was aus Dateien kommt (Projektdateien,
 * WAVs, ZIPs), gilt als nicht vertrauenswürdig und wird gegen ein Schema geprüft.
 * Prinzip: Positivliste. Unbekannte Felder werden verworfen, ungültige Werte durch Standardwerte ersetzt.
 */
import { DEFAULT_SETTINGS, INSTRUMENTS } from '../config.js';
import { TARGETS } from '../export/targets.js';

/** Harte Grenzen gegen Speicher-/Rechenzeit-Erschöpfung (DoS) */
export const LIMITS = Object.freeze({
  maxProjectBytes: 2 * 1024 ** 3,     // 2 GiB Projektdatei
  maxJsonBytes: 32 * 1024 ** 2,       // 32 MiB project.json
  maxZipEntries: 20000,
  maxSamples: 5000,
  maxSampleSeconds: 60,
  maxTotalFrames: 400e6,              // ≈ 1,6 GB Float32 im Speicher
  minRate: 8000,
  maxRate: 192000,
  maxChannels: 2,
  nameMax: 64,
});

/** Entfernt Steuerzeichen, Zeilenumbrüche und Bidi-Override-Zeichen (Spoofing) aus Texten. */
export function cleanText(s, max = LIMITS.nameMax) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .trim()
    .slice(0, max);
}

const num = (min, max, int = false) => ({ type: 'number', min, max, int });
const bool = { type: 'bool' };
const oneOf = (...values) => ({ type: 'enum', values });

/** Schema aller Einstellungen – muss zu DEFAULT_SETTINGS passen (wird im Test geprüft). */
export const SETTINGS_SCHEMA = {
  'input.deviceId': { type: 'string', max: 256 },
  'input.outputId': { type: 'string', max: 256 },
  'input.route': oneOf('mono-1', 'mono-2', 'mono-sum', 'stereo'),
  'input.gainDb': num(-24, 24),
  'input.monitor': bool,
  'capture.maxLength': num(1, 30),
  'capture.holdMs': num(50, 1500),
  'capture.preRollMs': num(0, 30),
  'capture.triggerMargin': num(6, 36),
  'capture.retrigger': bool,
  'capture.trim': bool,
  'fades.inOn': bool,
  'fades.inMs': num(0, 200),
  'fades.outOn': bool,
  'fades.outMs': num(0, 2000),
  'instrument.type': oneOf(...Object.keys(INSTRUMENTS)),
  'instrument.mode': oneOf('tuned', 'untuned'),
  'instrument.detectPitch': bool,
  'instrument.layers': oneOf(1, 2, 3, 4, 5, 6, 8, 10, 12, 16),
  'instrument.middleC': oneOf('C3', 'C4'),
  'instrument.padNote': num(0, 127, true),
  'instrument.autoAdvance': num(0, 16, true),
  'instrument.velCurve': num(0.4, 2.5),
  'interp.low': num(0, 127, true),
  'interp.high': num(0, 127, true),
  'interp.maxDistance': num(1, 24, true),
  'interp.tapeAmount': num(0, 100),
  'interp.tapeRate': num(0.1, 8),
  'export.format': oneOf(...Object.keys(TARGETS)),
  'export.bitDepth': oneOf(16, 24, 32),
  'export.layout': oneOf('velocity', 'note', 'flat'),
  'export.normalize': bool,
  'export.fineTune': bool,
  'export.minQuality': num(0, 95),
  'export.maxRR': num(1, 8, true),
  'export.veltrack': num(0, 100),
};

export function isValid(path, v) {
  const r = SETTINGS_SCHEMA[path];
  if (!r) return false;
  switch (r.type) {
    case 'number': return typeof v === 'number' && Number.isFinite(v) && v >= r.min && v <= r.max && (!r.int || Number.isInteger(v));
    case 'bool': return typeof v === 'boolean';
    case 'enum': return r.values.includes(v);
    case 'string': return typeof v === 'string' && v.length <= r.max;
    default: return false;
  }
}

const getPath = (o, p) => p.split('.').reduce((a, k) => (a != null && Object.prototype.hasOwnProperty.call(a, k) ? a[k] : undefined), o);

/** Baut aus beliebigen Eingabedaten ein vollständiges, gültiges Settings-Objekt. */
export function sanitizeSettings(raw) {
  const out = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  for (const path of Object.keys(SETTINGS_SCHEMA)) {
    const v = getPath(raw, path);
    if (v === undefined || !isValid(path, v)) continue;
    const [a, b] = path.split('.');
    out[a][b] = v;
  }
  return out;
}

const finite = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

export function sanitizeCalibration(c) {
  if (!c || typeof c !== 'object') return null;
  const ok = finite(c.noiseDb, -200, 0) && finite(c.softDb, -200, 10) && finite(c.loudDb, -200, 10) && c.loudDb > c.softDb;
  if (!ok) return null;
  return {
    noiseDb: c.noiseDb, softDb: c.softDb, loudDb: c.loudDb,
    peakMax: finite(c.peakMax, 0, 2) ? c.peakMax : 0,
    sampleRate: finite(c.sampleRate, LIMITS.minRate, LIMITS.maxRate) ? c.sampleRate : 48000,
    date: typeof c.date === 'string' ? cleanText(c.date, 40) : '',
  };
}

const SAMPLE_FIELDS = {
  id: v => Number.isInteger(v) && v > 0 && v < 1e9,
  source: v => v === 'rec' || v === 'interp',
  note: v => Number.isInteger(v) && v >= 0 && v <= 127,
  rootNote: v => Number.isInteger(v) && v >= 0 && v <= 127,
  freq: v => v === null || finite(v, 1, 40000),
  cents: v => finite(v, -100, 100),
  origCents: v => finite(v, -100, 100),
  retuned: v => typeof v === 'boolean',
  pitchConf: v => finite(v, 0, 1),
  pitchStab: v => finite(v, 0, 10000),
  noteSource: v => ['detected', 'fallback', 'pad', 'manual', 'interp'].includes(v),
  velocity: v => Number.isInteger(v) && v >= 1 && v <= 127,
  attackDb: v => finite(v, -300, 40),
  peakDb: v => finite(v, -300, 40),
  clips: v => Number.isInteger(v) && v >= 0,
  endReason: v => ['silence', 'stop', 'retrigger', 'maxlen'].includes(v),
  quality: v => finite(v, 0, 100),
  layer: v => Number.isInteger(v) && v >= 0 && v < 16,
  fixedLayer: v => typeof v === 'boolean',
  fromNote: v => v === null || (Number.isInteger(v) && v >= 0 && v <= 127),
  fromId: v => v === null || (Number.isInteger(v) && v > 0),
  shift: v => Number.isInteger(v) && v >= -127 && v <= 127,
  created: v => finite(v, 0, 1e14),
  tape: v => finite(v, 0, 1),
};
const QD_KEYS = ['snr', 'clip', 'pitch', 'decay', 'start'];

/** Positivliste für Sample-Metadaten aus Projektdateien. Gibt null zurück, wenn Pflichtfelder fehlen. */
export function sanitizeSampleMeta(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {};
  for (const [k, check] of Object.entries(SAMPLE_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(m, k) && check(m[k])) out[k] = m[k];
  }
  if (!out.id || out.note == null || out.velocity == null || !out.source || out.quality == null) return null;
  out.rootNote ??= out.note;
  out.cents ??= 0; out.origCents ??= out.cents;
  out.retuned ??= false; out.noteSource ??= 'manual'; out.endReason ??= 'stop';
  out.created ??= Date.now();
  out.qd = {};
  for (const k of QD_KEYS) out.qd[k] = finite(m.qd?.[k], 0, 1) ? m.qd[k] : 0;
  return out;
}

/** Erlaubte Pfade für Audiodateien innerhalb der Projektdatei */
export const AUDIO_PATH = /^audio\/[0-9]{1,9}\.wav$/;
