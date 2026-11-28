/**
 * Computertastatur als Klaviatur (physische Tastenpositionen, funktioniert auf QWERTZ & QWERTY):
 *   Weiße Tasten: A S D F G H J K L Ö(;) Ä(')
 *   Schwarze:     W E   T Z(Y) U   O P
 *   Oktave −/+: Y(Z) / X      Velocity −/+: C / V
 */
const MAP = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8,
  KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17,
};

export class QwertyKeyboard {
  constructor({ onNoteOn, onNoteOff, onChange }) {
    this.onNoteOn = onNoteOn; this.onNoteOff = onNoteOff; this.onChange = onChange || (() => {});
    this.base = 60;
    this.velocity = 100;
    this.down = new Map();
    this.labels = {};
    for (const code of Object.keys(MAP)) this.labels[code] = code.replace('Key', '').replace('Semicolon', ';').replace('Quote', "'");

    window.addEventListener('keydown', e => this.keydown(e));
    window.addEventListener('keyup', e => this.keyup(e));
    window.addEventListener('blur', () => this.allOff());

    // Echte Tastenbeschriftung (z. B. QWERTZ) ermitteln, wenn der Browser das kann
    navigator.keyboard?.getLayoutMap?.().then(m => {
      for (const code of Object.keys(MAP)) { const k = m.get(code); if (k) this.labels[code] = k.toUpperCase(); }
      this.octLabels = [m.get('KeyZ')?.toUpperCase() || 'Z', m.get('KeyX')?.toUpperCase() || 'X'];
      this.onChange();
    }).catch(() => {});
    this.octLabels = ['Z', 'X'];
  }

  /** note -> Tastenbeschriftung für die aktuell gemappte Oktave */
  keyLabels() {
    const out = new Map();
    for (const [code, off] of Object.entries(MAP)) out.set(this.base + off, this.labels[code]);
    return out;
  }

  ignore(e) {
    const t = e.target;
    return e.ctrlKey || e.metaKey || e.altKey || (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
  }

  keydown(e) {
    if (this.ignore(e)) return;
    if (e.code in MAP) {
      e.preventDefault();
      if (e.repeat || this.down.has(e.code)) return;
      const note = this.base + MAP[e.code];
      if (note > 127) return;
      this.down.set(e.code, note);
      this.onNoteOn(note, this.velocity);
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyZ') { this.shift(-12); e.preventDefault(); }
    else if (e.code === 'KeyX') { this.shift(12); e.preventDefault(); }
    else if (e.code === 'KeyC') { this.velocity = Math.max(1, this.velocity - 16); this.onChange(); }
    else if (e.code === 'KeyV') { this.velocity = Math.min(127, this.velocity + 16); this.onChange(); }
  }

  keyup(e) {
    const note = this.down.get(e.code);
    if (note == null) return;
    this.down.delete(e.code);
    this.onNoteOff(note);
  }

  shift(d) {
    this.allOff();
    this.base = Math.max(0, Math.min(108, this.base + d));
    this.onChange();
  }

  allOff() {
    for (const note of this.down.values()) this.onNoteOff(note);
    this.down.clear();
  }
}
