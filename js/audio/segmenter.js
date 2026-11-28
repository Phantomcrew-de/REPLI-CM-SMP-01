/**
 * Segmenter: erkennt automatisch Anschläge im kontinuierlichen Eingangsstrom
 * und schneidet jeden Ton als eigenes Segment aus.
 *
 *  - Start, wenn Block-RMS > onDb (mit Pre-Roll aus Ringpuffer)
 *  - Ende, wenn RMS < offDb für holdMs, oder maxLength erreicht
 *  - Retrigger: plötzlicher Pegelsprung (> 10 dB in 5 ms) während eines Takes
 *    beendet den laufenden Take und startet einen neuen
 *
 * Arbeitet in 5-ms-Blöcken. Unabhängig von DOM/WebAudio (testbar in Node).
 */
const BLOCK_MS = 5;

export class Segmenter {
  constructor(opts = {}) {
    this.onSegment = opts.onSegment || (() => {});
    this.onState = opts.onState || (() => {});
    this.configure({
      sampleRate: 48000, onDb: -45, offDb: -55, holdMs: 250, maxLength: 8,
      preRollMs: 10, retrigger: true, minLengthMs: 40, ...opts,
    });
  }

  configure(o) {
    Object.assign(this, {
      sampleRate: o.sampleRate ?? this.sampleRate,
      onDb: o.onDb ?? this.onDb,
      offDb: o.offDb ?? this.offDb,
      holdMs: o.holdMs ?? this.holdMs,
      maxLength: o.maxLength ?? this.maxLength,
      preRollMs: o.preRollMs ?? this.preRollMs,
      retrigger: o.retrigger ?? this.retrigger,
      minLengthMs: o.minLengthMs ?? this.minLengthMs,
    });
    this.bs = Math.max(16, Math.round(this.sampleRate * BLOCK_MS / 1000));
    this.preBlocks = Math.max(1, Math.ceil(Math.max(this.preRollMs, 5) / BLOCK_MS) + 1);
    if (!this.state) this.reset();
  }

  reset() {
    this.state = 'idle';      // idle | rec | wait
    this.pre = [];
    this.blocks = [];
    this.left = null;
    this.below = 0;
    this.recent = [];
    this.lastDb = -120;
    this.nch = 0;
  }

  push(chs) {
    const nch = chs.length;
    if (nch !== this.nch) { this.reset(); this.nch = nch; }
    let data = chs;
    if (this.left) {
      data = chs.map((c, i) => {
        const m = new Float32Array(this.left[i].length + c.length);
        m.set(this.left[i]); m.set(c, this.left[i].length);
        return m;
      });
    }
    const n = data[0].length;
    const bs = this.bs;
    let off = 0;
    while (off + bs <= n) {
      this._block(data.map(c => c.slice(off, off + bs)));
      off += bs;
    }
    this.left = off < n ? data.map(c => c.slice(off)) : null;
  }

  /** Laufenden Take abschließen (z. B. beim Stoppen). */
  flush() {
    if (this.state === 'rec') this._emit('stop');
    this.state = 'idle';
    this.pre = [];
    this.onState('listen');
  }

  _blockDb(blk) {
    let e = 0, cnt = 0;
    for (const c of blk) { for (let i = 0; i < c.length; i++) e += c[i] * c[i]; cnt += c.length; }
    return 10 * Math.log10(e / cnt + 1e-20);
  }

  _block(blk) {
    const db = this._blockDb(blk);
    this.lastDb = db;
    const recentAvg = this.recent.length ? this.recent.reduce((a, b) => a + b, 0) / this.recent.length : -120;
    this.recent.push(db); if (this.recent.length > 4) this.recent.shift();

    if (this.state === 'idle') {
      this.pre.push(blk);
      if (this.pre.length > this.preBlocks) this.pre.shift();
      if (db > this.onDb) {
        this.state = 'rec';
        this.blocks = this.pre; this.pre = [];
        this.below = 0;
        this.onState('capture');
      }
      return;
    }

    if (this.state === 'wait') {
      // nach maxLength: warten bis das Signal abgeklungen ist
      if (db < this.offDb) this.below++; else this.below = 0;
      if (this.below * BLOCK_MS >= this.holdMs) { this.state = 'idle'; this.pre = []; this.onState('listen'); }
      return;
    }

    // state === 'rec'
    const lenMs = this.blocks.length * BLOCK_MS;
    if (this.retrigger && lenMs > 120 && db > this.onDb && db - recentAvg > 10) {
      const keep = Math.min(2, this.blocks.length - 1);
      const carry = keep > 0 ? this.blocks.splice(this.blocks.length - keep, keep) : [];
      this._emit('retrigger');
      this.blocks = [...carry, blk];
      this.below = 0;
      this.onState('capture');
      return;
    }

    this.blocks.push(blk);
    if (db < this.offDb) this.below++; else this.below = 0;

    if (this.below * BLOCK_MS >= this.holdMs) {
      this._emit('silence');
      this.state = 'idle'; this.pre = [];
      this.onState('listen');
    } else if (this.blocks.length * this.bs >= this.maxLength * this.sampleRate) {
      this._emit('maxlen');
      this.state = 'wait'; this.below = 0;
      this.onState('listen');
    }
  }

  _emit(reason) {
    const blocks = this.blocks;
    this.blocks = [];
    if (!blocks.length) return;
    const total = blocks.reduce((a, b) => a + b[0].length, 0);
    if (total < this.sampleRate * this.minLengthMs / 1000) return;
    const nch = blocks[0].length;
    const channels = [];
    for (let c = 0; c < nch; c++) {
      const out = new Float32Array(total);
      let p = 0;
      for (const b of blocks) { out.set(b[c], p); p += b[c].length; }
      channels.push(out);
    }
    this.onSegment({ channels, sampleRate: this.sampleRate, reason });
  }
}
