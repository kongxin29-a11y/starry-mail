export function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeHtmlBasic(html: string): string {
  if (!html) return '';
  return html
    .replace(/<(script|iframe|object|embed|link|meta|base|frame|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|link|meta|base|frame|svg|math)[^>]*\/?>/gi, '')
    .replace(/\s(on[a-z]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/(href|src)\s*=\s*(["'])\s*data:\s*(?:text\/html|image\/svg\+xml)[^"']*\2/gi, '$1="#"');
}

export function buildSnippet(textBody: string, htmlBody: string, maxLength = 140): string {
  const clean = (textBody || '').replace(/\s+/g, ' ').trim() || stripHtml(htmlBody);
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength).trimEnd()}...`;
}

export function normalizeThreadKey(subject: string): string {
  let cleaned = (subject || '').trim();
  const prefixPattern = /^((re|fwd?|回复|转发)\s*[:：]\s*)+/i;
  while (prefixPattern.test(cleaned)) {
    cleaned = cleaned.replace(prefixPattern, '').trim();
  }
  return cleaned.toLowerCase() || '(no-subject)';
}

const CONTEXT_OTP_REGEX =
  /(?:验证码|校验码|动态码|安全码|confirmation\s*code|verification\s*code|security\s*code|one[-\s]*time\s*(?:password|passcode|pin|code)|passcode|otp|code)\s*(?:is|for|[:：]|为|是)?\s*[【\["'`:：]?\s*([0-9]{4,8}|[A-Z0-9]{6,8})\b/i;

const STANDALONE_6_DIGIT_REGEX = /(?:^|[\s:：(\[【])([0-9]{6})(?:$|[\s.,!?;:)\]】])/g;

export function extractOtpCode(subject: string, textBody: string, htmlBody: string): string | null {
  const plain = `${subject || ''}\n${textBody || ''}\n${stripHtml(htmlBody || '')}`.trim();
  if (!plain) return null;

  const contextual = plain.match(CONTEXT_OTP_REGEX);
  if (contextual?.[1]) {
    const candidate = contextual[1].trim();
    // Avoid picking pure letter words like "please" or calendar years 1990-2099 unless >4 digits
    if (/[0-9]/.test(candidate) && !/^(19|20)[0-9]{2}$/.test(candidate)) {
      return candidate;
    }
  }

  for (const match of plain.matchAll(STANDALONE_6_DIGIT_REGEX)) {
    const code = match[1];
    if (code && !/^(19|20)\d{4}$/.test(code)) {
      return code;
    }
  }

  return null;
}

export function normalizeEmailAddress(input: string): string {
  return input.trim().toLowerCase();
}

export function splitAddressParts(address: string): { localPart: string; domain: string } {
  const normalized = normalizeEmailAddress(address);
  const atIndex = normalized.lastIndexOf('@');
  if (atIndex <= 0) {
    return { localPart: normalized, domain: '' };
  }
  return {
    localPart: normalized.slice(0, atIndex),
    domain: normalized.slice(atIndex + 1)
  };
}

export function generateRandomPrefix(length = 8): string {
  const prefixes = ['dev', 'app', 'box', 'note', 'key', 'lab', 'hub', 'hubx'];
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const tag = prefixes[Math.floor(Math.random() * prefixes.length)];
  let suffix = '';
  for (let i = 0; i < Math.max(4, length - 4); i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${tag}.${suffix}`;
}
