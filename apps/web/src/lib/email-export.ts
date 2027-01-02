import type { EmailRecord } from '@starry-mail/shared';
import { formatFullDateTime } from './format.ts';
import { tr, type AppLang } from './i18n.tsx';
import { sanitizeMailHtml } from './sanitize.ts';

function escapeExportHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildExportContext(
  email: EmailRecord,
  lang: AppLang,
  noSubjectLabel: string,
  blockExternalImages: boolean
) {
  const safeTitle = (email.subject || `email-${email.id}`).replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
  const fromDisplay = email.fromName ? `${email.fromName} <${email.fromAddress}>` : email.fromAddress;
  const metaHtml = `<div style="font-family:'Microsoft YaHei','微软雅黑',sans-serif;font-size:13px;color:#334155;border-bottom:1px solid #cbd5e1;padding-bottom:12px;margin-bottom:16px;">
    <h2 style="margin:0 0 8px;color:#0f172a;font-size:18px;">${escapeExportHtml(email.subject || noSubjectLabel)}</h2>
    <div><strong>From:</strong> ${escapeExportHtml(fromDisplay)}</div>
    <div><strong>Date:</strong> ${escapeExportHtml(formatFullDateTime(email.createdAt, lang))}</div>
  </div>`;

  const buildBodyHtml = (forOfflineWord: boolean) => {
    if (!email.htmlBody) {
      return `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeExportHtml(email.textBody || email.snippet || '')}</pre>`;
    }
    const sanitized = sanitizeMailHtml(email.htmlBody);
    const doc = new DOMParser().parseFromString(sanitized, 'text/html');
    doc.querySelectorAll('img').forEach((img) => {
      const src = (img.getAttribute('src') || '').trim();
      const isProxy = src.startsWith('/api/proxy/image?');
      const isRemote = /^(https?:)?\/\//i.test(src) || isProxy;
      if (blockExternalImages && isRemote) {
        const placeholder = doc.createElement('span');
        placeholder.setAttribute('style', 'color:#64748b;font-size:12px;');
        placeholder.textContent = tr(lang, {
          zh: '[已拦截外链图片]',
          'zh-TW': '[已攔截外連圖片]',
          en: '[External image blocked]',
          ja: '[外部画像をブロック]',
          ko: '[외부 이미지 차단됨]',
          de: '[Externes Bild blockiert]',
          fr: '[Image externe bloquée]',
          es: '[Imagen externa bloqueada]'
        });
        img.replaceWith(placeholder);
        return;
      }
      if (forOfflineWord && isProxy) {
        try {
          const qs = src.split('?')[1] || '';
          const orig = new URLSearchParams(qs).get('url');
          if (orig && /^https?:\/\//i.test(orig)) {
            img.setAttribute('src', orig);
          }
        } catch {
          // ignore malformed proxy query
        }
      } else if (!forOfflineWord && /^(https?:)?\/\//i.test(src)) {
        // PDF export runs under app CSP (img-src 'self' data: blob:); drop unproxied remote images
        img.remove();
      }
    });
    doc
      .querySelectorAll('video, audio, source, track, iframe, object, embed, form, input, button')
      .forEach((el) => el.remove());
    doc.querySelectorAll('[style]').forEach((el) => {
      const st = el.getAttribute('style') || '';
      if (/url\s*\(/i.test(st)) {
        el.setAttribute('style', st.replace(/background(-image)?\s*:[^;]*url\s*\([^)]*\)[^;]*/gi, ''));
      }
    });
    return doc.body.innerHTML;
  };

  return { safeTitle, metaHtml, buildBodyHtml };
}

export function exportEmailAsWord(
  email: EmailRecord,
  lang: AppLang,
  noSubjectLabel: string,
  blockExternalImages: boolean
): void {
  const { safeTitle, metaHtml, buildBodyHtml } = buildExportContext(
    email,
    lang,
    noSubjectLabel,
    blockExternalImages
  );
  const bodyHtml = buildBodyHtml(true);
  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${escapeExportHtml(safeTitle)}</title></head><body>${metaHtml}${bodyHtml}</body></html>`;
  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle}.doc`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportEmailAsPdf(
  email: EmailRecord,
  lang: AppLang,
  noSubjectLabel: string,
  blockExternalImages: boolean
): Promise<void> {
  const { safeTitle, metaHtml, buildBodyHtml } = buildExportContext(
    email,
    lang,
    noSubjectLabel,
    blockExternalImages
  );
  const bodyHtml = buildBodyHtml(false);
  const { default: html2pdf } = await import('html2pdf.js');
  const box = document.createElement('div');
  box.style.cssText =
    'padding:24px;color:#0f172a;font-family:"Microsoft YaHei","微软雅黑",sans-serif;max-width:780px;';
  box.innerHTML = `${metaHtml}${bodyHtml}`;
  await html2pdf()
    .set({ filename: `${safeTitle}.pdf`, margin: 10, html2canvas: { scale: 2, useCORS: false } })
    .from(box)
    .save();
}
