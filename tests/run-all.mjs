/** Führt alle Tests nacheinander aus:  node tests/run-all.mjs   (oder: npm test) */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const files = ['dsp.test.mjs', 'formats.test.mjs', 'security.test.mjs', 'i18n.test.mjs'];
let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL(f, import.meta.url))], { stdio: 'inherit' });
  } catch { failed++; }
}
console.log(failed ? `\n${failed} Testdatei(en) fehlgeschlagen.` : '\nAlle Tests bestanden.');
process.exit(failed ? 1 : 0);
