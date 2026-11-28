/**
 * Ableton Live Sampler (.adv) und Drum Rack (.adg).
 * Das Sampler-Preset basiert auf einer vollständigen Live-11-Vorlage aus ConvertWithMoss
 * (js/export/templates/ableton/*, LGPL-3.0, siehe THIRD_PARTY_NOTICES.md). Live 11 und 12 laden sie.
 * Ordnerstruktur wie in der Live User Library:
 *   Presets/Instruments/Sampler/<Name>.adv
 *   Presets/Instruments/Drum Rack/<Name>.adg
 *   Samples/Imported/<Name>/<Sample>.wav     (relativ referenziert: ../../../Samples/Imported/…)
 * Das Drum-Rack-Gehäuse (.adg) ist experimentell – die Pads enthalten Sampler aus derselben Vorlage.
 */
import { utf8, gzipStore } from '../zip.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = v => (v === 0 ? '0' : Number(v).toFixed(8));
const EMPTY_SLOT = '\t\t\t\t<Value />';

let cached = null;
/** Lädt die Vorlagen (Browser). In Tests können sie direkt übergeben werden. */
export async function loadAbletonTemplates() {
  if (cached) return cached;
  const get = async f => {
    const res = await fetch(new URL(`../templates/ableton/${f}`, import.meta.url), { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`Ableton-Vorlage ${f} fehlt (${res.status})`);
    return res.text();
  };
  cached = { main: await get('ADV11-Template.xml'), part: await get('ADV-MultiSamplePart-Template.xml') };
  return cached;
}

function fill(text, values) {
  return text.replace(/%([A-Z0-9_]+)%/g, (m, k) => (k in values ? String(values[k]) : m));
}

function partsXml(regions, partTpl, folder, sizes, drum) {
  const now = Math.floor(Date.now() / 1000);
  return regions.map((r, i) => {
    const s = r.sample;
    const len = s.channels[0].length;
    const file = `${s.name}.wav`;
    const sel = [Math.floor(r.rr * 128 / r.rrCount), Math.floor((r.rr + 1) * 128 / r.rrCount) - 1];
    const keyLo = drum ? 0 : r.lokey, keyHi = drum ? 127 : r.hikey;
    return fill(partTpl, {
      SAMPLE_ID: i, SAMPLE_FOLDER: esc(folder), SAMPLE_FILE: esc(file), SAMPLE_START: 0, SAMPLE_END: len,
      SAMPLE_FILE_SIZE: sizes.get(s) || 0, SAMPLE_FILE_TIMESTAMP: now, SAMPLE_RATE: s.sampleRate, SAMPLE_DURATION: len,
      KEY_RANGE_LOW: keyLo, KEY_RANGE_HIGH: keyHi, KEY_RANGE_LOW_CROSSFADE: keyLo, KEY_RANGE_HIGH_CROSSFADE: keyHi,
      VEL_RANGE_LOW: r.lovel, VEL_RANGE_HIGH: r.hivel, VEL_RANGE_LOW_CROSSFADE: r.lovel, VEL_RANGE_HIGH_CROSSFADE: r.hivel,
      SELECTOR_LOW: sel[0], SELECTOR_HIGH: sel[1],
      ROOT_KEY: drum ? 60 : r.root, DETUNE: Math.max(-50, Math.min(50, r.tune)), TUNE_SCALE: 100,
      PANORAMA: 0, VOLUME: fmt(1), LOOP_MODE: 0, SAMPLE_RELEASE_LOOP: 3, LOOP_START: 0, LOOP_END: 0, LOOP_CROSSFADE: 0, LOOP_DETUNE: 0,
    });
  }).join('\n');
}

function samplerXml(map, regions, tpl, presetFile, folder, sizes, drum) {
  const release = (map.drum || map.oneShot ? 8 : map.release) * 1000;
  const xml = fill(tpl.main, {
    PRESET_NAME: esc(map.name.replace(/\./g, '_')), FILE_NAME: esc(presetFile),
    MULTI_SAMPLE_PARTS: partsXml(regions, tpl.part, folder, sizes, drum),
    PITCHBEND_RANGE: 2,
    AMP_EG_ATTACK_TIME: 0, AMP_EG_DECAY_TIME: fmt(600), AMP_EG_RELEASE_TIME: fmt(release),
    AMP_EG_START_LEVEL: 0, AMP_EG_HOLD_LEVEL: fmt(1), AMP_EG_SUSTAIN_LEVEL: fmt(1), AMP_EG_END_LEVEL: 0,
    AMP_EG_ATTACK_SLOPE: 0, AMP_EG_DECAY_SLOPE: 0, AMP_EG_RELEASE_SLOPE: 0,
    PITCH_EG_ENABLED: 'false', PITCH_EG_AMOUNT: 0, PITCH_EG_ATTACK_TIME: 0, PITCH_EG_DECAY_TIME: fmt(600), PITCH_EG_RELEASE_TIME: fmt(50),
    PITCH_EG_START_LEVEL: 0, PITCH_EG_HOLD_LEVEL: fmt(1), PITCH_EG_SUSTAIN_LEVEL: 0, PITCH_EG_END_LEVEL: 0,
    PITCH_EG_ATTACK_SLOPE: 0, PITCH_EG_DECAY_SLOPE: 0, PITCH_EG_RELEASE_SLOPE: 0,
    FILTER_ENABLED: 'false', FILTER_TYPE: 0, FILTER_SLOPE: 'true', FILTER_FREQ: fmt(20000), FILTER_RES: 0,
    FILTER_EG_ENABLED: 'false', FILTER_EG_AMOUNT: 0, FILTER_EG_ATTACK_TIME: 0, FILTER_EG_DECAY_TIME: fmt(600),
    FILTER_EG_RELEASE_TIME: fmt(50), FILTER_EG_SUSTAIN_LEVEL: fmt(1), FILTER_VELOCITY_MOD: 0, FILTER_KEY_MOD: 0,
    VOLUME_VELOCITY_MOD: fmt(map.veltrack / 100),
    LFO1_ENABLED: 'false', LFO1_SLOT: EMPTY_SLOT, LFO1_VOLUME: 0, LFO1_PITCH: 0, LFO1_FILTER: 0,
    LFO2_ENABLED: 'false', LFO2_SLOT: EMPTY_SLOT, LFO3_ENABLED: 'false', LFO3_SLOT: EMPTY_SLOT,
    MOD_WHEEL_DESTINATION_1: 12, MOD_WHEEL_AMOUNT_1: '33.3333321', MOD_WHEEL_DESTINATION_2: 0, MOD_WHEEL_AMOUNT_2: 0,
  });
  const left = xml.match(/%[A-Z0-9_]+%/);
  if (left) throw new Error(`Ableton-Vorlage: Platzhalter ${left[0]} nicht befüllt`);
  return xml;
}

export function buildAbletonSampler(map, tpl, sizes) {
  return gzipStore(utf8(samplerXml(map, map.regions, tpl, `${map.safe}.adv`, map.safe, sizes, false)));
}

export function buildAbletonDrumRack(map, tpl, sizes) {
  const pads = new Map();
  for (const r of map.regions) { if (!pads.has(r.root)) pads.set(r.root, []); pads.get(r.root).push(r); }
  let header = null;
  const branches = [...pads.keys()].sort((a, b) => a - b).map((note, i) => {
    const regs = pads.get(note);
    const full = samplerXml({ ...map, name: regs[0].pad }, regs, tpl, `${map.safe}.adg`, map.safe, sizes, true);
    header = header || full.match(/<Ableton [^>]*>/)[0];
    const device = full.slice(full.indexOf('<MultiSampler>'), full.lastIndexOf('</MultiSampler>') + '</MultiSampler>'.length);
    return `<DrumBranchPreset Id="${i}">
<Name Value="${esc(regs[0].pad)}" /><IsSoloed Value="false" />
<DevicePresets><AbletonDevicePreset Id="0"><OverwriteProtectionNumber Value="2820" /><Device>
${device}
</Device><PresetRef /><BranchDeviceId Value="" /></AbletonDevicePreset></DevicePresets>
<MixerPreset><AbletonDevicePreset Id="0"><OverwriteProtectionNumber Value="2820" /><Device><AudioBranchMixerDevice Id="0"><LomId Value="0" /><IsExpanded Value="true" /></AudioBranchMixerDevice></Device><PresetRef /></AbletonDevicePreset></MixerPreset>
<BranchSelectorRange><Min Value="0" /><Max Value="127" /><CrossfadeMin Value="0" /><CrossfadeMax Value="127" /></BranchSelectorRange>
<ZoneSettings><ReceivingNote Value="${128 - note}" /><SendingNote Value="60" /><ChokeGroup Value="0" /></ZoneSettings>
</DrumBranchPreset>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
${header}
<GroupDevicePreset>
<OverwriteProtectionNumber Value="2820" />
<Device><DrumGroupDevice Id="0"><LomId Value="0" /><LomIdView Value="0" /><IsExpanded Value="true" />
<UserName Value="${esc(map.name)}" /><Annotation Value="REPLI CM SMP-01 by Phantomcrew" />
<Branches /><AreDevicesVisible Value="true" /><NumVisiblePads Value="16" /><ArePadsVisible Value="true" /><VisibleDrumPadsListIndex Value="0" />
</DrumGroupDevice></Device>
<PresetRef />
<BranchPresets>
${branches.join('\n')}
</BranchPresets>
<ReturnBranchPresets />
</GroupDevicePreset>
</Ableton>
`;
  return gzipStore(utf8(xml));
}

function makeFormat(id, drum) {
  return {
    id, folder: 'Ableton', maxBits: 32,
    async write({ map, zip, dir, wav, templates }) {
      const tpl = templates?.ableton || await loadAbletonTemplates();
      const sizes = new Map();
      for (const r of map.regions) {
        if (sizes.has(r.sample)) continue;
        const f = wav(r.sample, 32);
        sizes.set(r.sample, f.bytes.length);
        zip.add(`${dir}Samples/Imported/${map.safe}/${r.sample.name}.wav`, f.bytes);
      }
      if (drum) zip.add(`${dir}Presets/Instruments/Drum Rack/${map.safe}.adg`, buildAbletonDrumRack(map, tpl, sizes));
      else zip.add(`${dir}Presets/Instruments/Sampler/${map.safe}.adv`, buildAbletonSampler(map, tpl, sizes));
    },
  };
}
export const advFormat = makeFormat('adv', false);
export const adgFormat = makeFormat('adg', true);
