/**
 * Sicherheitstests (OWASP ASVS V5 Validierung, V12 Dateien, V6 Kryptografie, V8 Datenschutz).
 * Jeder Test simuliert eine manipulierte Eingabe und prüft, dass sie abgewiesen bzw. entschärft wird.
 */
import { check, throws, summary, makeApp, loadTemplates } from './helpers.mjs';
import { ZipWriter, readZip, crc32 } from '../js/export/zip.js';
import { encodeWav, decodeWav } from '../js/export/wav.js';
import { sanitizeSettings, sanitizeSampleMeta, sanitizeCalibration, cleanText, SETTINGS_SCHEMA, isValid } from '../js/core/validate.js';
import { DEFAULT_SETTINGS } from '../js/config.js';
import { store } from '../js/core/store.js';
import { buildSfz } from '../js/export/formats/sfz.js';
import { buildMapping } from '../js/export/mapping.js';
import { buildExportZip } from '../js/export/exporter.js';
import { buildAbletonSampler } from '../js/export/formats/ableton.js';
import { encryptBytes, decryptBytes, isEncrypted } from '../js/project/crypto.js';
import { buildProjectBytes, loadProjectBytes } from '../js/project/project-io.js';
import { gunzipSync } from 'node:zlib';

const zipOf = async entries => { const z = new ZipWriter(); for (const [n, d] of entries) z.add(n, d); return z.toBlob().arrayBuffer(); };

// ---------- ZIP: Path Traversal / Zip Slip, Duplikate, Integrität, Grenzen ----------
for (const bad of ['../evil.txt', 'a/../../evil', '/etc/passwd', 'C:\\x', 'a\\..\\b', 'a//b', './x', 'x\u0000y']) {
  await throws(async () => readZip(await zipOf([[bad, 'x']])), `ZIP: Pfad „${JSON.stringify(bad)}“ wird abgelehnt`, /unzulässiger Pfad/);
}
await throws(async () => readZip(await zipOf([['a.txt', '1'], ['a.txt', '2']])), 'ZIP: doppelte Einträge abgelehnt', /doppelt/);
{
  const buf = new Uint8Array(await zipOf([['project.json', '{"a":1}']]));
  buf[30 + 'project.json'.length] ^= 0xff;                         // Nutzdaten manipulieren
  await throws(() => readZip(buf.buffer), 'ZIP: CRC-Prüfung erkennt Manipulation', /Prüfsumme/);
  await throws(() => readZip(buf.slice(0, 40).buffer), 'ZIP: abgeschnittene Datei', /ungültige|Offset/);
  await throws(async () => readZip(await zipOf(Array.from({ length: 30 }, (_, i) => [`f${i}`, 'x'])), { maxEntries: 10 }), 'ZIP: Eintragslimit', /zu viele/);
  const big = new Uint8Array(await zipOf([['a', 'x']]));
  new DataView(big.buffer).setUint32(big.length - 6, 0x7fffffff, true); // Verzeichnis-Offset ins Nirgendwo
  await throws(() => readZip(big.buffer), 'ZIP: Offset außerhalb der Datei', /Offset|defekt/);
}

// ---------- WAV: Grenzen ----------
{
  const ok = encodeWav([new Float32Array(100)], 48000, { bitDepth: 16 });
  check(decodeWav(ok).channels[0].length === 100, 'WAV: gültige Datei wird gelesen');
  const bad = (mut, label, re) => throws(() => { const u = ok.slice(); mut(new DataView(u.buffer)); return decodeWav(u); }, label, re);
  await bad(dv => dv.setUint16(22, 7, true), 'WAV: Kanalzahl 7 abgelehnt', /Kanalzahl/);
  await bad(dv => dv.setUint32(24, 5000000, true), 'WAV: Abtastrate 5 MHz abgelehnt', /Abtastrate/);
  await bad(dv => dv.setUint16(34, 12, true), 'WAV: 12 Bit abgelehnt', /Bit-Tiefe/);
  await bad(dv => dv.setUint16(20, 7, true), 'WAV: unbekannter Format-Tag abgelehnt', /Format nicht/);
  await throws(() => decodeWav(ok, { maxFrames: 10 }), 'WAV: Längenlimit', /zu lang/);
  await throws(() => decodeWav(new Uint8Array(10)), 'WAV: Mini-Datei', /zu klein/);
  const f = encodeWav([Float32Array.from([NaN, Infinity, 1e30, 0.5])], 48000, { bitDepth: 32 });
  const d = decodeWav(f).channels[0];
  check(d.every(Number.isFinite) && Math.max(...d.map(Math.abs)) <= 4, 'WAV: NaN/Inf aus Float-Dateien werden neutralisiert');
}

