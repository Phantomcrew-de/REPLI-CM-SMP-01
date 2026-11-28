/** Noten-Hilfsfunktionen (MIDI <-> Frequenz, Namen). */
const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Mittel-C (MIDI 60): 'C3' (Ableton, Cubase, Yamaha) oder 'C4' (wissenschaftlich)
let octOffset = -2;
export function setMiddleC(mode) { octOffset = mode === 'C4' ? -1 : -2; }
export function getMiddleC() { return octOffset === -1 ? 'C4' : 'C3'; }

const mod12 = m => ((m % 12) + 12) % 12;

export function noteName(m) {
  if (m == null || isNaN(m)) return '--';
  return SHARP[mod12(m)] + (Math.floor(m / 12) + octOffset);
}
/** Dateisystemfreundlicher Name: C#3 -> Cs3 */
export function fileNoteName(m) { return noteName(m).replace('#', 's'); }

export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);
export const freqToMidi = f => 69 + 12 * Math.log2(f / 440);
export const isBlack = m => [1, 3, 6, 8, 10].includes(mod12(m));
export const clampNote = m => Math.max(0, Math.min(127, Math.round(m)));
