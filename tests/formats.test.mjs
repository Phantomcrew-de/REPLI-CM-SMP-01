/**
 * Format-Tests: Jedes Exportziel wird gebaut, entpackt und strukturell zurückgelesen.
 * Wenn FluidSynth installiert ist (oder FLUIDSYNTH=/pfad gesetzt), wird die SF2 tatsächlich
 * gerendert und die Tonhöhe des Ergebnisses gemessen.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { check, summary, makeApp, loadTemplates, xmlWellFormed } from './helpers.mjs';
import { buildExportZip } from '../js/export/exporter.js';
import { TARGETS } from '../js/export/targets.js';
import { readZip } from '../js/export/zip.js';
import { decodeWav } from '../js/export/wav.js';
import { detectPitch } from '../js/dsp/pitch.js';
import { mixMono } from '../js/dsp/analysis.js';

const templates = loadTemplates();
const str = (u8, o, n) => String.fromCharCode(...u8.subarray(o, o + n));

async function exportTarget(app, target) {
  app.store.settings.export.format = target;
  const r = await buildExportZip(app, { templates });
  return { files: readZip(await r.blob.arrayBuffer()), map: r.map };
}

// ---------- SF2 ----------
function parseSf2(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const out = {};
  if (str(u8, 0, 4) !== 'RIFF' || str(u8, 8, 4) !== 'sfbk') throw new Error('kein sfbk');
  if (dv.getUint32(4, true) + 8 !== u8.length) throw new Error('RIFF-Größe falsch');
  let o = 12;
  while (o < u8.length) {
    const id = str(u8, o, 4), size = dv.getUint32(o + 4, true);
    if (id !== 'LIST') throw new Error('LIST erwartet');
    const type = str(u8, o + 8, 4);
    let p = o + 12;
    while (p < o + 8 + size) {
      const cid = str(u8, p, 4), cs = dv.getUint32(p + 4, true);
      out[`${type}.${cid}`] = { off: p + 8, size: cs };
      p += 8 + cs + (cs & 1);
    }
    o += 8 + size + (size & 1);
  }
  return out;
}

// ---------- EXS ----------
function parseExs(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const blocks = [];
  let o = 0;
  while (o < u8.length) {
    if (u8[o] !== 0 || u8[o + 1] !== 1) throw new Error('EXS-Blockheader');
    const type = u8[o + 3] & 0x0f, size = dv.getUint32(o + 4, false), index = dv.getUint32(o + 8, false);
    if (str(u8, o + 16, 4) !== 'SOBT') throw new Error('EXS-Magic');
    const name = str(u8, o + 20, 64).replace(/\0.*$/, '');
    blocks.push({ type, index, name, content: u8.subarray(o + 84, o + 84 + size) });
    o += 84 + size;
  }
  return blocks;
}

// ---------- SXT (IFF) ----------
function parseIff(u8, o = 0, end = u8.length) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const list = [];
  while (o + 8 <= end) {
    const id = str(u8, o, 4), size = dv.getUint32(o + 4, false);
    const node = { id, size, off: o + 8 };
    if (id === 'FORM' || id === 'CAT ') { node.type = str(u8, o + 8, 4); node.children = parseIff(u8, o + 12, o + 8 + size); }
    list.push(node);
    o += 8 + size + (size & 1);
  }
  return list;
}

function smf(note, vel, ticks = 960) {
  const trk = [0x00, 0x90, note, vel, ...vlq(ticks), 0x80, note, 0, 0x00, 0xff, 0x2f, 0x00];
  const h = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0];
  const t = [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, trk.length, ...trk];
  return Uint8Array.from([...h, ...t]);
}
function vlq(n) { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }

function findFluidSynth() {
  if (process.env.FLUIDSYNTH && existsSync(process.env.FLUIDSYNTH)) return process.env.FLUIDSYNTH;
  try { execFileSync('fluidsynth', ['--version'], { stdio: 'ignore' }); return 'fluidsynth'; } catch { return null; }
}

// =====================================================================
const app = makeApp({ notes: [48, 55, 60], amps: [0.05, 0.5], takes: 2, stereo: true });
const L = app.store.settings.instrument;

for (const target of Object.keys(TARGETS)) {
  const { files, map } = await exportTarget(app, target);
  const names = [...files.keys()];
  check(names.some(n => n.endsWith('LIESMICH.txt')), `${target}: LIESMICH`);
  check(names.some(n => n.endsWith('.csv')), `${target}: Report`);
  check(names.every(n => n.startsWith(`${map.safe}/`)), `${target}: alles in einem Ordner`);
}

// ---- SFZ: jede referenzierte Datei existiert
{
  const { files, map } = await exportTarget(app, 'sfz');
  const sfz = new TextDecoder().decode(files.get(`${map.safe}/${map.safe}.sfz`));
  const refs = [...sfz.matchAll(/sample=(\S+)/g)].map(m => m[1]);
  check(refs.length === map.regions.length, 'SFZ: Regionen = Mapping');
  check(refs.every(r => files.has(`${map.safe}/Samples/${r}`)), 'SFZ: alle Samples vorhanden');
  check(/lorand=/.test(sfz), 'SFZ: Round-Robins vorhanden');
}

// ---- SF2
let sf2Bytes;
{
  const { files, map } = await exportTarget(app, 'sf2');
  sf2Bytes = files.get(`${map.safe}/${map.safe}.sf2`);
  check(!!sf2Bytes, 'SF2: Datei vorhanden');
  const c = parseSf2(sf2Bytes);
  for (const k of ['INFO.ifil', 'sdta.smpl', 'sdta.sm24', 'pdta.phdr', 'pdta.pbag', 'pdta.pmod', 'pdta.pgen', 'pdta.inst', 'pdta.ibag', 'pdta.imod', 'pdta.igen', 'pdta.shdr'])
    check(!!c[k], `SF2: Chunk ${k}`);
  check(c['pdta.phdr'].size % 38 === 0 && c['pdta.inst'].size % 22 === 0 && c['pdta.shdr'].size % 46 === 0 && c['pdta.igen'].size % 4 === 0, 'SF2: Record-Größen');
  const rr1 = map.regions.filter(r => r.rr === 0).length;
  check(c['pdta.shdr'].size / 46 === rr1 * 2 + 1, 'SF2: Stereo = 2 Sample-Header pro Zone + EOS');
  check(c['sdta.sm24'].size >= c['sdta.smpl'].size / 2, 'SF2: sm24 passt zu smpl');
}

// ---- SF2 mit FluidSynth rendern
const fs = findFluidSynth();
if (fs) {
  const dir = mkdtempSync(join(tmpdir(), 'sf-'));
  writeFileSync(join(dir, 'i.sf2'), sf2Bytes);
  for (const [note, vel] of [[60, 100], [55, 20], [57, 110]]) {
    writeFileSync(join(dir, 'n.mid'), smf(note, vel));
    execFileSync(fs, ['-ni', '-q', '-R', '0', '-C', '0', '-r', '48000', '-O', 's16', '-F', join(dir, 'o.wav'), join(dir, 'i.sf2'), join(dir, 'n.mid')], { stdio: 'ignore' });
    const raw = new Uint8Array(readFileSync(join(dir, 'o.wav')));
    // FluidSynth ohne libsndfile schreibt Roh-PCM (s16, Stereo) statt WAV
    const w = str(raw, 0, 4) === 'RIFF' ? decodeWav(raw) : { sampleRate: 48000, channels: [Float32Array.from(new Int16Array(raw.buffer, 0, raw.length >> 1).filter((_, i) => i % 2 === 0), v => v / 32768)] };
    const p = detectPitch(mixMono(w.channels), w.sampleRate, { minHz: 50, maxHz: 2000 });
    const err = p ? (p.midi - note) * 100 : 999;
    check(Math.abs(err) < 5, `SF2/FluidSynth: Note ${note} vel ${vel} klingt korrekt (Abweichung ${err.toFixed(1)} ct)`);
  }
  console.log('  (SF2 mit FluidSynth gerendert und Tonhöhe gemessen)');
} else console.log('  (FluidSynth nicht gefunden – Render-Test übersprungen)');

// ---- EXS
{
  const { files, map } = await exportTarget(app, 'logic');
  const dirE = `${map.safe}/${map.safe}/`;
  const exsPath = `${dirE}${map.safe}.exs`;
  const blocks = parseExs(files.get(exsPath));
  const inst = blocks.find(b => b.type === 0);
  const dv = new DataView(inst.content.buffer, inst.content.byteOffset);
  const zones = blocks.filter(b => b.type === 1), groups = blocks.filter(b => b.type === 2), samples = blocks.filter(b => b.type === 3);
  check(dv.getUint32(4, false) === zones.length && dv.getUint32(8, false) === groups.length && dv.getUint32(12, false) === samples.length, 'EXS: Blockzähler stimmen');
  check(blocks.filter(b => b.type === 4).length === 1, 'EXS: ein Parameterblock');
  check(zones.every(z => z.content.length === 96) && groups.every(g => g.content.length === 92), 'EXS: Zonen-/Gruppengröße');
  const rrMax = Math.max(...map.regions.map(r => r.rrCount));
  check(groups.length === L.layers * rrMax, 'EXS: Gruppen = Layer × RR');
  for (const s of samples) {
    const sd = new DataView(s.content.buffer, s.content.byteOffset);
    const fileName = str(s.content, 336, 256).replace(/\0.*$/, '');
    const wav = files.get(`${dirE}${fileName}`);
    const off = sd.getUint32(0, false);
    check(!!wav && str(wav, off - 8, 4) === 'data' && sd.getUint32(32, false) === wav.length && str(s.content, 28, 4) === 'WAVE', `EXS: Sample ${fileName} referenziert korrekt`);
  }
  for (const z of zones) {
    const zd = new DataView(z.content.buffer, z.content.byteOffset);
    check(zd.getUint32(88, false) < groups.length && zd.getUint32(92, false) < samples.length, 'EXS: Zonen-Indizes gültig');
  }
  const p = blocks.find(b => b.type === 4).content;
  check(new DataView(p.buffer, p.byteOffset).getUint32(0, false) === 100 && p.length === 4 + 300 + 4 + 800, 'EXS: Parameterblock-Layout');
}

// ---- SXT
{
  const { files, map } = await exportTarget(app, 'reason');
  const dirS = `${map.safe}/${map.safe}/`;
  const sxt = files.get(`${dirS}${map.safe}.sxt`);
  const root = parseIff(sxt);
  check(root.length === 1 && root[0].id === 'FORM' && root[0].type === 'PTCH' && root[0].size + 8 === sxt.length, 'SXT: FORM/PTCH');
  const kids = root[0].children.map(c => c.id);
  check(JSON.stringify(kids) === JSON.stringify(['CAT ', 'DESC', 'AUTH', 'PARM', 'BODY']), 'SXT: Chunk-Reihenfolge');
  const refs = root[0].children[0].children;
  check(refs.length === map.regions.length && refs.every(r => r.id === 'REFE'), 'SXT: eine Referenz pro Zone');
  const body = root[0].children[4];
  const b = sxt.subarray(body.off, body.off + 12);
  check(b[0] === 0xbc && b[1] === 1 && b[5] === 0xbc && b[6] === 2, 'SXT: Body-Versionen');
  const refNames = refs.map(r => { const u = sxt.subarray(r.off, r.off + r.size); const dv = new DataView(u.buffer, u.byteOffset); const n = dv.getUint32(5 + 5 + 1 + 4 + 4, false); return new TextDecoder().decode(u.subarray(19 + 4, 19 + 4 + n)); });
  check(refNames.every(n => files.has(`${dirS}${n}`)), 'SXT: referenzierte WAVs liegen neben der .sxt');
}

// ---- Ableton
for (const target of ['ableton-sampler', 'ableton-drumrack']) {
  const { files, map } = await exportTarget(app, target);
  const path = target === 'ableton-sampler' ? `${map.safe}/Presets/Instruments/Sampler/${map.safe}.adv` : `${map.safe}/Presets/Instruments/Drum Rack/${map.safe}.adg`;
  const xml = gunzipSync(Buffer.from(files.get(path))).toString('utf8');
  check(!/%[A-Z0-9_]+%/.test(xml), `${target}: keine offenen Platzhalter`);
  const wf = xmlWellFormed(xml);
  check(!wf, `${target}: XML wohlgeformt ${wf || ''}`);
  check((xml.match(/<MultiSamplePart /g) || []).length === map.regions.length, `${target}: Zonen = Regionen`);
  const rels = [...xml.matchAll(/<RelativePath Value="\.\.\/\.\.\/\.\.\/([^"]+)"/g)].map(m => m[1]);
  check(rels.length === map.regions.length && rels.every(r => files.has(`${map.safe}/${r}`)), `${target}: relative Samplepfade lösen auf`);
}

// ---- Drums
{
  const d = makeApp({ type: 'drums', notes: [36, 38, 42], amps: [0.05, 0.5], takes: 1 });
  const { files, map } = await exportTarget(d, 'sfz');
  const sfz = new TextDecoder().decode(files.get(`${map.safe}/${map.safe}.sfz`));
  check(/loop_mode=one_shot/.test(sfz) && /pitch_keytrack=0/.test(sfz), 'Drums: One-Shot SFZ');
  check(map.regions.every(r => r.lokey === r.hikey && r.lokey === r.root), 'Drums: ein Pad pro Note');
  check([...files.keys()].some(n => n.includes('Kick')), 'Drums: GM-Padnamen');
}

summary('Formate');
