/**
 * Wiederverwendbare Bedienelemente, die direkt an einen Store-Pfad gebunden sind:
 *   knob({path,label,min,max,...}), toggle({path,label}), select({path,options}), seg(...)
 * Bei project:loaded bzw. Änderungen von außen aktualisieren sie sich selbst.
 */
import { el } from './dom.js';
import { store, getDefault } from '../core/store.js';
import { bus } from '../core/eventbus.js';
import { t } from '../i18n/i18n.js';

const binders = [];
bus.on('project:loaded', () => binders.forEach(b => b.refresh()));
bus.on('settings', ({ path }) => binders.forEach(b => b.path === path && b.refresh()));

const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

/** Einmalig: Verlauf für Knopf-Körper */
(function defs() {
  const svg = svgEl('svg', { width: 0, height: 0 });
  svg.style.position = 'absolute';
  const grad = svgEl('radialGradient', { id: 'knobGrad', cx: '40%', cy: '35%', r: '70%' });
  for (const [off, col] of [['0%', '#6d727a'], ['55%', '#3a3e44'], ['100%', '#1b1d20']]) grad.append(svgEl('stop', { offset: off, 'stop-color': col }));
  const defs = svgEl('defs', {});
  defs.append(grad);
  svg.append(defs);
  document.body.appendChild(svg);
})();

function polar(a, r) {
  const rad = a * Math.PI / 180;
  return [21 + r * Math.sin(rad), 21 - r * Math.cos(rad)];
}
function arc(a0, a1, r) {
  if (a1 - a0 < 0.5) return '';
  const [x0, y0] = polar(a0, r), [x1, y1] = polar(a1, r);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function knob({ path, label, min, max, step = 1, unit = '', fmt, log = false, def, onChange, title }) {
  const defVal = def ?? (path ? getDefault(path) : min);
  let value = path ? store.get(path) : defVal;
  const toN = v => log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
  const fromN = n => {
    n = Math.min(1, Math.max(0, n));
    let v = log ? min * Math.pow(max / min, n) : min + n * (max - min);
    if (step) v = Math.round(v / step) * step;
    return +v.toFixed(6);
  };
  const svg = svgEl('svg', { viewBox: '0 0 42 42' });
  svg.append(
    svgEl('path', { class: 'knob-track', d: arc(-135, 135, 18) }),
    svgEl('circle', { class: 'knob-body', cx: 21, cy: 21, r: 13 }));
  const arcP = svgEl('path', { class: 'knob-arc' });
  const ptr = svgEl('line', { class: 'knob-ptr', x1: 21, y1: 13, x2: 21, y2: 18 });
  svg.append(arcP, ptr);
  const valEl = el('div', { class: 'knob-val' });
  const root = el('div', { class: 'knob', title: title || t('{label} – ziehen, Shift = fein, Doppelklick = Standard', { label }) }, svg, el('div', { class: 'knob-label' }, label), valEl);

  const show = v => fmt ? fmt(v) : `${Number.isInteger(step) ? Math.round(v) : v.toFixed(String(step).split('.')[1]?.length || 1)}${unit}`;
  function draw() {
    const a = -135 + 270 * Math.min(1, Math.max(0, toN(value)));
    arcP.setAttribute('d', arc(-135, a, 18));
    ptr.setAttribute('transform', `rotate(${a} 21 21)`);
    valEl.textContent = show(value);
  }
  function set(v) {
    v = Math.min(max, Math.max(min, v));
    if (v === value) return;
    value = v; draw();
    if (path) store.set(path, v);
    onChange?.(v);
  }

  let drag = null;
  svg.addEventListener('pointerdown', e => {
    svg.setPointerCapture(e.pointerId);
    drag = { y: e.clientY, n: toN(value) };
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const sens = e.shiftKey ? 800 : 160;
    set(fromN(drag.n + (drag.y - e.clientY) / sens));
  });
  svg.addEventListener('pointerup', () => { drag = null; });
  svg.addEventListener('wheel', e => { e.preventDefault(); set(fromN(toN(value) + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 0.005 : 0.025))); }, { passive: false });
  svg.addEventListener('dblclick', () => set(defVal));

  if (path) binders.push({ path, refresh() { value = store.get(path); draw(); } });
  draw();
  root.setDisabled = d => root.classList.toggle('disabled', !!d);
  return root;
}

export function toggle({ path, label, onChange, title }) {
  const b = el('button', { class: 'toggle', title: title || label }, el('span', { class: 'led' }), label);
  const draw = () => b.classList.toggle('on', !!store.get(path));
  b.addEventListener('click', () => { store.set(path, !store.get(path)); draw(); onChange?.(store.get(path)); });
  binders.push({ path, refresh: draw });
  draw();
  return b;
}

export function select({ path, options, onChange, numeric = false, cls = '' }) {
  const s = el('select', { class: 'sel ' + cls });
  const fill = opts => {
    s.replaceChildren();
    for (const [v, l] of opts) s.append(el('option', { value: String(v) }, l));
    s.value = String(store.get(path));
  };
  fill(typeof options === 'function' ? options() : options);
  s.addEventListener('change', () => {
    const v = numeric ? Number(s.value) : s.value;
    store.set(path, v);
    onChange?.(v);
  });
  binders.push({ path, refresh() { if (typeof options === 'function') fill(options()); else s.value = String(store.get(path)); } });
  s.refill = () => fill(typeof options === 'function' ? options() : options);
  return s;
}

export function seg({ path, options, onChange }) {
  const wrap = el('div', { class: 'seg' });
  const btns = options.map(([v, l, tip]) => {
    const b = el('button', { title: tip || l }, l);
    b.addEventListener('click', () => { store.set(path, v); draw(); onChange?.(v); });
    b._v = v;
    return b;
  });
  wrap.append(...btns);
  const draw = () => btns.forEach(b => b.classList.toggle('on', b._v === store.get(path)));
  binders.push({ path, refresh: draw });
  draw();
  return wrap;
}

export function field(label, ...ctrl) {
  return el('div', { class: 'field' }, el('label', {}, label), ...ctrl);
}
export const row = (cls, ...kids) => el('div', { class: 'row ' + (cls || '') }, ...kids);
export const sectionLabel = t => el('div', { class: 'section-label' }, t);
