/** Panel SAMPLE-MAP (Noten × Velocity-Layer). */
import { t } from '../../i18n/i18n.js';
import { el, panel } from '../dom.js';
import { bus } from '../../core/eventbus.js';
import { SampleMap } from '../sample-map.js';

export function mount(container, app) {
  const legend = el('div', { class: 'legend' },
    el('span', {}, el('i', { style: { background: '#5fd36f' } }), 'A'),
    el('span', {}, el('i', { style: { background: '#b5e05a' } }), 'B'),
    el('span', {}, el('i', { style: { background: '#ffb43b' } }), 'C'),
    el('span', {}, el('i', { style: { background: '#ff5a4a' } }), 'D'),
    el('span', {}, el('i', { style: { background: 'rgba(255,180,59,.55)' } }), t('interpoliert')));
  const { root, body } = panel(t('SAMPLE-MAP'), { tools: legend });
  const cv = el('canvas');
  const setH = () => { cv.style.height = `${Math.max(60, 16 + app.store.settings.instrument.layers * 15)}px`; };
  setH();
  bus.on('settings', ({ path }) => path === 'instrument.layers' && setH());
  bus.on('project:loaded', setH);
  body.append(el('div', { class: 'map-box' }, cv));
  container.append(root);
  new SampleMap(cv, app);
}
