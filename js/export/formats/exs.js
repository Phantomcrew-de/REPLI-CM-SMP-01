/**
 * Logic EXS24 / Logic Sampler (.exs) Writer.
 * Das EXS-Format ist nicht offiziell dokumentiert. Die Struktur folgt der Analyse in
 * ConvertWithMoss (J. Moßgraber, LGPL-3.0) – hier unabhängig in JavaScript neu implementiert.
 *
 * Aufbau (Big-Endian): Instrument-Block, Zonen, Gruppen, Samples, Parameter-Block.
 * Samples liegen als WAV im selben Ordner; Logic sucht sie dort automatisch.
 * Round-Robins: eine Gruppe pro RR-Position pro Velocity-Layer („Select Group by: Round Robin“).
 */
import { ByteWriter, toAscii } from '../binary.js';

const T_INSTRUMENT = 0, T_ZONE = 1, T_GROUP = 2, T_SAMPLE = 3, T_PARAMS = 4;

// Logic-Standardwerte für den Parameterblock (Init-Instrument)
const DEFAULT_PARAMS = {
  7: 0, 8: 0, 3: 2, 4: -1, 5: 16, 20: 0, 73: 0, 243: 0, 30: 1000, 29: 0, 75: 100, 46: 0, 90: -60, 89: 0, 60: 0,
  61: 98, 62: 0, 64: 0, 63: 98, 76: 0, 77: 0, 78: 0, 79: 0, 80: 0, 92: 0, 82: 0, 83: 0, 84: 0, 81: 127, 85: 0, 97: 0,
  165: 1, 167: 98, 166: -1, 172: 64, 173: 8, 174: -14, 175: -1, 176: 0, 177: 0, 179: 6, 180: -12, 181: 1, 182: 0,
  183: 343, 254: 1000, 378: 0, 375: 1000, 376: 0, 377: 100, 389: 3, 390: 3, 500: 0, 362: 2, 501: 0, 353: 2, 354: 0,
  355: 0, 357: 0, 358: 0, 359: 0, 502: 0, 503: 2, 505: 0, 506: 0, 509: 0, 511: 0, 512: 0, 515: 0, 516: 2, 518: 0,
  519: 0, 522: 0, 524: 0, 525: 0, 528: 0, 335: 0, 334: 0, 336: 0, 337: 0, 341: 0, 340: 0, 342: 0, 343: 0, 344: 0,
  347: 0, 349: 0, 492: 0, 491: 98, 493: 0, 496: 0, 498: 0, 535: 1, 282: 48, 387: -10, 388: 1,
};
const P = { POLYPHONY: 0x05, ENV1_SUSTAIN: 0x51, ENV1_ATK_HI: 0x52, ENV1_ATK_LO: 0x53, ENV1_DECAY: 0x54,
  ENV1_RELEASE: 0x55, ENV1_HOLD: 0x58, ENV1_VEL_SENS: 0x5a, FILTER1_TOGGLE: 0x2c, PB_UP: 0x03, PB_DOWN: 0x04 };

const envTime = sec => (sec <= 0 ? 0 : Math.round(127 * Math.pow(Math.min(sec, 10) / 10, 0.25)));

function block(type, index, name, content) {
  const w = new ByteWriter(84 + content.length);
  w.u8(0).u8(1).u8(0).u8(type);                 // Big-Endian, Version 1.0, Typ
  w.u32(content.length, false).u32(index, false).u32(0, false);
  w.fourcc('SOBT').fixedAscii(name, 64).bytes(content);
  return w.result();
}

/** Findet den Byte-Offset der Audiodaten (data-Chunk) in einer WAV-Datei. */
export function wavDataOffset(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let o = 12;
  while (o + 8 <= u8.length) {
    const id = String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
    const size = dv.getUint32(o + 4, true);
    if (id === 'data') return o + 8;
    o += 8 + size + (size & 1);
  }
  throw new Error('WAV ohne data-Chunk');
}

/**
 * @param map    Mapping aus mapping.js
 * @param files  Map(sample -> {name, bytes, bitDepth})
 */
