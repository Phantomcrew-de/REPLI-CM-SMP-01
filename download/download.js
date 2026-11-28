/** Download-Landingpage: Sprache (de/en), Betriebssystem-Erkennung, Links. Kein Tracking, keine Cookies. */
import { RELEASE_BASE, FILES, VERSION } from './config.js';

const EN = {
  'nav.downloads': 'Downloads', 'nav.features': 'Features', 'nav.security': 'Security', 'nav.web': 'Launch in browser',
  'hero.title': 'Real instruments. Sampled automatically.',
  'hero.lead': 'Just play – REPLI CM detects every note, pitch and velocity, names and ranks the samples by quality and exports ready-to-play instruments for your DAW.',
  'hero.cta': 'Download', 'hero.version': 'Version', 'hero.free': 'Runs fully offline · no accounts · no tracking',
  'dl.title': 'Download for your system',
  'dl.mac.req': 'macOS 12 Monterey or later', 'dl.mac.arm': 'Apple Silicon (M1–M5)', 'dl.mac.intel': 'Intel',
  'dl.mac.note': 'Open the DMG and drag the app into "Applications". Allow microphone access on first launch.',
  'dl.win.req': 'Windows 10 / 11 (64-bit)', 'dl.win.setup': 'Installer', 'dl.win.portable': 'Portable (no install)',
  'dl.win.note': 'If "Windows protected your PC" appears: "More info" → "Run anyway" (until code signing is in place).',
  'dl.linux.req': 'AppImage – runs on most distributions',
  'dl.linux.note': 'Make it executable: chmod +x REPLI-CM-SMP-01-*.AppImage – then double-click to start.',
  'dl.checks': 'Verify integrity:', 'dl.web': 'Prefer no installation?', 'dl.webLink': 'Launch the web version in your browser →',
  'feat.title': 'What REPLI CM does',
  'feat.1.t': 'Automatic detection', 'feat.1.d': 'Every hit is cut out, pitch (YIN) and velocity are detected – even new attacks into ringing notes.',
  'feat.2.t': 'Tuned & untuned', 'feat.2.d': 'Keep the original or pull it exactly onto the semitone via varispeed. Drums land on target pads.',
  'feat.3.t': 'Quality ranking', 'feat.3.d': 'Signal-to-noise, clipping, pitch stability and decay add up to a grade – rr1 is always the best take.',
  'feat.4.t': 'Fill the gaps', 'feat.4.d': 'Missing notes are rendered from neighbouring notes – optionally with an analog tape LFO.',
  'feat.5.t': '18 instrument presets', 'feat.5.d': 'Piano, guitar, bass, strings, winds, accordion, voice, kalimba, xylophone, drums, RND FX perc …',
  'feat.6.t': 'Export for every DAW', 'feat.6.d': 'SFZ, SoundFont 2, Logic/GarageBand (EXS), Cubase/HALion, FL Studio, Reason 5–14 (NN-XT), Ardour, Ableton Live.',
  'sec.title': 'Safe & private',
  'sec.1': '100 % local – no servers, no cookies, no tracking, no silent background updates.',
  'sec.2': 'Desktop app with hardened Chromium: sandbox, context isolation, no Node.js in the window, strict CSP.',
  'sec.3': 'Microphone and MIDI only with your consent; project files optionally AES-256 encrypted.',
  'sec.4': 'Reviewed against OWASP Top 10:2025, ASVS 5.0, NIST SSDF and GDPR Art. 25/32 – with SBOM and checksums.',
  'primary.mac': 'Download for macOS', 'primary.win': 'Download for Windows', 'primary.linux': 'Download for Linux', 'primary.other': 'Choose download',
};
const DE = {
  'primary.mac': 'Für macOS herunterladen', 'primary.win': 'Für Windows herunterladen', 'primary.linux': 'Für Linux herunterladen', 'primary.other': 'Download wählen',
};

const qLang = new URLSearchParams(location.search).get('lang');
const langs = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
const lang = qLang === 'de' || qLang === 'en' ? qLang : (langs.some(l => String(l).toLowerCase().startsWith('de')) && String(langs[0]).toLowerCase().startsWith('de') ? 'de' : 'en');
const tr = (key, fallback) => (lang === 'en' ? EN[key] : DE[key]) ?? fallback;

document.documentElement.lang = lang;
document.querySelectorAll('[data-t]').forEach(e => { e.textContent = tr(e.dataset.t, e.textContent); });

const url = f => new URL(f, new URL(RELEASE_BASE, location.href)).href;
const set = (id, file) => { const a = document.getElementById(id); a.href = url(file); a.setAttribute('download', ''); a.rel = 'noopener'; };
set('dlMacArm', FILES.macArm); set('dlMacIntel', FILES.macIntel);
set('dlWinSetup', FILES.winSetup); set('dlWinPortable', FILES.winPortable);
set('dlLinuxX64', FILES.linuxX64); set('dlLinuxArm', FILES.linuxArm);
set('dlSums', FILES.checksums);
document.getElementById('ver').textContent = VERSION;

// Betriebssystem erkennen (nur lokal im Browser, nichts wird gesendet)
async function detect() {
  const uaData = navigator.userAgentData;
  let platform = (uaData?.platform || navigator.platform || '').toLowerCase();
  const ua = navigator.userAgent.toLowerCase();
  let arch = '';
  try { if (uaData?.getHighEntropyValues) arch = (await uaData.getHighEntropyValues(['architecture'])).architecture || ''; } catch { /* egal */ }
  if (/mac|iphone|ipad/.test(platform) || /mac os x/.test(ua)) return { os: 'mac', file: arch === 'x86' ? FILES.macIntel : FILES.macArm, sub: arch === 'x86' ? 'Intel · .dmg' : 'Apple Silicon · .dmg' };
  if (/win/.test(platform) || /windows/.test(ua)) return { os: 'win', file: FILES.winSetup, sub: 'Windows 10/11 · .exe' };
  if (/linux|x11/.test(platform) || /linux/.test(ua)) return { os: 'linux', file: /arm|aarch64/.test(ua) || arch === 'arm' ? FILES.linuxArm : FILES.linuxX64, sub: 'AppImage' };
  return { os: 'other' };
}

detect().then(({ os, file, sub }) => {
  const btn = document.getElementById('primaryDl');
  document.getElementById('primaryLabel').textContent = tr(`primary.${os}`, 'Download');
  document.getElementById('primaryIco').className = `os-ico ${os}`;
  if (file) { btn.href = url(file); btn.setAttribute('download', ''); document.getElementById('primarySub').textContent = sub; }
  document.querySelector(`.card[data-os="${os}"]`)?.classList.add('current');
});
