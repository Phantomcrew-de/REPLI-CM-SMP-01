/**
 * Nach electron-builder: Dateinamen vereinheitlichen (stabile Download-Links der Landingpage)
 * und SHA256SUMS.txt erzeugen.  Aufruf: node tools/release-artifacts.mjs [dist]
 */
import { readdirSync, renameSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dir = process.argv[2] || 'dist';
if (!existsSync(dir)) { console.error(`Ordner ${dir} fehlt`); process.exit(1); }
const RENAME = [
  [/^REPLI-CM-SMP-01-linux-(x64|x86_64|amd64)\.AppImage$/, 'REPLI-CM-SMP-01-linux-x86_64.AppImage'],
  [/^REPLI-CM-SMP-01-linux-(arm64|aarch64)\.AppImage$/, 'REPLI-CM-SMP-01-linux-arm64.AppImage'],
];
for (const f of readdirSync(dir)) {
  for (const [re, to] of RENAME) if (re.test(f) && f !== to) { renameSync(join(dir, f), join(dir, to)); console.log(`${f} -> ${to}`); }
}
const artifacts = readdirSync(dir).filter(f => /^REPLI-CM-SMP-01-.*\.(dmg|exe|AppImage)$/.test(f)).sort();
const sums = artifacts.map(f => `${createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')}  ${f}`).join('\n') + '\n';
writeFileSync(join(dir, 'SHA256SUMS.txt'), sums);
console.log(sums || 'Keine Artefakte gefunden.');
