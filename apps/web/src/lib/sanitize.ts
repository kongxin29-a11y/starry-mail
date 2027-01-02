import DOMPurify from 'dompurify';

const FORBIDDEN_STYLE_PATTERN = /(url\s*\(|image-set\s*\(|expression\s*\(|behavior\s*:|-moz-binding|@import|javascript:|vbscript:|data:|\\)/i;

let styleHookInstalled = false;
function ensureStyleHook(): void {
  if (styleHookInstalled) return;
  styleHookInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.hasAttribute && node.hasAttribute('style')) {
      const raw = (node.getAttribute('style') || '').replace(/\/\*[\s\S]*?\*\//g, '');
      const kept = raw
        .split(';')
        .map((s) => s.trim())
        .filter((decl) => {
          const idx = decl.indexOf(':');
          if (idx <= 0) return false;
          const prop = decl.slice(0, idx).trim().toLowerCase();
          const val = decl
            .slice(idx + 1)
            .replace(/!\s*important/gi, '')
            .trim()
            .toLowerCase();
          if (prop === 'position' && (val === 'fixed' || val === 'sticky')) return false;
          if (FORBIDDEN_STYLE_PATTERN.test(val)) return false;
          return true;
        });
      if (kept.length > 0) node.setAttribute('style', kept.join('; '));
      else node.removeAttribute('style');
    }
    if (node.tagName === 'A') {
      const href = (node.getAttribute('href') || '').trim();
      if (href && !/^(https?:|mailto:|tel:|#)/i.test(href)) {
        node.setAttribute('href', '#');
      }
      if (node.getAttribute('target')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
}

export function sanitizeMailHtml(html: string): string {
  ensureStyleHook();
  return DOMPurify.sanitize(html || '', {
    USE_PROFILES: { html: true },
    SANITIZE_NAMED_PROPS: true,
    FORBID_TAGS: [
      'style',
      'form',
      'input',
      'button',
      'select',
      'textarea',
      'meta',
      'link',
      'base',
      'iframe',
      'frame',
      'frameset',
      'object',
      'embed',
      'applet',
      'svg',
      'math',
      'video',
      'audio',
      'source',
      'track',
      'noscript',
      'template'
    ],
    FORBID_ATTR: [
      'srcset',
      'formaction',
      'srcdoc',
      'xlink:href',
      'ping',
      'background',
      'poster',
      'autofocus'
    ],
    ALLOW_UNKNOWN_PROTOCOLS: false
  });
}
