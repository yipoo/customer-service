import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';

const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

function deriveKey(masterKey: string, salt: Buffer): Buffer {
  return scryptSync(masterKey, salt, KEY_LEN);
}

export interface EncryptedField {
  v: number;
  ct: string; // base64
  iv: string;
  tag: string;
  salt: string;
}

/**
 * Envelope encryption: a fresh per-record DEK derived via scrypt from the master key + a random salt.
 */
export function encryptField(plaintext: string, masterKey: string = process.env.KMS_MASTER_KEY ?? 'dev-key'): string {
  if (!plaintext) return '';
  const salt = randomBytes(16);
  const key = deriveKey(masterKey, salt);
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload: EncryptedField = {
    v: 1,
    ct: ct.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    salt: salt.toString('base64'),
  };
  return 'enc:v1:' + Buffer.from(JSON.stringify(payload)).toString('base64');
}

export function decryptField(stored: string | null | undefined, masterKey: string = process.env.KMS_MASTER_KEY ?? 'dev-key'): string {
  if (!stored) return '';
  if (!stored.startsWith('enc:v1:')) {
    // legacy / unencrypted
    return stored;
  }
  const json = Buffer.from(stored.slice('enc:v1:'.length), 'base64').toString('utf8');
  const payload = JSON.parse(json) as EncryptedField;
  const salt = Buffer.from(payload.salt, 'base64');
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ct = Buffer.from(payload.ct, 'base64');
  const key = deriveKey(masterKey, salt);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

/**
 * Deterministic hash for lookup. Use for emails/phones so we can search without decrypting.
 */
export function hashForLookup(value: string, pepper: string = process.env.PGCRYPTO_KEY ?? 'dev-pepper'): string {
  return createHash('sha256').update(pepper).update('|').update(value.toLowerCase().trim()).digest('hex');
}

/**
 * Mask sensitive data for AI ingestion / logs.
 */
export function maskSensitive(text: string): string {
  return text
    .replace(/\b\d{16,19}\b/g, '****CARD****')
    .replace(/\b\d{17}[\dXx]\b/g, '****ID****')
    .replace(/\b1[3-9]\d{9}\b/g, '****PHONE****')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '****EMAIL****');
}
