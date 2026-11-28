/**
 * ByteWriter: wachsender Puffer für binäre Dateiformate (SF2, EXS, SXT).
 * Alle Schreibfunktionen prüfen Wertebereiche und schneiden Texte sicher ab.
 */
export class ByteWriter {
  constructor(initial = 4096) {
    this.buf = new Uint8Array(initial);
    this.dv = new DataView(this.buf.buffer);
    this.pos = 0;
  }

  ensure(n) {
    if (this.pos + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.pos + n) size *= 2;
    const nb = new Uint8Array(size);
    nb.set(this.buf.subarray(0, this.pos));
    this.buf = nb;
    this.dv = new DataView(nb.buffer);
  }

  u8(v) { this.ensure(1); this.buf[this.pos++] = v & 0xff; return this; }
  i8(v) { return this.u8(Math.max(-128, Math.min(127, Math.round(v))) & 0xff); }
  u16(v, le = true) { this.ensure(2); this.dv.setUint16(this.pos, v & 0xffff, le); this.pos += 2; return this; }
  i16(v, le = true) { this.ensure(2); this.dv.setInt16(this.pos, Math.max(-32768, Math.min(32767, Math.round(v))), le); this.pos += 2; return this; }
  u32(v, le = true) { this.ensure(4); this.dv.setUint32(this.pos, v >>> 0, le); this.pos += 4; return this; }
  i32(v, le = true) { this.ensure(4); this.dv.setInt32(this.pos, Math.round(v) | 0, le); this.pos += 4; return this; }
  bytes(u8) { this.ensure(u8.length); this.buf.set(u8, this.pos); this.pos += u8.length; return this; }
  zeros(n) { this.ensure(n); this.buf.fill(0, this.pos, this.pos + n); this.pos += n; return this; }

  /** ASCII mit fester Länge, mit Nullen aufgefüllt (Nicht-ASCII wird ersetzt). */
  fixedAscii(text, len) {
    const s = toAscii(text);
    this.ensure(len);
    for (let i = 0; i < len; i++) this.buf[this.pos + i] = i < s.length ? s.charCodeAt(i) : 0;
    this.pos += len;
    return this;
  }

  fourcc(id) { return this.fixedAscii(id, 4); }

  result() { return this.buf.slice(0, this.pos); }
}

/** Ersetzt alles außer druckbarem ASCII (0x20–0x7E) – schützt vor Steuerzeichen in Binärformaten. */
export function toAscii(text) {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^\x20-\x7e]/g, '_');
}

export function concat(parts) {
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
