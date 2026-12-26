import { useMemo } from 'react';
import { sanitizeMailHtml } from '../lib/sanitize.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

interface ShadowHtmlProps {
  html: string;
  isDark: boolean;
  forceOriginalCanvas?: boolean;
  blockExternalImages?: boolean;
}

export function ShadowHtml({
  html,
  isDark,
  forceOriginalCanvas = false,
  blockExternalImages = false
}: ShadowHtmlProps) {
  const { lang } = useI18n();

  const srcDoc = useMemo(() => {
    const textColor = forceOriginalCanvas ? '#0F172A' : isDark ? '#F1F5F9' : '#0F172A';
    const linkColor = isDark && !forceOriginalCanvas ? '#3B9EFF' : '#007AFF';
    const bgColor = forceOriginalCanvas ? '#FFFFFF' : 'transparent';
    const borderColor = isDark && !forceOriginalCanvas ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.18)';

    const clean = sanitizeMailHtml(html || '');
    const doc = new DOMParser().parseFromString(clean, 'text/html');

    for (const img of doc.querySelectorAll('img')) {
      const src = img.getAttribute('src') || '';
      if (/^https?:\/\//i.test(src)) {
        if (blockExternalImages) {
          img.setAttribute('data-blocked-src', src);
          img.removeAttribute('src');
          img.setAttribute(
            'alt',
            img.getAttribute('alt') ||
              tr(lang, {
                zh: '[已拦截外链图片]',
                'zh-TW': '[已攔截外鏈圖片]',
                en: '[External image blocked]',
                ja: '[外部画像をブロックしました]',
                ko: '[외부 이미지 차단됨]',
                de: '[Externes Bild blockiert]',
                fr: '[Image externe bloquée]',
                es: '[Imagen externa bloqueada]'
              })
          );
        } else {
          img.setAttribute('src', `/api/proxy/image?url=${encodeURIComponent(src)}`);
          img.setAttribute('referrerpolicy', 'no-referrer');
        }
      }
    }

    for (const a of doc.querySelectorAll('a')) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }

    const headStyles = Array.from(doc.head.querySelectorAll('style'))
      .map((s) => s.outerHTML)
      .join('\n');

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body {
    margin: 0;
    padding: ${forceOriginalCanvas ? '14px' : '2px 0'};
    background: ${bgColor};
    color: ${textColor};
    font-family: "Microsoft YaHei", "微软雅黑", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-size: 14px;
    line-height: 1.65;
    word-break: break-word;
    overflow-x: auto;
  }
  p { margin: 0 0 0.7em; }
  p:last-child { margin-bottom: 0; }
  a { color: ${linkColor}; text-decoration: none; }
  a:hover { text-decoration: underline; }
  img:not(table img) { max-width: 100%; height: auto; border-radius: 6px; }
  pre, code {
    font-family: "Microsoft YaHei", "微软雅黑", sans-serif !important;
    font-size: 13px;
  }
  blockquote {
    margin: 0.6em 0;
    padding-left: 12px;
    border-left: 2px solid ${borderColor};
    opacity: 0.85;
  }
</style>
${headStyles}
</head>
<body>${doc.body.innerHTML}</body>
</html>`;
  }, [html, isDark, forceOriginalCanvas, blockExternalImages, lang]);

  return (
    <iframe
      title="Email content"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      className="min-h-[240px] w-full border-0 bg-transparent"
      referrerPolicy="no-referrer"
    />
  );
}
