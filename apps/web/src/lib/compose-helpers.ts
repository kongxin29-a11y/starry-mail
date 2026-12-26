export interface ComposerAttachmentItem {
  name: string;
  content: string;
}

export function parseEmailTags(raw: string): string[] {
  const matches = raw.match(/[^\s<>,;，；"'()]+@[^\s<>,;，；"'()]+\.[^\s<>,;，；"'()]+/g);
  if (!matches) return [];
  return Array.from(
    new Set(
      matches
        .map((s) => s.trim().toLowerCase())
        .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))
    )
  );
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function formatBodyToHtml(text: string, richMode = true): string {
  if (!richMode) {
    return `<div style="font-family: Inter, sans-serif; line-height: 1.65;">${escapeHtml(text).replace(/\n/g, '<br/>')}</div>`;
  }
  const lines = text.split('\n');
  const htmlLines: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const closeList = () => {
    if (listType === 'ul') htmlLines.push('</ul>');
    else if (listType === 'ol') htmlLines.push('</ol>');
    listType = null;
  };

  for (const rawLine of lines) {
    // Pass through intentional safe inline HTML tags inserted by rich toolbar (span, u, mark, div align, table, img, hr)
    const trimmed = rawLine.trim();
    if (
      /^<(u|s|mark|span|div|table|thead|tbody|tr|th|td|img|hr)\b/i.test(trimmed) ||
      /^<\/(u|s|mark|span|div|table|thead|tbody|tr|th|td)>$/i.test(trimmed)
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

    const escaped = escapeHtml(rawLine)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>')
      .replace(
        /`([^`]+?)`/g,
        '<code style="background:rgba(128,128,128,0.15);padding:1px 5px;border-radius:4px;">$1</code>'
      )
      .replace(
        /!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,
        '<img src="$2" alt="$1" style="max-width:100%;border-radius:8px;margin:6px 0;" />'
      )
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
        '<a href="$2" style="color:#007AFF;text-decoration:underline;">$1</a>'
      );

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
  return `<div style="font-family: Inter, sans-serif; line-height: 1.65;">${htmlLines.join('')}</div>`;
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
