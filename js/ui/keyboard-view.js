/**
 * 88-Tasten-Klaviatur: zeigt aufgenommene (grün), interpolierte (gelb) und fehlende (rot)
 * Töne, Ziel-Pad, gedrückte Tasten und die QWERTY-Belegung. Klick = Vorhören.
 */
import { el } from './dom.js';
import { isBlack, noteName } from '../core/notes.js';
import { bus } from '../core/eventbus.js';

const LO = 21, HI = 108;

export class KeyboardView {
  constructor(container, app, { onDown, onUp }) {
    this.app = app;
    this.keys = new Map();
    this.root = el('div', { class: 'kbd' });
    container.append(el('div', { class: 'kbd-top' }), this.root);
    let whites = 0;
    for (let n = LO; n <= HI; n++) if (!isBlack(n)) whites++;
    const ww = 100 / whites;
    let wi = 0;
    for (let n = LO; n <= HI; n++) {
      const black = isBlack(n);
      const k = el('div', { class: 'k ' + (black ? 'b' : 'w'), title: noteName(n) },
        el('span', { class: 'bar' }), el('span', { class: 'lbl' }),
        !black && n % 12 === 0 ? el('span', { class: 'cn' }, noteName(n)) : null);
      if (black) { k.style.left = `calc(${wi * ww}% - ${ww * 0.32}%)`; k.style.width = `${ww * 0.64}%`; }
      else { k.style.left = `${wi * ww}%`; k.style.width = `${ww}%`; wi++; }
      k.addEventListener('pointerdown', e => { e.preventDefault(); k.setPointerCapture(e.pointerId); this.mouseNote = n; onDown(n, this.velFromY(e, k)); });
      k.addEventListener('pointerup', () => { if (this.mouseNote === n) { onUp(n); this.mouseNote = null; } });
      this.root.append(k);
      this.keys.set(n, k);
    }
    const refresh = () => this.refresh();
    bus.on('samples', refresh);
    bus.on('settings', ({ path }) => { if (/^(interp|instrument)\./.test(path)) refresh(); });
    bus.on('project:loaded', refresh);
    bus.on('note:on', ({ note }) => this.keys.get(note)?.classList.add('down'));
    bus.on('note:off', ({ note }) => this.keys.get(note)?.classList.remove('down'));
    bus.on('select:slot', s => { this.sel = s?.note ?? null; refresh(); });
    refresh();
  }

  /** Anschlagsstärke über die Klickhöhe auf der Taste */
  velFromY(e, k) {
    const r = k.getBoundingClientRect();
    return Math.max(1, Math.min(127, Math.round(20 + 107 * (e.clientY - r.top) / r.height)));
  }

  setLabels(map) { this.labels = map; this.refresh(); }

  refresh() {
    const cov = this.app.library.coverage();
    const st = this.app.store.settings;
    const lo = Math.min(st.interp.low, st.interp.high), hi = Math.max(st.interp.low, st.interp.high);
    const pitched = this.app.store.instrument().pitched && st.instrument.detectPitch;
    for (const [n, k] of this.keys) {
      const c = cov.get(n);
      k.classList.toggle('rec', c === 'rec');
      k.classList.toggle('interp', c === 'interp');
      k.classList.toggle('missing', !c && pitched && n >= lo && n <= hi);
      k.classList.toggle('out', pitched && (n < lo || n > hi));
      k.classList.toggle('target', !pitched && n === st.instrument.padNote);
      k.classList.toggle('sel', this.sel === n);
      k.querySelector('.lbl').textContent = this.labels?.get(n) || '';
    }
  }
}
