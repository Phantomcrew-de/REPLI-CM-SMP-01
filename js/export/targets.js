/**
 * Export-Ziele pro DAW. Jedes Ziel bündelt ein oder mehrere Dateiformate, die die DAW
 * mit ihren mitgelieferten Samplern direkt laden kann, plus eine Installationsanleitung.
 * Neues Ziel: Eintrag hinzufügen. Neues Format: Modul in ./formats/ + in FORMATS registrieren.
 */
import { sfzFormat } from './formats/sfz.js';
import { sf2Format } from './formats/sf2.js';
import { exsFormat } from './formats/exs.js';
import { sxtFormat } from './formats/sxt.js';
import { advFormat, adgFormat } from './formats/ableton.js';
import { wavFormat } from './formats/wav-only.js';
import { t } from '../i18n/i18n.js';

export const FORMATS = { sfz: sfzFormat, sf2: sf2Format, exs: exsFormat, sxt: sxtFormat, adv: advFormat, adg: adgFormat, wav: wavFormat };

export const TARGETS = {
  sfz: {
    label: t('SFZ (universell)'), formats: ['sfz'],
    hint: t('sfizz, Sforzando, Bitwig, Studio One, Reaper, FL Studio DirectWave, Kontakt-Import'),
    howto: [t('SFZ: Ordner behalten und die .sfz in einen SFZ-Player laden (z. B. sfizz, Sforzando, DirectWave).')],
  },
  sf2: {
    label: t('SoundFont 2 (.sf2)'), formats: ['sf2'],
    hint: t('Eine einzige Datei – FL Studio, Ardour, Logic, GarageBand (AUSampler), HALion, Reason NN-XT'),
    howto: [t('SF2: Die .sf2-Datei enthält alle Samples. Round-Robins gibt es in SF2 nicht – pro Ton wird der beste Take verwendet.')],
  },
  logic: {
    label: t('Logic Pro (Sampler / EXS)'), formats: ['exs'],
    hint: t('Nativ im Logic Sampler (EXS-Instrument)'),
    howto: [t('LOGIC PRO: Den Ordner „Logic_EXS/<Name>“ nach ~/Music/Audio Music Apps/Sampler Instruments/ kopieren.'),
      t('  Danach im Sampler über die Library bzw. das Instrument-Menü laden. Die WAVs müssen im selben Ordner bleiben.')],
  },
  garageband: {
    label: t('GarageBand (EXS + SF2)'), formats: ['exs', 'sf2'],
    hint: t('EXS für den Sampler-Instrumente-Ordner, SF2 für AUSampler'),
    howto: [t('GARAGEBAND: Variante A (EXS): Ordner „Logic_EXS/<Name>“ nach'),
      t('  ~/Library/Application Support/GarageBand/Instrument Library/Sampler/Sampler Instruments/ kopieren, GarageBand neu starten.'),
      t('  Variante B (SF2): Spur mit Plug-in „AU Instruments > Apple > AUSampler“ anlegen und die .sf2 laden.'),
      t('  Hinweis: Wie GarageBand eigene EXS-Instrumente anzeigt, hängt von der Version ab – Variante B funktioniert immer.')],
  },
  cubase: {
    label: t('Cubase (HALion: EXS + SF2)'), formats: ['exs', 'sf2'],
    hint: t('HALion importiert EXS und SF2. HALion Sonic/Sampler Track können keine Multisamples importieren'),
    howto: [t('CUBASE: Der mitgelieferte HALion Sonic und der Sampler Track können keine Multisamples importieren.'),
      t('  Mit HALion (Vollversion): Load/Import > Import Third-Party Programs > .exs oder .sf2 wählen.'),
      t('  Alternativ ein SFZ-Plug-in (z. B. sfizz, kostenlos) mit dem Export „SFZ“ verwenden.')],
  },
  flstudio: {
    label: t('FL Studio (SF2 + SFZ)'), formats: ['sf2', 'sfz'],
    hint: t('Fruity SoundFont Player (SF2) bzw. DirectWave (SF2/SFZ)'),
    howto: [t('FL STUDIO: .sf2 in den Fruity SoundFont Player oder in DirectWave laden; DirectWave lädt auch die .sfz.'),
      t('  Achtung: FL Studio nennt MIDI-Note 60 „C5“.')],
  },
  reason: {
    label: t('Reason 5 – 14 (NN-XT .sxt)'), formats: ['sxt'],
    hint: t('NN-XT-Patch – gleiches Format für Reason 5 und das aktuelle Reason 14'),
    howto: [t('REASON: Ordner „Reason_NN-XT/<Name>“ behalten und im NN-XT über „Load Patch“ die .sxt öffnen.'),
      t('  Round-Robins sind als „Alt“-Zonen angelegt (wechseln sich automatisch ab).')],
  },
  ardour: {
    label: t('Ardour (ACE Fluid Synth: SF2 + SFZ)'), formats: ['sf2', 'sfz'],
    hint: t('SF2 im mitgelieferten ACE Fluid Synth, SFZ mit sfizz (LV2)'),
    howto: [t('ARDOUR: MIDI-Spur mit „ACE Fluid Synth“ anlegen, Plug-in öffnen und über „SF2 File“ die .sf2 wählen.'),
      t('  Für Round-Robins: das LV2-Plug-in sfizz mit der .sfz verwenden.')],
  },
  'ableton-sampler': {
    label: t('Ableton Live Sampler (.adv)'), formats: ['adv'],
    hint: t('Live 11 und 12 – Ordner in die User Library kopieren'),
    howto: [t('ABLETON: Inhalt des Ordners „Ableton“ (Presets/ und Samples/) in die Live User Library kopieren.'),
      t('  Das Preset liegt dann unter User Library > Presets > Instruments > Sampler.'),
      t('  Round-Robins liegen auf der Selector-Zone (Sel 0 = bester Take).')],
  },
  'ableton-drumrack': {
    label: t('Ableton Live Drum Rack (.adg, experimentell)'), formats: ['adg'],
    hint: t('Pro Pad ein Sampler – Drum-Rack-Gehäuse experimentell'),
    howto: [t('ABLETON DRUM RACK (experimentell): wie beim Sampler in die User Library kopieren.'),
      t('  Lädt das Drum Rack nicht, den Export „Ableton Live Sampler“ verwenden – dort liegt jedes Pad auf seiner Note.')],
  },
  all: {
    label: t('Alle Formate (jede DAW)'), formats: ['sfz', 'sf2', 'exs', 'sxt', 'adv'],
    hint: t('SFZ, SF2, EXS, NN-XT und Ableton in Unterordnern (größerer Download)'),
    howto: [],
  },
  wav: {
    label: t('Nur WAV-Ordner'), formats: ['wav'],
    hint: t('Sauber benannte WAVs mit Grundton im smpl-Chunk – für Drag & Drop in jeden Sampler'),
    howto: [t('WAV: Viele Sampler (Logic Sampler, Kontakt, Bitwig, Reason NN-XT „Automap“) mappen die Dateien per Drag & Drop anhand des smpl-Chunks.')],
  },
};

export const TARGET_OPTIONS = Object.entries(TARGETS).map(([k, t]) => [k, t.label]);

/** Bei „Alle“ alle Anleitungen zusammentragen */
export function howtoFor(targetId) {
  if (targetId !== 'all') return TARGETS[targetId].howto;
  return ['sfz', 'sf2', 'logic', 'garageband', 'cubase', 'flstudio', 'reason', 'ardour', 'ableton-sampler'].flatMap(k => [...TARGETS[k].howto, '']);
}
