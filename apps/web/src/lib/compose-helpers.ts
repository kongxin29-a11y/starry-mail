import { sanitizeMailHtml } from './sanitize.ts';

export interface ComposerAttachmentItem {
  name: string;
  content: string;
}

const STRICT_EMAIL_TAG_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function parseEmailTags(raw: string): string[] {
  const result = new Set<string>();
  const segments = raw.split(/[,;，；\n]+/);
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    const angleMatches = Array.from(trimmed.matchAll(/<([^<>]+)>/g));
    if (angleMatches.length > 0) {
      for (const m of angleMatches) {
        const cleaned = m[1].trim().replace(/[.]+$/g, '').toLowerCase();
        if (cleaned && !cleaned.includes('..') && STRICT_EMAIL_TAG_RE.test(cleaned)) {
          result.add(cleaned);
        }
      }
      continue;
    }
    for (const token of trimmed.split(/[\s"'()]+/)) {
      const cleaned = token.trim().replace(/[.]+$/g, '').toLowerCase();
      if (!cleaned || cleaned.includes('..')) continue;
      if (STRICT_EMAIL_TAG_RE.test(cleaned)) {
        result.add(cleaned);
      }
    }
  }
  return Array.from(result);
}

export function hasInvalidEmailTokens(raw: string): boolean {
  const segments = raw.split(/[,;，；\n]+/);
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    const angleMatch = trimmed.match(/<([^<>]+)>/);
    if (angleMatch) {
      const cleaned = angleMatch[1].trim().replace(/[.]+$/g, '').toLowerCase();
      if (!cleaned || cleaned.includes('..') || !STRICT_EMAIL_TAG_RE.test(cleaned)) {
        return true;
      }
      continue;
    }
    for (const tok of trimmed.split(/\s+/)) {
      const cleaned = tok.trim().replace(/[.]+$/g, '').toLowerCase();
      if (!cleaned) continue;
      if (cleaned.includes('..') || !STRICT_EMAIL_TAG_RE.test(cleaned)) {
        return true;
      }
    }
  }
  return false;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(raw: string): string | null {
  try {
    const decoded = raw
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
    const parsed = new URL(decoded);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatBodyToHtml(text: string, richMode = true): string {
  if (!richMode) {
    return `<div style="font-family: 'Microsoft YaHei', '微软雅黑', sans-serif; line-height: 1.65;">${escapeHtml(text).replace(/\n/g, '<br/>')}</div>`;
  }
  const lines = text.split('\n');
  const htmlLines: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let inQuotedSection = false;

  const closeList = () => {
    if (listType === 'ul') htmlLines.push('</ul>');
    else if (listType === 'ol') htmlLines.push('</ol>');
    listType = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (
      /^-{3,}\s*(?:original message|forwarded message|原始邮件|转发邮件|原始郵件|轉寄郵件|元のメッセージ|転送メッセージ|원본 메일|전달된 메일|ursprüngliche nachricht|weitergeleitete nachricht|message d['’]origine|message transféré|mensaje original|mensaje reenviado)/i.test(
        trimmed
      )
    ) {
      inQuotedSection = true;
    }
    // Only allow safe toolbar HTML tags outside quoted untrusted content, and still sanitize the final HTML via DOMPurify
    if (
      !inQuotedSection &&
      (/^<(u|s|mark|span|div|table|thead|tbody|tr|th|td|img|hr)\b/i.test(trimmed) ||
        /^<\/(u|s|mark|span|div|table|thead|tbody|tr|th|td)>$/i.test(trimmed))
    ) {
      closeList();
      htmlLines.push(rawLine);
      continue;
    }
    if (trimmed === '---' || trimmed === '***') {
      closeList();
      htmlLines.push('<hr style="border:none;border-top:1px solid rgba(128,128,128,0.25);margin:12px 0;" />');
      continue;
    }

    // Parse Markdown images/links and safe inline toolbar HTML tags FIRST (via placeholders)
    // so mid-line tags like <u>, <s>, <mark>, <span> are preserved outside quoted untrusted content,
    // and final HTML is still sanitized via DOMPurify.
    const placeholders: string[] = [];
    const stash = (html: string) => {
      const token = `\u0000MD${placeholders.length}\u0000`;
      placeholders.push(html);
      return token;
    };
    const preprocessed = inQuotedSection
      ? rawLine
      : rawLine.replace(
          /<(?:\/?(?:u|s|mark|span|div|table|thead|tbody|tr|th|td)\b[^<>]*|(?:img|hr|br)\b[^<>]*\/?)>/gi,
          (tag) => stash(tag)
        );
    const escaped = escapeHtml(preprocessed)
      .replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_m, alt: string, url: string) => {
        const cleanUrl = safeHttpUrl(url);
        if (!cleanUrl) return alt;
        return stash(`<img src="${escapeHtml(cleanUrl)}" alt="${alt}" style="max-width:100%;border-radius:8px;margin:6px 0;" />`);
      })
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => {
        const cleanUrl = safeHttpUrl(url);
        if (!cleanUrl) return label;
        return stash(`<a href="${escapeHtml(cleanUrl)}" style="color:#007AFF;text-decoration:underline;">${label}</a>`);
      })
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>')
      .replace(
        /`([^`]+?)`/g,
        '<code style="background:rgba(128,128,128,0.15);padding:1px 5px;border-radius:4px;">$1</code>'
      )
      .replace(/\u0000MD(\d+)\u0000/g, (_m, idx: string) => placeholders[Number(idx)] || '');

    if (/^\s*[-*]\s+/.test(rawLine)) {
      if (listType !== 'ul') {
        closeList();
        htmlLines.push('<ul style="margin:6px 0;padding-left:20px;">');
        listType = 'ul';
      }
      htmlLines.push(`<li>${escaped.replace(/^\s*[-*]\s+/, '')}</li>`);
    } else if (/^\s*\d+\.\s+/.test(rawLine)) {
      if (listType !== 'ol') {
        closeList();
        htmlLines.push('<ol style="margin:6px 0;padding-left:20px;">');
        listType = 'ol';
      }
      htmlLines.push(`<li>${escaped.replace(/^\s*\d+\.\s+/, '')}</li>`);
    } else {
      closeList();
      if (/^\s*&gt;\s?/.test(escaped)) {
        htmlLines.push(
          `<blockquote style="margin:6px 0;padding:4px 12px;border-left:3px solid #007AFF;color:#64748B;">${escaped.replace(/^\s*&gt;\s?/, '')}</blockquote>`
        );
      } else {
        htmlLines.push(`${escaped}<br/>`);
      }
    }
  }
  closeList();
  return sanitizeMailHtml(`<div style="font-family: 'Microsoft YaHei', '微软雅黑', sans-serif; line-height: 1.65;">${htmlLines.join('')}</div>`);
}

export async function readFilesAsAttachments(files: File[] | FileList | null): Promise<ComposerAttachmentItem[]> {
  if (!files) return [];
  const fileArr = Array.isArray(files) ? files : Array.from(files);
  const loaded: ComposerAttachmentItem[] = [];
  for (const file of fileArr) {
    const base64 = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.includes(',') ? result.split(',')[1] : result);
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    if (base64) {
      loaded.push({ name: file.name, content: base64 });
    }
  }
  return loaded;
}

export function applyMarkdownMarkup(
  el: HTMLTextAreaElement | null,
  bodyText: string,
  setBodyText: (next: string) => void,
  prefix: string,
  suffix = '',
  placeholder = ''
): void {
  if (!el) {
    setBodyText(`${bodyText}${prefix}${placeholder}${suffix}`);
    return;
  }
  const start = el.selectionStart ?? bodyText.length;
  const end = el.selectionEnd ?? bodyText.length;
  const selected = bodyText.slice(start, end) || placeholder;
  const next = `${bodyText.slice(0, start)}${prefix}${selected}${suffix}${bodyText.slice(end)}`;
  setBodyText(next);
  window.setTimeout(() => {
    el.focus();
    el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
  }, 0);
}
