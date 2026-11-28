/**
 * AudioWorklet: greift das Eingangssignal ab, wählt den Kanal-Routing-Modus
 * und schickt Blöcke à 1024 Frames an den Main-Thread.
 *   route: mono-1 | mono-2 | mono-sum | stereo
 */
class SFRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.route = 'mono-1';
    this.size = 1024;
    this.alloc();
    this.port.onmessage = (e) => {
      if (e.data && e.data.route) { this.route = e.data.route; this.alloc(); }
    };
  }

  alloc() {
    this.nch = this.route === 'stereo' ? 2 : 1;
    this.bufs = [];
    for (let c = 0; c < this.nch; c++) this.bufs.push(new Float32Array(this.size));
    this.pos = 0;
  }

  process(inputs) {
    const inp = inputs[0];
    if (!inp || inp.length === 0) return true;
    const a = inp[0];
    const b = inp.length > 1 ? inp[1] : inp[0];
    const n = a.length;
    const r = this.route;
    const L = this.bufs[0], R = this.bufs[1];
    for (let i = 0; i < n; i++) {
      if (r === 'mono-1') L[this.pos] = a[i];
      else if (r === 'mono-2') L[this.pos] = b[i];
      else if (r === 'mono-sum') L[this.pos] = (a[i] + b[i]) * 0.5;
      else { L[this.pos] = a[i]; R[this.pos] = b[i]; }
      this.pos++;
      if (this.pos === this.size) {
        const out = this.bufs;
        this.port.postMessage({ channels: out }, out.map(x => x.buffer));
        this.alloc();
      }
    }
    return true;
  }
}

registerProcessor('sf-recorder', SFRecorder);
