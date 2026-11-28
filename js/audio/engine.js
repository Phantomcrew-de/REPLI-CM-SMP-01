/**
 * Audio-Engine: AudioContext, Eingangskette, Monitoring, Ausgang.
 *   Eingang -> Gain -> Recorder-Worklet -> (stumm) -> Destination
 *                  \-> Monitor-Gain -> Master -> Destination
 * Rohdaten-Blöcke landen in engine.onChunk(channels).
 */
import { t } from '../i18n/i18n.js';
import { bus } from '../core/eventbus.js';
import { openInput } from './devices.js';

export class AudioEngine {
  constructor(app) {
    this.app = app;
    this.ctx = null;
    this.master = null;
    this.stream = null;
    this.nodes = null;
    this.running = false;
    this.workletLoaded = false;
    this.inputChannels = 0;
    this.onChunk = null;

    bus.on('settings', ({ path, value }) => {
      if (!this.running) return;
      if (path === 'input.route') this.nodes?.worklet.port.postMessage({ route: value });
      if (path === 'input.gainDb') this.applyGain();
      if (path === 'input.monitor') this.applyMonitor();
      if (path === 'input.deviceId') this.restart();
      if (path === 'input.outputId') this.setOutput(value);
    });
  }

  /** Context bei Bedarf anlegen (muss durch eine Nutzeraktion ausgelöst sein). */
  getContext() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  get sampleRate() { return this.ctx?.sampleRate || 48000; }

  async start() {
    const ctx = this.getContext();
    if (!this.workletLoaded) {
      await ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
      this.workletLoaded = true;
    }
    await this.openStream();
    const out = this.app.store.get('input.outputId');
    if (out) await this.setOutput(out);
  }

  async restart() {
    if (!this.running) return;
    try { await this.openStream(); }
    catch (e) { bus.emit('status', { msg: t('Gerät konnte nicht geöffnet werden: {msg}', { msg: e.message }), kind: 'error' }); }
  }

  async openStream() {
    this.closeStream();
    const st = this.app.store.settings.input;
    const ctx = this.ctx;
    this.stream = await openInput(st.deviceId);
    const track = this.stream.getAudioTracks()[0];
    const ts = track?.getSettings?.() || {};
    this.inputChannels = ts.channelCount || 1;
    this.deviceLabel = track?.label || t('Standard');

    const source = ctx.createMediaStreamSource(this.stream);
    const gain = ctx.createGain();
    const worklet = new AudioWorkletNode(ctx, 'sf-recorder', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCountMode: 'max', channelInterpretation: 'discrete',
    });
    const sink = ctx.createGain(); sink.gain.value = 0;
    const monitor = ctx.createGain(); monitor.gain.value = 0;

    source.connect(gain);
    gain.connect(worklet);
    worklet.connect(sink); sink.connect(ctx.destination);
    gain.connect(monitor); monitor.connect(this.master);

    worklet.port.onmessage = (e) => this.onChunk?.(e.data.channels);
    worklet.port.postMessage({ route: st.route });

    this.nodes = { source, gain, worklet, sink, monitor };
    this.running = true;
    this.applyGain();
    this.applyMonitor();
    bus.emit('engine:state', { running: true, sampleRate: ctx.sampleRate, channels: this.inputChannels, label: this.deviceLabel });
  }

  closeStream() {
    if (this.nodes) {
      for (const n of Object.values(this.nodes)) { try { n.disconnect(); } catch { /* egal */ } }
      this.nodes.worklet.port.onmessage = null;
      this.nodes = null;
    }
    if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
    this.running = false;
  }

  stop() {
    this.closeStream();
    bus.emit('engine:state', { running: false });
  }

  applyGain() {
    if (!this.nodes) return;
    const db = this.app.store.get('input.gainDb');
    this.nodes.gain.gain.setTargetAtTime(Math.pow(10, db / 20), this.ctx.currentTime, 0.02);
  }

  applyMonitor() {
    if (!this.nodes) return;
    const on = this.app.store.get('input.monitor');
    this.nodes.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  async setOutput(id) {
    if (!this.ctx || typeof this.ctx.setSinkId !== 'function') return;
    try { await this.ctx.setSinkId(id || ''); }
    catch (e) { bus.emit('status', { msg: t('Ausgang nicht verfügbar: {msg}', { msg: e.message }), kind: 'warn' }); }
  }
}
