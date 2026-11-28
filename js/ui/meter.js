/**
 * LED-Pegelanzeige (1–2 Kanäle) mit Peak-Hold und Markierungen für
 * Rauschen, Trigger-Schwelle sowie kalibrierte leise/laute Anschläge.
 */
import { fitCanvas } from './dom.js';

const MIN_DB = -72;

export class LevelMeter {
  constructor(canvas, getMarkers) {
    this.cv = canvas;
    this.getMarkers = getMarkers;
    this.levels = [0, 0];
    this.holds = [-120, -120];
    this.nch = 1;
    this.dirty = true;
    const loop = () => { this.draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  push(peaks) {
    this.nch = peaks.length;
    peaks.forEach((p, i) => {
      const d = 20 * Math.log10(Math.max(p, 1e-6));
      this.levels[i] = Math.max(d, this.levels[i] - 1.2);
      if (d > this.holds[i]) { this.holds[i] = d; this.holdT = performance.now(); }
    });
    this.dirty = true;
  }

  y(db, h) { return 4 + (h - 8) * (1 - (Math.max(MIN_DB, Math.min(0, db)) - MIN_DB) / -MIN_DB); }

  draw() {
    const now = performance.now();
    for (let i = 0; i < 2; i++) {
      this.levels[i] = Math.max(MIN_DB - 1, this.levels[i] - 0.6);
      if (now - (this.holdT || 0) > 1500) this.holds[i] = Math.max(MIN_DB - 1, this.holds[i] - 0.5);
    }
    const { ctx, w, h } = fitCanvas(this.cv);
    ctx.fillStyle = '#08090a'; ctx.fillRect(0, 0, w, h);
    const bw = 10, gap = 3, x0 = 6;
    for (let c = 0; c < 2; c++) {
      const x = x0 + c * (bw + gap);
      const active = c < this.nch || this.nch === 1;
      const lvl = c < this.nch ? this.levels[c] : this.levels[0];
      for (let yy = 4; yy < h - 4; yy += 3) {
        const db = MIN_DB + (1 - (yy - 4) / (h - 8)) * -MIN_DB;
        const lit = active && db <= lvl;
        const col = db > -3 ? (lit ? '#ff4b3a' : '#3a1210') : db > -12 ? (lit ? '#ffc53a' : '#3a2d0e') : (lit ? '#5fd36f' : '#14301a');
        ctx.fillStyle = col;
        ctx.fillRect(x, yy, bw, 2);
      }
      const hy = this.y(c < this.nch ? this.holds[c] : this.holds[0], h);
      ctx.fillStyle = '#fff'; ctx.fillRect(x, hy, bw, 1);
    }
    // Skala
    ctx.font = '8px Consolas, monospace'; ctx.fillStyle = '#5d636b'; ctx.textAlign = 'left';
    for (const d of [0, -6, -12, -24, -36, -48, -60]) ctx.fillText(String(d), 31, this.y(d, h) + 3);
    // Marker
    const m = this.getMarkers?.() || {};
    const mark = (db, color) => { if (db == null) return; const yy = Math.round(this.y(db, h)) + 0.5; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(2, yy); ctx.lineTo(x0 + 2 * bw + gap + 2, yy); ctx.stroke(); };
    mark(m.noise, '#7a8089');
    mark(m.trigger, '#ff8a1f');
    mark(m.soft, '#4db8ff');
    mark(m.loud, '#4db8ff');
  }
}
