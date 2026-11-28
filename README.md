<p align="center">
  <a href="https://github.com/Phantomcrew-de/REPLI-CM-SMP-01"><img src="docs/images/logo.png" alt="Phantomcrew REPLI CM SMP-01" width="850"></a>
</p>

# REPLI CM SMP-01

<p align="center">
  <a href="https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/tag/v0.1"><img src="https://img.shields.io/badge/Download-GitHub%20Releases-ff8800?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Releases"></a>
  <a href="https://github.com/Phantomcrew-de"><img src="https://img.shields.io/badge/Developer-Phantomcrew-91c957?style=for-the-badge&logo=github&logoColor=white" alt="Developer: Phantomcrew"></a>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Electron-191970?logo=electron&logoColor=white" alt="Electron">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white" alt="CSS3">
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20+">
  <img src="https://img.shields.io/badge/Web%20Audio-API-555555" alt="Web Audio API">
</p>

REPLI CM SMP-01 is an automatic multisampler for acoustic instruments.

* **Automatic sampling**: Simply play. Each note is detected, including pitch and velocity, then named, sorted by quality and exported as a ready-to-use instrument for your DAW.
* **Versions**: Browser-based web version and desktop app for macOS, Windows and Linux (Electron).
* **Language**: German and English, based on the browser or system language. Override with `?lang=de` or `?lang=en`.

## Download the Desktop App

<img src="docs/images/app-icon.png" alt="REPLI CM App Icon" width="96" align="right">

The desktop app is designed for macOS, Windows and Linux. All published versions are available on the [GitHub Releases page](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases). The direct links below point to the published assets of [version v0.1](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/tag/v0.1).

