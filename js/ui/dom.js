/**
 * DOM-Helfer: el('div', {class:'x', onclick}, ...kinder) und Panel-Gerüst.
 * Sicherheit: Texte werden immer als Textknoten eingefügt (kein innerHTML) -> kein XSS über Dateinamen o. Ä.
 */
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') { if (typeof v === 'object') Object.assign(e.style, v); else e.style.cssText = v; }  // CSSOM: CSP-konform
    else if (k.startsWith('on')) { if (typeof v === 'function') e.addEventListener(k.slice(2), v); }        // nie Inline-Handler
    else if (k === 'html') throw new Error('innerHTML ist aus Sicherheitsgründen nicht erlaubt');
    else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return e;
}

export function panel(title, { cls = '', tools = null, accent = false } = {}) {
  const body = el('div', { class: 'panel-body' });
  const head = el('div', { class: 'panel-head' },
    el('span', { class: 'screw' }),
    accent ? el('span', { class: 'stripes', 'aria-hidden': 'true' }) : null,
    el('span', { class: 'panel-title' }, title),
    tools ? el('div', { class: 'panel-tools' }, tools) : null,
    el('span', { class: 'screw' }));
  return { root: el('section', { class: 'panel ' + (accent ? 'accent ' : '') + cls }, head, body), body, head };
}

export const rafThrottle = fn => {
  let queued = false, lastArgs;
  return (...args) => {
    lastArgs = args;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(...lastArgs); });
  };
};

/** Canvas auf Pixeldichte skalieren; gibt {ctx, w, h} in CSS-Pixeln zurück */
export function fitCanvas(cv) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
