export function decodeBasicEntities(input: string): string {
  // Decode &amp; LAST so &amp;lt; never double-unescapes into <
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

export const LOCAL_PART_RE = /^[a-z0-9][a-z0-9._-]{0,62}$/;

export function isValidLocalPart(localPart: string): boolean {
  return LOCAL_PART_RE.test(localPart) && !localPart.endsWith('.') && !localPart.includes('..');
}

export function stripHtml(html: string): string {
  if (!html) return '';
  return decodeBasicEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

const DROP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'template',
  'noscript',
  'textarea',
  'title',
  'frame',
  'frameset',
  'applet',
  'noembed',
  'noframes',
  'xmp',
  'plaintext',
  'head'
]);

const SELF_CLOSING_DROP_TAGS = new Set(['svg', 'math']);
const NESTABLE_DROP_TAGS = new Set(['svg', 'math', 'template']);

const ALLOWED_HTML_TAGS = new Set([
  'a',
  'abbr',
  'b',
  'blockquote',
  'br',
  'caption',
  'code',
  'col',
  'colgroup',
  'dd',
  'del',
  'details',
  'div',
  'dl',
  'dt',
  'em',
  'figcaption',
  'figure',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'ins',
  'kbd',
  'li',
  'mark',
  'ol',
  'p',
  'pre',
  'q',
  's',
  'samp',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'summary',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'time',
  'tr',
  'u',
  'ul',
  'wbr'
]);

const VOID_HTML_TAGS = new Set(['br', 'col', 'embed', 'frame', 'hr', 'img', 'wbr']);

const GLOBAL_ALLOWED_ATTRS = new Set([
  'align',
  'bgcolor',
  'class',
  'color',
  'dir',
  'face',
  'height',
  'lang',
  'size',
  'style',
  'title',
  'valign',
  'width'
]);

const TAG_ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'rel', 'target']),
  blockquote: new Set(['cite']),
  col: new Set(['span', 'width']),
  colgroup: new Set(['span', 'width']),
  img: new Set(['alt', 'height', 'src', 'width']),
  li: new Set(['value']),
  ol: new Set(['reversed', 'start', 'type']),
  table: new Set(['align', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'width']),
  td: new Set(['align', 'bgcolor', 'colspan', 'height', 'rowspan', 'valign', 'width']),
  th: new Set(['align', 'bgcolor', 'colspan', 'height', 'rowspan', 'valign', 'width']),
  time: new Set(['datetime'])
};

const SAFE_CSS_PROPS = new Set([
  'align-content',
  'align-items',
  'align-self',
  'background',
  'background-color',
  'background-image',
  'background-position',
  'background-repeat',
  'background-size',
  'border',
  'border-bottom',
  'border-collapse',
  'border-color',
  'border-left',
  'border-radius',
  'border-right',
  'border-spacing',
  'border-style',
  'border-top',
  'border-width',
  'box-sizing',
  'clear',
  'color',
  'column-gap',
  'direction',
  'display',
  'flex',
  'flex-basis',
  'flex-direction',
  'flex-grow',
  'flex-shrink',
  'flex-wrap',
  'float',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'gap',
  'height',
  'justify-content',
  'letter-spacing',
  'line-height',
  'list-style-type',
  'margin',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'margin-top',
  'max-height',
  'max-width',
  'min-height',
  'min-width',
  'object-fit',
  'object-position',
  'opacity',
  'overflow',
  'overflow-x',
  'overflow-y',
  'padding',
  'padding-bottom',
  'padding-left',
  'padding-right',
  'padding-top',
  'row-gap',
  'table-layout',
  'text-align',
  'text-decoration',
  'text-indent',
  'text-transform',
  'vertical-align',
  'white-space',
  'width',
  'word-break',
  'word-wrap'
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  colon: ':',
  gt: '>',
  lt: '<',
  nbsp: ' ',
  newline: '\n',
  quot: '"',
  tab: '\t'
};

function decodeHtmlEntitiesBasic(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi, (match, body: string) => {
    const lower = body.toLowerCase();
    if (lower.startsWith('#x')) {
      const cp = Number.parseInt(lower.slice(2), 16);
      if (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff) {
        try {
          return String.fromCodePoint(cp);
        } catch {
          return match;
        }
      }
      return match;
    }
    if (lower.startsWith('#')) {
      const cp = Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff) {
        try {
          return String.fromCodePoint(cp);
        } catch {
          return match;
        }
      }
      return match;
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower) ? NAMED_ENTITIES[lower] : match;
  });
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeSignedProxyImageUrl(raw: string): boolean {
  const decoded = decodeHtmlEntitiesBasic(raw).replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!decoded) return false;
  try {
    const parsed = new URL(decoded, 'https://proxy.local');
    const sig = parsed.searchParams.get('sig') || '';
    const exp = parsed.searchParams.get('exp') || '';
    const target = parsed.searchParams.get('url') || '';
    return (
      parsed.pathname === '/api/proxy/image' &&
      Boolean(target) &&
      /^\d+$/.test(exp) &&
      /^[A-Za-z0-9_-]{32,128}$/.test(sig)
    );
  } catch {
    return false;
  }
}

