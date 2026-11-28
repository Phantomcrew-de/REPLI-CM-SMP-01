/**
 * Export-Orchestrierung: Mapping bauen -> je Format schreiben -> ZIP.
 * Ein Ziel mit einem Format schreibt direkt in <Name>/, mehrere Formate in <Name>/<Formatordner>/.
 * WAVs werden pro Bit-Tiefe nur einmal kodiert und zwischen Formaten wiederverwendet.
 */
import { buildMapping } from './mapping.js';
import { TARGETS, FORMATS, howtoFor } from './targets.js';
import { encodeWav } from './wav.js';
import { ZipWriter, download } from './zip.js';
import { grade } from '../dsp/quality.js';
import { noteName } from '../core/notes.js';
import { t } from '../i18n/i18n.js';
import { APP } from '../config.js';

const tick = () => new Promise(r => setTimeout(r, 0));

/** Baut das ZIP (ohne Download) – auch für Tests nutzbar. */
export async function buildExportZip(app, { templates, onProgress = () => {} } = {}) {
  const st = app.store.settings;
  const targetId = TARGETS[st.export.format] ? st.export.format : 'sfz';
  const target = TARGETS[targetId];
  const inst = app.store.instrument();
  if (!app.library.all.length) throw new Error(t('Keine Samples vorhanden.'));

  const drum = targetId === 'ableton-drumrack' || !inst.pitched || !st.instrument.detectPitch;
  const map = buildMapping(app, { drum });
  const root = `${map.safe}/`;
  const zip = new ZipWriter();
  const bitDepth = [16, 24, 32].includes(st.export.bitDepth) ? st.export.bitDepth : 24;

  // WAV-Cache: Sample × Bit-Tiefe
  const cache = new Map();
  let encoded = 0;
  const wav = (s, maxBits) => {
    const bits = Math.min(bitDepth, maxBits);
    const key = `${s.id}:${bits}`;
    let f = cache.get(key);
    if (!f) {
      f = { bytes: encodeWav(s.channels, s.sampleRate, { bitDepth: bits, rootNote: s.note, cents: s.retuned ? 0 : (s.cents || 0), gain: map.gain }), bitDepth: bits };
      cache.set(key, f);
      encoded++;
    }
    return f;
  };

  const multi = target.formats.length > 1;
  for (let i = 0; i < target.formats.length; i++) {
    const fmt = FORMATS[target.formats[i]];
    const dir = multi ? `${root}${fmt.folder}/` : root;
    onProgress(i / target.formats.length * 0.9, t('{fmt} wird geschrieben …', { fmt: fmt.id.toUpperCase() }));
    await tick();
    // jedes Format bekommt eine eigene Kopie der Regionen (Formate dürfen Dateipfade setzen)
    const fmap = { ...map, regions: map.regions.map(r => ({ ...r })) };
    await fmt.write({ map: fmap, zip, dir, wav, bitDepth, layout: st.export.layout, templates });
  }

  zip.add(root + t('replicm_bericht.csv'), report(map));
  zip.add(root + t('LIESMICH.txt'), readme(map, targetId));
  onProgress(1, t('ZIP wird erstellt …'));
  await tick();
  return { blob: zip.toBlob(), map, encoded, regions: map.regions.length, name: `${map.safe}_${targetId}.zip` };
}

export async function exportInstrument(app, onProgress) {
  const r = await buildExportZip(app, { onProgress });
  download(r.blob, r.name);
  return { files: r.encoded, regions: r.regions, bytes: r.blob.size };
}

function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;          // CSV-/Formel-Injection in Tabellenprogrammen verhindern
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function report(map) {
  const head = ['Datei', 'Note', 'MIDI', 'Layer', 'Velocity', 'KeyRange', 'VelRange', 'RR', 'Qualität', 'Note(Q)', 'Anschlag_dB', 'Peak_dB', 'Cent', 'Gepitcht', 'Quelle', 'Länge_s'].map(h => t(h));
  const rows = [head.join(';')];
  for (const r of map.regions) {
    const s = r.sample;
    rows.push([
      `${s.name}.wav`, noteName(s.note), s.note, s.layer + 1, s.velocity, `${r.lokey}-${r.hikey}`, `${r.lovel}-${r.hivel}`,
      `${r.rr + 1}/${r.rrCount}`, s.quality, grade(s.quality), s.attackDb?.toFixed(1), s.peakDb?.toFixed(1),
      (s.cents || 0).toFixed(1), s.retuned ? t('ja') : t('nein'), s.source === 'interp' ? t('interpoliert von {note}', { note: noteName(s.fromNote) }) : t('aufgenommen'),
      s.duration.toFixed(2),
    ].map(csvCell).join(';'));
  }
  return '﻿' + rows.join('\r\n');
}

function readme(map, targetId) {
  const tg = TARGETS[targetId];
  return [
    t('{name} – exportiert mit {app}', { name: map.name.replace(/[\r\n]/g, ' '), app: `${APP.full} by ${APP.vendor}` }),
    ''.padEnd(60, '='),
    t('Ziel: {label}', { label: tg.label }),
    '',
    t('BENENNUNG'),
    t('  <Instrument>_<Note>_v<Velocity-Layer>_rr<Round-Robin>.wav  (rr1 = qualitativ bester Take)'),
    t('  Der Grundton steht zusätzlich im smpl-Chunk jeder WAV-Datei.'),
    '',
    t('INSTALLATION'),
    ...howtoFor(targetId),
    '',
    t('DATENSCHUTZ'),
    t('  Dieses Paket enthält nur Audiodaten und Zuordnungen – keine Geräte-IDs, Namen oder Metadaten über dich.'),
    t('  Enthalten die Aufnahmen Stimmen anderer Personen, gelten für die Weitergabe die Regeln der DSGVO.'),
  ].join('\r\n');
}
