/** Panel INPUT: Soundkarte, Ausgang, Kanal-Routing (Mono/Stereo), Gain, Monitoring. */
import { el, panel } from '../dom.js';
import { knob, toggle, select, field, row } from '../controls.js';
import { bus } from '../../core/eventbus.js';
import { listDevices, supportsOutputSelect } from '../../audio/devices.js';
import { status } from '../status.js';
import { t } from '../../i18n/i18n.js';

export function mount(container, app) {
  const { store, engine } = app;
  const { root, body } = panel('INPUT', { accent: true });

  const startBtn = el('button', { class: 'btn btn-wide btn-power' }, t('⏻  Audio starten'));
  startBtn.addEventListener('click', async () => {
    if (engine.running) { engine.stop(); return; }
    try {
      await engine.start();
      await refreshDevices();
      status(t('Audio läuft. Als Nächstes: kalibrieren.'), 'ok');
    } catch (e) {
      status(t('Audio konnte nicht gestartet werden: {msg}', { msg: e.message }), 'error');
    }
  });

  const devSel = el('select', { class: 'sel' }, el('option', { value: '' }, t('Standard-Eingang')));
  devSel.addEventListener('change', () => store.set('input.deviceId', devSel.value));
  const outSel = el('select', { class: 'sel' }, el('option', { value: '' }, t('Standard-Ausgang')));
  outSel.addEventListener('change', () => store.set('input.outputId', outSel.value));
  if (!supportsOutputSelect()) outSel.disabled = true;

  const route = select({
    path: 'input.route',
    options: [['mono-1', t('Mono · Eingang 1')], ['mono-2', t('Mono · Eingang 2')], ['mono-sum', t('Mono · Summe 1+2')], ['stereo', t('Stereo · Eingang 1/2')]],
  });

  const info = el('div', { class: 'hint' }, t('Audio ist aus.'));

  body.append(
    startBtn,
    field(t('Soundkarte / Eingang'), devSel),
    field(t('Kanäle'), route),
    row('knobs',
      knob({ path: 'input.gainDb', label: t('Gain'), min: -24, max: 24, step: 0.5, unit: ' dB', title: t('Digitale Vorverstärkung – besser den Pegel am Interface einstellen') }),
      el('div', { class: 'field', style: { alignItems: 'center', justifyContent: 'center', gap: '6px' } },
        toggle({ path: 'input.monitor', label: t('Monitor'), title: t('Eingang über die Lautsprecher mithören (Vorsicht: Rückkopplung!)') }))),
    field(t('Ausgang (Vorschau)'), outSel),
    info,
  );

  async function refreshDevices() {
    const { inputs, outputs } = await listDevices();
    const fill = (sel, list, cur, def) => {
      sel.replaceChildren(el('option', { value: '' }, def));
      for (const d of list) if (d.deviceId && d.deviceId !== 'default') sel.append(el('option', { value: d.deviceId }, d.label || t('Gerät') + ' ' + d.deviceId.slice(0, 6)));
      sel.value = [...sel.options].some(o => o.value === cur) ? cur : '';
    };
    fill(devSel, inputs, store.get('input.deviceId'), t('Standard-Eingang'));
    fill(outSel, outputs, store.get('input.outputId'), t('Standard-Ausgang'));
  }
  navigator.mediaDevices?.addEventListener?.('devicechange', () => engine.running && refreshDevices());

  bus.on('engine:state', s => {
    startBtn.classList.toggle('on', s.running);
    startBtn.textContent = s.running ? t('⏻  Audio läuft – stoppen') : t('⏻  Audio starten');
    info.textContent = s.running
      ? t('{label} · {rate} Hz · {n} Kanal/Kanäle verfügbar', { label: s.label, rate: s.sampleRate, n: s.channels })
      : t('Audio ist aus.');
    if (s.running && s.channels < 2 && /mono-2|stereo/.test(store.get('input.route')))
      status(t('Das Gerät liefert nur 1 Kanal – Eingang 2/Stereo wird aus Kanal 1 gebildet.'), 'warn');
  });
  bus.on('project:loaded', () => { devSel.value = store.get('input.deviceId') || ''; });

  container.append(root);
}
