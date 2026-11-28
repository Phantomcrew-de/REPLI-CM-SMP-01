# Sicherheitskonzept REPLI CM SMP-01 (by Phantomcrew)

Stand: Version 2.0.0 (Web-Version, Desktop-App, Download-Seite) · Geprüft gegen OWASP Top 10:2025, OWASP ASVS 5.0.0 (Level 1 + relevante
Level-2-Anforderungen) und NIST SP 800-218 (Secure Software Development Framework, SSDF).

> Hinweis: Dies ist eine dokumentierte Selbstprüfung mit automatisierten Tests – kein externer
> Penetrationstest und keine Zertifizierung.

## 1. Architektur und Vertrauensgrenzen

```
 Browser-Tab (Origin http://localhost:PORT)                 Rechner des Nutzers
 ┌────────────────────────────────────────────┐            ┌──────────────────────────┐
 │ REPLI CM (statisches HTML/JS/CSS)       │◄──GET──────│ serve.py  (nur 127.0.0.1) │
 │  • Mikrofon/Audio-Interface (getUserMedia) │            │ liefert NUR index.html,   │
 │  • Web MIDI (ohne SysEx)                   │            │ css/, js/  (Positivliste) │
 │  • Daten nur im Arbeitsspeicher            │            └──────────────────────────┘
 │  ▲ nicht vertrauenswürdig: .sfproj-Dateien │
 │  ▼ Ausgabe: Downloads (ZIP, .sfproj)       │   Keine ausgehenden Verbindungen, kein Backend,
 └────────────────────────────────────────────┘   keine Konten, keine Cookies, kein Tracking.
```

**Angriffsflächen:** (1) der lokale Webserver, (2) importierte Projektdateien, (3) Inhalte, die in
exportierte Dateien geschrieben und dort von DAWs/Samplern gelesen werden, (4) die Lieferkette.

## 2. Bedrohungsmodell (STRIDE, Kurzfassung)

