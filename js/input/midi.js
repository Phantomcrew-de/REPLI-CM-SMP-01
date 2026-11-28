/** Web-MIDI-Eingang (optional). Wählbar: alle Geräte oder ein bestimmtes. */
export class MidiInput {
  constructor({ onNoteOn, onNoteOff, onDevices }) {
    this.onNoteOn = onNoteOn; this.onNoteOff = onNoteOff; this.onDevices = onDevices || (() => {});
    this.access = null;
    this.selected = 'all';
  }

  get supported() { return typeof navigator.requestMIDIAccess === 'function'; }

  async init() {
    if (!this.supported) return false;
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (e) {
      console.warn('MIDI nicht verfügbar', e);
      return false;
    }
    this.access.onstatechange = () => { this.attach(); this.onDevices(this.devices()); };
    this.attach();
    this.onDevices(this.devices());
    return true;
  }

  devices() {
    if (!this.access) return [];
    return [...this.access.inputs.values()].map(i => ({ id: i.id, name: i.name }));
  }

  select(id) { this.selected = id || 'all'; this.attach(); }

  attach() {
    if (!this.access) return;
    for (const input of this.access.inputs.values()) {
      input.onmidimessage = (this.selected === 'all' || this.selected === input.id) ? e => this.handle(e) : null;
    }
  }

  handle(e) {
    const [st, d1, d2] = e.data;
    const cmd = st & 0xf0;
    if (cmd === 0x90 && d2 > 0) this.onNoteOn(d1, d2);
    else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) this.onNoteOff(d1);
  }
}