function isSafeSignedProxyAttachmentUrl(raw: string): boolean {
  const decoded = decodeHtmlEntitiesBasic(raw).replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!decoded) return false;
  try {
    const parsed = new URL(decoded, 'https://proxy.local');
    const sig = parsed.searchParams.get('sig') || '';
    const exp = parsed.searchParams.get('exp') || '';
    const emailId = parsed.searchParams.get('emailId') || '';
    const attId = parsed.searchParams.get('attId') || '';
    return (
      parsed.pathname === '/api/proxy/attachment' &&
      /^\d+$/.test(emailId) &&
      Boolean(attId) &&
      /^\d+$/.test(exp) &&
      /^[A-Za-z0-9_-]{32,128}$/.test(sig)
    );
  } catch {
    return false;
  }
}

function isSafeStyleBgUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const compact = trimmed.replace(/\s+/g, '').toLowerCase();
  if (compact.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }
  if (compact.startsWith('//')) {
    try {
      const parsed = new URL(`https:${trimmed}`);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }
  if (compact.startsWith('/api/proxy/image?')) {
    return isSafeSignedProxyImageUrl(trimmed);
  }
  if (compact.startsWith('/api/proxy/attachment?')) {
    return isSafeSignedProxyAttachmentUrl(trimmed);
  }
  return false;
}

const CSS_URL_CALL_RE = /url\(\s*(?:'([^']*)'|"([^"]*)"|([^)'"\s]+))\s*\)/gi;

function sanitizeInlineStyle(raw: string): string {
  const decoded = decodeHtmlEntitiesBasic(raw);
  const out: string[] = [];
  for (const part of decoded.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    const cleanVal = val.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (!SAFE_CSS_PROPS.has(prop) || !cleanVal) continue;
    const valCheck = cleanVal.toLowerCase();
    const allowsSafeBgUrl = prop === 'background' || prop === 'background-image';
    let normalizedVal = cleanVal;

    if (allowsSafeBgUrl && valCheck.includes('url(')) {
      if (valCheck.includes('image-set(') || valCheck.includes('expression(') || valCheck.includes('\\')) {
        continue;
      }
      let allUrlsSafe = true;
      let matchCount = 0;
      const rewritten = cleanVal.replace(CSS_URL_CALL_RE, (_full, sq?: string, dq?: string, uq?: string) => {
        matchCount += 1;
        const rawUrl = (sq ?? dq ?? uq ?? '').trim();
        if (!isSafeStyleBgUrl(rawUrl)) {
          allUrlsSafe = false;
          return '';
        }
        const finalUrl = rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl;
        return `url('${finalUrl}')`;
      });
      if (!allUrlsSafe || matchCount === 0) continue;
      // Ensure no dangerous tokens remain outside url(...)
      const strippedCheck = rewritten.replace(CSS_URL_CALL_RE, '').toLowerCase();
      if (
        strippedCheck.includes('url(') ||
        strippedCheck.includes('image-set(') ||
        strippedCheck.includes('expression(') ||
        strippedCheck.includes('behavior') ||
        strippedCheck.includes('-moz-binding') ||
        strippedCheck.includes('@import') ||
        strippedCheck.includes('javascript:') ||
        strippedCheck.includes('vbscript:') ||
        strippedCheck.includes('data:') ||
        strippedCheck.includes('\\')
      ) {
        continue;
      }
      normalizedVal = rewritten;
    } else if (
      valCheck.includes('url(') ||
      valCheck.includes('image-set(') ||
      valCheck.includes('expression(') ||
      valCheck.includes('behavior') ||
      valCheck.includes('-moz-binding') ||
      valCheck.includes('@import') ||
      valCheck.includes('javascript:') ||
      valCheck.includes('vbscript:') ||
      valCheck.includes('data:') ||
      valCheck.includes('\\')
    ) {
      continue;
    }
    if (prop === 'opacity') {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(valCheck)) continue;
      const num = Number(valCheck);
      if (!Number.isFinite(num) || num <= 0.01 || num > 1) continue;
    }
    if (
      prop.startsWith('margin') &&
      /(?:-\d{3,}|-\d{2,}(?:em|rem)|-(?:[5-9]\d|\d{3,})%)/i.test(valCheck)
    ) {
      continue;
    }
    out.push(`${prop}:${normalizedVal}`);
  }
  return out.join(';');
}

