/** Panel INSTRUMENT & MODUS: Preset, gestimmt/ungestimmt, Layer, Ziel-Pad. */
import { el, panel } from '../dom.js';
import { toggle, select, seg, field, row } from '../controls.js';
import { bus } from '../../core/eventbus.js';
import { INSTRUMENTS, INSTRUMENT_GROUPS } from '../../config.js';
import { noteName } from '../../core/notes.js';
import { t } from '../../i18n/i18n.js';

export function mount(container, app) {
  const { store } = app;
  const { root, body } = panel(t('INSTRUMENT & MODUS'), { accent: true });

  // Instrument-Auswahl mit Gruppen
  const instSel = el('select', { class: 'sel' });
  for (const [groupLabel, keys] of INSTRUMENT_GROUPS) {
    const og = el('optgroup', { label: t(groupLabel) });
    for (const k of keys) og.append(el('option', { value: k }, t(INSTRUMENTS[k].label)));
    instSel.append(og);
  }
  instSel.value = store.get('instrument.type');
  instSel.addEventListener('change', () => {
    const type = instSel.value;
    const p = INSTRUMENTS[type];
    store.set('instrument.type', type);
    store.set('instrument.detectPitch', p.pitched);
    store.set('interp.low', p.range[0]);
    store.set('interp.high', p.range[1]);
    store.set('instrument.padNote', p.range[0]);
    store.set('export.layout', p.pitched ? 'velocity' : 'note');
    updateHints();
  });

  const modeSeg = seg({
    path: 'instrument.mode',
    options: [
      ['tuned', t('GESTIMMT'), t('Ton wird erkannt und benannt, Original-Tonhöhe bleibt erhalten')],
      ['untuned', t('UNGESTIMMT'), t('Ton wird erkannt und per Varispeed exakt auf den nächsten Halbton gepitcht')],
    ],
    onChange: () => updateHints(),
  });
  const modeHint = el('div', { class: 'hint' });

  const padLcd = el('div', { class: 'lcd' });
  const padLabel = el('label', {}, t('Ziel-Pad'));
  const step = d => store.set('instrument.padNote', Math.max(0, Math.min(127, store.get('instrument.padNote') + d)));
  const padStepper = el('div', { class: 'stepper' },
    el('button', { class: 'btn btn-icon', onclick: () => step(-1), title: t('−1 Halbton') }, '◀'),
    padLcd,
    el('button', { class: 'btn btn-icon', onclick: () => step(1), title: t('+1 Halbton') }, '▶'),
    el('button', { class: 'btn btn-sm', onclick: () => step(-12), title: t('−1 Oktave') }, t('−Okt')),
    el('button', { class: 'btn btn-sm', onclick: () => step(12), title: t('+1 Oktave') }, t('+Okt')));

  body.append(
    field(t('Instrument'), instSel),
    field(t('Aufnahmemodus'), modeSeg),
    modeHint,
    row('wrap', toggle({ path: 'instrument.detectPitch', label: t('Tonhöhe erkennen'), onChange: () => updateHints() })),
    row('',
      field(t('Velocity-Layer'), select({ path: 'instrument.layers', numeric: true, options: [1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map(n => [n, String(n)]) })),
      field(t('Mittel-C (MIDI 60)'), select({ path: 'instrument.middleC', options: [['C3', t('C3 (Ableton/Cubase)')], ['C4', t('C4 (wissensch.)')]] }))),
    el('div', { class: 'field' }, padLabel, padStepper),
    field(t('Pad automatisch weiter'), select({ path: 'instrument.autoAdvance', numeric: true, options: [[0, t('Aus')], ...[1, 2, 3, 4, 5, 6, 8, 10, 12, 16].map(n => [n, t('nach {n} Takes', { n })])] })),
  );

  function updateHints() {
    const detect = store.get('instrument.detectPitch');
    const mode = store.get('instrument.mode');
    instSel.value = store.get('instrument.type');
    padLcd.textContent = noteName(store.get('instrument.padNote'));
    modeSeg.classList.toggle('muted', !detect);
    padLabel.textContent = detect ? t('Fallback-Note (wenn keine Tonhöhe erkannt wird)') : t('Ziel-Pad / Note für die nächsten Takes');
    if (!detect) modeHint.textContent = t('Ohne Tonhöhenerkennung landet jeder Take auf dem Ziel-Pad – ideal für Drums. Velocity-Layer werden trotzdem automatisch erkannt.');
    else if (mode === 'tuned') modeHint.textContent = t('Gestimmt: Ton wird erkannt, Original bleibt unangetastet. Die Abweichung in Cent wird gespeichert und im Export korrigiert.');
    else modeHint.textContent = t('Ungestimmt: Ton wird erkannt und per Geschwindigkeit (Varispeed) exakt auf den nächsten Halbton gezogen.');
  }
  bus.on('settings', ({ path }) => { if (path.startsWith('instrument.')) updateHints(); });
  bus.on('project:loaded', updateHints);
  updateHints();
  container.append(root);
}
