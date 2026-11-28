/**
 * Download-Konfiguration der Landingpage.
 * RELEASE_BASE auf die eigene Release-Quelle setzen, z. B.
 *   'https://github.com/<OWNER>/<REPO>/releases/latest/download/'
 * Die Dateinamen sind versionsunabhängig (siehe "artifactName" in package.json),
 * damit "latest/download/…" immer auf die neueste Version zeigt.
 */
export const RELEASE_BASE = './releases/';   // TODO: auf eure Release-URL ändern

export const FILES = {
  macArm: 'REPLI-CM-SMP-01-mac-arm64.dmg',
  macIntel: 'REPLI-CM-SMP-01-mac-x64.dmg',
  winSetup: 'REPLI-CM-SMP-01-win-x64-setup.exe',
  winPortable: 'REPLI-CM-SMP-01-win-x64-portable.exe',
  linuxX64: 'REPLI-CM-SMP-01-linux-x86_64.AppImage',
  linuxArm: 'REPLI-CM-SMP-01-linux-arm64.AppImage',
  checksums: 'SHA256SUMS.txt',
};

export const VERSION = '2.0.0';
