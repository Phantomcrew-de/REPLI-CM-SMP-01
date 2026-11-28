/** Panel KALIBRIERUNG: Stille -> leise -> laut. Pflicht vor der Aufnahme. */
import { el, panel } from '../dom.js';
import { knob, row } from '../controls.js';
import { bus } from '../../core/eventbus.js';
import { t } from '../../i18n/i18n.js';

export function mount(container, app) {
  const { store, calibrator, session } = app;
  const { root, body } = panel(t('KALIBRIERUNG'));

  const steps = ['noise', 'soft', 'loud'].map((p, i) =>
    el('div', { class: 'cal-step', 'data-p': p }, el('span', { class: 'led' }), [t('1 Stille'), t('2 Leise'), t('3 Laut')][i]));
  const text = el('div', { class: 'lcd cal-text' }, t('Vor der ersten Aufnahme kalibrieren.'));
  const btn = el('button', { class: 'btn btn-wide' }, t('Kalibrierung starten'));
  btn.addEventListener('click', () => { calibrator.active ? calibrator.cancel() : calibrator.start(); });

  const cell = (label) => { const b = el('b', {}, '--'); return [el('div', { class: 'lcd' }, el('small', {}, label), b), b]; };
  const [cN, vN] = cell(t('RAUSCHEN')), [cS, vS] = cell(t('LEISE')), [cL, vL] = cell(t('LAUT')), [cT, vT] = cell(t('TRIGGER'));

  body.append(
    el('div', { class: 'cal-steps' }, steps),
    text,
    btn,
    el('div', { class: 'cal-grid' }, cN, cS, cL, cT),
    row('knobs',
      knob({ path: 'capture.triggerMargin', label: t('Trigger'), min: 6, max: 36, step: 1, unit: ' dB', title: t('Trigger-Schwelle über dem Grundrauschen') }),
      knob({ path: 'instrument.velCurve', label: t('Vel-Kurve'), min: 0.4, max: 2.5, step: 0.05, fmt: v => v.toFixed(2), title: t('<1 = mehr hohe Velocities, >1 = mehr niedrige') })),
  );

  function showResults() {
    const c = store.calibration;
    const f = v => v == null ? '--' : v.toFixed(1);
    vN.textContent = f(c?.noiseDb); vS.textContent = f(c?.softDb); vL.textContent = f(c?.loudDb);
    vT.textContent = c ? f(session.thresholds().on) : '--';
    if (!calibrator.active) {
      steps.forEach(s => { s.classList.remove('active'); s.classList.toggle('done', !!c); });
      if (c) text.textContent = t('Kalibriert ✓ – bei neuem Raum/Mikro/Pegel neu kalibrieren.');
      btn.textContent = c ? t('Neu kalibrieren') : t('Kalibrierung starten');
    }
  }

  bus.on('cal:progress', p => {
    text.textContent = p.text;
    const order = ['noise', 'soft', 'loud'];
    const idx = order.indexOf(p.phase);
    steps.forEach((s, i) => {
      s.classList.toggle('active', i === idx);
      s.classList.toggle('done', idx < 0 ? false : i < idx);
    });
    btn.textContent = calibrator.active ? t('Abbrechen') : (store.calibration ? t('Neu kalibrieren') : t('Kalibrierung starten'));
    if (!calibrator.active) showResults();
  });
  bus.on('calibration', showResults);
  bus.on('project:loaded', showResults);
  bus.on('settings', ({ path }) => { if (path === 'capture.triggerMargin') showResults(); });
  showResults();

  container.append(root);
}