// ---------- Settings: Schema, Typen, Prototype Pollution ----------
{
  const paths = [];
  const walk = (o, pre) => { for (const [k, v] of Object.entries(o)) (v && typeof v === 'object') ? walk(v, pre + k + '.') : paths.push(pre + k); };
  walk(DEFAULT_SETTINGS, '');
  check(paths.every(p => SETTINGS_SCHEMA[p]) && Object.keys(SETTINGS_SCHEMA).length === paths.length, 'Schema deckt alle Einstellungen ab');
  check(paths.every(p => isValid(p, p.split('.').reduce((o, k) => o[k], DEFAULT_SETTINGS))), 'Alle Standardwerte sind schema-gültig');
  const evil = JSON.parse('{"__proto__":{"polluted":1},"instrument":{"layers":1e9,"type":"<img src=x onerror=alert(1)>","__proto__":{"x":1}},"export":{"maxRR":"8","bitDepth":64},"capture":{"maxLength":-5}}');
  const s = sanitizeSettings(evil);
  check(({}).polluted === undefined && ({}).x === undefined, 'Keine Prototype Pollution');
  check(s.instrument.layers === DEFAULT_SETTINGS.instrument.layers && s.instrument.type === 'piano', 'Ungültige Werte -> Standard');
  check(s.export.maxRR === 4 && s.export.bitDepth === 24 && s.capture.maxLength === 8, 'Falsche Typen/Bereiche -> Standard');
  store.reset();
  store.set('instrument.layers', 9999);
  check(store.settings.instrument.layers === 4, 'store.set verwirft ungültige Werte');
  check(sanitizeCalibration({ noiseDb: 'x' }) === null && sanitizeCalibration({ noiseDb: -70, softDb: -10, loudDb: -30 }) === null, 'Kalibrierung wird geprüft');
}

// ---------- Sample-Metadaten: Positivliste ----------
{
  const m = sanitizeSampleMeta({ id: 5, source: 'rec', note: 60, velocity: 100, quality: 80, name: '<script>', channels: [1, 2], evil: 1, qd: { snr: 2, clip: 'x' } });
  check(m && !('name' in m) && !('channels' in m) && !('evil' in m), 'Unbekannte Felder werden verworfen');
  check(m.qd.snr === 0 && m.qd.clip === 0, 'Ungültige Qualitätswerte -> 0');
  check(sanitizeSampleMeta({ id: -1, source: 'rec', note: 60, velocity: 1, quality: 1 }) === null, 'Ungültige ID -> verworfen');
  check(sanitizeSampleMeta({ id: 1, source: 'rec', note: 200, velocity: 1, quality: 1 }) === null, 'Note außerhalb 0–127 -> verworfen');
}

