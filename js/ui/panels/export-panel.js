/** Panel EXPORT: Ziel-DAW, Bit-Tiefe, Ordner, Auswahl der Takes. */
import { el, panel } from '../dom.js';
import { knob, toggle, select, field, row } from '../controls.js';
import { TARGET_OPTIONS, TARGETS } from '../../export/targets.js';
import { exportInstrument } from '../../export/exporter.js';
import { bus } from '../../core/eventbus.js';
import { store } from '../../core/store.js';
import { status, withProgress } from '../status.js';
import { t } from '../../i18n/i18n.js';

export async function runExport(app) {
  if (!app.library.all.length) { status(t('Keine Samples zum Exportieren.'), 'warn'); return; }
  try {
    const r = await withProgress(t('EXPORT'), p => exportInstrument(app, p));
    status(t('Export fertig: {files} WAVs, {regions} Zonen, {mb} MB.', { files: r.files, regions: r.regions, mb: (r.bytes / 1048576).toFixed(1) }), 'ok');
  } catch (e) {
    console.error(e);
    status(t('Export fehlgeschlagen: {msg}', { msg: e.message }), 'error');
  }
}

export function mount(container, app) {
  const { root, body } = panel(t('EXPORT'), { accent: true });
  const btn = el('button', { class: 'btn btn-wide btn-accent btn-big' }, t('Instrument exportieren (ZIP)'));
  btn.addEventListener('click', () => runExport(app));
  const hint = el('div', { class: 'hint' });
  const updHint = () => { hint.textContent = TARGETS[store.get('export.format')]?.hint || ''; };
  bus.on('settings', ({ path }) => path === 'export.format' && updHint());
  bus.on('project:loaded', updHint);
  updHint();

  body.append(
    field(t('Ziel-DAW / Format'), select({ path: 'export.format', options: TARGET_OPTIONS })),
    hint,
    row('',
      field(t('Bit-Tiefe'), select({ path: 'export.bitDepth', numeric: true, options: [[16, t('16 Bit')], [24, t('24 Bit')], [32, t('32 Bit Float')]] })),
      field(t('Ordner'), select({ path: 'export.layout', options: [['velocity', t('nach Velocity')], ['note', t('nach Note/Pad')], ['flat', t('flach')]] }))),
    row('knobs',
      knob({ path: 'export.maxRR', label: t('Max. RR'), min: 1, max: 8, step: 1, title: t('Maximal so viele Round-Robins pro Note & Layer (die besten)') }),
      knob({ path: 'export.minQuality', label: t('Min. Qual.'), min: 0, max: 95, step: 1, title: t('Zusätzliche Takes unter dieser Qualität werden weggelassen (der beste bleibt immer)') }),
      knob({ path: 'export.veltrack', label: t('Vel-Track'), min: 0, max: 100, step: 1, unit: ' %', title: t('Lautstärke folgt der Velocity (SFZ amp_veltrack / Vorschau)') })),
    row('wrap',
      toggle({ path: 'export.normalize', label: t('Normalisieren'), title: t('Alles gemeinsam auf −0,3 dBFS anheben – Dynamik zwischen den Layern bleibt erhalten') }),
      toggle({ path: 'export.fineTune', label: t('Cent-Korrektur'), title: t('Im Modus „gestimmt“: Restverstimmung im Preset ausgleichen') })),
    btn,
  );
  container.append(root);
}
