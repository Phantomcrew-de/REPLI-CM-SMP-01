/**
 * Mapping-Ansicht: Raster Noten × Velocity-Layer. Farbe = Qualität des besten Takes,
 * Zahl = Anzahl Round-Robins, gelb = interpoliert. Klick filtert die Sample-Liste.
 */
import { fitCanvas } from './dom.js';
import { bus } from '../core/eventbus.js';
import { noteName, isBlack } from '../core/notes.js';
import { qualityColor } from '../dsp/quality.js';

export class SampleMap {
  constructor(canvas, app) {
    this.cv = canvas; this.app = app; this.sel = null; this.hover = null;
    const redraw = () => this.draw();
    new ResizeObserver(redraw).observe(canvas);
    bus.on('samples', redraw);
    bus.on('settings', ({ path }) => { if (/^(interp|instrument)\./.test(path)) redraw(); });
    bus.on('select:slot', s => { this.sel = s; redraw(); });
    canvas.addEventListener('mousemove', e => { this.hover = this.hit(e); this.draw(); });
    canvas.addEventListener('mouseleave', () => { this.hover = null; this.draw(); });
    canvas.addEventListener('click', e => {
      const h = this.hit(e);
      const same = h && this.sel && h.note === this.sel.note && h.layer === this.sel.layer;
      bus.emit('select:slot', !h || same ? null : h);
      if (h && !same) { const arr = this.app.library.slot(h.note, h.layer); if (arr[0]) this.app.player.playSample(arr[0]); }
    });
  }

  range() {
    const st = this.app.store.settings;
    let lo = Math.min(st.interp.low, st.interp.high), hi = Math.max(st.interp.low, st.interp.high);
    for (const s of this.app.library.all) { lo = Math.min(lo, s.note); hi = Math.max(hi, s.note); }
    if (!this.app.store.instrument().pitched) {
      const notes = this.app.library.all.map(s => s.note);
      lo = Math.min(st.instrument.padNote, ...notes, this.app.store.instrument().range[0]);
      hi = Math.max(st.instrument.padNote, ...notes, this.app.store.instrument().range[1]);
    }
    return [lo, hi];
  }

  geom() {
    const [lo, hi] = this.range();
    const L = this.app.store.settings.instrument.layers;
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    const left = 22, top = 2, bottom = 14;
    return { lo, hi, L, left, top, cw: (w - left - 2) / (hi - lo + 1), ch: (h - top - bottom) / L, w, h };
  }

  hit(e) {
    const r = this.cv.getBoundingClientRect();
    const g = this.geom();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const col = Math.floor((x - g.left) / g.cw), row = Math.floor((y - g.top) / g.ch);
    if (col < 0 || row < 0 || row >= g.L || col > g.hi - g.lo) return null;
    return { note: g.lo + col, layer: g.L - 1 - row };
  }

  draw() {
    const { ctx } = fitCanvas(this.cv);
    const g = this.geom();
    const { slots } = this.app.library.index();
    ctx.fillStyle = '#0b0c0e'; ctx.fillRect(0, 0, g.w, g.h);
    ctx.font = '8px Consolas, monospace';
    for (let r = 0; r < g.L; r++) {
      const layer = g.L - 1 - r;
      const y = g.top + r * g.ch;
      ctx.fillStyle = '#5d636b'; ctx.textAlign = 'right';
      ctx.fillText('v' + (layer + 1), g.left - 4, y + g.ch / 2 + 3);
      for (let n = g.lo; n <= g.hi; n++) {
        const x = g.left + (n - g.lo) * g.cw;
        const arr = slots.get(n * 16 + layer);
        ctx.fillStyle = isBlack(n) ? '#141619' : '#191c1f';
        if (arr?.length) {
          const best = arr[0];
          ctx.fillStyle = best.source === 'interp' ? 'rgba(255,180,59,.55)' : qualityColor(best.quality);
        }
        ctx.fillRect(x + 0.5, y + 0.5, Math.max(1, g.cw - 1), g.ch - 1);
        if (arr?.length > 1 && g.cw > 9) {
          ctx.fillStyle = '#0b0c0e'; ctx.textAlign = 'center';
          ctx.fillText(String(arr.length), x + g.cw / 2, y + g.ch / 2 + 3);
        }
      }
    }
    ctx.textAlign = 'center'; ctx.fillStyle = '#7a8089';
    for (let n = g.lo; n <= g.hi; n++) {
      if (n % 12 === 0 || (g.hi - g.lo < 30)) {
        if (g.cw < 14 && n % 12 !== 0) continue;
        ctx.fillText(noteName(n), g.left + (n - g.lo + 0.5) * g.cw, g.h - 3);
      }
    }
    const box = (s, col) => {
      if (!s || s.note < g.lo || s.note > g.hi) return;
      ctx.strokeStyle = col; ctx.lineWidth = 1.5;
      ctx.strokeRect(g.left + (s.note - g.lo) * g.cw + 0.5, g.top + (g.L - 1 - s.layer) * g.ch + 0.5, g.cw - 1, g.ch - 1);
    };
    box(this.hover, '#ffffff88');
    box(this.sel, '#4db8ff');
  }
}
