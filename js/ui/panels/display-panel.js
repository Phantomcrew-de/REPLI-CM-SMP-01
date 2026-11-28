/** Zentrales Display: Pegel, LCD-Werte (Note, Cent, Velocity, Layer, Qualität), Wellenform, Transport. */
import { t } from '../../i18n/i18n.js';
import { el, panel } from '../dom.js';
import { bus } from '../../core/eventbus.js';
import { noteName } from '../../core/notes.js';
import { grade } from '../../dsp/quality.js';
import { LevelMeter } from '../meter.js';
import { WaveformView } from '../waveform.js';

export function mount(container, app) {
  const { store, session, library, player } = app;
  const { root, body } = panel(t('RECORDER'), { cls: 'display-panel', accent: true });

  const meterCv = el('canvas');
  const meter = new LevelMeter(meterCv, () => {
    const c = store.calibration;
    return { noise: c?.noiseDb, trigger: c ? session.thresholds().on : null, soft: c?.softDb, loud: c?.loudDb };
  });

  const ro = (label, cls = '') => { const b = el('b', { class: cls }, '--'); return [el('div', { class: 'lcd readout' }, el('small', {}, label), b), b]; };
  const [rNote, vNote] = ro(t('NOTE'));
  const tunerNeedle = el('i');
  const [rCent, vCent] = ro(t('CENT'), 'sm');
  rCent.append(el('div', { class: 'tuner' }, tunerNeedle));
  const [rVel, vVel] = ro(t('VELOCITY'));
  const [rLay, vLay] = ro(t('LAYER'));
  const [rQ, vQ] = ro(t('QUALITÄT'));

  const waveCv = el('canvas');
  const wave = new WaveformView(waveCv, { getFades: () => store.settings.fades });

  const recBtn = el('button', { class: 'btn btn-rec', title: t('Aufnahme scharf schalten – Töne werden automatisch erkannt') }, el('span', { class: 'dot' }), t('AUFNAHME'));
  const stopBtn = el('button', { class: 'btn' }, t('■ STOP'));
  const calBtn = el('button', { class: 'btn' }, t('◎ Kalibrieren'));
  const undoBtn = el('button', { class: 'btn', title: t('Letzten aufgenommenen Take löschen') }, t('✕ Letzten verwerfen'));
  const playBtn = el('button', { class: 'btn', title: t('Angezeigten Take abspielen') }, t('▶ Anhören'));
  const recState = el('div', { class: 'lcd rec-state' }, t('STOP'));
  const counter = el('div', { class: 'hint' });

  recBtn.addEventListener('click', () => { session.state === 'armed' ? session.stop() : session.arm(); });
  stopBtn.addEventListener('click', () => session.stop());
  calBtn.addEventListener('click', () => app.calibrator.active ? app.calibrator.cancel() : app.calibrator.start());
  undoBtn.addEventListener('click', () => session.discardLast());
  playBtn.addEventListener('click', () => wave.sample && player.playSample(wave.sample));

  body.append(
    el('div', { class: 'display' },
      el('div', { class: 'meter-wrap' }, meterCv),
      el('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 } },
        el('div', { class: 'readouts' }, rNote, rCent, rVel, rLay, rQ),
        el('div', { class: 'wave-box' }, waveCv),
        el('div', { class: 'transport' }, recBtn, stopBtn, calBtn, recState, el('div', { class: 'spacer' }), counter, undoBtn, playBtn))));

  let live = false;
  const showSample = s => {
    wave.show(s);
    if (!s) return;
    live = false;
    vNote.textContent = noteName(s.note);
    const c = s.retuned ? s.origCents : s.cents;
    vCent.textContent = s.noteSource === 'detected' || s.noteSource === 'interp' || s.noteSource === 'manual' ? `${c > 0 ? '+' : ''}${(c || 0).toFixed(1)}${s.retuned ? ' → 0' : ''}` : t('Pad');
    tunerNeedle.style.left = `${50 + Math.max(-50, Math.min(50, c || 0))}%`;
    vVel.textContent = s.velocity;
    vLay.textContent = `${s.layer + 1}/${store.settings.instrument.layers}`;
    vQ.textContent = `${grade(s.quality)} ${Math.round(s.quality)}`;
    vQ.className = 'grade-' + grade(s.quality);
  };

  bus.on('meter', p => meter.push(p));
  bus.on('take', showSample);
  bus.on('select:sample', showSample);
  bus.on('tuner', t => {
    if (!t) return;
    live = true;
    const n = Math.round(t.midi), c = (t.midi - n) * 100;
    vNote.textContent = noteName(n);
    vCent.textContent = `${c > 0 ? '+' : ''}${c.toFixed(1)}`;
    tunerNeedle.style.left = `${50 + Math.max(-50, Math.min(50, c))}%`;
  });
  bus.on('rec:state', s => {
    recState.textContent = s === 'capture' ? t('● CAPTURE') : s === 'listen' ? t('LAUSCHT …') : t('STOP');
    recState.classList.toggle('capture', s === 'capture');
  });
  bus.on('session:state', s => {
    recBtn.classList.toggle('active', s === 'armed');
    calBtn.classList.toggle('active', s === 'calibrating');
    if (s === 'calibrating') recState.textContent = t('KALIBRIERT …');
    if (s === 'idle') recState.textContent = t('STOP');
  });
  const updCount = () => { const s = library.stats(); counter.textContent = t('{rec} Takes · {notes} Töne', { rec: s.rec, notes: s.notes }); };
  bus.on('samples', () => {
    updCount();
    if (wave.sample && !library.get(wave.sample.id)) wave.show(null);
  });
  bus.on('project:loaded', () => wave.show(null));
  updCount();

  container.append(root);
}
