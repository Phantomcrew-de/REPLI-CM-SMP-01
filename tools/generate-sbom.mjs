/**
 * Erzeugt die Software Bill of Materials (CycloneDX 1.5, JSON) mit SHA-256-Hashes aller
 * ausgelieferten Dateien.  Aufruf:  node tools/generate-sbom.mjs   (oder: npm run sbom)
 * Prüfen:  node tools/generate-sbom.mjs --verify   (vergleicht Hashes mit sbom.cdx.json)
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'sbom.cdx.json');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const THIRD_PARTY_DIR = 'js/export/templates/ableton/';
const SKIP = new Set(['sbom.cdx.json']);
const SKIP_DIRS = ['dist/', 'node_modules/'];

function walk(dir, out = []) {
  for (const f of readdirSync(dir).sort()) {
    if (f.startsWith('.') || f === 'node_modules') continue;
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}
const rel = p => relative(ROOT, p).split(sep).join('/');
const sha256 = p => createHash('sha256').update(readFileSync(p)).digest('hex');

const files = walk(ROOT).map(rel).filter(f => !SKIP.has(f) && !SKIP_DIRS.some(d => f.startsWith(d)));
const fileComp = f => ({ type: 'file', 'bom-ref': `file:${f}`, name: f, hashes: [{ alg: 'SHA-256', content: sha256(join(ROOT, f)) }] });

if (process.argv.includes('--verify')) {
  if (!existsSync(OUT)) { console.error('sbom.cdx.json fehlt'); process.exit(1); }
  const bom = JSON.parse(readFileSync(OUT, 'utf8'));
  const known = new Map();
  const collect = list => list?.forEach(c => { if (c.type === 'file') known.set(c.name, c.hashes[0].content); collect(c.components); });
  collect(bom.components);
  let bad = 0;
  for (const f of files) {
    const h = sha256(join(ROOT, f));
    if (known.get(f) !== h) { console.log(`${known.has(f) ? 'GEÄNDERT' : 'NEU'}: ${f}`); bad++; }
  }
  for (const f of known.keys()) if (!files.includes(f)) { console.log(`FEHLT: ${f}`); bad++; }
  console.log(bad ? `${bad} Abweichung(en) gegenüber der SBOM.` : 'Alle Dateien stimmen mit der SBOM überein.');
  process.exit(bad ? 1 : 0);
}

const own = files.filter(f => !f.startsWith(THIRD_PARTY_DIR) && !f.startsWith('LICENSES/LGPL'));
const third = files.filter(f => f.startsWith(THIRD_PARTY_DIR) || f.startsWith('LICENSES/LGPL'));

const bom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    tools: { components: [{ type: 'application', name: 'tools/generate-sbom.mjs', version: pkg.version }] },
    component: {
      type: 'application', 'bom-ref': 'replicm', name: 'REPLI CM SMP-01', version: pkg.version, supplier: { name: 'Phantomcrew' },
      description: 'Automatischer Multisampler im Browser (HTML/JS, ohne externe Laufzeitabhängigkeiten)',
      licenses: [{ license: { name: 'Lizenz vom Rechteinhaber festzulegen (eigener Code)' } }],
      properties: [
        { name: 'replicm:runtime-dependencies', value: '0 (keine npm-/CDN-Pakete)' },
        { name: 'replicm:network', value: 'keine ausgehenden Verbindungen; Server nur 127.0.0.1' },
      ],
    },
  },
  components: [
    {
      type: 'application', 'bom-ref': 'replicm-source', name: 'REPLI CM SMP-01 Quellcode', version: pkg.version,
      description: 'Eigener Code (JavaScript-Module, CSS, HTML, Python-Startserver, Tests, Dokumentation)',
      components: own.map(fileComp),
    },
    {
      type: 'data', 'bom-ref': 'convertwithmoss-ableton-templates', name: 'ConvertWithMoss – Ableton-Sampler-Vorlagen',
      version: '21.0.0 (Commit 1a269ea19e0eff5261cc8819c4d664b4d5bc52c5)',
      supplier: { name: 'Jürgen Moßgraber', url: ['https://mossgrabers.de'] },
      licenses: [{ license: { id: 'LGPL-3.0-or-later' } }],
      description: 'XML-Vorlagen für Ableton-Sampler-Presets (unverändert übernommen). Zusätzlich dienten die Format-Analysen des Projekts (EXS24, NN-XT) als Referenz für eigene, unabhängige Implementierungen.',
      externalReferences: [{ type: 'vcs', url: 'https://github.com/git-moss/ConvertWithMoss' }],
      components: third.map(fileComp),
    },
    { type: 'platform', 'bom-ref': 'runtime-browser', name: 'Web-Browser', description: 'Chromium-basiert (Chrome/Edge) empfohlen; benötigt ES-Module, AudioWorklet, Web Crypto; Web MIDI optional' },
    { type: 'platform', 'bom-ref': 'runtime-python', name: 'Python 3 (nur Standardbibliothek)', description: 'Nur für den lokalen Startserver serve.py' },
    { type: 'framework', 'bom-ref': 'electron', name: 'Electron', version: pkg.devDependencies.electron, licenses: [{ license: { id: 'MIT' } }], description: 'Chromium + Node.js Laufzeit der Desktop-App (nur in den gebauten Apps enthalten)', externalReferences: [{ type: 'website', url: 'https://www.electronjs.org' }] },
    { type: 'application', 'bom-ref': 'electron-builder', name: 'electron-builder', version: pkg.devDependencies['electron-builder'], licenses: [{ license: { id: 'MIT' } }], description: 'Build-Werkzeug (nicht in der App enthalten)' },
    { type: 'platform', 'bom-ref': 'runtime-node', name: 'Node.js ≥ 18 (optional)', description: 'Nur für Tests und SBOM-Erzeugung, nicht zur Laufzeit' },
  ],
  dependencies: [
    { ref: 'replicm', dependsOn: ['replicm-source', 'convertwithmoss-ableton-templates', 'runtime-browser', 'runtime-python', 'electron'] },
  ],
};

writeFileSync(OUT, JSON.stringify(bom, null, 2) + '\n');
console.log(`SBOM geschrieben: ${rel(OUT)} – ${own.length} eigene Dateien, ${third.length} Drittanbieter-Dateien.`);
