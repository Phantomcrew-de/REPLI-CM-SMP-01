/**
 * Reason NN-XT Patch (.sxt) Writer – läuft in Reason 5 bis Reason 14 (gleiches NN-XT-Patchformat).
 * IFF-Container (Big-Endian): FORM/PTCH mit CAT REFS (Sample-Referenzen), DESC, AUTH, PARM, BODY.
 * Struktur nach der Analyse in ConvertWithMoss (J. Moßgraber, LGPL-3.0), unabhängig neu implementiert.
 * Round-Robins nutzen den NN-XT-„Alt“-Modus (überlappende Zonen wechseln sich ab).
 */
import { ByteWriter } from '../binary.js';

const enc = new TextEncoder();
const BE = false;

function version(w, maj, min, patch = 0) { w.u8(0xbc).u8(maj).u8(min).u8(patch).u8(0); }
function str(w, text) { const b = enc.encode(String(text ?? '')); w.u32(b.length, BE).bytes(b); }

function chunk(id, data) {
  const w = new ByteWriter(data.length + 9);
  w.fourcc(id).u32(data.length, BE).bytes(data);
  if (data.length & 1) w.u8(0);
  return w.result();
}
function group(id, type, data) {
  const w = new ByteWriter(data.length + 13);
  w.fourcc(id).u32(data.length + 4, BE).fourcc(type).bytes(data);
  if (data.length & 1) w.u8(0);
  return w.result();
}
const envCents = sec => Math.round(1200 * Math.log2(Math.max(0.0005, sec)));

function zone(w, r, groupIndex, map) {
  const s = r.sample;
  const len = s.channels[0].length;
  const oneShot = map.drum || map.oneShot;
  w.u32(groupIndex, BE);
  w.u8(r.lokey).u8(r.hikey).u8(Math.max(1, r.lovel)).u8(r.hivel).u8(r.root);
  w.i16(0, BE);                                            // sampleTune
  w.u32(0, BE).u32(len, BE).u32(0, BE).u32(0, BE).u32(len, BE);
  w.u8(0).u8(0).u8(0).u8(128).u8(r.rrCount > 1 ? 1 : 0); // playMode, output, velFadeIn, velFadeOut(aus), Alt
  // Performance: 11 × int32
  for (const v of [0, 0, 0, 0, 0, 0, 0, 0, Math.round(map.veltrack * 10), 0, 0]) w.i32(v, BE);
  for (const v of [1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1]) w.u8(v);
  // LFO 1
  w.u8(1).i32(-536, BE).u8(10).i32(-10500, BE).u8(1).u8(101).i32(0, BE).i32(0, BE).i32(0, BE).u8(89);
  // LFO 2
  w.i32(-536, BE).i32(-10500, BE).u8(1).i32(0, BE).i32(0, BE);
  // Modulations-Hüllkurve
  w.i32(-10500, BE).u8(1).i32(-13159, BE).u8(0).i32(-14400, BE).u8(1)
    .i32(-1200, BE).i32(0, BE).i32(-1200, BE).i32(0, BE).i32(0, BE).i32(0, BE);
  // Tonhöhe: Pitchbend 2, Oktave, Halbton, Cent, Key-Tracking 100 = normal
  w.u8(2).u8(0).i16(0, BE).i16(Math.max(-50, Math.min(50, r.tune)), BE).i32(100, BE);
  // Filter aus
  w.u8(0).i32(14100, BE).i32(0, BE).u8(61).i32(0, BE);
  // Amp-Hüllkurve: Attack ~0,5 ms, Sustain voll, Release
  w.i32(-10500, BE).u8(1).i32(-13159, BE).u8(0).i32(-14400, BE).u8(1)
    .i32(-7271, BE).i32(1000, BE).i32(envCents(oneShot ? 8 : map.release), BE).i32(0, BE).i32(0, BE);
  // Panorama
  w.i32(0, BE).u8(87).i32(0, BE);
}

function sampleRef(fileName) {
  const w = new ByteWriter();
  version(w, 1, 1);
  // Pfade: relativ (0 Ebenen hoch, 1 Element = Dateiname neben der .sxt)
  version(w, 1, 1); w.u8(1); w.u32(0, BE); w.u32(1, BE); str(w, fileName);
  version(w, 1, 2); w.u8(0);                                // Datenbank-Pfad ungültig
  version(w, 1, 5); w.u8(0);                                // absoluter Pfad ungültig
  str(w, fileName.replace(/\.wav$/i, ''));
  str(w, ''); str(w, '');
  w.u8(13);
  str(w, '');
  return w.result();
}

export function buildSxt(map, fileNameOf) {
  const layers = [...new Set(map.regions.map(r => r.layer))].sort((a, b) => a - b);
  const groupOf = new Map(layers.map((l, i) => [l, i]));

  const groups = new ByteWriter();
  version(groups, 2, 0);
  groups.u32(layers.length, BE);
  for (let i = 0; i < layers.length; i++) groups.u8(map.drum ? 32 : 64).u8(47).u8(0).i32(-536, BE);

  const zones = new ByteWriter();
  const zoneRefs = new ByteWriter();
  const refs = new ByteWriter();
  map.regions.forEach((r, i) => {
    zone(zones, r, groupOf.get(r.layer), map);
    zoneRefs.u8(1); version(zoneRefs, 4, 1); zoneRefs.u8(1); zoneRefs.u32(i, BE);
    refs.bytes(chunk('REFE', sampleRef(fileNameOf(r.sample))));
  });

  const body = new ByteWriter();
  version(body, 1, 0);
  body.bytes(groups.result());
  version(body, 2, 2);
  body.u32(map.regions.length, BE);
  body.bytes(zones.result()).bytes(zoneRefs.result());
  for (let i = 0; i < 2; i++) { version(body, 1, 0); version(body, 1, 2); body.u8(0); version(body, 1, 4); body.u8(0); }

  const desc = new ByteWriter(); version(desc, 1, 3); desc.u8(18); str(desc, map.safe); str(desc, 'NNXT Digital Sampler');
  const auth = new ByteWriter(); version(auth, 1, 3); str(auth, 'Phantomcrew - REPLI CM SMP-01'); str(auth, `${map.instrumentLabel} multisample`);
  const parm = new ByteWriter(); version(parm, 1, 0);
  for (const b of [9, 5, 0, 6, 0, 7, 0, 8, 0, 9, 0, 10, 0, 11, 0, 12, 0, 13, 100, 0]) parm.u8(b);

  const children = new ByteWriter();
  children.bytes(group('CAT ', 'REFS', refs.result()))
    .bytes(chunk('DESC', desc.result()))
    .bytes(chunk('AUTH', auth.result()))
    .bytes(chunk('PARM', parm.result()))
    .bytes(chunk('BODY', body.result()));
  return group('FORM', 'PTCH', children.result());
}

export const sxtFormat = {
  id: 'sxt',
  folder: 'Reason_NN-XT',
  maxBits: 24,
  async write({ map, zip, dir, wav }) {
    const folder = `${dir}${map.safe}/`;
    const names = new Map();
    for (const r of map.regions) {
      if (names.has(r.sample)) continue;
      const name = `${r.sample.name}.wav`;
      names.set(r.sample, name);
      zip.add(folder + name, wav(r.sample, 24).bytes);
    }
    zip.add(`${folder}${map.safe}.sxt`, buildSxt(map, s => names.get(s)));
  },
};