| Bedrohung | Szenario | Maßnahme |
|---|---|---|
| Spoofing / DNS-Rebinding | Fremde Webseite lässt `evil.example` auf 127.0.0.1 zeigen und liest den Server aus | `serve.py` beantwortet nur Host `localhost`/`127.0.0.1` (sonst HTTP 421) |
| Information Disclosure | `python -m http.server` lauscht auf 0.0.0.0 → Zugriff aus dem WLAN | Bindung ausschließlich an 127.0.0.1, Positivliste der Pfade, keine Verzeichnislisten, keine Punktdateien |
| Tampering | Manipulierte `.sfproj` (Zip Slip, Riesenwerte, Prototype Pollution, NaN-Audio) | Gehärteter ZIP/WAV-Parser, CRC-Prüfung, Schema-Validierung, Limits, AES-GCM-Authentifizierung bei verschlüsselten Dateien |
| Injection | Projektname mit Zeilenumbruch → zusätzliche SFZ-Zeilen; `"` in XML; `=` in CSV; HTML in Namen | Textbereinigung, XML-Escaping, CSV-Formelschutz, ausschließlich `textContent`, strenge CSP |
| Denial of Service | Projekt mit 10⁹ Layern/Samples, ZIP mit Millionen Einträgen | Harte Limits (`js/core/validate.js → LIMITS`), Validierung *vor* Speicherreservierung |
| Elevation / Clickjacking | Einbetten in fremde Seite, Mikrofonfreigabe erschleichen | `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `Permissions-Policy` |

## 3. OWASP Top 10:2025 – Abgleich

| Kategorie | Bewertung für REPLI CM |
|---|---|
| A01 Broken Access Control | Server liefert nur Positivliste (index.html, css/, js/), Path-Traversal-Schutz (`realpath`-Prüfung, `..`, `\`, Nullbytes), nur GET/HEAD (sonst 405), Host-Prüfung gegen DNS-Rebinding. SSRF: keine serverseitigen Anfragen. |
| A02 Security Misconfiguration | Sicherheits-Header: CSP ohne `unsafe-inline`/`unsafe-eval`, `nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` (nur Mikrofon+MIDI für die eigene Origin), COOP/CORP, `Cache-Control: no-store`. Korrekte MIME-Typen. CSP zusätzlich als `<meta>`. Debug-Zugriff (`window.sampleforge`) nur mit `?debug=1`. |
| A03 Software Supply Chain Failures | Keine npm-/CDN-Abhängigkeiten zur Laufzeit, keine Web-Fonts. Einzige Fremdbestandteile: zwei XML-Vorlagen (LGPL-3.0), mit Herkunft und Hash in der SBOM. `npm run sbom -- --verify` prüft die Integrität aller Dateien. |
| A04 Cryptographic Failures | Optionale Projektverschlüsselung: PBKDF2-HMAC-SHA-256 mit 600.000 Iterationen, AES-256-GCM, zufälliger Salt und IV (CSPRNG) pro Speichervorgang, Mindestlänge 12 Zeichen. Keine Eigenbau-Krypto (Web Crypto API). |
| A05 Injection | Kein `innerHTML`/`eval`/`new Function` (automatisch im Test geprüft); DOM nur über `textContent`. SFZ-Kommentare ohne Zeilenumbrüche, XML-Attribute escaped, CSV-Formel-Injection verhindert, Dateinamen auf `[A-Za-z0-9_-]` reduziert, Binärformate nur druckbares ASCII. |
| A06 Insecure Design | Bedrohungsmodell (oben), sichere Voreinstellungen (Mikrofon erst nach Klick, Monitor aus, nichts wird automatisch gespeichert), „Fail closed“ beim Laden (erst vollständig prüfen, dann ersetzen). |
| A07 Authentication Failures | Keine Konten, keine Sessions – nicht anwendbar. Passwort nur für Dateiverschlüsselung (siehe A04). |
| A08 Software or Data Integrity Failures | CRC32-Prüfung aller ZIP-Einträge, GCM-Authentifizierung verschlüsselter Projekte, SHA-256 aller Dateien in der SBOM, keine Deserialisierung von Code (nur `JSON.parse` + Positivliste). |
| A09 Security Logging & Alerting Failures | Lokale Einzelplatz-Anwendung ohne Server-Backend: Fehler werden dem Nutzer im Status-LCD angezeigt. Der Server protokolliert standardmäßig nichts (Datenminimierung); `SAMPLEFORGE_LOG=1` aktiviert ein Protokoll ohne IP/User-Agent. |
| A10 Mishandling of Exceptional Conditions | Alle Parser werfen definierte Fehler; Laden ist transaktional (kein halb geladenes Projekt); NaN/Inf in Audiodaten werden neutralisiert; Takes mit Verarbeitungsfehlern werden verworfen statt den Zustand zu beschädigen. |

## 4. OWASP ASVS 5.0.0 – relevante Kapitel

| Kapitel | Status | Nachweis |
|---|---|---|
| V1 Encoding & Sanitization | erfüllt | `ui/dom.js` (kein innerHTML), `export/formats/sfz.js` (oneLine), `ableton.js` (esc), `exporter.js` (csvCell), `export/binary.js` (toAscii) |
| V2 Validation & Business Logic | erfüllt | `core/validate.js`: Schema für alle Einstellungen, Positivliste Sample-Metadaten, `store.set` verwirft ungültige Werte, LIMITS |
| V3 Web Frontend Security | erfüllt | CSP (Header + Meta), keine Inline-Skripte/-Handler/-Styles, `frame-ancestors 'none'`, `Referrer-Policy`, keine Drittinhalte |
| V4 API & Web Service | n. a. | keine API |
| V5 File Handling | erfüllt | `export/zip.js` (Zip Slip, Limits, CRC, keine Kompression/Verschlüsselung im ZIP), `export/wav.js` (Format-/Größenprüfung), Dateigrößenlimit 2 GiB, Download-Namen bereinigt |
| V6–V10 Authentifizierung, Sessions, Autorisierung, Tokens, OAuth | n. a. | keine Konten/Sessions |
| V11 Cryptography | erfüllt | `project/crypto.js` (geprüfte Primitive, CSPRNG, AEAD, Iterationszahl begrenzt/validiert) |
| V12 Secure Communication | teilweise | Loopback-HTTP (`localhost` gilt im Browser als „secure context“); kein Netzwerkverkehr nach außen. TLS wäre nur bei Bereitstellung über ein Netzwerk nötig – dafür ist REPLI CM nicht vorgesehen. |
| V13 Configuration | erfüllt | Sicherheits-Header, keine Verzeichnislisten, Debug nur explizit, keine Geheimnisse im Code |
| V14 Data Protection | erfüllt | kein localStorage/IndexedDB/Cookies (im Test geprüft), `Cache-Control: no-store`, keine Geräte-IDs in Dateien, optionale Verschlüsselung |
| V15 Secure Coding & Architecture | erfüllt | Modulare Architektur, keine Abhängigkeiten, SBOM, Bedrohungsmodell |
| V16 Logging & Error Handling | erfüllt | Fehlermeldungen ohne Stacktraces in der UI, keine personenbezogenen Daten in Logs |
| V17 WebRTC | n. a. | getUserMedia nur lokal, keine Peer-Verbindungen |

## 5. NIST SSDF (SP 800-218) – umgesetzte Praktiken

| Gruppe | Praxis | Umsetzung |
|---|---|---|
| PO – Organisation vorbereiten | PO.1 Sicherheitsanforderungen | dieses Dokument, `DATENSCHUTZ.md` |
| | PO.3 Werkzeugkette | keine Build-Kette; Tests mit Node.js-Standardbibliothek, Server mit Python-Standardbibliothek |
| | PO.5 Sichere Umgebung | Laufzeit nur lokal (127.0.0.1), keine Konten, keine Geheimnisse |
| PS – Software schützen | PS.1 Code-Integrität | SHA-256 aller Dateien in `sbom.cdx.json` |
| | PS.2 Integritätsprüfung für Nutzer | `node tools/generate-sbom.mjs --verify` |
| | PS.3 Herkunft archivieren | SBOM mit Lieferant, Lizenz, Commit-Hash der Fremdbestandteile |
| PW – Sicher entwickeln | PW.1 Sicheres Design | Bedrohungsmodell, Abschnitt 2 |
| | PW.4 Bewährte Komponenten wiederverwenden | Browser-APIs (Web Crypto, Web Audio) statt Eigenbau; SF2 nach offizieller Spezifikation |
| | PW.5 Sichere Programmierung | kein eval/innerHTML, strenge CSP, Positivlisten, Escaping |
| | PW.7 Code-Review | Review aller Parser und Ausgabeformate gegen Abschnitt 3/4 |
| | PW.8 Testen | `npm test`: DSP-, Format- (inkl. FluidSynth-Rendering, wenn installiert) 61 Sicherheitstests und i18n-Tests |
| | PW.9 Sichere Voreinstellungen | Mikrofon erst nach Klick, Monitor aus, Tape 0 %, Server nur lokal, keine Autospeicherung |
| RV – Auf Schwachstellen reagieren | RV.1–RV.3 | Meldeweg unten; Ursachenanalyse + Regressionstest pro gemeldeter Schwachstelle |

## 6. Desktop-App (Electron 45) – Electron Security Checklist

| Maßnahme | Umsetzung (`electron/main.cjs`, `package.json → build`) |
|---|---|
| Nur eigene Inhalte | Eigenes Schema `app://repli/` mit Positivliste (index.html, css/, js/, assets/), Path-Traversal-Schutz, kein `file://` |
| Renderer-Isolation | `sandbox`, `contextIsolation`, `nodeIntegration: false`, kein Preload, keine IPC-Kanäle |
| CSP & Header | dieselbe strikte CSP wie im Web, `nosniff`, `no-referrer`, COOP/CORP |
| Berechtigungen | nur Audio-Eingang (kein Video), MIDI ohne SysEx, Lautsprecherauswahl – nur für `app://repli`; USB/HID/Serial verweigert |
| Netzwerk | alle http(s)/ws(s)-Anfragen aus dem Fenster werden blockiert; keine Auto-Updates, keine Telemetrie |
| Fenster & Navigation | `setWindowOpenHandler` (nur https extern im Browser), `will-navigate`/`will-redirect` gesperrt, `<webview>` verboten |
| Fuses | RunAsNode aus, NODE_OPTIONS und Inspect-Argumente aus, nur aus ASAR laden, ASAR-Integritätsprüfung |
| DevTools | in gepackten Builds deaktiviert |
| macOS | Hardened Runtime, nur Entitlement `audio-input` (+ JIT für V8), Mikrofon-Begründung im Info.plist |
| Lieferkette | Electron/electron-builder in fester Version, Build in GitHub Actions, `SHA256SUMS.txt` für alle Downloads |