export function buildExs(map, files) {
  const B = false;   // little-endian-Flag für ByteWriter = false -> Big-Endian
  const zonesOut = [], groupsOut = [], samplesOut = [];
  const sampleIndex = new Map();

  // Gruppen: pro Layer so viele RR-Gruppen wie der Slot mit den meisten Takes
  const byLayer = new Map();
  for (const r of map.regions) {
    if (!byLayer.has(r.layer)) byLayer.set(r.layer, []);
    byLayer.get(r.layer).push(r);
  }
  let groupIdx = 0;
  for (const layer of [...byLayer.keys()].sort((a, b) => a - b)) {
    const regs = byLayer.get(layer);
    const rrMax = Math.max(...regs.map(r => r.rrCount));
    // Slots dieses Layers (Note -> Regionen nach rr)
    const slots = new Map();
    for (const r of regs) {
      if (!slots.has(r.root)) slots.set(r.root, []);
      slots.get(r.root)[r.rr] = r;
    }
    for (let j = 0; j < rrMax; j++) {
      const g = new ByteWriter();
      g.i8(0).u8(0).u8(0).u8(0)                      // volume, pan, polyphony (0 = max), options
        .u8(0).u8(0).u8(127).u8(0)                   // exclusive, minVel, maxVel, sampleSelectRandomOffset
        .zeros(8).u16(0, B).zeros(14)
        .u8(128).u8(0).u8(0).u8(128)                 // Velocity/Key-Crossfades aus
        .zeros(2).u8(80).u8(140).zeros(1).u8(0).zeros(1).u8(0).zeros(12)
        .u32(0, B).u32(0, B).u32(0, B).u32(0, B)     // ENV1-Offsets
        .zeros(1).u8(0).u8(0).u8(0)                  // pad, releaseTrigger, output, enableByNoteValue
        .zeros(4)
        .u32(rrMax > 1 ? j - 1 : -1 >>> 0, B)        // Round-Robin-Position (-1, 0, 1, …)
        .u8(rrMax > 1 ? 2 : 0)                       // enableBy: 2 = Round Robin
        .u8(0).u8(0).u8(127).u8(0).u8(127).u8(0).u8(0);
      groupsOut.push(block(T_GROUP, groupIdx, rrMax > 1 ? `v${layer + 1} rr${j + 1}` : `v${layer + 1}`, g.result()));

      for (const [, arr] of slots) {
        const takes = arr.filter(Boolean);
        const r = takes[j % takes.length];            // fehlende RR-Positionen mit vorhandenen Takes auffüllen
        const s = r.sample;
        const f = files.get(s);
        if (!sampleIndex.has(s)) {
          const sw = new ByteWriter();
          sw.u32(wavDataOffset(f.bytes), B).u32(s.channels[0].length, B).u32(s.sampleRate, B)
            .u32(f.bitDepth, B).u32(s.channels.length, B).u32(s.channels.length, B)
            .zeros(4).fourcc('WAVE').u32(f.bytes.length, B).u32(0, B).zeros(40)
            .fixedAscii('', 256).fixedAscii(f.name, 256);
          sampleIndex.set(s, samplesOut.length);
          samplesOut.push(block(T_SAMPLE, samplesOut.length, f.name, sw.result()));
        }
        const len = s.channels[0].length;
        const z = new ByteWriter();
        const oneShot = map.drum || map.oneShot;
        z.u8((oneShot ? 1 : 0) | 0 /* pitch an */ | 8 /* Velocity-Range an */)
          .u8(r.root).i8(Math.max(-50, Math.min(50, r.tune))).i8(0).i8(0).u8(0)
          .u8(r.lokey).u8(r.hikey).zeros(1).u8(r.lovel).u8(r.hivel).zeros(1)
          .u32(0, B).u32(len, B).u32(0, B).u32(len, B).u32(0, B)
          .u8(0).u8(0).u8(0).zeros(42)
          .u8(0).u8(0).u8(0).i8(0).zeros(1).u8(0).zeros(5)
          .u32(groupIdx, B).u32(sampleIndex.get(s), B);
        zonesOut.push(block(T_ZONE, zonesOut.length, s.name, z.result()));
      }
      groupIdx++;
    }
  }

  // Parameter
  const params = { ...DEFAULT_PARAMS };
  params[P.POLYPHONY] = map.drum ? 32 : 64;
  params[P.PB_UP] = 2; params[P.PB_DOWN] = -1;
  params[P.ENV1_ATK_HI] = 0; params[P.ENV1_ATK_LO] = 0; params[P.ENV1_HOLD] = 0;
  params[P.ENV1_DECAY] = 0; params[P.ENV1_SUSTAIN] = 127;
  params[P.ENV1_RELEASE] = envTime(map.drum || map.oneShot ? 8 : map.release);
  params[P.ENV1_VEL_SENS] = Math.round(-60 * map.veltrack / 100);
  params[P.FILTER1_TOGGLE] = 0;
  const pw = new ByteWriter();
  const old = Object.entries(params).filter(([k]) => +k <= 0xff);
  const neu = Object.entries(params).filter(([k]) => +k > 0xff);
  pw.u32(100, B);
  for (let i = 0; i < 100; i++) pw.u8(i < old.length ? +old[i][0] : 0);
  for (let i = 0; i < 100; i++) pw.u16(i < old.length ? old[i][1] : 0, B);
  pw.u32(200, B);
  for (let i = 0; i < 200; i++) { if (i < neu.length) pw.u16(+neu[i][0], B).u16(neu[i][1], B); else pw.u32(0, B); }

  const inst = new ByteWriter();
  inst.u32(0, B).u32(zonesOut.length, B).u32(groupsOut.length, B).u32(samplesOut.length, B).u32(1, B).zeros(20);

  const parts = [block(T_INSTRUMENT, 0, toAscii(map.name).slice(0, 63), inst.result()),
    ...zonesOut, ...groupsOut, ...samplesOut, block(T_PARAMS, 0, 'Parameters', pw.result())];
  const out = new ByteWriter(parts.reduce((a, p) => a + p.length, 0));
  parts.forEach(p => out.bytes(p));
  return out.result();
}

export const exsFormat = {
  id: 'exs',
  folder: 'Logic_EXS',
  maxBits: 24,
  async write({ map, zip, dir, wav }) {
    // EXS-Instrument + Samples flach im selben Ordner (so sucht Logic sie)
    const folder = `${dir}${map.safe}/`;
    const files = new Map();
    for (const r of map.regions) {
      if (files.has(r.sample)) continue;
      const f = wav(r.sample, 24);
      const name = `${r.sample.name}.wav`;
      files.set(r.sample, { name, bytes: f.bytes, bitDepth: f.bitDepth });
      zip.add(folder + name, f.bytes);
    }
    zip.add(`${folder}${map.safe}.exs`, buildExs(map, files));
  },
};
