import { useEffect, useRef } from 'react';
import { sanitizeHtmlBasic } from '@relay-mail/shared';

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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<ShadowRoot | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    if (!shadowRef.current) {
      shadowRef.current = el.attachShadow({ mode: 'open' });
    }
    const root = shadowRef.current;
    const textColor = forceOriginalCanvas ? '#0F172A' : isDark ? '#F1F5F9' : '#0F172A';
    const linkColor = isDark && !forceOriginalCanvas ? '#3B9EFF' : '#007AFF';
    const bgColor = forceOriginalCanvas ? '#FFFFFF' : 'transparent';

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
        width: 100%;
        color: ${textColor};
        font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
        font-size: 14px;
        line-height: 1.65;
        word-break: break-word;
      }
      .relay-shadow-root {
        background: ${bgColor};
        color: ${textColor};
        padding: ${forceOriginalCanvas ? '14px' : '0'};
        border-radius: ${forceOriginalCanvas ? '8px' : '0'};
        min-width: 100%;
        overflow-x: auto;
      }
      p { margin: 0 0 0.7em; }
      p:last-child { margin-bottom: 0; }
      a { color: ${linkColor}; text-decoration: none; }
      a:hover { text-decoration: underline; }
      img:not(table img) { max-width: 100%; height: auto; border-radius: 6px; }
      pre, code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 13px;
      }
      blockquote {
        margin: 0.6em 0;
        padding-left: 12px;
        border-left: 2px solid ${isDark && !forceOriginalCanvas ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.18)'};
        opacity: 0.85;
      }
    `;

    const wrapper = document.createElement('div');
    wrapper.className = 'relay-shadow-root';
    const clean = sanitizeHtmlBasic(html || '');
    const doc = new DOMParser().parseFromString(clean, 'text/html');

    for (const styleTag of doc.head.querySelectorAll('style')) {
      wrapper.appendChild(document.importNode(styleTag, true));
    }
    for (const node of [...doc.body.childNodes]) {
      wrapper.appendChild(document.importNode(node, true));
    }

    if (blockExternalImages) {
      for (const img of wrapper.querySelectorAll('img')) {
        const src = img.getAttribute('src') || '';
        if (/^https?:\/\//i.test(src)) {
          img.setAttribute('data-blocked-src', src);
          img.removeAttribute('src');
          img.setAttribute('alt', img.getAttribute('alt') || '[已拦截外链图片]');
          img.style.border = '1px dashed rgba(148,163,184,0.45)';
          img.style.padding = '4px 8px';
          img.style.fontSize = '11px';
        }
      }
    }

    root.replaceChildren(style, wrapper);
  }, [html, isDark, forceOriginalCanvas, blockExternalImages]);

  return <div ref={hostRef} className="w-full" />;
}
