/**
 * Sammelt alle übersetzbaren deutschen Quelltexte:
 *   t('…')-Aufrufe in js/, data-i18n-Attribute in index.html, Instrument-Namen und -Gruppen.
 * Aufruf:  node tools/i18n-keys.mjs            -> listet fehlende englische Übersetzungen
 *          node tools/i18n-keys.mjs --all      -> listet alle Schlüssel
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export async function collectKeys() {
  const keys = new Set();
  const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js') && !p.includes(`${join('js', 'i18n')}`)) scan(readFileSync(p, 'utf8')); } };
  const scan = src => {
    for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  };
  walk(join(ROOT, 'js'));
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/data-i18n(?:-title|-placeholder)?="([^"]*)"/g)) keys.add(m[1]);
  const { INSTRUMENTS, INSTRUMENT_GROUPS } = await import('../js/config.js');
  Object.values(INSTRUMENTS).forEach(i => keys.add(i.label));
  INSTRUMENT_GROUPS.forEach(([g]) => keys.add(g));
  ['Datei', 'Note', 'MIDI', 'Layer', 'Velocity', 'KeyRange', 'VelRange', 'RR', 'Qualität', 'Note(Q)', 'Anschlag_dB', 'Peak_dB', 'Cent', 'Gepitcht', 'Quelle', 'Länge_s'].forEach(k => keys.add(k));
  return [...keys].sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const keys = await collectKeys();
  const { default: en } = await import('../js/i18n/en.js');
  const list = process.argv.includes('--all') ? keys : keys.filter(k => !(k in en));
  console.log(JSON.stringify(list, null, 1));
  console.error(`${keys.length} Schlüssel, ${keys.filter(k => !(k in en)).length} ohne englische Übersetzung.`);
}
