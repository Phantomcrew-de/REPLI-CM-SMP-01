/**
 * Mehrsprachigkeit. Quelltexte sind deutsch; andere Sprachen liegen als Wörterbuch
 * (deutscher Text -> Übersetzung) in ./<lang>.js. Fehlt eine Übersetzung, wird Deutsch angezeigt.
 * Sprache: ?lang=de|en  >  Browser-Sprache (navigator.languages)  >  Englisch.
 *
 * Neue Sprache: ./fr.js anlegen (gleiche Schlüssel wie en.js) und unten in DICTS eintragen.
 * Der Test tests/i18n.test.mjs prüft, dass jede t('…')-Zeichenkette übersetzt ist.
 */
import en from './en.js';

const DICTS = { en };
export const LANGS = ['de', 'en'];

function detect() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('lang');
    if (q && LANGS.includes(q)) return q;
  } catch { /* egal */ }
  const nav = globalThis.navigator;
  const list = nav?.languages?.length ? nav.languages : [nav?.language || 'en'];
  for (const l of list) {
    const base = String(l).slice(0, 2).toLowerCase();
    if (LANGS.includes(base)) return base;
  }
  return 'en';
}

export let lang = detect();
export function setLang(l) { if (LANGS.includes(l)) lang = l; }

/** Übersetzt einen deutschen Quelltext. Platzhalter: {name} */
export function t(key, vars) {
  let s = lang === 'de' ? key : (DICTS[lang]?.[key] ?? key);
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Statische Texte im HTML: data-i18n (Text), data-i18n-title, data-i18n-placeholder */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  root.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(e => { e.title = t(e.dataset.i18nTitle); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(e => { e.placeholder = t(e.dataset.i18nPlaceholder); });
}
