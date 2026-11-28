export const APP = { name: 'REPLI CM', model: 'SMP-01', vendor: 'Phantomcrew', full: 'REPLI CM SMP-01', version: '2.0.0', projectExt: '.smp01' };

/**
 * Zentrale Konfiguration: Instrument-Presets und Standard-Einstellungen.
 * Neue Instrumente einfach hier ergänzen.
 */
export const INSTRUMENTS = {
  // tonal – Saiten / Tasten
  piano:      { label: 'Klavier',    pitched: true,  minHz: 26,  maxHz: 4400, range: [21, 108], release: 0.6,  oneShot: false },
  guitar:     { label: 'Gitarre',    pitched: true,  minHz: 70,  maxHz: 1400, range: [40, 88],  release: 0.4,  oneShot: false },
  bass:       { label: 'Bass',       pitched: true,  minHz: 28,  maxHz: 520,  range: [28, 67],  release: 0.25, oneShot: false },
  violin:     { label: 'Geige',      pitched: true,  minHz: 180, maxHz: 3600, range: [55, 100], release: 0.35, oneShot: false },
  viola:      { label: 'Bratsche',   pitched: true,  minHz: 120, maxHz: 2400, range: [48, 91],  release: 0.35, oneShot: false },
  cello:      { label: 'Cello',      pitched: true,  minHz: 60,  maxHz: 1100, range: [36, 76],  release: 0.4,  oneShot: false },
  // tonal – Bläser / Balg
  flute:      { label: 'Flöte',      pitched: true,  minHz: 240, maxHz: 2600, range: [60, 96],  release: 0.25, oneShot: false },
  oboe:       { label: 'Oboe',       pitched: true,  minHz: 220, maxHz: 1800, range: [58, 91],  release: 0.25, oneShot: false },
  trumpet:    { label: 'Trompete',   pitched: true,  minHz: 150, maxHz: 1200, range: [52, 84],  release: 0.2,  oneShot: false },
  horn:       { label: 'Horn',       pitched: true,  minHz: 55,  maxHz: 800,  range: [34, 77],  release: 0.35, oneShot: false },
  accordion:  { label: 'Akkordeon',  pitched: true,  minHz: 40,  maxHz: 2200, range: [40, 96],  release: 0.2,  oneShot: false },
  voice:      { label: 'Stimme / Vocal', pitched: true, minHz: 70, maxHz: 1400, range: [36, 84], release: 0.3, oneShot: false },
  // tonal – Mallets
  kalimba:    { label: 'Kalimba',    pitched: true,  minHz: 220, maxHz: 2400, range: [60, 88],  release: 1.2,  oneShot: false },
  xylophone:  { label: 'Xylophon',   pitched: true,  minHz: 340, maxHz: 4800, range: [65, 108], release: 0.6,  oneShot: true },
  // ungestimmt
  drums:      { label: 'Drums',      pitched: false, minHz: 40,  maxHz: 1200, range: [36, 59],  release: 0.05, oneShot: true },
  percussion: { label: 'Percussion', pitched: false, minHz: 60,  maxHz: 2500, range: [60, 81],  release: 0.05, oneShot: true },
  rndfx:      { label: 'RND FX Perc', pitched: false, minHz: 40, maxHz: 4000, range: [36, 84],  release: 0.05, oneShot: true },
  custom:     { label: 'Eigenes (tonal)', pitched: true, minHz: 30, maxHz: 4200, range: [21, 108], release: 0.4, oneShot: false },
};

/** Gruppierung für das Auswahlmenü */
export const INSTRUMENT_GROUPS = [
  ['Tasten & Saiten', ['piano', 'guitar', 'bass', 'violin', 'viola', 'cello']],
  ['Bläser, Balg & Stimme', ['flute', 'oboe', 'trumpet', 'horn', 'accordion', 'voice']],
  ['Mallets', ['kalimba', 'xylophone']],
  ['Ungestimmt / Drums', ['drums', 'percussion', 'rndfx']],
  ['Sonstiges', ['custom']],
];

export const DEFAULT_SETTINGS = {
  input: {
    deviceId: '',
    outputId: '',
    route: 'mono-1',        // mono-1 | mono-2 | mono-sum | stereo
    gainDb: 0,
    monitor: false,
  },
  capture: {
    maxLength: 8,           // s
    holdMs: 250,            // Stille bis Take-Ende
    preRollMs: 5,           // Vorlauf vor dem Anschlag
    triggerMargin: 12,      // dB über Grundrauschen
    retrigger: true,        // neuen Anschlag erkennen und splitten
    trim: true,
  },
  fades: { inOn: true, inMs: 2, outOn: true, outMs: 40 },
  instrument: {
    type: 'piano',
    mode: 'tuned',          // tuned = gestimmt | untuned = ungestimmt (auf nächsten Ton pitchen)
    detectPitch: true,
    layers: 4,
    middleC: 'C3',
    padNote: 60,            // Ziel-Pad (Drums) bzw. Fallback-Note
    autoAdvance: 0,         // nach N Takes nächstes Pad (0 = aus)
    velCurve: 1,
  },
  interp: {
    low: 21, high: 108,
    maxDistance: 4,         // max. Halbtöne Abstand zur Quelle
    tapeAmount: 0,          // 0..100 %
    tapeRate: 1.2,          // Hz
  },
  export: {
    format: 'sfz',          // sfz | ableton-sampler | ableton-drumrack | sfz+ableton | wav
    bitDepth: 24,
    layout: 'velocity',     // velocity | note | flat
    normalize: false,
    fineTune: true,
    minQuality: 0,
    maxRR: 4,
    veltrack: 60,
  },
};

/** General-MIDI-Drum-Namen für Pad-Benennung */
export const GM_DRUMS = {
  35: 'Kick2', 36: 'Kick', 37: 'SideStick', 38: 'Snare', 39: 'Clap', 40: 'Snare2',
  41: 'TomFloorLo', 42: 'HHClosed', 43: 'TomFloorHi', 44: 'HHPedal', 45: 'TomLo',
  46: 'HHOpen', 47: 'TomLoMid', 48: 'TomHiMid', 49: 'Crash', 50: 'TomHi', 51: 'Ride',
  52: 'China', 53: 'RideBell', 54: 'Tambourine', 55: 'Splash', 56: 'Cowbell', 57: 'Crash2',
  58: 'Vibraslap', 59: 'Ride2', 60: 'BongoHi', 61: 'BongoLo', 62: 'CongaMute', 63: 'CongaHi',
  64: 'CongaLo', 65: 'TimbaleHi', 66: 'TimbaleLo', 67: 'AgogoHi', 68: 'AgogoLo', 69: 'Cabasa',
  70: 'Maracas', 71: 'WhistleShort', 72: 'WhistleLong', 73: 'GuiroShort', 74: 'GuiroLong',
  75: 'Claves', 76: 'WoodblockHi', 77: 'WoodblockLo', 78: 'CuicaMute', 79: 'CuicaOpen',
  80: 'TriangleMute', 81: 'TriangleOpen',
};
