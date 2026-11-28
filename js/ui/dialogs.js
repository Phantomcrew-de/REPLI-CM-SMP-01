/**
 * Modale Dialoge im Rack-Stil: Speichern (optional verschlüsselt), Passwortabfrage, Datenschutz, Info.
 * Inhalte werden ausschließlich über textContent/DOM-Knoten gesetzt (kein innerHTML mit Daten).
 */
import { el } from './dom.js';
import { MIN_PASSWORD } from '../project/crypto.js';
import { t } from '../i18n/i18n.js';
import { APP } from '../config.js';

function modal(title, body, buttons) {
  return new Promise(resolve => {
    const box = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    const close = v => { box.remove(); document.removeEventListener('keydown', onKey, true); resolve(v); };
    const btns = buttons.map(b => el('button', { class: 'btn ' + (b.cls || ''), onclick: () => { const v = b.value(); if (v !== undefined) close(v); } }, b.label));
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(null); }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); btns[btns.length - 1].click(); }
      e.stopPropagation();            // keine Klaviatur-Töne beim Tippen
    };
    document.addEventListener('keydown', onKey, true);
    box.append(el('div', { class: 'overlay-box panel dialog' },
      el('div', { class: 'panel-head' }, el('span', { class: 'screw' }), el('span', { class: 'panel-title' }, title), el('span', { class: 'screw' })),
      el('div', { class: 'panel-body' }, body, el('div', { class: 'row dialog-buttons' }, btns))));
    document.body.append(box);
    box.querySelector('input')?.focus();
  });
}

const pwField = placeholder => el('input', { type: 'password', class: 'sel pw', autocomplete: 'new-password', placeholder, maxlength: '256' });

/** Speichern-Dialog. Ergebnis: {password: string|null} oder null bei Abbruch. */
export function askSaveOptions() {
  const enc = el('input', { type: 'checkbox' });
  const pw1 = pwField(t('Passwort (mind. {n} Zeichen)', { n: MIN_PASSWORD })), pw2 = pwField(t('Passwort wiederholen'));
  const err = el('div', { class: 'hint bad' });
  const pwBox = el('div', { class: 'field hidden' }, pw1, pw2);
  enc.addEventListener('change', () => { pwBox.classList.toggle('hidden', !enc.checked); if (enc.checked) pw1.focus(); });
  const body = el('div', { class: 'col' },
    el('div', { class: 'hint' }, t('Die Projektdatei enthält alle Aufnahmen. Enthalten sie Stimmen oder andere personenbezogene Inhalte, solltest du sie verschlüsseln (AES-256-GCM).')),
    el('label', { class: 'row' }, enc, t('Projektdatei verschlüsseln')),
    pwBox, err);
  return modal(t('PROJEKT SPEICHERN'), body, [
    { label: t('Abbrechen'), value: () => null },
    { label: t('Speichern'), cls: 'btn-accent', value: () => {
      if (!enc.checked) return { password: null };
      if (pw1.value.length < MIN_PASSWORD) { err.textContent = t('Mindestens {n} Zeichen.', { n: MIN_PASSWORD }); return undefined; }
      if (pw1.value !== pw2.value) { err.textContent = t('Passwörter stimmen nicht überein.'); return undefined; }
      return { password: pw1.value };
    } },
  ]);
}

export function askPassword(fileName) {
  const pw = pwField(t('Passwort'));
  pw.autocomplete = 'current-password';
  const body = el('div', { class: 'col' }, el('div', { class: 'hint' }, t('„{file}“ ist verschlüsselt.', { file: fileName })), pw);
  return modal(t('PASSWORT'), body, [
    { label: t('Abbrechen'), value: () => null },
    { label: t('Öffnen'), cls: 'btn-accent', value: () => pw.value || undefined },
  ]);
}

export function showPrivacy() {
  const p = s => el('p', {}, s);
  const body = el('div', { class: 'col privacy' },
    el('b', {}, t('Was passiert mit deinen Daten?')),
    p(t('{app} läuft vollständig lokal auf deinem Rechner. Es gibt keinen Server, der Daten empfängt, kein Tracking, keine Cookies, keine Analyse-Dienste und keine Inhalte von Drittanbietern (keine CDNs, keine Web-Fonts).', { app: APP.full })),
    p(t('Mikrofon/Audio-Eingang: Wird erst geöffnet, wenn du „Audio starten“ klickst, und nur so lange genutzt, bis du stoppst oder die Seite schließt. Bei längerer Inaktivität im Hintergrund wird er automatisch geschlossen. Die Aufnahmen bleiben im Arbeitsspeicher.')),
    p(t('Speicherung: Nichts wird automatisch gespeichert (kein localStorage, keine IndexedDB). Daten verlassen die App nur, wenn du selbst speicherst oder exportierst. Projektdateien können mit Passwort verschlüsselt werden (AES-256-GCM).')),
    p(t('Datenminimierung: Geräte-Kennungen deiner Soundkarte werden nicht in Projektdateien geschrieben. Exporte enthalten nur Audio und Zuordnungen.')),
    p(t('MIDI: wird nur nach Klick auf „MIDI aktivieren“ angefragt, ohne SysEx-Zugriff.')),
    p(t('Löschen: „Neu“ verwirft alle Aufnahmen im Speicher; Schließen der App bzw. des Tabs entfernt alles vollständig.')),
    p(t('Hinweis: Nimmst du Stimmen oder Gespräche anderer Personen auf, bist du für die Rechtsgrundlage nach DSGVO verantwortlich (z. B. Einwilligung).')));
  return modal(t('DATENSCHUTZ & SICHERHEIT'), body, [{ label: t('Schließen'), cls: 'btn-accent', value: () => true }]);
}

export function showAbout() {
  const body = el('div', { class: 'col about' },
    el('img', { src: 'assets/logo.png', alt: APP.full, class: 'about-logo' }),
    el('p', {}, t('Automatischer Multisampler für akustische Instrumente.')),
    el('p', { class: 'dim' }, `${APP.full} · v${APP.version} · by ${APP.vendor}`));
  return modal(t('ÜBER'), body, [{ label: t('Schließen'), cls: 'btn-accent', value: () => true }]);
}
