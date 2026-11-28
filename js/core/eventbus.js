/**
 * Minimaler Event-Bus. Alle Module kommunizieren lose gekoppelt darüber.
 *
 * Wichtige Events:
 *  settings {path,value}   – eine Einstellung wurde geändert
 *  project:loaded          – Projekt neu/geladen (alle UI-Controls neu lesen)
 *  project:name            – Projektname geändert
 *  samples                 – Sample-Bibliothek geändert
 *  take (sample)           – neuer Take wurde aufgenommen
 *  engine:state            – Audio-Engine gestartet/gestoppt
 *  meter [peaks]           – Pegel pro Kanal (linear)
 *  tuner {midi,conf}|null  – Live-Stimmgerät
 *  rec:state               – Segmenter: listen | capture
 *  session:state           – idle | armed | calibrating
 *  cal:progress {...}      – Kalibrierungsfortschritt
 *  calibration             – Kalibrierung abgeschlossen
 *  select:sample (sample)  – Sample ausgewählt
 *  select:slot {note,layer}|null
 *  note:on {note,vel} / note:off {note}
 *  status {msg,kind}
 */
export class EventBus {
  constructor() { this.map = new Map(); }
  on(ev, fn) {
    if (!this.map.has(ev)) this.map.set(ev, new Set());
    this.map.get(ev).add(fn);
    return () => this.off(ev, fn);
  }
  off(ev, fn) { this.map.get(ev)?.delete(fn); }
  emit(ev, data) {
    const set = this.map.get(ev);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (e) { console.error(`[bus:${ev}]`, e); }
    }
  }
}

export const bus = new EventBus();
