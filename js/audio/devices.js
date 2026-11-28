/** Audio-Geräte (Soundkarten) auflisten und öffnen. */
import { t } from '../i18n/i18n.js';

export async function listDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return { inputs: [], outputs: [] };
  const all = await navigator.mediaDevices.enumerateDevices();
  return {
    inputs: all.filter(d => d.kind === 'audioinput'),
    outputs: all.filter(d => d.kind === 'audiooutput'),
  };
}

/** Öffnet einen Eingang roh (ohne Echo-/Rauschunterdrückung, ohne AGC). */
export async function openInput(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(t('Dieser Browser erlaubt keinen Audio-Eingang (getUserMedia fehlt). Bitte über http://localhost öffnen.'));
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      channelCount: { ideal: 2 },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      latency: { ideal: 0.01 },
    },
    video: false,
  });
}

export const supportsOutputSelect = () =>
  typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;
