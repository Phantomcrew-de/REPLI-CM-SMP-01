/** Panel AUFNAHME & SCHNITT: Take-Erkennung, Trimmen, Fade-In/-Out. */
import { panel } from '../dom.js';
import { knob, toggle, row, sectionLabel } from '../controls.js';
import { bus } from '../../core/eventbus.js';
import { t } from '../../i18n/i18n.js';

export function mount(container, app) {
  const { store } = app;
  const { root, body } = panel(t('AUFNAHME & SCHNITT'));

  const kIn = knob({ path: 'fades.inMs', label: t('Fade In'), min: 0, max: 200, step: 0.5, unit: ' ms' });
  const kOut = knob({ path: 'fades.outMs', label: t('Fade Out'), min: 0, max: 2000, step: 5, unit: ' ms' });
  const sync = () => { kIn.setDisabled(!store.get('fades.inOn')); kOut.setDisabled(!store.get('fades.outOn')); };

  body.append(
    sectionLabel(t('Take-Erkennung')),
    row('knobs',
      knob({ path: 'capture.maxLength', label: t('Max. Länge'), min: 1, max: 30, step: 0.5, unit: ' s', title: t('Längster erlaubter Take') }),
      knob({ path: 'capture.holdMs', label: t('Release'), min: 50, max: 1500, step: 10, unit: ' ms', title: t('So lange muss es still sein, damit ein Take endet') }),
      knob({ path: 'capture.preRollMs', label: t('Pre-Roll'), min: 0, max: 30, step: 0.5, unit: ' ms', title: t('Vorlauf vor dem Anschlag') })),
    row('wrap',
      toggle({ path: 'capture.retrigger', label: t('Neuanschlag splitten'), title: t('Neuen Anschlag erkennen, auch wenn der alte Ton noch klingt') }),
      toggle({ path: 'capture.trim', label: t('Stille trimmen') })),
    sectionLabel(t('Fades')),
    row('knobs',
      toggle({ path: 'fades.inOn', label: t('In'), onChange: sync }), kIn,
      toggle({ path: 'fades.outOn', label: t('Out'), onChange: sync }), kOut),
  );
  bus.on('project:loaded', sync);
  sync();
  container.append(root);
}
