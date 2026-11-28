/**
 * Schlanker ZIP-Writer/Reader (Methode „stored“, ohne Kompression – WAV komprimiert
 * ohnehin kaum) sowie gzip mit Stored-Deflate-Blöcken für Ableton-Presets.
 * Keine externen Abhängigkeiten.
 */
import { t } from '../i18n/i18n.js';
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const enc = new TextEncoder();
export const utf8 = s => enc.encode(s);
export const fromUtf8 = u8 => new TextDecoder().decode(u8);

function dosDateTime(d = new Date()) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

export class ZipWriter {
  constructor() { this.parts = []; this.central = []; this.offset = 0; this.count = 0; }

  add(path, data) {
    const bytes = typeof data === 'string' ? utf8(data) : data;
    const name = utf8(path);
    const crc = crc32(bytes);
    const { time, date } = dosDateTime();
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);           // UTF-8-Dateinamen
    lh.setUint16(8, 0, true);                // stored
    lh.setUint16(10, time, true); lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, bytes.length, true); lh.setUint32(22, bytes.length, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    this.parts.push(new Uint8Array(lh.buffer), name, bytes);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true); ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, bytes.length, true); ch.setUint32(24, bytes.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, this.offset, true);
    this.central.push(new Uint8Array(ch.buffer), name);

    this.offset += 30 + name.length + bytes.length;
    this.count++;
  }

  toBlob(type = 'application/zip') {
    const cdSize = this.central.reduce((a, p) => a + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, this.count, true); end.setUint16(10, this.count, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...this.central, new Uint8Array(end.buffer)], { type });
  }
}

/**
 * Liest ein ZIP (nur „stored“-Einträge) – gehärtet gegen manipulierte Dateien:
 * Bereichsprüfungen aller Offsets, Begrenzung der Eintragsanzahl, Pfad-Prüfung (kein „..“,
 * keine absoluten Pfade, keine Steuerzeichen), keine Duplikate, keine Verschlüsselung,
 * CRC32-Prüfung (Integrität). Gibt Map(pfad -> Uint8Array) zurück.
 */
export function readZip(buffer, { maxEntries = 20000, verifyCrc = true } = {}) {
  const u8 = new Uint8Array(buffer);
  const dv = new DataView(buffer);
  const len = u8.length;
  const fail = msg => { throw new Error(t('Beschädigte oder ungültige Datei: {msg}', { msg })); };
  const need = (off, n) => { if (off < 0 || off + n > len) fail(t('Offset außerhalb der Datei')); };

  if (len < 22) fail(t('zu klein'));
  let eocd = -1;
  for (let i = len - 22; i >= Math.max(0, len - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) fail(t('kein ZIP-Verzeichnis'));
  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  let p = dv.getUint32(eocd + 16, true);
  if (count > maxEntries) fail(t('zu viele Einträge'));
  need(p, cdSize);

  const files = new Map();
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (let n = 0; n < count; n++) {
    need(p, 46);
    if (dv.getUint32(p, true) !== 0x02014b50) fail(t('Verzeichniseintrag defekt'));
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true);
    const size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), cmtLen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    need(p + 46, nameLen);
    let name;
    try { name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen)); } catch { fail(t('ungültiger Dateiname')); }
    if (flags & 1) fail(t('verschlüsselte ZIP-Einträge werden nicht unterstützt'));
    if (method !== 0 || csize !== size) fail(t('komprimierter Eintrag ({name})', { name }));
    if (!isSafeZipPath(name)) fail(t('unzulässiger Pfad „{name}“', { name: name.slice(0, 80) }));
    if (files.has(name)) fail(t('doppelter Eintrag „{name}“', { name }));
    need(lho, 30);
    if (dv.getUint32(lho, true) !== 0x04034b50) fail(t('lokaler Header defekt'));
    const dataStart = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    need(dataStart, size);
    const data = u8.subarray(dataStart, dataStart + size);
    if (verifyCrc && crc32(data) !== crc) fail(t('Prüfsumme falsch ({name})', { name }));
    files.set(name, data);
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return files;
}

/** Erlaubt nur relative, normale Pfade (Schutz gegen Path Traversal / „Zip Slip“). */
export function isSafeZipPath(name) {
  if (!name || name.length > 255) return false;
  if (/[\u0000-\u001f\u007f\\:*?"<>|]/.test(name)) return false;
  if (name.startsWith('/')) return false;
  return name.split('/').every(part => part !== '..' && part !== '.' && part !== '');
}

/** gzip ohne Kompression (Stored-Deflate-Blöcke) – von jedem gzip-Leser lesbar. */
export function gzipStore(data) {
  const nBlocks = Math.max(1, Math.ceil(data.length / 65535));
  const out = new Uint8Array(10 + data.length + nBlocks * 5 + 8);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]);
  let o = 10;
  for (let b = 0; b < nBlocks; b++) {
    const start = b * 65535, len = Math.min(65535, data.length - start);
    out[o++] = b === nBlocks - 1 ? 1 : 0;
    out[o++] = len & 0xff; out[o++] = len >> 8;
    out[o++] = ~len & 0xff; out[o++] = (~len >> 8) & 0xff;
    out.set(data.subarray(start, start + len), o); o += len;
  }
  const dv = new DataView(out.buffer);
  dv.setUint32(o, crc32(data), true);
  dv.setUint32(o + 4, data.length >>> 0, true);
  return out;
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
