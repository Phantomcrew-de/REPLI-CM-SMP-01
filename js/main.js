/**
 * REPLI CM SMP-01 by Phantomcrew – Einstiegspunkt. Baut den App-Kontext, verdrahtet die Module
 * und montiert die UI-Panels. Neue Panels: Modul in js/ui/panels/ anlegen und hier mounten.
 */
import { bus } from './core/eventbus.js';
import { store } from './core/store.js';
import { setMiddleC, noteName } from './core/notes.js';
import { AudioEngine } from './audio/engine.js';
import { Library } from './sampler/library.js';
import { VoicePlayer } from './sampler/voice-player.js';
import { Calibrator } from './sampler/calibration.js';
import { Session } from './app/session.js';
import { QwertyKeyboard } from './input/qwerty.js';
import { MidiInput } from './input/midi.js';
import { saveProject, loadProject, fileIsEncrypted } from './project/project-io.js';
import { askSaveOptions, askPassword, showPrivacy, showAbout } from './ui/dialogs.js';
import { t, applyStatic } from './i18n/i18n.js';
import { APP } from './config.js';
import { initStatus, status, withProgress } from './ui/status.js';

import * as inputPanel from './ui/panels/input-panel.js';
import * as calibrationPanel from './ui/panels/calibration-panel.js';
import * as capturePanel from './ui/panels/capture-panel.js';
import * as instrumentPanel from './ui/panels/instrument-panel.js';
import * as interpPanel from './ui/panels/interp-panel.js';
import * as exportPanel from './ui/panels/export-panel.js';
import * as displayPanel from './ui/panels/display-panel.js';
import * as mapPanel from './ui/panels/map-panel.js';
import * as listPanel from './ui/panels/list-panel.js';
import * as keysPanel from './ui/panels/keys-panel.js';

// ---------- App-Kontext ----------
const app = { bus, store };
app.engine = new AudioEngine(app);
app.library = new Library(app);
app.player = new VoicePlayer(app);
app.calibrator = new Calibrator(app);
app.session = new Session(app);
app.engine.onChunk = chs => app.session.onChunk(chs);
setMiddleC(store.settings.instrument.middleC);

// ---------- Noten-Eingabe (QWERTY, MIDI, Maus) ----------
const noteOn = (note, vel) => {
  // Ohne Tonhöhenerkennung (Drums): Taste wählt zugleich das Ziel-Pad
  if (!store.settings.instrument.detectPitch && app.session.state !== 'calibrating') store.set('instrument.padNote', note);
  app.player.noteOn(note, vel);
};
const noteOff = note => app.player.noteOff(note);
app.qwerty = new QwertyKeyboard({ onNoteOn: noteOn, onNoteOff: noteOff });
app.midi = new MidiInput({ onNoteOn: noteOn, onNoteOff: noteOff });

// ---------- UI ----------
applyStatic();
document.title = `${APP.full} – by ${APP.vendor}`;
// Desktop-App (Electron) lädt mit ?desktop=1 – dann kein Download-Hinweis
const isDesktop = new URLSearchParams(location.search).get('desktop') === '1';
document.body.classList.toggle('desktop', isDesktop);
document.getElementById('dlClose')?.addEventListener('click', () => document.body.classList.add('no-banner'));
initStatus();
const $ = id => document.getElementById(id);
inputPanel.mount($('colLeft'), app);
calibrationPanel.mount($('colLeft'), app);
capturePanel.mount($('colLeft'), app);
displayPanel.mount($('displaySlot'), app);
mapPanel.mount($('mapSlot'), app);
listPanel.mount($('listSlot'), app);
instrumentPanel.mount($('colRight'), app);
interpPanel.mount($('colRight'), app);
exportPanel.mount($('colRight'), app);
keysPanel.mount($('keysSlot'), app, { onDown: noteOn, onUp: noteOff });

// ---------- Projektleiste ----------
const nameInput = $('projectName');
nameInput.value = store.name;
nameInput.addEventListener('change', () => store.setName(nameInput.value));
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
bus.on('project:loaded', () => { nameInput.value = store.name; });

$('btnNew').addEventListener('click', () => {
  if (store.dirty && !confirm(t('Ungespeicherte Änderungen verwerfen und neues Projekt beginnen?'))) return;
  app.session.stop();
  const keepInput = { ...store.settings.input };
  const cal = store.calibration;
  store.reset();
  Object.assign(store.settings.input, keepInput);
  store.calibration = cal;                       // gleiche Hardware -> Kalibrierung behalten
  setMiddleC(store.settings.instrument.middleC);
  bus.emit('project:loaded');
  app.library.changed();
  store.dirty = false;
  status(cal ? t('Neues Projekt. Kalibrierung wurde übernommen.') : t('Neues Projekt.'));
});

$('btnSave').addEventListener('click', async () => {
  const opts = await askSaveOptions();
  if (!opts) return;
  try {
    await withProgress(t('PROJEKT SPEICHERN'), p => saveProject(app, opts, p));
    status(opts.password ? t('Projekt verschlüsselt gespeichert ({ext}).', { ext: APP.projectExt + '.enc' }) : t('Projekt gespeichert ({ext}).', { ext: APP.projectExt }), 'ok');
  } catch (e) { status(t('Speichern fehlgeschlagen: {msg}', { msg: e.message }), 'error'); }
});

$('btnOpen').addEventListener('click', () => $('fileOpen').click());
$('fileOpen').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (store.dirty && !confirm(t('Ungespeicherte Änderungen verwerfen?'))) return;
  app.session.stop();
  let password = null;
  if (await fileIsEncrypted(f)) {
    password = await askPassword(f.name);
    if (!password) return;
  }
  try {
    await withProgress(t('PROJEKT LADEN'), p => loadProject(f, app, { password }, p));
    status(t('Projekt „{name}“ geladen – {n} Samples.', { name: store.name, n: app.library.all.length }), 'ok');
  } catch (err) { console.error(err); status(t('Laden fehlgeschlagen: {msg}', { msg: err.message }), 'error'); }
});

$('btnExportTop').addEventListener('click', () => exportPanel.runExport(app));
$('btnPrivacy').addEventListener('click', () => showPrivacy());
$('btnAbout').addEventListener('click', () => showAbout());

// Datenminimierung: Mikrofon schließen, wenn der Tab länger als 10 Minuten unsichtbar ist und nicht aufgenommen wird
let hiddenTimer = null;
document.addEventListener('visibilitychange', () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === 'hidden') {
    hiddenTimer = setTimeout(() => {
      if (app.engine.running && app.session.state === 'idle') { app.engine.stop(); status(t('Audio-Eingang wegen Inaktivität geschlossen.')); }
    }, 10 * 60 * 1000);
  }
});

window.addEventListener('beforeunload', e => {
  if (store.dirty && store.samples.length) { e.preventDefault(); e.returnValue = ''; }
});

bus.on('settings', ({ path, value }) => {
  if (path === 'instrument.padNote' && !store.settings.instrument.detectPitch) status(t('Ziel-Pad: {note}', { note: noteName(value) }));
});

if (!window.isSecureContext) status(t('Achtung: Seite nicht über https/localhost geöffnet – Mikrofon, MIDI & Verschlüsselung sind gesperrt. Bitte start-Skript verwenden.'), 'error');
else status(t('Bereit. ① Audio starten  ② Kalibrieren  ③ Aufnahme  ④ Spielen'));

document.getElementById('bootMsg')?.remove();

// Debug-Zugriff nur bewusst aktivierbar (http://localhost:8080/?debug=1)
if (new URLSearchParams(location.search).get('debug') === '1') window.replicm = app;
