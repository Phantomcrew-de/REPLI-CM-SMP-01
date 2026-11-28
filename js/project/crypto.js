/**
 * Optionale Verschlüsselung von Projektdateien (DSGVO Art. 32 Abs. 1 lit. a).
 * Web Crypto API: PBKDF2-HMAC-SHA-256 (600.000 Iterationen, OWASP-Empfehlung) -> AES-256-GCM.
 * Dateiformat: "SFENC1" | u32 Iterationen | 16 Byte Salt | 12 Byte IV | Chiffrat inkl. GCM-Tag.
 * GCM authentifiziert die Daten – Manipulationen werden beim Entschlüsseln erkannt.
 */
import { t } from '../i18n/i18n.js';
const MAGIC = 'SFENC1';
const ITERATIONS = 600000;
export const MIN_PASSWORD = 12;

export function isEncrypted(u8) {
  if (u8.length < 6) return false;
  for (let i = 0; i < 6; i++) if (u8[i] !== MAGIC.charCodeAt(i)) return false;
  return true;
}

async function deriveKey(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBytes(plain, password) {
  if (!password || password.length < MIN_PASSWORD) throw new Error(t('Passwort muss mindestens {n} Zeichen haben.', { n: MIN_PASSWORD }));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const aad = new TextEncoder().encode(MAGIC);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, plain));
  const out = new Uint8Array(6 + 4 + 16 + 12 + ct.length);
  out.set(aad, 0);
  new DataView(out.buffer).setUint32(6, ITERATIONS, false);
  out.set(salt, 10); out.set(iv, 26); out.set(ct, 38);
  return out;
}

export async function decryptBytes(data, password) {
  if (!isEncrypted(data) || data.length < 38 + 16) throw new Error(t('Keine verschlüsselte Projektdatei.'));
  const iterations = new DataView(data.buffer, data.byteOffset).getUint32(6, false);
  if (iterations < 100000 || iterations > 10000000) throw new Error(t('Ungültige Verschlüsselungsparameter.'));
  const salt = data.slice(10, 26), iv = data.slice(26, 38), ct = data.subarray(38);
  const key = await deriveKey(password, salt, iterations);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(MAGIC) }, key, ct));
  } catch {
    throw new Error(t('Falsches Passwort oder beschädigte Datei.'));
  }
}
