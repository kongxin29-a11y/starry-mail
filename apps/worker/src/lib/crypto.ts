const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return new Uint8Array(0);
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export async function hmacSha256Hex(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToHex(new Uint8Array(sig));
}

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function hashPassword(password: string, existingSaltHex?: string): Promise<string> {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits'
  ]);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  return `${bytesToHex(saltBytes)}:${bytesToHex(new Uint8Array(derivedBits))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [saltHex, hashHex] = storedHash.split(':');
  if (!saltHex || !hashHex) return false;
  const candidate = await hashPassword(password, saltHex);
  const [, candidateHex] = candidate.split(':');
  if (!candidateHex) return false;
  return timingSafeEqual(hexToBytes(candidateHex), hexToBytes(hashHex));
}

export interface JwtClaims {
  sub: number;
  email: string;
  role: 'admin' | 'member';
  tv: number;
  exp: number;
}

export async function signJwt(
  claims: Omit<JwtClaims, 'exp'>,
  secret: string,
  expiresInSeconds = 60 * 60 * 24 * 7
): Promise<string> {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      ...claims,
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds
    })
  );
  const data = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyJwt(token: string, secret: string): Promise<JwtClaims | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    const parsedHeader = JSON.parse(decoder.decode(fromBase64Url(header))) as { alg?: string };
    if (parsedHeader?.alg !== 'HS256') return null;

    const data = `${header}.${payload}`;
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(signature), encoder.encode(data));
    if (!ok) return null;

    const claims = JSON.parse(decoder.decode(fromBase64Url(payload))) as JwtClaims;
    if (!claims.sub || !claims.exp || claims.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export async function signImageProxyParams(
  imageUrl: string,
  secret: string,
  ttlSeconds = 3600
): Promise<{ exp: number; sig: string }> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(`img:${imageUrl}:${exp}`));
  return { exp, sig: toBase64Url(new Uint8Array(sigBuf)) };
}

export async function verifyImageProxyParams(
  imageUrl: string,
  expRaw: string,
  sig: string,
  secret: string
): Promise<boolean> {
  try {
    if (!/^\d+$/.test(expRaw)) return false;
    const exp = Number.parseInt(expRaw, 10);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
    if (!sig) return false;
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    return await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), encoder.encode(`img:${imageUrl}:${exp}`));
  } catch {
    return false;
  }
}

export async function signExternalImagesInHtml(html: string, secret: string): Promise<string> {
  if (!html || !/https:\/\//i.test(html)) return html;
  const imgSrcRe = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(https:\/\/[^"']+)\2/gi;
  const matches: Array<{ full: string; prefix: string; quote: string; url: string }> = [];
  for (const m of html.matchAll(imgSrcRe)) {
    matches.push({ full: m[0], prefix: m[1], quote: m[2], url: m[3] });
  }
  if (matches.length === 0) return html;
  const replacements = new Map<string, string>();
  await Promise.all(
    Array.from(new Set(matches.map((m) => m.url))).map(async (rawUrl) => {
      const decodedUrl = rawUrl.replace(/&amp;/gi, '&');
      const { exp, sig } = await signImageProxyParams(decodedUrl, secret, 3600);
      replacements.set(rawUrl, `/api/proxy/image?url=${encodeURIComponent(decodedUrl)}&exp=${exp}&sig=${encodeURIComponent(sig)}`);
    })
  );
  return html.replace(imgSrcRe, (_full, prefix: string, quote: string, url: string) => {
    const signed = replacements.get(url);
    return signed ? `${prefix}${quote}${signed}${quote}` : _full;
  });
}

export interface WsTicketClaims {
  typ: 'ws_ticket';
  uid: number;
  tv: number;
  exp: number;
  nonce: string;
}

export async function signWsTicket(
  userId: number,
  tokenVersion: number,
  secret: string,
  ttlSeconds = 30
): Promise<string> {
  const payload = toBase64Url(
    JSON.stringify({
      typ: 'ws_ticket',
      uid: userId,
      tv: tokenVersion,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      nonce: bytesToHex(crypto.getRandomValues(new Uint8Array(8)))
    } satisfies WsTicketClaims)
  );
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`ws:${payload}`));
  return `${payload}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyWsTicket(ticket: string, secret: string): Promise<WsTicketClaims | null> {
  try {
    const parts = ticket.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), encoder.encode(`ws:${payload}`));
    if (!ok) return null;
    const claims = JSON.parse(decoder.decode(fromBase64Url(payload))) as WsTicketClaims;
    return (
      claims?.typ === 'ws_ticket' &&
      Boolean(claims.uid) &&
      typeof claims.tv === 'number' &&
      Boolean(claims.exp) &&
      claims.exp >= Math.floor(Date.now() / 1000)
    )
      ? claims
      : null;
  } catch {
    return null;
  }
}

export const ENCRYPTED_SETTING_PREFIX = 'enc:v1:';
const KEK_SALT = encoder.encode('starrymail-settings-kek-salt-v1');
const KEK_INFO = encoder.encode('starrymail-d1-aes-gcm-v1');
const derivedKekCache = new Map<string, CryptoKey>();

async function deriveSettingAesKey(kekSecret: string): Promise<CryptoKey> {
  const cached = derivedKekCache.get(kekSecret);
  if (cached) return cached;
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(kekSecret), 'HKDF', false, [
    'deriveKey'
  ]);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: KEK_SALT, info: KEK_INFO },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  if (derivedKekCache.size >= 8) {
    const firstKey = derivedKekCache.keys().next().value;
    if (firstKey) derivedKekCache.delete(firstKey);
  }
  derivedKekCache.set(kekSecret, aesKey);
  return aesKey;
}

export async function encryptSettingValue(
  plaintext: string,
  kekSecret: string,
  settingKey: string
): Promise<string> {
  if (!plaintext) return '';
  if (!kekSecret) return plaintext;
  const aesKey = await deriveSettingAesKey(kekSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(`setting:${settingKey}`)
    },
    aesKey,
    encoder.encode(plaintext)
  );
  return `${ENCRYPTED_SETTING_PREFIX}${toBase64Url(iv)}:${toBase64Url(new Uint8Array(ct))}`;
}

export async function decryptSettingValue(
  stored: string,
  kekSecrets: string | string[],
  settingKey: string
): Promise<string> {
  if (!stored || !stored.startsWith(ENCRYPTED_SETTING_PREFIX)) {
    return stored;
  }
  const body = stored.slice(ENCRYPTED_SETTING_PREFIX.length);
  const sep = body.indexOf(':');
  if (sep <= 0) return '';
  const ivB64 = body.slice(0, sep);
  const ctB64 = body.slice(sep + 1);
  if (!ivB64 || !ctB64) return '';

  const candidates = (Array.isArray(kekSecrets) ? kekSecrets : [kekSecrets]).filter(Boolean);
  if (candidates.length === 0) return '';

  let iv: Uint8Array;
  let ct: Uint8Array;
  try {
    iv = fromBase64Url(ivB64);
    ct = fromBase64Url(ctB64);
  } catch {
    return '';
  }
  if (iv.byteLength !== 12 || ct.byteLength === 0) return '';
  const aad = encoder.encode(`setting:${settingKey}`);

  for (const secret of candidates) {
    try {
      const aesKey = await deriveSettingAesKey(secret);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: aad },
        aesKey,
        ct
      );
      return decoder.decode(plainBuf);
    } catch {
      // Try next KEK candidate (supports SETTINGS_KEK rotation from JWT_SECRET)
    }
  }
  console.warn(`[crypto] Failed to decrypt setting "${settingKey}" with available KEK candidates`);
  return '';
}
