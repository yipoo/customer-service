/**
 * Basic E2E primitives. Production should use Signal-style X3DH + Double Ratchet.
 * This module exports a Web Crypto wrapper safe for both Node and browser.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const subtle: SubtleCrypto = (globalThis as any).crypto?.subtle as SubtleCrypto;

function toB64(buf: ArrayBuffer): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(buf).toString('base64');
  let s = '';
  const u8 = new Uint8Array(buf);
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]!);
  return btoa(s);
}

function fromB64(s: string): ArrayBuffer {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(s, 'base64');
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  }
  const bin = atob(s);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8.buffer;
}

export async function generateKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits']);
  const pub = await subtle.exportKey('spki', kp.publicKey);
  const priv = await subtle.exportKey('pkcs8', kp.privateKey);
  return { publicKey: toB64(pub), privateKey: toB64(priv) };
}

async function importPublic(b64: string): Promise<CryptoKey> {
  return subtle.importKey('spki', fromB64(b64), { name: 'ECDH', namedCurve: 'P-256' }, true, []);
}

async function importPrivate(b64: string): Promise<CryptoKey> {
  return subtle.importKey('pkcs8', fromB64(b64), { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits']);
}

async function deriveAesKey(myPriv: CryptoKey, peerPub: CryptoKey): Promise<CryptoKey> {
  return subtle.deriveKey(
    { name: 'ECDH', public: peerPub },
    myPriv,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface E2ECipherText {
  iv: string;
  ct: string;
}

export async function encryptText(plaintext: string, myPrivateKey: string, peerPublicKey: string): Promise<E2ECipherText> {
  const myPriv = await importPrivate(myPrivateKey);
  const peerPub = await importPublic(peerPublicKey);
  const key = await deriveAesKey(myPriv, peerPub);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return { iv: toB64(iv.buffer), ct: toB64(ct) };
}

export async function decryptText(cipher: E2ECipherText, myPrivateKey: string, peerPublicKey: string): Promise<string> {
  const myPriv = await importPrivate(myPrivateKey);
  const peerPub = await importPublic(peerPublicKey);
  const key = await deriveAesKey(myPriv, peerPub);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(fromB64(cipher.iv)) }, key, fromB64(cipher.ct));
  return new TextDecoder().decode(pt);
}