// ---------- Text-Injection ----------
{
  check(cleanText('A\nB\r\u202eC\u2028D\u0000E') === 'ABCDE', 'cleanText entfernt Umbrüche, Steuer- und Bidi-Zeichen');
  check(cleanText('x'.repeat(500)).length === 64, 'cleanText begrenzt Länge');
  const app = makeApp({ notes: [60], amps: [0.5], takes: 1 });
  const map = buildMapping(app, { drum: false });
  map.name = 'X\n<region> sample=../../../../etc/passwd';
  map.regions.forEach(r => { r.file = r.sample.name + '.wav'; });
  const sfz = buildSfz(map);
  check(!/^<region> sample=\.\.\//m.test(sfz), 'SFZ: Zeilenumbruch im Namen erzeugt keine Region (Injection)');
  map.name = 'Evil"/><x a="&';
  const xml = gunzipSync(Buffer.from(buildAbletonSampler(map, loadTemplates().ableton, new Map()))).toString();
  check(!xml.includes('"/><x a="') && xml.includes('Evil&quot;/&gt;&lt;x a=&quot;&amp;'), 'Ableton: XML-Attribute werden escaped');
  app.store.name = '=HYPERLINK("http://evil")';
  const r = await buildExportZip(app, { templates: loadTemplates() });
  const files = readZip(await r.blob.arrayBuffer());
  const csv = new TextDecoder().decode([...files.entries()].find(([n]) => n.endsWith('.csv'))[1]);
  check(!/;=|^=/m.test(csv.replace(/^\ufeff/, '')), 'CSV: keine Formel-Injection');
  check([...files.keys()].every(n => !n.includes('..') && !n.includes('"')), 'Export: Dateinamen sind bereinigt');
}

// ---------- Kryptografie ----------
{
  const data = new TextEncoder().encode('geheime Aufnahme');
  await throws(() => encryptBytes(data, 'kurz'), 'Krypto: zu kurzes Passwort abgelehnt', /mindestens/);
  const enc = await encryptBytes(data, 'richtig-langes-passwort');
  check(isEncrypted(enc) && !new TextDecoder().decode(enc).includes('geheime'), 'Krypto: Klartext nicht lesbar');
  check(new TextDecoder().decode(await decryptBytes(enc, 'richtig-langes-passwort')) === 'geheime Aufnahme', 'Krypto: Roundtrip');
  await throws(() => decryptBytes(enc, 'falsches-passwort-123'), 'Krypto: falsches Passwort', /Falsches Passwort/);
  const t = enc.slice(); t[t.length - 1] ^= 1;
  await throws(() => decryptBytes(t, 'richtig-langes-passwort'), 'Krypto: Manipulation erkannt (GCM)', /beschädigt/);
  const enc2 = await encryptBytes(data, 'richtig-langes-passwort');
  check(enc.slice(10, 38).some((b, i) => b !== enc2[10 + i]), 'Krypto: Salt/IV zufällig je Speichern');
}

// ---------- Projektdatei: Datenminimierung & manipulierte Projekte ----------
{
  const app = makeApp({ notes: [60, 64], amps: [0.5], takes: 1 });
  app.store.settings.input.deviceId = 'GERAETE-ID-123';
  const bytes = await buildProjectBytes(app);
  const files = readZip(bytes.buffer);
  const json = new TextDecoder().decode(files.get('project.json'));
  check(!json.includes('GERAETE-ID-123'), 'Projekt: Geräte-ID wird nicht gespeichert');
  check(app.store.settings.input.deviceId === 'GERAETE-ID-123', 'Projekt: Laufende Geräteauswahl bleibt unverändert');

  const n0 = app.library.all.length;
  await loadProjectBytes(bytes, app);
  check(app.library.all.length === n0, 'Projekt: Roundtrip lädt alle Takes');

  const meta = JSON.parse(json);
  meta.samples[0].file = '../../etc/passwd';
  meta.samples[1].note = 999;
  meta.samples.push({ ...meta.samples[0], id: 77, file: 'audio/77.wav' });
  meta.name = 'A\u202eB\nC';
  const z = new ZipWriter();
  for (const [k, v] of files) if (k !== 'project.json') z.add(k, v);
  z.add('project.json', JSON.stringify(meta));
  await loadProjectBytes(new Uint8Array(await z.toBlob().arrayBuffer()), app);
  check(app.library.all.length === 0, 'Projekt: manipulierte Einträge werden übersprungen');
  check(app.store.name === 'ABC', 'Projekt: Name wird bereinigt');

  const huge = { app: 'SampleForge', version: 1, samples: Array.from({ length: 6000 }, () => ({})) };
  const z2 = new ZipWriter(); z2.add('project.json', JSON.stringify(huge));
  await throws(async () => loadProjectBytes(new Uint8Array(await z2.toBlob().arrayBuffer()), app), 'Projekt: Sample-Limit (DoS)', /Zu viele/);
  const z3 = new ZipWriter(); z3.add('project.json', '{"app":"SampleForge","version":99}');
  await throws(async () => loadProjectBytes(new Uint8Array(await z3.toBlob().arrayBuffer()), app), 'Projekt: unbekannte Version', /neueren/);
}

// ---------- Kein dynamischer Code / kein innerHTML im Quelltext ----------
{
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const files = [];
  const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') && files.push(p); } };
  walk(new URL('../js', import.meta.url).pathname);
  const offenders = files.filter(f => /\beval\(|new Function\(|\.innerHTML\s*=|insertAdjacentHTML|document\.write|setTimeout\(\s*['"`]|\blocalStorage\.|\bindexedDB\.|navigator\.sendBeacon|XMLHttpRequest/.test(readFileSync(f, 'utf8')));
  check(offenders.length === 0, `Quelltext frei von eval/innerHTML/Speicher-/Netzwerk-APIs ${offenders.join(', ')}`);
  const net = files.filter(f => /fetch\(/.test(readFileSync(f, 'utf8')));
  check(net.length === 1 && net[0].endsWith('ableton.js'), 'Einziger fetch(): Ableton-Vorlage vom eigenen Server');
}

check(crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, 'CRC32-Referenzwert');

// ---------- Electron-Konfiguration (Electron Security Checklist) ----------
{
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  check(/sandbox: true/.test(main) && /contextIsolation: true/.test(main) && /nodeIntegration: false/.test(main), 'Electron: Sandbox, Context Isolation, kein Node im Fenster');
  check(/webSecurity: true/.test(main) && /allowRunningInsecureContent: false/.test(main), 'Electron: Web-Sicherheit aktiv');
  check(!/preload/i.test(main) && !/ipcMain/.test(main), 'Electron: kein Preload, keine IPC-Angriffsfläche');
  check(/setPermissionRequestHandler/.test(main) && /setWindowOpenHandler/.test(main) && /will-navigate/.test(main) && /will-attach-webview/.test(main), 'Electron: Berechtigungen, Fenster, Navigation, Webview begrenzt');
  check(!/loadFile|file:\/\//.test(main), 'Electron: kein file://');
  const f = pkg.build.electronFuses;
  check(f.runAsNode === false && f.onlyLoadAppFromAsar === true && f.enableEmbeddedAsarIntegrityValidation === true && f.enableNodeCliInspectArguments === false && f.enableNodeOptionsEnvironmentVariable === false, 'Electron: Fuses gehärtet');
  check(pkg.build.files.every(x => !/tests|tools|download|serve/.test(x)), 'Electron: nur App-Dateien im Paket');
}
summary('Sicherheit');
