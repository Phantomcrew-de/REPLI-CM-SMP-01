/**
 * SoundFont 2.04 Writer (selbst implementiert nach der offiziellen SF2-Spezifikation 2.04).
 * Läuft nativ in: FL Studio (Fruity SoundFont Player, DirectWave), Ardour (ACE Fluid Synth),
 * Logic/GarageBand (EXS/Sampler-Import, AUSampler), HALion, Reason NN-XT (Sample-Import) u. v. m.
 *
 *  - 16 Bit (smpl) oder 24 Bit (smpl + sm24)
 *  - Stereo als verlinktes L/R-Sample-Paar
 *  - Velocity-Layer über velRange, Tonhöhe über originalPitch/pitchCorrection
 *  - SF2 kennt keine Round-Robins: es wird jeweils der beste Take (rr1) verwendet
 */
import { t } from '../../i18n/i18n.js';
import { ByteWriter, toAscii } from '../binary.js';

const GEN = { pan: 17, releaseVolEnv: 38, instrument: 41, keyRange: 43, velRange: 44, initialAttenuation: 48,
  fineTune: 52, sampleID: 53, sampleModes: 54, scaleTuning: 56, overridingRootKey: 58 };

const timecents = sec => Math.max(-12000, Math.min(8000, Math.round(1200 * Math.log2(Math.max(0.001, sec)))));

function riffChunk(id, data) {
  const w = new ByteWriter(data.length + 9);
  w.fourcc(id).u32(data.length).bytes(data);
  if (data.length & 1) w.u8(0);
  return w.result();
}
function listChunk(type, parts) {
  const body = new ByteWriter();
  body.fourcc(type);
  for (const p of parts) body.bytes(p);
  return riffChunk('LIST', body.result());
}
function zstr(text, max = 255) {
  let s = toAscii(text).slice(0, max - 1);
  const len = s.length + 1 + ((s.length + 1) & 1);
  const w = new ByteWriter(len);
  w.fixedAscii(s, len);
  return w.result();
}

