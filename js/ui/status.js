/** Status-LCD in der Kopfzeile + Fortschritts-Overlay. */
import { bus } from '../core/eventbus.js';

export function initStatus() {
  const box = document.getElementById('statusLcd');
  const txt = document.getElementById('statusText');
  let timer = null;
  bus.on('status', ({ msg, kind = 'info' }) => {
    txt.textContent = msg;
    box.className = 'lcd lcd-status ' + (kind === 'info' ? '' : kind);
    clearTimeout(timer);
    if (kind === 'error') console.error(msg);
  });
}

export const status = (msg, kind = 'info') => bus.emit('status', { msg, kind });

export const overlay = {
  show(title) {
    document.getElementById('overlayTitle').textContent = title;
    this.update(0, '');
    document.getElementById('overlay').classList.remove('hidden');
  },
  update(p, text) {
    document.getElementById('overlayBar').style.width = Math.round(p * 100) + '%';
    if (text != null) document.getElementById('overlayText').textContent = text;
  },
  hide() { document.getElementById('overlay').classList.add('hidden'); },
};

/** Führt eine asynchrone Aufgabe mit Overlay aus */
export async function withProgress(title, fn) {
  overlay.show(title);
  try { return await fn((p, t) => overlay.update(p, t)); }
  finally { overlay.hide(); }
}
