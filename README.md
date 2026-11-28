# REPLI CM SMP-01 – by Phantomcrew

REPLI CM SMP-01 ist ein automatischer Multisampler für akustische Instrumente.

* **Automatik**: Spiel einfach. Jeder Ton wird erkannt, mit Tonhöhe und Anschlagsdynamik. Er wird
  sauber benannt, nach Qualität sortiert und als fertiges Instrument für deine DAW exportiert.
* **Varianten**: Web-Version im Browser und Desktop-App für macOS, Windows und Linux (Electron).
* **Sprache**: Deutsch und Englisch, je nach Sprache des Browsers bzw. Systems. Erzwingen lässt sie
  sich mit `?lang=de` bzw. `?lang=en`.

---

## 1. Desktop-App bauen (macOS · Windows · Linux)

| System | Ergebnis |
|---|---|
| macOS | `REPLI-CM-SMP-01-mac-arm64.dmg`, `…-mac-x64.dmg` |
| Windows | `…-win-x64-setup.exe` (Installer), `…-win-x64-portable.exe` |
| Linux | `…-linux-x86_64.AppImage`, `…-linux-arm64.AppImage` |

**Automatisch (empfohlen):**

1. Projekt in ein GitHub-Repository legen.
2. Einen Tag pushen:
   ```
   git tag v2.0.0 && git push --tags
   ```
3. `.github/workflows/release.yml` baut alle drei Systeme, führt die Tests aus und erstellt ein
   GitHub-Release mit `SHA256SUMS.txt`.

**Lokal** (Node.js ≥ 20):

```
npm install
npm run app          # App direkt starten (Entwicklung)
npm run dist         # Installer für das aktuelle Betriebssystem bauen → dist/
```

macOS-DMGs lassen sich nur auf einem Mac bauen. Für signierte Builds die Secrets aus `release.yml`
hinterlegen (Apple Developer ID, Windows-Zertifikat). Ohne Signatur warnen macOS bzw. Windows beim
ersten Start:

* **macOS**: Rechtsklick → Öffnen.
* **Windows**: „Weitere Informationen“ → „Trotzdem ausführen“.

## 2. Web-Version

| System | Start |
|---|---|
| Windows | `start-windows.bat` |
| macOS | `start-mac.command` |
| Linux | `./start-linux.sh` |

Benötigt wird Python 3. Der Server `serve.py` ist nur auf diesem Rechner erreichbar. Oben in der
Web-Version führt ein Hinweis zur Download-Seite.

## 3. Download-Landingpage

`download/index.html` gibt es auf Deutsch und Englisch, mit OS-Erkennung, allen Downloads,
Prüfsummen und dem Link zur Web-Version.

* **Download-Links**: In `download/config.js` die Variable `RELEASE_BASE` auf eure Release-URL
  setzen, z. B. `https://github.com/<owner>/<repo>/releases/latest/download/`. Die Dateinamen sind
  versionsunabhängig, `latest` zeigt also immer auf die neueste Version.
* **Hosting**: Für eine öffentliche Seite die Ordner `download/` und `assets/` gemeinsam hochladen,
  dazu bei Bedarf die Web-Version (`index.html`, `css/`, `js/`), z. B. auf GitHub Pages.

---

## Arbeitsablauf

1. **Audio starten**: Soundkarte und Kanal wählen (Mono Eingang 1/2, Summe, Stereo).
2. **Kalibrieren**: Stille, 4× leise, 4× laut.
3. **Instrument** wählen:

   | Gruppe | Presets |
   |---|---|
   | Tasten & Saiten | Klavier, Gitarre, Bass, Geige, Bratsche, Cello |
   | Bläser, Balg & Stimme | Flöte, Oboe, Trompete, Horn, Akkordeon, Stimme/Vocal |
   | Mallets | Kalimba, Xylophon |
   | Ungestimmt | Drums, Percussion, RND FX Perc |
   | Sonstiges | Eigenes |

   Dann den **Modus** wählen: gestimmt oder ungestimmt (Varispeed auf den nächsten Halbton).
4. **AUFNAHME** drücken und spielen.
5. Ergebnis prüfen: Sample-Map, Liste, Vorschau über die Tastatur (`A S D F …`) oder MIDI.
6. Optional **fehlende Töne auffüllen**, wahlweise mit Tape-LFO (Standard 0 %).
7. **Export** wählen und **speichern** (`.smp01`, optional verschlüsselt `.smp01.enc`; alte
   `.sfproj` werden gelesen).

## Exportziele

| Ziel | Dateien |
|---|---|
| SFZ | `.sfz` + WAV |
| SoundFont 2 | `.sf2` |
| Logic Pro | `.exs` |
| GarageBand | `.exs` + `.sf2` |
| Cubase (HALion) | `.exs` + `.sf2` |
| FL Studio | `.sf2` + `.sfz` |
| Reason 5 – 14 | NN-XT `.sxt` |
| Ardour | `.sf2` (ACE Fluid Synth) + `.sfz` |
| Ableton Live | Sampler `.adv`, Drum Rack `.adg` (experimentell) |
| WAV | nur WAV-Ordner |

Jedes ZIP enthält eine Installationsanleitung in der Sprache der Oberfläche.

## Sicherheit & Datenschutz

Siehe `SECURITY.md` (OWASP Top 10:2025, ASVS 5.0, NIST SSDF, Electron Security Checklist) und
`DATENSCHUTZ.md` (DSGVO Art. 25/32). Die SBOM liegt in `sbom.cdx.json`. Prüfen mit:

```
node tools/generate-sbom.mjs --verify
```

## Tests & Werkzeuge

```
npm test            # DSP, alle Exportformate, Sicherheit (inkl. Electron-Konfiguration), Übersetzungen
npm run i18n        # fehlende englische Übersetzungen auflisten
npm run sbom        # SBOM neu erzeugen
```

## Architektur (Kurzfassung)

```
index.html, css/, js/, assets/   App (Web + Desktop identisch)
  js/i18n/                       i18n.js (Sprachwahl, t()), en.js (Übersetzungen; Schlüssel = deutscher Text)
  js/config.js                   APP-Daten, Instrument-Presets & Gruppen, Standardwerte
  js/export/formats/             sfz · sf2 · exs · sxt · ableton · wav-only
electron/main.cjs                Desktop-Hauptprozess (gehärtet)
build/                           Icons (icns/ico/png), macOS-Entitlements
download/                        Landingpage (index.html, download.css, download.js, config.js)
.github/workflows/release.yml    Build & Release für alle Systeme
serve.py, start-*                sicherer lokaler Server für die Web-Version
tests/, tools/                   Tests, SBOM, i18n-Prüfung, Release-Prüfsummen
```

**Neue Sprache:** `js/i18n/fr.js` nach dem Muster von `en.js` anlegen und in `i18n.js` eintragen.
