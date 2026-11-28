/** Panel AUFFÜLLEN: fehlende Töne aus Nachbartönen rendern, optional mit Tape-LFO. */
import { el, panel } from '../dom.js';
import { knob, row, sectionLabel } from '../controls.js';
import { bus } from '../../core/eventbus.js';
import { noteName } from '../../core/notes.js';
import { fillMissing, planFill } from '../../sampler/interpolate.js';
import { status, withProgress } from '../status.js';
import { t } from '../../i18n/i18n.js';

export function mount(container, app) {
  const { library } = app;
  const { root, body } = panel(t('FEHLENDE TÖNE AUFFÜLLEN'));

  const info = el('div', { class: 'hint' });
  const fillBtn = el('button', { class: 'btn btn-wide btn-accent' }, t('Fehlende Töne auffüllen'));
  const clearBtn = el('button', { class: 'btn btn-wide' }, t('Interpolierte entfernen'));

  fillBtn.addEventListener('click', async () => {
    if (!library.all.some(s => s.source === 'rec')) { status(t('Erst Töne aufnehmen.'), 'warn'); return; }
    const n = await withProgress(t('TÖNE WERDEN GERENDERT'), p => fillMissing(app, p));
    status(n ? t('{n} fehlende Töne per Varispeed erzeugt.', { n }) : t('Nichts zu tun – alle Töne im Bereich vorhanden (oder zu weit entfernt).'), n ? 'ok' : 'info');
  });
  clearBtn.addEventListener('click', () => {
    const n = library.removeWhere(s => s.source === 'interp');
    status(t('{n} interpolierte Töne entfernt.', { n }));
  });

  body.append(
    sectionLabel(t('Bereich')),
    row('knobs',
      knob({ path: 'interp.low', label: t('Tiefster'), min: 0, max: 127, step: 1, fmt: noteName }),
      knob({ path: 'interp.high', label: t('Höchster'), min: 0, max: 127, step: 1, fmt: noteName }),
      knob({ path: 'interp.maxDistance', label: t('Max. Abst.'), min: 1, max: 24, step: 1, unit: ' ' + t('HT'), title: t('Maximal so viele Halbtöne von einer echten Aufnahme entfernt rendern') })),
    sectionLabel(t('Tape-Charakter (Zufalls-LFO)')),
    row('knobs',
      knob({ path: 'interp.tapeAmount', label: t('Tape'), min: 0, max: 100, step: 1, unit: ' %', title: t('Wow/Flutter + leichte Bandsättigung. Standard 0 = aus') }),
      knob({ path: 'interp.tapeRate', label: t('LFO-Rate'), min: 0.1, max: 8, step: 0.05, log: true, unit: ' Hz' })),
    info, fillBtn, clearBtn,
  );

  const update = () => {
    let jobs = [];
    try { jobs = planFill(app); } catch { /* leer */ }
    const s = library.stats();
    const pads = !app.store.settings.instrument.detectPitch;
    info.textContent = pads
      ? t('Bei Drums/Pads ohne Tonhöhenerkennung nicht verfügbar – jedes Pad ist ein eigener Klang.')
      : t('{rec} aufgenommen · {interp} interpoliert · {gaps} Lücken füllbar', { rec: s.rec, interp: s.interp, gaps: jobs.length });
    fillBtn.disabled = pads;
  };
  bus.on('samples', update);
  bus.on('settings', ({ path }) => { if (/^(interp|instrument)\./.test(path)) update(); });
  update();
  container.append(root);
}
