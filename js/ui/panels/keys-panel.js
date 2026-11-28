/** Fußleiste: Vorschau-Klaviatur mit QWERTY-/MIDI-Status. */
import { t } from '../../i18n/i18n.js';
import { el, panel } from '../dom.js';
import { bus } from '../../core/eventbus.js';
import { noteName } from '../../core/notes.js';
import { KeyboardView } from '../keyboard-view.js';

export function mount(container, app, { onDown, onUp }) {
  const { qwerty, midi } = app;

  const vOct = el('b'), vVel = el('b'), vLast = el('b');
  const midiSel = el('select', { class: 'sel' }, el('option', { value: 'all' }, t('MIDI: alle Eingänge')));
  midiSel.addEventListener('change', () => midi.select(midiSel.value));
  const midiBtn = el('button', { class: 'btn btn-sm btn-wide' }, t('MIDI aktivieren'));
  midiBtn.addEventListener('click', async () => {
    const ok = await midi.init();
    midiBtn.textContent = ok ? t('MIDI aktiv ✓') : t('MIDI nicht verfügbar');
    midiBtn.disabled = ok;
  });

  const info = el('div', { class: 'keys-info' },
    el('div', { class: 'lcd' },
      el('small', {}, t('OKTAVE')), el('small', {}, t('VEL')), el('small', {}, t('ZULETZT')), vOct, vVel, vLast),
    el('div', { class: 'hint' }),
    el('div', { class: 'row' }, midiBtn, midiSel));

  const infoPanel = panel(t('VORSCHAU'));
  infoPanel.body.append(info);
  const kbd = panel(t('KLAVIATUR'), { cls: 'kbd-panel' });
  container.append(infoPanel.root, kbd.root);

  const view = new KeyboardView(kbd.body, app, { onDown, onUp });
  const upd = () => {
    vOct.textContent = `${noteName(qwerty.base)}–${noteName(qwerty.base + 17)}`;
    vVel.textContent = qwerty.velocity;
    info.children[1].textContent = t('Tasten A S D F G H J K L … spielen · {down}/{up} Oktave · C/V Velocity', { down: qwerty.octLabels[0], up: qwerty.octLabels[1] });
    view.setLabels(qwerty.keyLabels());
  };
  qwerty.onChange = upd;
  midi.onDevices = list => {
    const cur = midiSel.value;
    midiSel.replaceChildren();
    midiSel.append(el('option', { value: 'all' }, t('MIDI: alle Eingänge ({n})', { n: list.length })));
    for (const d of list) midiSel.append(el('option', { value: d.id }, d.name));
    midiSel.value = [...midiSel.options].some(o => o.value === cur) ? cur : 'all';
  };
  bus.on('note:on', ({ note, vel }) => { vLast.textContent = `${noteName(note)} · ${vel}`; });
  upd();
}
