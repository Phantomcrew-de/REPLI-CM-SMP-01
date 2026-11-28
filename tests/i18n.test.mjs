/** i18n-Tests: jede Zeichenkette ist übersetzt, Platzhalter stimmen überein, Sprachwahl funktioniert. */
import { check, summary } from './helpers.mjs';
import { collectKeys } from '../tools/i18n-keys.mjs';
import en from '../js/i18n/en.js';
import { t, setLang } from '../js/i18n/i18n.js';
import { INSTRUMENTS } from '../js/config.js';

const keys = await collectKeys();
const missing = keys.filter(k => !(k in en));
check(missing.length === 0, `Alle ${keys.length} Texte haben eine englische Übersetzung ${missing.slice(0, 5).join(' | ')}`);
const ph = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
const bad = Object.entries(en).filter(([k, v]) => ph(k) !== ph(v));
check(bad.length === 0, `Platzhalter identisch ${bad.map(b => b[0]).join(' | ')}`);
check(Object.values(en).every(v => typeof v === 'string' && v.length > 0), 'Keine leeren Übersetzungen');

setLang('en');
check(t('Speichern') === 'Save' && t('{n} Töne erzeugt', { n: 3 }) === '3 notes created', 'Englisch aktiv');
check(t(INSTRUMENTS.viola.label) === 'Viola' && t(INSTRUMENTS.horn.label) === 'French horn', 'Instrumentnamen übersetzt');
setLang('de');
check(t('Speichern') === 'Speichern', 'Deutsch = Quelltext');
check(t('unbekannter Text') === 'unbekannter Text', 'Fallback auf Quelltext');
summary('i18n');