Offene Punkte für den Herausgeber: Code-Signierung (Apple Developer ID + Notarisierung, Windows-Zertifikat),
Actions auf Commit-SHAs pinnen, `package-lock.json` einchecken.

## 7. Restrisiken (bewusst akzeptiert)

* **Fremde Sampler lesen unsere Dateien.** EXS- und NN-XT-Formate sind nicht offiziell dokumentiert.
  Fehlerhafte Dateien führen im schlimmsten Fall zu Ladefehlern in der DAW. Inhalte sind bereinigt.
* **Browser-Sicherheit.** REPLI CM vertraut auf die Sandbox des Browsers – bitte aktuell halten.
* **Wird REPLI CM über einen anderen Webserver ausgeliefert**, greifen nur die Meta-CSP und die
  Anwendungshärtung, nicht aber Host-Prüfung, Permissions-Policy und Clickjacking-Header.
* **Unsignierte Apps**, solange keine Zertifikate hinterlegt sind: macOS/Windows warnen beim ersten Start. Integrität über `SHA256SUMS.txt` und SBOM-Hashes prüfbar.

## 8. Schwachstellen melden

Bitte vertraulich an den Herausgeber dieser Software melden (Kontakt hier eintragen) – mit
Beschreibung, betroffener Datei/Version und Schritten zur Reproduktion. Kein öffentliches Issue,
bevor eine Korrektur verfügbar ist.
