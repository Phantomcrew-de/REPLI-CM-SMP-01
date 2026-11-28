/**
 * WAV-Encoder/Decoder. 16/24-Bit PCM oder 32-Bit Float.
 * Schreibt einen 'smpl'-Chunk mit Grundton (MIDI Unity Note + Feinstimmung),
 * damit Sampler den Root-Key automatisch erkennen.
 */
import { t } from '../i18n/i18n.js';
function writeStr(dv, off, s) { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); }

export function encodeWav(chs, sr, { bitDepth = 24, rootNote = null, cents = 0, gain = 1 } = {}) {
  const nch = chs.length;
  const len = chs[0].length;
  const isFloat = bitDepth === 32;
  const bps = bitDepth / 8;
  const dataSize = len * nch * bps;
  const hasSmpl = rootNote != null;
  const smplSize = 36;
  const total = 12 + 24 + (hasSmpl ? 8 + smplSize : 0) + 8 + dataSize + (dataSize & 1);
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  let o = 0;
  writeStr(dv, o, 'RIFF'); dv.setUint32(o + 4, total - 8, true); writeStr(dv, o + 8, 'WAVE'); o += 12;
  writeStr(dv, o, 'fmt '); dv.setUint32(o + 4, 16, true);
  dv.setUint16(o + 8, isFloat ? 3 : 1, true);
  dv.setUint16(o + 10, nch, true);
  dv.setUint32(o + 12, sr, true);
  dv.setUint32(o + 16, sr * nch * bps, true);
  dv.setUint16(o + 20, nch * bps, true);
  dv.setUint16(o + 22, bitDepth, true);
  o += 24;

  if (hasSmpl) {
    let unity = rootNote, frac = cents / 100;          // Sample klingt bei unity + frac Halbtönen
    if (frac < 0) { unity -= 1; frac += 1; }
    writeStr(dv, o, 'smpl'); dv.setUint32(o + 4, smplSize, true);
    dv.setUint32(o + 8, 0, true);                       // manufacturer
    dv.setUint32(o + 12, 0, true);                      // product
    dv.setUint32(o + 16, Math.round(1e9 / sr), true);   // sample period (ns)
    dv.setUint32(o + 20, Math.max(0, Math.min(127, unity)), true);
    dv.setUint32(o + 24, Math.min(0xffffffff, Math.round(frac * 4294967296)) >>> 0, true);
    // smpte format/offset, loops, sampler data = 0
    o += 8 + smplSize;
  }

  writeStr(dv, o, 'data'); dv.setUint32(o + 4, dataSize, true); o += 8;

  if (isFloat) {
    for (let i = 0; i < len; i++) for (let c = 0; c < nch; c++) { dv.setFloat32(o, chs[c][i] * gain, true); o += 4; }
  } else if (bitDepth === 24) {
    for (let i = 0; i < len; i++) for (let c = 0; c < nch; c++) {
      let v = Math.round(Math.max(-1, Math.min(1, chs[c][i] * gain)) * 8388607);
      if (v < 0) v += 0x1000000;
      dv.setUint8(o, v & 0xff); dv.setUint8(o + 1, (v >> 8) & 0xff); dv.setUint8(o + 2, (v >> 16) & 0xff);
      o += 3;
    }
  } else {
    for (let i = 0; i < len; i++) for (let c = 0; c < nch; c++) {
      const dither = (Math.random() - Math.random()) / 32768;   // TPDF-Dither
      dv.setInt16(o, Math.round(Math.max(-1, Math.min(1, chs[c][i] * gain + dither)) * 32767), true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}

/**
 * WAV-Decoder, gehärtet: prüft Chunk-Grenzen, Format (PCM 8/16/24/32, Float 32),
 * Kanalzahl, Abtastrate und maximale Länge, bevor Speicher reserviert wird.
 */
export function decodeWav(u8, { maxChannels = 2, minRate = 8000, maxRate = 192000, maxFrames = 192000 * 60 } = {}) {
  const fail = m => { throw new Error(t('Ungültige WAV-Datei: {msg}', { msg: m })); };
  if (!(u8 instanceof Uint8Array) || u8.length < 44) fail(t('zu klein'));
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const str = (o, n) => String.fromCharCode(...u8.subarray(o, o + n));
  if (str(0, 4) !== 'RIFF' || str(8, 4) !== 'WAVE') fail(t('kein RIFF/WAVE'));
  let o = 12, fmt = null, data = null, guard = 0;
  while (o + 8 <= u8.length && guard++ < 1000) {
    const id = str(o, 4), size = dv.getUint32(o + 4, true);
    if (id === 'fmt ') {
      if (size < 16 || o + 8 + 16 > u8.length) fail(t('fmt-Chunk defekt'));
      fmt = { format: dv.getUint16(o + 8, true), nch: dv.getUint16(o + 10, true), sr: dv.getUint32(o + 12, true), align: dv.getUint16(o + 20, true), bits: dv.getUint16(o + 22, true) };
    } else if (id === 'data') {
      data = { off: o + 8, size: Math.min(size, u8.length - o - 8) };
    }
    if (size > u8.length) break;
    o += 8 + size + (size & 1);
  }
  if (!fmt || !data) fail(t('fmt- oder data-Chunk fehlt'));
  const { nch, sr, bits } = fmt;
  if (![1, 3, 0xfffe].includes(fmt.format)) fail(t('Format nicht unterstützt'));
  if (![8, 16, 24, 32].includes(bits)) fail(t('Bit-Tiefe nicht unterstützt'));
  if (nch < 1 || nch > maxChannels) fail(t('Kanalzahl nicht unterstützt'));
  if (sr < minRate || sr > maxRate) fail(t('Abtastrate außerhalb des erlaubten Bereichs'));
  const isFloat = fmt.format === 3 || (fmt.format === 0xfffe && bits === 32);
  if (fmt.format === 3 && bits !== 32) fail(t('Float nur mit 32 Bit'));
  const bps = bits / 8;
  const len = Math.floor(data.size / (bps * nch));
  if (len > maxFrames) fail(t('Sample zu lang'));
  const chs = Array.from({ length: nch }, () => new Float32Array(len));
  let p = data.off;
  for (let i = 0; i < len; i++) for (let c = 0; c < nch; c++) {
    let v;
    if (isFloat) { v = dv.getFloat32(p, true); if (!Number.isFinite(v)) v = 0; else v = Math.max(-4, Math.min(4, v)); }
    else if (bits === 24) { let x = u8[p] | (u8[p + 1] << 8) | (u8[p + 2] << 16); if (x & 0x800000) x -= 0x1000000; v = x / 8388608; }
    else if (bits === 16) v = dv.getInt16(p, true) / 32768;
    else if (bits === 32) v = dv.getInt32(p, true) / 2147483648;
    else v = (u8[p] - 128) / 128;
    chs[c][i] = v;
    p += bps;
  }
  return { channels: chs, sampleRate: sr };
}
