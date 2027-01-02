import { useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeMailHtml } from '../lib/sanitize.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

interface ShadowHtmlProps {
  html: string;
  isDark: boolean;
  blockExternalImages?: boolean;
  disableProxy?: boolean;
  heightPx?: number | null;
  resizing?: boolean;
}

export function ShadowHtml({
  html,
  isDark,
  blockExternalImages = false,
  disableProxy = false,
  heightPx = null,
  resizing = false
}: ShadowHtmlProps) {
  const { lang } = useI18n();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const measurerHostRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [autoHeightPx, setAutoHeightPx] = useState<number | null>(null);

  const prepared = useMemo(() => {
    const clean = sanitizeMailHtml(html || '');
    const doc = new DOMParser().parseFromString(clean, 'text/html');

    for (const img of doc.querySelectorAll('img')) {
      const rawSrc = (img.getAttribute('src') || '').trim();
      const src = rawSrc.startsWith('//') ? `https:${rawSrc}` : rawSrc;
      const isSignedProxy = src.startsWith('/api/proxy/image?');
      if (/^https?:\/\//i.test(src) || isSignedProxy) {
        if (blockExternalImages) {
          img.removeAttribute('src');
          img.setAttribute(
            'alt',
            img.getAttribute('alt') ||
              tr(lang, {
                zh: '[已拦截外链图片]',
                'zh-TW': '[已攔截外連圖片]',
                en: '[External image blocked]',
                ja: '[外部画像をブロックしました]',
                ko: '[외부 이미지 차단됨]',
                de: '[Externes Bild blockiert]',
                fr: '[Image externe bloquée]',
                es: '[Imagen externa bloqueada]'
              })
          );
        } else if (isSignedProxy) {
          img.setAttribute('referrerpolicy', 'no-referrer');
        } else if (disableProxy && /^https?:\/\//i.test(src)) {
          // Local composer preview has no server-side HMAC proxy signature; avoid guaranteed 401 requests
          img.removeAttribute('src');
          img.setAttribute('alt', img.getAttribute('alt') || '[External image]');
        } else if (/^https:\/\//i.test(src)) {
          img.removeAttribute('src');
          img.setAttribute('alt', img.getAttribute('alt') || '[External image]');
        } else {
          img.removeAttribute('src');
        }
      }
    }

    doc.querySelectorAll('video, audio, source, track, iframe, object, embed, form').forEach((el) => el.remove());
    doc.querySelectorAll('[poster]').forEach((el) => el.removeAttribute('poster'));
    doc.querySelectorAll('[style]').forEach((el) => {
      const st = el.getAttribute('style') || '';
      const cleaned = st
        .replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static')
        .replace(/background(-image)?\s*:[^;]*url\s*\([^)]*\)[^;]*/gi, '');
      if (cleaned.trim()) el.setAttribute('style', cleaned);
      else el.removeAttribute('style');
    });

    for (const a of doc.querySelectorAll('a')) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }

    // Build an inert measurement-only HTML fragment with zero external or same-origin network requests
    const measureDoc = new DOMParser().parseFromString(doc.body.innerHTML, 'text/html');
    for (const img of measureDoc.querySelectorAll('img')) {
      img.removeAttribute('src');
      img.removeAttribute('srcset');
      img.setAttribute(
        'src',
        "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>"
      );
    }
    for (const el of measureDoc.querySelectorAll('[id], [name], [tabindex]')) {
      el.removeAttribute('id');
      el.removeAttribute('name');
      el.removeAttribute('tabindex');
    }
    for (const a of measureDoc.querySelectorAll('a')) {
      a.removeAttribute('href');
    }

    return {
      bodyHtml: doc.body.innerHTML,
      measureBodyHtml: measureDoc.body.innerHTML
    };
  }, [html, blockExternalImages, disableProxy, lang]);

  const baseCss = useMemo(() => {
    const textColor = isDark ? '#F1F5F9' : '#0F172A';
    const linkColor = isDark ? '#3B9EFF' : '#007AFF';
    const bgColor = 'transparent';
    const borderColor = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.18)';

    return `
  html, body, .sm-measure-root {
    margin: 0;
    padding: 2px 0;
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
  }`;
  }, [isDark]);

  const srcDoc = useMemo(() => {
    return `<!doctype html>
<html style="color-scheme: ${isDark ? 'dark' : 'light'};">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root {
    color-scheme: ${isDark ? 'dark' : 'light'};
  }
  ${baseCss}
</style>
<style id="sm-scrollbar-reset">
  html, body, * {
    scrollbar-width: none;
    -ms-overflow-style: none;
  }
  *::-webkit-scrollbar,
  html::-webkit-scrollbar,
  body::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
  }
</style>
</head>
<body>${prepared.bodyHtml}</body>
</html>`;
  }, [prepared, baseCss, isDark]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    setContainerWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const nextW = Math.round(entries[0]?.contentRect?.width || el.getBoundingClientRect().width);
      if (nextW > 0) setContainerWidth(nextW);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (heightPx !== null) return;
    const host = measurerHostRef.current;
    if (!host) return;
    if (!shadowRootRef.current) {
      shadowRootRef.current = host.shadowRoot || host.attachShadow({ mode: 'open' });
    }
    const root = shadowRootRef.current;
    root.innerHTML = `<style>${baseCss}</style><div class="sm-measure-root">${prepared.measureBodyHtml}</div>`;

    const measureEl = root.querySelector('.sm-measure-root') as HTMLElement | null;
    if (!measureEl) return;

    const updateHeight = () => {
      const raw = Math.ceil(measureEl.scrollHeight || measureEl.getBoundingClientRect().height || 0);
      if (raw > 0) {
        setAutoHeightPx(Math.min(6000, Math.max(120, raw + 12)));
      }
    };

    updateHeight();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateHeight());
      ro.observe(measureEl);
    }

    return () => {
      ro?.disconnect();
    };
  }, [prepared, baseCss, containerWidth, heightPx]);

  const effectiveHeight = heightPx ?? autoHeightPx ?? 240;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <div
        ref={measurerHostRef}
        aria-hidden="true"
        style={{ width: containerWidth > 0 ? `${containerWidth}px` : '100%' }}
        className="pointer-events-none invisible fixed -left-[99999px] top-0"
      />
      <iframe
        title={tr(lang, {
          zh: '邮件正文',
          'zh-TW': '郵件內文',
          en: 'Email content',
          ja: 'メール本文',
          ko: '이메일 본문',
          de: 'E-Mail-Inhalt',
          fr: 'Contenu de l’e-mail',
          es: 'Contenido del correo'
        })}
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcDoc}
        style={{
          colorScheme: isDark ? 'dark' : 'light',
          height: `${effectiveHeight}px`,
          ...(resizing ? { pointerEvents: 'none' } : {})
        }}
        className="block w-full rounded-xl border-0 bg-transparent"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