function sanitizeUriAttr(attrName: string, rawValue: string): string | null {
  const decoded = decodeHtmlEntitiesBasic(rawValue).replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!decoded) return null;
  // Strip ASCII control characters and whitespace when checking scheme prefix
  const compact = decoded.replace(/\s+/g, '').toLowerCase();
  if (attrName === 'src') {
    if (compact.startsWith('http://') || compact.startsWith('https://') || compact.startsWith('cid:')) {
      return decoded;
    }
    if (compact.startsWith('//')) {
      return `https:${decoded}`;
    }
    if (compact.startsWith('/api/proxy/image?')) {
      return isSafeSignedProxyImageUrl(decoded) ? decoded : null;
    }
    if (compact.startsWith('/api/proxy/attachment?')) {
      return isSafeSignedProxyAttachmentUrl(decoded) ? decoded : null;
    }
    if (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[a-z0-9+/=]+$/i.test(compact)) {
      return decoded;
    }
    return null;
  }
  if (compact.startsWith('#')) {
    return decoded;
  }
  if (
    compact.startsWith('http://') ||
    compact.startsWith('https://') ||
    compact.startsWith('mailto:') ||
    compact.startsWith('tel:')
  ) {
    return decoded;
  }
  return attrName === 'href' ? '#' : null;
}

function isAttrNameChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code > 32 && ch !== '/' && ch !== '=' && ch !== '>' && ch !== '<' && ch !== '"' && ch !== "'";
}

function parseTagAttributes(rawAttrs: string): Array<[string, string | null]> {
  const attrs: Array<[string, string | null]> = [];
  let i = 0;
  const len = rawAttrs.length;
  while (i < len) {
    while (i < len && (rawAttrs.charCodeAt(i) <= 32 || rawAttrs[i] === '/')) i += 1;
    if (i >= len) break;
    const nameStart = i;
    while (i < len && isAttrNameChar(rawAttrs[i])) i += 1;
    if (i === nameStart) {
      i += 1;
      continue;
    }
    const name = rawAttrs.slice(nameStart, i).toLowerCase();
    while (i < len && rawAttrs.charCodeAt(i) <= 32) i += 1;
    if (rawAttrs[i] !== '=') {
      attrs.push([name, null]);
      continue;
    }
    i += 1;
    while (i < len && rawAttrs.charCodeAt(i) <= 32) i += 1;
    let value = '';
    if (i < len && (rawAttrs[i] === '"' || rawAttrs[i] === "'")) {
      const quote = rawAttrs[i];
      i += 1;
      const valStart = i;
      while (i < len && rawAttrs[i] !== quote) i += 1;
      value = rawAttrs.slice(valStart, i);
      if (i < len) i += 1;
    } else {
      const valStart = i;
      while (i < len && rawAttrs.charCodeAt(i) > 32 && rawAttrs[i] !== '>') i += 1;
      value = rawAttrs.slice(valStart, i);
    }
    attrs.push([name, value]);
  }
  return attrs;
}

function findTagClose(input: string, start: number): number {
  let quote: string | null = null;
  let afterEquals = false;
  let inUnquotedValue = false;
  for (let i = start; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      }
    } else if (inUnquotedValue) {
      if (ch === '>') return i;
      if (ch.charCodeAt(0) <= 32) inUnquotedValue = false;
    } else if (afterEquals) {
      if (ch === '"' || ch === "'") {
        quote = ch;
        afterEquals = false;
      } else if (ch === '>') {
        return i;
      } else if (ch.charCodeAt(0) > 32) {
        afterEquals = false;
        inUnquotedValue = true;
      }
    } else if (ch === '=') {
      afterEquals = true;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
}

export const MAX_HTML_BODY_CHARS = 512_000;
export const MAX_TEXT_BODY_CHARS = 256_000;

