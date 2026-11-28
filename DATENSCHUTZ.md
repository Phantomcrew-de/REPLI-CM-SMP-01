# Datenschutz-Bewertung (DSGVO) – REPLI CM SMP-01

Stand: Version 2.0.0 (Web-Version und Desktop-App). Diese Bewertung beschreibt die technische Gestaltung der Software.
Sie ist keine Rechtsberatung.

## 1. Ergebnis in Kürze

REPLI CM SMP-01 verarbeitet alle Daten **ausschließlich lokal im Browser** des Nutzers. Es gibt keinen
Server, der Daten empfängt, keine Übermittlung an Dritte, keine Cookies, kein Tracking und keine
Inhalte von Drittanbietern. Der Hersteller der Software erhält zu keinem Zeitpunkt Daten. Er ist
deshalb weder Verantwortlicher noch Auftragsverarbeiter für die Aufnahmen.

Verantwortlich im Sinne der DSGVO ist, wer REPLI CM SMP-01 einsetzt, sofern die Aufnahmen
personenbezogene Daten enthalten, zum Beispiel Stimmen oder Gespräche anderer Personen.
Für reine Instrumentenaufnahmen fallen in der Regel keine personenbezogenen Daten an.

## 2. Datenbestand

| Daten | Zweck | Ort / Dauer | Personenbezug |
|---|---|---|---|
| Audio vom Eingang | Samples erzeugen | Arbeitsspeicher des Tabs, bis „Neu“, Tab schließen oder Neuladen | nur wenn Stimmen/Personen hörbar |
| Gerätenamen und -IDs der Soundkarte | Auswahl des Eingangs | nur Arbeitsspeicher, **nicht** in Projektdateien | gerätebezogene Kennung |
| MIDI-Ereignisse | Vorhören | nur flüchtig verarbeitet | nein |
| Kalibrierwerte, Einstellungen | Funktion | Arbeitsspeicher, Projektdatei | nein |
| Projektdatei `.smp01` | Weiterarbeiten | vom Nutzer gewählter Speicherort, optional verschlüsselt | wie Audio |
| Export-ZIP | Nutzung in der DAW | vom Nutzer gewählter Speicherort | wie Audio |

## 3. Art. 25 DSGVO – Datenschutz durch Technikgestaltung und Voreinstellungen

| Grundsatz | Umsetzung |
|---|---|
| Datenminimierung | Geräte-IDs werden nicht gespeichert; Exporte enthalten nur Audio und Zuordnungen; Report-CSV ohne Personen- oder Gerätedaten; Server protokolliert standardmäßig nichts |
| Speicherbegrenzung | Keine automatische Speicherung (kein localStorage, keine IndexedDB, keine Cookies – im Test geprüft); `Cache-Control: no-store`; „Neu“ verwirft alle Aufnahmen |
| Datenschutzfreundliche Voreinstellungen | Mikrofon erst nach ausdrücklichem Klick; Monitoring aus; MIDI erst nach Klick und ohne SysEx; Mikrofon wird nach 10 Minuten Inaktivität im Hintergrund geschlossen |
| Transparenz | Dialog „ⓘ Datenschutz“ in der Anwendung; dieses Dokument; Browser zeigt die Mikrofonnutzung an |
| Keine Weitergabe | Keine Netzwerkanfragen außer dem Laden der eigenen Dateien vom lokalen Server; `connect-src 'self'` in der CSP verhindert Verbindungen zu Fremdservern technisch |

## 4. Art. 32 DSGVO – Sicherheit der Verarbeitung (technische Maßnahmen)

| Art. 32 Abs. 1 | Maßnahme |
|---|---|
| a) Pseudonymisierung und Verschlüsselung | Optionale Verschlüsselung der Projektdatei mit AES-256-GCM, Schlüssel per PBKDF2-SHA-256 (600.000 Iterationen) aus einem Passwort mit mindestens 12 Zeichen |
| b) Vertraulichkeit | Server nur auf 127.0.0.1 erreichbar; Schutz vor DNS-Rebinding und Clickjacking; strenge Content-Security-Policy; keine Drittinhalte |
| b) Integrität | CRC32-Prüfung beim Laden; GCM-Authentifizierung erkennt Manipulationen verschlüsselter Dateien; Schema-Validierung aller geladenen Daten; SBOM mit SHA-256 aller Programmdateien |
| b) Verfügbarkeit und Belastbarkeit | Grenzwerte gegen Speicherüberlauf durch manipulierte Dateien; transaktionales Laden (kein halb geladener Zustand); Warnung bei ungespeicherten Änderungen |
| c) Wiederherstellung | Projektdateien sind vollständige, verlustfreie Sicherungen (32-Bit-Float) |
| d) Regelmäßige Überprüfung | Automatisierte Tests (`npm test`) inklusive Sicherheitstests; `SECURITY.md` mit Prüfmatrix |

## 5. Desktop-App (Electron)

* Die App lädt ausschließlich Dateien aus dem eigenen, integritätsgeschützten Paket (ASAR). Jede Netzwerkanfrage
  aus dem Fenster wird blockiert, es gibt keine automatische Update-Prüfung und keine Telemetrie.
* Mikrofon und MIDI werden nur für die App selbst freigegeben; unter macOS fragt das System zusätzlich nach.
* Electron legt ein Profilverzeichnis an (Fenstergröße, Chromium-Caches). Darin werden **keine Aufnahmen**
  gespeichert. Es liegt unter macOS in `~/Library/Application Support/REPLI CM SMP-01`, unter Windows in
  `%APPDATA%\REPLI CM SMP-01`, unter Linux in `~/.config/REPLI CM SMP-01` und kann gefahrlos gelöscht werden.
* Die Download-Landingpage verwendet keine Cookies, kein Tracking und keine externen Inhalte. Die Betriebssystem-
  Erkennung findet nur im Browser statt.

## 6. Hinweise für Anwender (Verantwortliche)

* Nimmst du Personen auf, zum Beispiel Gesang oder Sprache, brauchst du eine Rechtsgrundlage, meist eine Einwilligung (Art. 6 DSGVO).
  Informiere die Personen (Art. 13 DSGVO).
* Speichere Projekte mit solchen Aufnahmen **verschlüsselt** und gib Passwörter getrennt von der Datei weiter.
* Exportierte Instrumente enthalten die Audiodaten unverschlüsselt. Prüfe vor einer Veröffentlichung, ob Personen erkennbar sind.
* Eine Datenschutz-Folgenabschätzung (Art. 35) ist für die Software selbst nicht erforderlich. Für deinen konkreten Einsatz musst du das selbst beurteilen.