export function buildSf2(map, { bitDepth = 24 } = {}) {
  const use24 = bitDepth >= 24;
  const regions = map.regions.filter(r => r.rr === 0);
  if (!regions.length) throw new Error('SF2: keine Zonen');

  // ---- Samples sammeln (jedes Sample einmal, Stereo = 2 Einträge) ----
  const sampleIdx = new Map();             // sample -> [idxL, idxR?]
  const headers = [];
  const pcm = [];                          // {data:Float32Array}
  let pointPos = 0;
  let n = 0;
  for (const r of regions) {
    const s = r.sample;
    if (sampleIdx.has(s)) continue;
    const base = `${(n++).toString(36)}_${toAscii(r.pad || '').replace(/[^A-Za-z0-9]/g, '')}v${s.layer + 1}`.slice(0, 17);
    const corr = r.tune;                    // Cent-Korrektur wie im SFZ
    const ids = [];
    s.channels.forEach((ch, c) => {
      const len = ch.length;
      headers.push({
        name: s.channels.length === 2 ? base + (c === 0 ? 'L' : 'R') : base,
        start: pointPos, end: pointPos + len, startloop: pointPos, endloop: pointPos + len,
        rate: s.sampleRate, pitch: Math.max(0, Math.min(127, s.note)), corr: Math.max(-99, Math.min(99, corr)),
        link: 0, type: 1,
      });
      ids.push(headers.length - 1);
      pcm.push(ch);
      pointPos += len + 46;               // 46 Nullpunkte nach jedem Sample (Spezifikation)
    });
    if (ids.length === 2) {
      headers[ids[0]].link = ids[1]; headers[ids[0]].type = 4;   // leftSample
      headers[ids[1]].link = ids[0]; headers[ids[1]].type = 2;   // rightSample
    }
    sampleIdx.set(s, ids);
  }

  // ---- Sample-Daten ----
  const smpl = new Int16Array(pointPos);
  const sm24 = use24 ? new Uint8Array(pointPos + (pointPos & 1)) : null;
  let p = 0;
  for (const ch of pcm) {
    for (let i = 0; i < ch.length; i++) {
      const x = Math.max(-1, Math.min(1, ch[i] * map.gain));
      if (use24) {
        const v = Math.max(-8388608, Math.min(8388607, Math.round(x * 8388607)));
        smpl[p + i] = v >> 8;
        sm24[p + i] = v & 0xff;
      } else {
        smpl[p + i] = Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
      }
    }
    p += ch.length + 46;
  }
  const smplBytes = new Uint8Array(smpl.buffer);       // Int16Array ist little-endian auf allen relevanten Plattformen
  if (!littleEndianHost()) for (let i = 0; i < smplBytes.length; i += 2) { const t = smplBytes[i]; smplBytes[i] = smplBytes[i + 1]; smplBytes[i + 1] = t; }

  // ---- Instrument-Zonen ----
  const rel = timecents(map.drum || map.oneShot ? 8 : map.release);
  const zones = [];      // {gens:[[op, amount|{lo,hi}]], mods:[]}
  // globale Zone: Release + Velocity-Kurve gemäß Vel-Track
  zones.push({
    gens: [[GEN.releaseVolEnv, rel]],
    mods: [{ src: 0x0502, dest: GEN.initialAttenuation, amount: Math.round(960 * map.veltrack / 100), amtSrc: 0, trans: 0 }],
  });
  for (const r of regions) {
    const ids = sampleIdx.get(r.sample);
    ids.forEach((sid, c) => {
      const gens = [
        [GEN.keyRange, { lo: r.lokey, hi: r.hikey }],
        [GEN.velRange, { lo: r.lovel, hi: r.hivel }],
      ];
      if (ids.length === 2) gens.push([GEN.pan, c === 0 ? -500 : 500]);
      gens.push([GEN.overridingRootKey, r.root]);
      gens.push([GEN.sampleModes, 0]);
      gens.push([GEN.sampleID, sid]);
      zones.push({ gens, mods: [] });
    });
  }

  // ---- pdta ----
  const phdr = new ByteWriter(), pbag = new ByteWriter(), pmod = new ByteWriter(), pgen = new ByteWriter();
  const name20 = toAscii(map.name).slice(0, 19);
  phdr.fixedAscii(name20, 20).u16(0).u16(0).u16(0).u32(0).u32(0).u32(0);
  phdr.fixedAscii('EOP', 20).u16(0).u16(0).u16(1).u32(0).u32(0).u32(0);
  pbag.u16(0).u16(0).u16(1).u16(0);
  pgen.u16(GEN.instrument).u16(0).u16(0).u16(0);
  pmod.zeros(10);

  const inst = new ByteWriter(), ibag = new ByteWriter(), imod = new ByteWriter(), igen = new ByteWriter();
  inst.fixedAscii(name20, 20).u16(0);
  inst.fixedAscii('EOI', 20).u16(zones.length);
  let gi = 0, mi = 0;
  for (const z of zones) {
    ibag.u16(gi).u16(mi);
    for (const [op, amt] of z.gens) {
      igen.u16(op);
      if (typeof amt === 'object') igen.u8(amt.lo).u8(amt.hi);
      else igen.i16(amt);
      gi++;
    }
    for (const m of z.mods) { imod.u16(m.src).u16(m.dest).i16(m.amount).u16(m.amtSrc).u16(m.trans); mi++; }
  }
  ibag.u16(gi).u16(mi);
  igen.u32(0);
  imod.zeros(10);

  const shdr = new ByteWriter();
  for (const h of headers) {
    shdr.fixedAscii(h.name, 20).u32(h.start).u32(h.end).u32(h.startloop).u32(h.endloop)
      .u32(h.rate).u8(h.pitch).i8(h.corr).u16(h.link).u16(h.type);
  }
  shdr.fixedAscii('EOS', 20).zeros(26);

  const info = listChunk('INFO', [
    riffChunk('ifil', new ByteWriter().u16(2).u16(use24 ? 4 : 1).result()),
    riffChunk('isng', zstr('EMU8000')),
    riffChunk('INAM', zstr(map.name)),
    riffChunk('ICRD', zstr(new Date().toISOString().slice(0, 10))),
    riffChunk('ISFT', zstr('REPLI CM SMP-01 by Phantomcrew')),
    riffChunk('ICMT', zstr(`${map.instrumentLabel} - REPLI CM SMP-01`)),
  ]);
  const sdtaParts = [riffChunk('smpl', smplBytes)];
  if (use24) sdtaParts.push(riffChunk('sm24', sm24));
  const sdta = listChunk('sdta', sdtaParts);
  const pdta = listChunk('pdta', [
    riffChunk('phdr', phdr.result()), riffChunk('pbag', pbag.result()), riffChunk('pmod', pmod.result()),
    riffChunk('pgen', pgen.result()), riffChunk('inst', inst.result()), riffChunk('ibag', ibag.result()),
    riffChunk('imod', imod.result()), riffChunk('igen', igen.result()), riffChunk('shdr', shdr.result()),
  ]);

  const total = 4 + info.length + sdta.length + pdta.length;
  if (total > 0xfffffff0) throw new Error(t('SF2: Datei wäre größer als 4 GB – bitte weniger Samples oder 16 Bit wählen.'));
  const out = new ByteWriter(total + 8);
  out.fourcc('RIFF').u32(total).fourcc('sfbk').bytes(info).bytes(sdta).bytes(pdta);
  return out.result();
}

function littleEndianHost() { return new Uint8Array(new Uint16Array([1]).buffer)[0] === 1; }

/** Format-Plugin für den Exporter */
export const sf2Format = {
  id: 'sf2',
  folder: 'SoundFont',
  async write({ map, zip, dir, bitDepth }) {
    zip.add(`${dir}${map.safe}.sf2`, buildSf2(map, { bitDepth: Math.min(24, bitDepth) }));
  },
};
