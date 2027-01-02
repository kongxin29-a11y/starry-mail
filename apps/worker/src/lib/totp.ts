import { timingSafeEqual } from './crypto.ts';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(bytesLength = 20): string {
  const bytes = new Uint8Array(bytesLength);
  crypto.getRandomValues(bytes);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, '0');
    out += BASE32_ALPHABET[parseInt(chunk, 2)];
  }
  return out;
}

function base32ToBytes(secret: string): Uint8Array {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

async function hotp(secret: string, counter: number): Promise<string> {
  const keyBytes = base32ToBytes(secret);
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const offset = sig[sig.length - 1] & 0x0f;
  const bin =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}

export async function verifyTotpStep(
  secret: string,
  code: string,
  window = 1
): Promise<{ valid: boolean; step: number | null }> {
  const clean = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return { valid: false, step: null };
  const secretBytes = base32ToBytes(secret);
  if (secretBytes.length === 0) return { valid: false, step: null };
  const encoder = new TextEncoder();
  const cleanBytes = encoder.encode(clean);
  const counter = Math.floor(Date.now() / 1000 / 30);
  let matchedStep: number | null = null;
  for (let delta = -window; delta <= window; delta += 1) {
    const step = counter + delta;
    const candidate = encoder.encode(await hotp(secret, step));
    if (timingSafeEqual(candidate, cleanBytes)) {
      matchedStep = step;
    }
  }
  return { valid: matchedStep !== null, step: matchedStep };
}
