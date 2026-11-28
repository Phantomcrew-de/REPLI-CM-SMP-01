/** Nur WAV-Dateien in der gewählten Ordnerstruktur (Grundton steht im smpl-Chunk). */
import { sampleFolder } from '../mapping.js';

export const wavFormat = {
  id: 'wav',
  folder: 'WAV',
  maxBits: 32,
  async write({ map, zip, dir, wav, bitDepth, layout }) {
    const done = new Set();
    for (const r of map.regions) {
      if (done.has(r.sample)) continue;
      done.add(r.sample);
      zip.add(`${dir}Samples/${sampleFolder(map, r.sample, layout)}${r.sample.name}.wav`, wav(r.sample, bitDepth).bytes);
    }
  },
};
