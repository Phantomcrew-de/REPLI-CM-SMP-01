/** Wellenform-Anzeige eines Samples (Min/Max pro Pixel, Fades schattiert). */
import { fitCanvas } from './dom.js';
import { noteName } from '../core/notes.js';
import { t } from '../i18n/i18n.js';

export class WaveformView {
  constructor(canvas, { getFades } = {}) {
    this.cv = canvas;
    this.getFades = getFades;
    this.sample = null;
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  show(sample) { this.sample = sample; this.draw(); }

  draw() {
    const { ctx, w, h } = fitCanvas(this.cv);
    ctx.fillStyle = '#08090a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#15181b'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, h); ctx.stroke(); }
    const s = this.sample;
    if (!s) {
      ctx.fillStyle = '#3a4048'; ctx.font = '11px Tahoma, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(t('Noch kein Take – kalibrieren, Aufnahme starten und spielen.'), w / 2, h / 2 + 4);
      return;
    }
    const nch = s.channels.length;
    const lane = h / nch;
    const len = s.channels[0].length;
    const sr = s.sampleRate;
    const color = s.source === 'interp' ? '#ffb43b' : '#ff8a1f';
    for (let c = 0; c < nch; c++) {
      const data = s.channels[c];
      const mid = lane * c + lane / 2;
      ctx.strokeStyle = '#1f2327'; ctx.beginPath(); ctx.moveTo(0, mid + .5); ctx.lineTo(w, mid + .5); ctx.stroke();
      ctx.fillStyle = color;
      const spp = len / w;
      for (let x = 0; x < w; x++) {
        const a = Math.floor(x * spp), b = Math.min(len, Math.floor((x + 1) * spp) + 1);
        let mn = 1, mx = -1;
        for (let i = a; i < b; i++) { const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
        if (mx < mn) continue;
        const y1 = mid - mx * lane * 0.46, y2 = mid - mn * lane * 0.46;
        ctx.fillRect(x, y1, 1, Math.max(1, y2 - y1));
      }
    }
    const f = this.getFades?.();
    if (f) {
      ctx.fillStyle = 'rgba(77,184,255,.12)';
      if (f.inOn) ctx.fillRect(0, 0, Math.max(1, f.inMs / 1000 * sr / len * w), h);
      if (f.outOn) { const fw = Math.max(1, f.outMs / 1000 * sr / len * w); ctx.fillRect(w - fw, 0, fw, h); }
    }
    ctx.font = '10px Consolas, monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#8ff5c0';
    ctx.fillText(`${s.name || ''}`, 6, 13);
    ctx.textAlign = 'right'; ctx.fillStyle = '#7a8089';
    const src = s.source === 'interp' ? t('interpoliert von {note} ({shift} HT)', { note: noteName(s.fromNote), shift: (s.shift > 0 ? '+' : '') + s.shift }) : (s.retuned ? t('gepitcht {c} ct', { c: (s.origCents > 0 ? '−' : '+') + Math.abs(s.origCents).toFixed(1) }) : t('original'));
    ctx.fillText(`${(len / sr).toFixed(2)} s · ${nch === 2 ? t('Stereo') : t('Mono')} · ${sr} Hz · ${src}`, w - 6, 13);
  }
}
