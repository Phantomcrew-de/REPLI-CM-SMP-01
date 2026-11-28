/** SFZ-Writer (sfizz, Sforzando, Bitwig, Studio One, Reaper, FL Studio DirectWave, Kontakt-Import u. a.) */
import { sampleFolder } from '../mapping.js';
import { t } from '../../i18n/i18n.js';

/** Kommentarzeilen dürfen keine Zeilenumbrüche enthalten (sonst SFZ-Opcode-Injection). */
const oneLine = s => String(s ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/[\x00-\x1f\x7f]/g, '');

export function buildSfz(map) {
  const L = [];
  L.push(`// ${oneLine(map.name)} – REPLI CM SMP-01 by Phantomcrew`);
  L.push('// ' + oneLine(t('Instrument: {inst} | Modus: {mode} | Velocity-Layer: {n}', { inst: map.instrumentLabel, mode: map.mode === 'untuned' ? t('ungestimmt (auf Ton gepitcht)') : t('gestimmt'), n: map.layers })));
  L.push(`// Regions: ${map.regions.length} | ${new Date().toISOString().slice(0, 10)}`);
  L.push('');
  L.push('<control>');
  L.push('default_path=Samples/');
  L.push('');
  L.push('<global>');
  L.push(`amp_veltrack=${map.veltrack}`);
  if (map.drum || map.oneShot) {
    L.push('loop_mode=one_shot');
    if (map.drum) L.push('pitch_keytrack=0');
  } else {
    L.push(`ampeg_release=${map.release}`);
  }
  L.push('');

  const byLayer = new Map();
  for (const r of map.regions) {
    if (!byLayer.has(r.layer)) byLayer.set(r.layer, []);
    byLayer.get(r.layer).push(r);
  }
  for (const layer of [...byLayer.keys()].sort((a, b) => a - b)) {
    const rs = byLayer.get(layer).sort((a, b) => a.root - b.root || a.rr - b.rr);
    L.push(`<group> // Velocity-Layer ${layer + 1}`);
    for (const r of rs) {
      const p = [`sample=${r.file}`, `pitch_keycenter=${r.root}`, `lokey=${r.lokey}`, `hikey=${r.hikey}`, `lovel=${r.lovel}`, `hivel=${r.hivel}`];
      if (r.rrCount > 1) {
        p.push(`lorand=${(r.rr / r.rrCount).toFixed(4)}`, `hirand=${((r.rr + 1) / r.rrCount).toFixed(4)}`);
      }
      if (r.tune) p.push(`tune=${r.tune}`);
      L.push('<region> ' + p.join(' '));
    }
    L.push('');
  }
  return L.join('\n');
}

export const sfzFormat = {
  id: 'sfz',
  folder: 'SFZ',
  maxBits: 32,
  async write({ map, zip, dir, wav, bitDepth, layout }) {
    for (const r of map.regions) r.file = `${sampleFolder(map, r.sample, layout)}${r.sample.name}.wav`;
    const done = new Set();
    for (const r of map.regions) {
      if (done.has(r.file)) continue;
      done.add(r.file);
      zip.add(`${dir}Samples/${r.file}`, wav(r.sample, bitDepth).bytes);
    }
    zip.add(`${dir}${map.safe}.sfz`, buildSfz(map));
  },
};