export function sanitizeHtmlBasic(html: string): string {
  if (!html) return '';
  const input = html.length > MAX_HTML_BODY_CHARS ? html.slice(0, MAX_HTML_BODY_CHARS) : html;
  const out: string[] = [];
  let i = 0;
  let dropTag: string | null = null;
  let dropDepth = 0;

  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      if (!dropTag) out.push(input.slice(i));
      break;
    }
    if (!dropTag && lt > i) {
      out.push(input.slice(i, lt));
    }

    // HTML comments
    if (input.startsWith('<!--', lt)) {
      const endComment = input.indexOf('-->', lt + 4);
      i = endComment === -1 ? input.length : endComment + 3;
      continue;
    }
    // Declarations / processing instructions
    if (input[lt + 1] === '!' || input[lt + 1] === '?') {
      const gt = input.indexOf('>', lt + 2);
      i = gt === -1 ? input.length : gt + 1;
      continue;
    }

    const isClosing = input[lt + 1] === '/';
    let cursor = isClosing ? lt + 2 : lt + 1;
    const nameStart = cursor;
    while (cursor < input.length && /[a-zA-Z0-9:-]/.test(input[cursor])) {
      cursor += 1;
    }
    const tagName = input.slice(nameStart, cursor).toLowerCase();
    const afterName = input[cursor];

    if (
      !tagName ||
      !/^[a-z]/.test(tagName) ||
      (afterName && afterName.charCodeAt(0) > 32 && afterName !== '>' && afterName !== '/')
    ) {
      if (!dropTag) out.push('&lt;');
      i = lt + 1;
      continue;
    }

    const gt = findTagClose(input, cursor);
    if (gt === -1) {
      // Unclosed tag reaching EOF: emit escaped remainder and stop to prevent O(n^2) re-scanning
      if (!dropTag) {
        out.push(input.slice(lt).replace(/</g, '&lt;'));
      }
      break;
    }

    const rawAttrs = input.slice(cursor, gt);
    const isVoid = VOID_HTML_TAGS.has(tagName);
    const isRawSelfClosing = !isClosing && rawAttrs.trimEnd().endsWith('/');

    if (dropTag) {
      if (tagName === dropTag) {
        if (isClosing) {
          dropDepth -= 1;
          if (dropDepth <= 0) {
            dropTag = null;
            dropDepth = 0;
          }
        } else if (NESTABLE_DROP_TAGS.has(dropTag) && !(SELF_CLOSING_DROP_TAGS.has(tagName) && isRawSelfClosing)) {
          dropDepth += 1;
        }
      }
      i = gt + 1;
      continue;
    }

    const selfClosing = !isClosing && (isRawSelfClosing || isVoid);

    if (!isClosing && DROP_CONTENT_TAGS.has(tagName)) {
      const honorsSelfClose = SELF_CLOSING_DROP_TAGS.has(tagName) && isRawSelfClosing;
      if (!isVoid && !honorsSelfClose) {
        dropTag = tagName;
        dropDepth = 1;
      }
      i = gt + 1;
      continue;
    }

    if (!ALLOWED_HTML_TAGS.has(tagName)) {
      i = gt + 1;
      continue;
    }

    if (isClosing) {
      if (!VOID_HTML_TAGS.has(tagName)) {
        out.push(`</${tagName}>`);
      }
      i = gt + 1;
      continue;
    }

    const tagAllowed = TAG_ALLOWED_ATTRS[tagName];
    const safeAttrs: string[] = [];
    let hasTarget = false;
    let hasRel = false;
    for (const [attrName, attrVal] of parseTagAttributes(rawAttrs)) {
      if (attrName.startsWith('on')) continue;
      if (!GLOBAL_ALLOWED_ATTRS.has(attrName) && !(tagAllowed && tagAllowed.has(attrName))) {
        continue;
      }
      if (attrVal === null) {
        if (attrName === 'reversed') safeAttrs.push(attrName);
        continue;
      }
      if (attrName === 'href' || attrName === 'src' || attrName === 'cite') {
        const cleanUri = sanitizeUriAttr(attrName, attrVal);
        if (cleanUri) safeAttrs.push(`${attrName}="${escapeAttrValue(cleanUri)}"`);
        continue;
      }
      if (attrName === 'style') {
        const cleanStyle = sanitizeInlineStyle(attrVal);
        if (cleanStyle) safeAttrs.push(`style="${escapeAttrValue(cleanStyle)}"`);
        continue;
      }
      if (attrName === 'target') {
        const targetVal = attrVal.trim().toLowerCase();
        if (targetVal === '_blank') {
          hasTarget = true;
          safeAttrs.push('target="_blank"');
        }
        continue;
      }
      if (attrName === 'rel') {
        hasRel = true;
        continue;
      }
      safeAttrs.push(`${attrName}="${escapeAttrValue(decodeHtmlEntitiesBasic(attrVal))}"`);
    }
    if (tagName === 'a' && (hasTarget || hasRel)) {
      safeAttrs.push('rel="noopener noreferrer"');
    }

    const attrStr = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
    out.push(selfClosing ? `<${tagName}${attrStr} />` : `<${tagName}${attrStr}>`);
    i = gt + 1;
  }

  return out.join('');
}

export function buildSnippet(textBody: string, htmlBody: string, maxLength = 140): string {
  const decodedText = (textBody || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  const clean = decodedText || stripHtml(htmlBody);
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
    if (code) {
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
