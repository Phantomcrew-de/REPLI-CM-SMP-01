/** Panel SAMPLES: Liste aller Takes, sortierbar, mit Qualität, Abspielen, Note korrigieren, Löschen. */
import { t } from '../../i18n/i18n.js';
import { el, panel, rafThrottle } from '../dom.js';
import { bus } from '../../core/eventbus.js';
import { noteName } from '../../core/notes.js';
import { grade, qualityColor } from '../../dsp/quality.js';

const SORTS = {
  note: (a, b) => a.note - b.note || a.layer - b.layer || a.rr - b.rr,
  quality: (a, b) => b.quality - a.quality,
  time: (a, b) => b.created - a.created,
  velocity: (a, b) => a.velocity - b.velocity,
};

export function mount(container, app) {
  const { library, player } = app;
  let sort = 'note', slot = null, selId = null, srcFilter = 'all';

  const sortSel = el('select', { class: 'sel', style: { width: '120px', height: '18px' } },
    el('option', { value: 'note' }, t('Sortierung: Note')), el('option', { value: 'quality' }, t('Sortierung: Qualität')),
    el('option', { value: 'time' }, t('Sortierung: Neueste')), el('option', { value: 'velocity' }, t('Sortierung: Velocity')));
  sortSel.addEventListener('change', () => { sort = sortSel.value; render(); });
  const srcSel = el('select', { class: 'sel', style: { width: '100px', height: '18px' } },
    el('option', { value: 'all' }, t('Alle')), el('option', { value: 'rec' }, t('Aufgenommen')), el('option', { value: 'interp' }, t('Interpoliert')));
  srcSel.addEventListener('change', () => { srcFilter = srcSel.value; render(); });
  const chip = el('span', { class: 'chip hidden', title: t('Filter aufheben') });
  chip.addEventListener('click', () => bus.emit('select:slot', null));
  const clearBtn = el('button', { class: 'btn btn-sm', title: t('Alle Samples löschen') }, t('Alle löschen'));
  clearBtn.addEventListener('click', () => {
    if (!library.all.length || !confirm(t('Wirklich alle Samples löschen?'))) return;
    library.removeWhere(() => true);
  });

  const { root, body } = panel(t('SAMPLES'), { tools: [chip, srcSel, sortSel, clearBtn] });
  const tbody = el('tbody');
  const table = el('table', { class: 'samples' },
    el('thead', {}, el('tr', {}, ['', t('Name'), t('Note'), t('Cent'), t('Vel'), t('L'), t('Qualität'), t('Länge'), t('Quelle'), ''].map(h => el('th', {}, h)))),
    tbody);
  const empty = el('div', { class: 'empty-list' },
    t('1. Audio starten  ·  2. Kalibrieren  ·  3. Aufnahme  ·  4. Spielen'), el('br'),
    t('Jeder Ton wird automatisch erkannt, benannt und nach Qualität sortiert.'));
  const wrap = el('div', { class: 'list-wrap' }, table, empty);
  body.style.flex = '1';
  body.append(wrap);

  tbody.addEventListener('click', e => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const s = library.get(Number(tr.dataset.id));
    if (!s) return;
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'play') { player.playSample(s); select(s); }
    else if (act === 'del') library.remove(s.id);
    else if (act === 'dn') library.setNote(s.id, s.note - 1);
    else if (act === 'up') library.setNote(s.id, s.note + 1);
    else select(s);
  });
  tbody.addEventListener('dblclick', e => {
    const tr = e.target.closest('tr');
    const s = tr && library.get(Number(tr.dataset.id));
    if (s) player.playSample(s);
  });

  function select(s) { selId = s.id; bus.emit('select:sample', s); render(); }

  const render = rafThrottle(() => {
    let list = library.all.slice();
    if (slot) list = list.filter(s => s.note === slot.note && s.layer === slot.layer);
    if (srcFilter !== 'all') list = list.filter(s => s.source === srcFilter);
    list.sort(SORTS[sort]);
    empty.classList.toggle('hidden', library.all.length > 0);
    tbody.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const s of list) {
      const g = grade(s.quality);
      const c = s.retuned ? s.origCents : s.cents;
      const centTxt = s.noteSource === 'pad' ? t('Pad') : s.noteSource === 'fallback' ? '?' : `${c > 0 ? '+' : ''}${(c || 0).toFixed(1)}${s.retuned ? '→0' : ''}`;
      frag.append(el('tr', { 'data-id': s.id, class: s.id === selId ? 'sel' : '' },
        el('td', {}, el('div', { class: 'row-actions' }, el('button', { 'data-act': 'play', title: t('Abspielen') }, '▶'))),
        el('td', { class: 'name', title: s.name }, s.name),
        el('td', { class: 'mono' }, noteName(s.note)),
        el('td', { class: 'mono' + (s.noteSource === 'fallback' ? ' warn' : '') }, centTxt),
        el('td', { class: 'mono' }, s.velocity),
        el('td', { class: 'mono' }, s.layer + 1),
        el('td', { title: qualityTitle(s) }, el('span', { class: 'qbar' }, el('i', { style: { width: s.quality + '%', background: qualityColor(s.quality) } })), el('span', { class: 'grade grade-' + g }, `${g} ${Math.round(s.quality)}`), s.clips ? el('span', { class: 'bad' }, ' CLIP') : null),
        el('td', { class: 'mono' }, s.duration.toFixed(2) + ' s'),
        el('td', {}, el('span', { class: 'src-tag ' + s.source, title: s.source === 'interp' ? t('von {note}', { note: noteName(s.fromNote) }) : '' }, s.source === 'interp' ? 'INT' : 'REC')),
        el('td', {}, el('div', { class: 'row-actions' },
          el('button', { 'data-act': 'dn', title: t('Note −1 (Zuordnung korrigieren)') }, '−'),
          el('button', { 'data-act': 'up', title: t('Note +1 (Zuordnung korrigieren)') }, '+'),
          el('button', { 'data-act': 'del', title: t('Löschen') }, '✕')))));
    }
    tbody.append(frag);
    chip.classList.toggle('hidden', !slot);
    if (slot) chip.textContent = t('{note} · Layer {layer}  ✕', { note: noteName(slot.note), layer: slot.layer + 1 });
  });

  function qualityTitle(s) {
    const q = s.qd || {};
    const p = v => v == null ? '-' : Math.round(v * 100) + '%';
    return t('Rauschabstand {snr} · Clipping {clip} · Tonhöhe {pitch} · Ausklang {decay} · Anschlag {start}', { snr: p(q.snr), clip: p(q.clip), pitch: p(q.pitch), decay: p(q.decay), start: p(q.start) })
      + '\n' + t('Anschlag {a} dB · Peak {p} dBFS', { a: s.attackDb?.toFixed(1), p: s.peakDb?.toFixed(1) });
  }

  bus.on('samples', render);
  bus.on('select:slot', s => { slot = s; render(); });
  bus.on('take', s => { selId = s.id; render(); });
  render();
  container.append(root);
}
