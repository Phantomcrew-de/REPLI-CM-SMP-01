/**
 * Projektdatei (.smp01, ältere .sfproj werden weiterhin gelesen): ZIP mit project.json (Einstellungen, Kalibrierung, Metadaten)
 * und allen Takes als verlustfreie 32-Bit-Float-WAVs unter audio/. Optional AES-256-GCM-verschlüsselt.
 *
 * Datenschutz (Art. 25 DSGVO): Geräte-IDs (Soundkarte/Ausgang) werden NICHT gespeichert, da sie
 * gerätebezogene Kennungen sind. Beim Laden wird jede Angabe validiert (nicht vertrauenswürdige Datei).
 */
import { bus } from '../core/eventbus.js';
import { setMiddleC } from '../core/notes.js';
import { LIMITS, sanitizeSampleMeta, AUDIO_PATH } from '../core/validate.js';
import { ZipWriter, readZip, download, fromUtf8 } from '../export/zip.js';
import { encodeWav, decodeWav } from '../export/wav.js';
import { safeName } from '../sampler/library.js';
import { encryptBytes, decryptBytes, isEncrypted } from './crypto.js';
import { t } from '../i18n/i18n.js';
import { APP } from '../config.js';

const APP_ID = 'REPLI-CM-SMP-01';
const LEGACY_IDS = ['SampleForge'];

const VERSION = 1;
const tick = () => new Promise(r => setTimeout(r, 0));

export async function buildProjectBytes(app, onProgress = () => {}) {
  const { store } = app;
  const zip = new ZipWriter();
  const samples = [];
  let i = 0;
  for (const s of store.samples) {
    const { channels, name: _n, rr: _r, ...meta } = s;
    const file = `audio/${s.id}.wav`;
    zip.add(file, encodeWav(channels, s.sampleRate, { bitDepth: 32 }));
    samples.push({ ...meta, file });
    if (++i % 8 === 0) { onProgress(i / store.samples.length * 0.8, t('{i}/{n} Takes', { i, n: store.samples.length })); await tick(); }
  }
  const settings = JSON.parse(JSON.stringify(store.settings));
  settings.input.deviceId = '';      // Datenminimierung: keine Geräte-Kennungen in Dateien
  settings.input.outputId = '';
  const meta = { app: APP_ID, version: VERSION, name: store.name, settings, calibration: store.calibration, samples };
  zip.add('project.json', JSON.stringify(meta));
  return new Uint8Array(await zip.toBlob().arrayBuffer());
}

export async function saveProject(app, { password = null } = {}, onProgress = () => {}) {
  let bytes = await buildProjectBytes(app, onProgress);
  if (password) { onProgress(0.9, t('Verschlüssele …')); bytes = await encryptBytes(bytes, password); }
  download(new Blob([bytes], { type: 'application/octet-stream' }), `${safeName(app.store.name)}${APP.projectExt}${password ? '.enc' : ''}`);
  app.store.dirty = false;
}

/** Prüft, ob eine Datei verschlüsselt ist (für die Passwortabfrage). */
export async function fileIsEncrypted(file) {
  return isEncrypted(new Uint8Array(await file.slice(0, 6).arrayBuffer()));
}

export async function loadProject(file, app, { password = null } = {}, onProgress = () => {}) {
  if (file.size > LIMITS.maxProjectBytes) throw new Error(t('Datei ist zu groß (max. 2 GB).'));
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (isEncrypted(bytes)) {
    if (!password) throw new Error(t('Die Datei ist verschlüsselt – Passwort erforderlich.'));
    onProgress(0.05, t('Entschlüssele …'));
    bytes = await decryptBytes(bytes, password);
  }
  await loadProjectBytes(bytes, app, onProgress);
}

export async function loadProjectBytes(bytes, app, onProgress = () => {}) {
  const { store, library } = app;
  const files = readZip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), { maxEntries: LIMITS.maxZipEntries });
  const json = files.get('project.json');
  if (!json) throw new Error(t('project.json fehlt – keine Projektdatei.'));
  if (json.length > LIMITS.maxJsonBytes) throw new Error(t('project.json ist zu groß.'));
  let meta;
  try { meta = JSON.parse(fromUtf8(json)); } catch { throw new Error(t('project.json ist kein gültiges JSON.')); }
  if (!meta || (meta.app !== APP_ID && !LEGACY_IDS.includes(meta.app))) throw new Error(t('Unbekanntes Dateiformat.'));
  if (!Number.isInteger(meta.version) || meta.version > VERSION) throw new Error(t('Projekt stammt aus einer neueren Programmversion.'));
  const list = Array.isArray(meta.samples) ? meta.samples : [];
  if (list.length > LIMITS.maxSamples) throw new Error(t('Zu viele Samples (max. {n}).', { n: LIMITS.maxSamples }));

  // Erst alles prüfen und dekodieren, dann den aktuellen Zustand ersetzen (kein halb geladenes Projekt)
  const loaded = [];
  const ids = new Set();
  let frames = 0, skipped = 0;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const clean = sanitizeSampleMeta(m);
    const data = typeof m?.file === 'string' && AUDIO_PATH.test(m.file) ? files.get(m.file) : null;
    if (!clean || !data || ids.has(clean.id)) { skipped++; continue; }
    const { channels, sampleRate } = decodeWav(data, {
      maxChannels: LIMITS.maxChannels, minRate: LIMITS.minRate, maxRate: LIMITS.maxRate, maxFrames: LIMITS.maxSampleSeconds * LIMITS.maxRate,
    });
    if (channels[0].length / sampleRate > LIMITS.maxSampleSeconds) { skipped++; continue; }
    frames += channels[0].length * channels.length;
    if (frames > LIMITS.maxTotalFrames) throw new Error(t('Projekt ist zu groß für den Arbeitsspeicher.'));
    ids.add(clean.id);
    loaded.push({ ...clean, channels, sampleRate, duration: channels[0].length / sampleRate });
    if (i % 8 === 0) { onProgress(0.1 + 0.85 * i / list.length, t('{i}/{n} Takes', { i, n: list.length })); await tick(); }
  }

  const keepInput = { deviceId: store.settings.input.deviceId, outputId: store.settings.input.outputId };
  store.loadFrom(meta);
  Object.assign(store.settings.input, keepInput);       // aktuelle Geräteauswahl behalten
  setMiddleC(store.settings.instrument.middleC);
  for (const s of loaded) library.add(s, { silent: true });
  bus.emit('project:loaded');
  library.changed();
  if (store.calibration) bus.emit('calibration', store.calibration);
  store.dirty = false;
  if (skipped) bus.emit('status', { msg: t('{n} ungültige Einträge wurden beim Laden übersprungen.', { n: skipped }), kind: 'warn' });
}