| Platform | Downloads |
|---|---|
| ![macOS](https://img.shields.io/badge/macOS-000000?logo=apple&logoColor=white) | [Apple Silicon (ARM64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-mac-x64.AppleSillicon.dmg) · [Intel (x64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-mac-arm64.dmg) |
| ![Windows](https://img.shields.io/badge/Windows-0078D4?logo=windows&logoColor=white) | [Installer (x64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-win-x64-setup.exe) · [Portable (x64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-win-x64-portable.exe) |
| ![Linux](https://img.shields.io/badge/Linux-FCC624?logo=linux&logoColor=black) | [AppImage (x86_64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-linux-x86_64.AppImage) · [AppImage (ARM64)](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/REPLI-CM-SMP-01-linux-arm64.AppImage) |

[All releases and release notes](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases) · [SHA256 checksums](https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/tag/v0.1#verfügbare-plattformen)

**macOS note:** The release filenames are inconsistent. The links follow the published SHA-256 checksums; the binary architectures have not been independently verified.

## Screenshot

![REPLI CM SMP-01 – English user interface with recorder, sample map, sample list and keyboard](docs/images/screenshot.png)

## Developer

Developed by **[Phantomcrew](https://github.com/Phantomcrew-de)**.

**Tags:** `audio` · `multisampler` · `sampling` · `music-production` · `electron` · `javascript` · `web-audio-api` · `midi` · `sfz` · `soundfont` · `cross-platform`

---

## 1. Build the Desktop App (macOS · Windows · Linux)

| System | Output |
|---|---|
| macOS | `REPLI-CM-SMP-01-mac-arm64.dmg`, `…-mac-x64.dmg` |
| Windows | `…-win-x64-setup.exe` (installer), `…-win-x64-portable.exe` |
| Linux | `…-linux-x86_64.AppImage`, `…-linux-arm64.AppImage` |

**Automated build (recommended):**

1. Place the project in a GitHub repository.
2. Push a tag:
   ```
   git tag v2.0.0 && git push --tags
   ```
3. `.github/workflows/release.yml` builds for all three operating systems, runs the tests and creates a GitHub release with `SHA256SUMS.txt`.

**Local build** (Node.js ≥ 20):

```
npm install
npm run app          # Launch the app directly (development)
npm run dist         # Build installers for the current operating system → dist/
```

macOS DMG files can only be built on a Mac. For signed builds, configure the secrets specified in `release.yml` (Apple Developer ID, Windows certificate). Without signing, macOS and Windows may display warnings on first launch:

* **macOS**: Right-click → Open (where supported by your macOS version).
* **Windows**: More info → Run anyway.

## 2. Web Version

| System | Launch |
|---|---|
| Windows | `start-windows.bat` |
| macOS | `start-mac.command` |
| Linux | `./start-linux.sh` |

Python 3 is required. The `serve.py` server is accessible only from the local machine. A banner at the top of the web version links to the download page.

## 3. Download Landing Page

`download/index.html` is available in German and English, with OS detection, all downloads, checksums and a link to the web version.

* **Download links**: In `download/config.js`, `RELEASE_BASE` points to `https://github.com/Phantomcrew-de/REPLI-CM-SMP-01/releases/download/v0.1/`. For new releases, update the URL and the actual asset filenames in `FILES`.
* **Hosting**: For a public page, upload the `download/` and `assets/` directories together, along with the web version if needed (`index.html`, `css/`, `js/`), for example on GitHub Pages.

---

## Workflow

1. **Start audio**: Select your audio interface and channel (mono input 1/2, sum, stereo).
2. **Calibrate**: Silence, 4× soft, 4× loud.
3. Select an **instrument**:

   | Group | Presets |
   |---|---|
   | Keys & strings | Piano, guitar, bass, violin, viola, cello |
   | Winds, bellows & voice | Flute, oboe, trumpet, horn, accordion, voice/vocal |
   | Mallets | Kalimba, xylophone |
   | Untuned | Drums, percussion, RND FX Perc |
   | Other | Custom |

   Then select the **mode**: tuned or untuned (varispeed to the nearest semitone).
4. Press **RECORD** and play.
5. Review the results: sample map, sample list and preview using the keyboard (`A S D F …`) or MIDI.
6. Optionally **fill missing notes**, with optional tape LFO (default 0%).
7. Select **Export** and **save** (`.smp01`, optionally encrypted `.smp01.enc`; legacy `.sfproj` files can be opened).

## Export Targets

| Target | Files |
|---|---|
| SFZ | `.sfz` + WAV |
| SoundFont 2 | `.sf2` |
| Logic Pro | `.exs` |
| GarageBand | `.exs` + `.sf2` |
| Cubase (HALion) | `.exs` + `.sf2` |
| FL Studio | `.sf2` + `.sfz` |
| Reason 5 – 14 | NN-XT `.sxt` |
| Ardour | `.sf2` (ACE Fluid Synth) + `.sfz` |
| Ableton Live | Sampler `.adv`, Drum Rack `.adg` (experimental) |
| WAV | WAV directory only |

Each ZIP includes installation instructions in the selected interface language.

## Security & Privacy

See `SECURITY.md` (OWASP Top 10:2025, ASVS 5.0, NIST SSDF, Electron Security Checklist) and `DATENSCHUTZ.md` (GDPR Articles 25/32). The SBOM is available in `sbom.cdx.json`. Verify it with:

```
node tools/generate-sbom.mjs --verify
```

## Tests & Tools

```
npm test            # DSP, all export formats, security (including Electron configuration), translations
npm run i18n        # List missing English translations
npm run sbom        # Regenerate the SBOM
```

## Architecture Overview

```
index.html, css/, js/, assets/   App (identical for web and desktop)
  js/i18n/                       i18n.js (language selection, t()), en.js (translations; keys = German text)
  js/config.js                   App data, instrument presets & groups, defaults
  js/export/formats/             sfz · sf2 · exs · sxt · ableton · wav-only
electron/main.cjs                Desktop main process (hardened)
build/                           Icons (icns/ico/png), macOS entitlements
download/                        Landing page (index.html, download.css, download.js, config.js)
.github/workflows/release.yml    Build & release for all operating systems
serve.py, start-*                Secure local server for the web version
tests/, tools/                   Tests, SBOM, i18n checks, release checksums
```

**Adding a language:** Create `js/i18n/fr.js` following the example of `en.js` and register it in `i18n.js`.

---

### 🤝 Author

Made by Julius – [phantomcrew.eu](https://phantomcrew.eu/)

<a href="https://www.buymeacoffee.com/phantomcrew" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-blue.png" alt="Buy Me A Coffee" style="height: 60px !important;width: 217px !important;" ></a>



