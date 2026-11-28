/**
 * REPLI CM SMP-01 by Phantomcrew – Electron-Hauptprozess (Desktop-App für macOS, Windows, Linux).
 *
 * Sicherheitskonzept (Electron Security Checklist):
 *  - Inhalte kommen ausschließlich aus dem App-Paket über das eigene Schema app://repli/
 *    (kein file://, kein http, keine Fremdinhalte; alle Netzwerkanfragen werden blockiert)
 *  - sandbox, contextIsolation, kein nodeIntegration, kein Preload, keine IPC-Schnittstelle
 *  - strikte CSP + Sicherheits-Header aus dem Protokoll-Handler
 *  - Berechtigungen: nur Mikrofon (Audio), MIDI ohne SysEx, Lautsprecherauswahl – nur für app://repli
 *  - keine neuen Fenster, keine Navigation nach außen, keine <webview>
 *  - Fuses (siehe package.json → build.electronFuses): RunAsNode aus, ASAR-Integrität, nur aus ASAR laden
 */
'use strict';
const { app, BrowserWindow, protocol, session, shell, Menu, dialog, systemPreferences } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const SCHEME = 'app';
const HOST = 'repli';
const ORIGIN = `${SCHEME}://${HOST}`;
const ROOT = path.resolve(__dirname, '..');
const ALLOWED_TOP = new Set(['index.html', 'css', 'js', 'assets']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
};
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; "
  + "media-src 'self' blob:; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const HEADERS = {
  'Content-Security-Policy': CSP,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

const de = String(app.getLocale?.() || process.env.LANG || '').toLowerCase().startsWith('de');
const L = de
  ? { unsaved: 'Ungespeicherte Änderungen gehen verloren.', detail: 'Möchtest du REPLI CM wirklich schließen?', leave: 'Schließen', stay: 'Abbrechen', view: 'Ansicht', edit: 'Bearbeiten', window: 'Fenster', help: 'Hilfe', download: 'Downloads & Infos' }
  : { unsaved: 'Unsaved changes will be lost.', detail: 'Do you really want to close REPLI CM?', leave: 'Close', stay: 'Cancel', view: 'View', edit: 'Edit', window: 'Window', help: 'Help', download: 'Downloads & info' };

// Eigenes Schema vor app.ready registrieren: "standard" + "secure" -> Secure Context (Mikrofon, MIDI, Web Crypto)
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);

app.enableSandbox();
if (!app.requestSingleInstanceLock()) { app.quit(); }

/** URL -> Datei im App-Paket (Positivliste, Schutz gegen Path Traversal) */
function resolveFile(urlStr) {
  let u;
  try { u = new URL(urlStr); } catch { return null; }
  if (u.protocol !== `${SCHEME}:` || u.host !== HOST) return null;
  let p;
  try { p = decodeURIComponent(u.pathname); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  if (p === '/' || p === '') p = '/index.html';
  const parts = p.split('/').filter(Boolean);
  if (!parts.length || parts.some(x => x === '..' || x.startsWith('.')) || !ALLOWED_TOP.has(parts[0])) return null;
  const full = path.join(ROOT, ...parts);
  if (!full.startsWith(ROOT + path.sep)) return null;
  return full;
}

function registerProtocol() {
  protocol.handle(SCHEME, async (req) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: HEADERS });
    const file = resolveFile(req.url);
    const type = file && MIME[path.extname(file).toLowerCase()];
    if (!file || !type) return new Response('Not Found', { status: 404, headers: HEADERS });
    try {
      const data = await fs.promises.readFile(file);
      return new Response(req.method === 'HEAD' ? null : data, { status: 200, headers: { ...HEADERS, 'Content-Type': type } });
    } catch {
      return new Response('Not Found', { status: 404, headers: HEADERS });
    }
  });
}

function hardenSession(ses) {
  const fromApp = (url) => typeof url === 'string' && (url === ORIGIN || url.startsWith(ORIGIN + '/'));

  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (!fromApp(details.requestingUrl) && !fromApp(wc?.getURL?.())) return callback(false);
    if (permission === 'media') {
      const types = details.mediaTypes || [];
      if (types.includes('video')) return callback(false);              // nur Audio
      if (process.platform === 'darwin') {
        try { return callback(await systemPreferences.askForMediaAccess('microphone')); } catch { return callback(false); }
      }
      return callback(true);
    }
    if (permission === 'midi') return callback(true);
    if (permission === 'speaker-selection') return callback(true);
    return callback(false);                                               // alles andere (inkl. midiSysex) ablehnen
  });
  ses.setPermissionCheckHandler((wc, permission, origin) =>
    fromApp(origin) && ['media', 'midi', 'speaker-selection'].includes(permission));
  ses.setDevicePermissionHandler(() => false);                            // kein USB/HID/Serial

  // Defense in depth: keinerlei Netzwerkzugriff aus dem Fenster
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => cb({ cancel: true }));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1200, minHeight: 760,
    backgroundColor: '#0e1011',
    title: 'REPLI CM SMP-01',
    icon: process.platform === 'linux' ? path.join(ROOT, 'assets', 'icon-512.png') : undefined,
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  win.once('ready-to-show', () => win.show());

  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);              // nur https extern öffnen
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault(); });
  wc.on('will-redirect', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault(); });
  wc.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, { type: 'warning', buttons: [L.leave, L.stay], defaultId: 1, cancelId: 1, message: L.unsaved, detail: L.detail });
    if (choice === 0) e.preventDefault();                                 // beforeunload ignorieren -> schließen
  });

  win.loadURL(`${ORIGIN}/index.html?desktop=1`);
  return win;
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : [{ role: 'fileMenu' }]),
    { label: L.edit, submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: L.view, submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
      ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }])] },
    { label: L.window, submenu: [{ role: 'minimize' }, ...(isMac ? [{ role: 'zoom' }] : [{ role: 'close' }])] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.on('second-instance', () => {
  const [w] = BrowserWindow.getAllWindows();
  if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
});

app.whenReady().then(() => {
  app.setAboutPanelOptions?.({
    applicationName: 'REPLI CM SMP-01', applicationVersion: app.getVersion(),
    copyright: '© Phantomcrew', credits: 'Automatic multisampler · by Phantomcrew',
  });
  registerProtocol();
  hardenSession(session.defaultSession);
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
