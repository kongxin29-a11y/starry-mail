import DOMPurify from 'dompurify';

export function sanitizeMailHtml(html: string): string {
  return DOMPurify.sanitize(html || '', {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'meta', 'link', 'base', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['srcset', 'formaction', 'srcdoc', 'xlink:href'],
    ALLOW_UNKNOWN_PROTOCOLS: false
  });
}
