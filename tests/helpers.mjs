/** Gemeinsame Test-Hilfen (Node ≥ 18, keine Abhängigkeiten). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setLang } from '../js/i18n/i18n.js';
import { store } from '../js/core/store.js';

setLang('de');   // Tests prüfen deutsche Meldungstexte
import { Library } from '../js/sampler/library.js';
import { processTake } from '../js/dsp/process.js';

export const sr = 48000;
export const ROOT = fileURLToPath(new URL('..', import.meta.url));

let passed = 0, failed = 0;
export function check(cond, label) {
  if (cond) { passed++; } else { failed++; console.log('  ✗ ' + label); }
}
export async function throws(fn, label, re) {
  try { await fn(); failed++; console.log('  ✗ (kein Fehler) ' + label); }
  catch (e) { if (re && !re.test(e.message)) { failed++; console.log(`  ✗ ${label}: falsche Meldung „${e.message}“`); } else passed++; }
}
export function summary(name) {
  console.log(`${failed ? '✗' : '✓'} ${name}: ${passed} bestanden, ${failed} fehlgeschlagen`);
  if (failed) process.exitCode = 1;
  return failed;
}

export const m2f = m => 440 * Math.pow(2, (m - 69) / 12);
export function tone(f, sec, amp = 0.5, cents = 0) {
  const n = Math.round(sec * sr), x = new Float32Array(n), ff = f * Math.pow(2, cents / 1200);
  for (let i = 0; i < n; i++) {
    const t = i / sr, env = Math.min(1, i / (0.003 * sr)) * Math.exp(-t * 2);
    x[i] = amp * env * (Math.sin(2 * Math.PI * ff * t) + 0.5 * Math.sin(4 * Math.PI * ff * t) + 0.25 * Math.sin(6 * Math.PI * ff * t)) / 1.75;
  }
  return x;
}

/** Baut eine App mit echten, verarbeiteten Takes (Noten × Lautstärken × Wiederholungen). */
export function makeApp({ type = 'piano', notes = [48, 55, 60], amps = [0.05, 0.5], takes = 2, stereo = false, layers = 2, cents = 17 } = {}) {
  store.reset();
  store.settings.instrument.type = type;
  store.settings.instrument.layers = layers;
  store.settings.instrument.detectPitch = type !== 'drums';
  store.settings.interp.low = notes[0]; store.settings.interp.high = notes[notes.length - 1];
  store.calibration = { noiseDb: -70, softDb: -32, loudDb: -9 };
  const app = { store };
  app.library = new Library(app);
  for (const n of notes) for (const a of amps) for (let t = 0; t < takes; t++) {
    if (type === 'drums') store.settings.instrument.padNote = n;
    const mono = tone(m2f(n), 0.6, a * (1 - t * 0.05), cents);
    const s = processTake({ channels: stereo ? [mono, mono.slice()] : [mono], sampleRate: sr, reason: 'silence' }, app);
    app.library.add(s, { silent: true });
  }
  app.library.changed();
  return app;
}

export function loadTemplates() {
  const f = n => readFileSync(new URL(`../js/export/templates/ableton/${n}`, import.meta.url), 'utf8');
  return { ableton: { main: f('ADV11-Template.xml'), part: f('ADV-MultiSamplePart-Template.xml') } };
}

/** Minimaler XML-Wohlgeformtheits-Check (Tags balanciert, Attribute korrekt gequotet). */
export function xmlWellFormed(xml) {
  const body = xml.replace(/^<\?xml[^>]*\?>/, '');
  const stack = [];
  const re = /<(\/?)([A-Za-z_][\w.\-]*)((?:\s+[\w.\-:]+="[^"<]*")*)\s*(\/?)>|<(?!\/?[A-Za-z_])/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[2] === undefined) return 'ungültiges <';
    if (m[4]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return `unerwartetes </${m[2]}>`; }
    else stack.push(m[2]);
  }
  const stray = body.replace(re, '').match(/[<>]/);
  if (stray) return 'unbalancierte spitze Klammer';
  return stack.length ? `nicht geschlossen: ${stack.at(-1)}` : null;
}
