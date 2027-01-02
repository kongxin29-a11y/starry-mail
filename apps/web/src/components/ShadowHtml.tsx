import { useEffect, useMemo, useRef, useState } from 'react';
import type { EmailTranslationPair } from '@starry-mail/shared';
import { sanitizeMailHtml } from '../lib/sanitize.ts';
import { tr, useI18n } from '../lib/i18n.tsx';

function normalizeTextWs(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function normalizeMatchKey(s: string): string {
  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:)\]}])/g, '$1')
    .replace(/([(\[{])\s+/g, '$1')
    .trim();
}

function buildTranslationLookup(pairs: EmailTranslationPair[]): Map<string, string> {
  const exactMap = new Map<string, string>();
  const addPair = (src: string, tgt: string) => {
    const s = normalizeMatchKey(src);
    const t = normalizeTextWs(tgt);
    if (!s || !t || s === normalizeMatchKey(t)) return;
    if (!exactMap.has(s)) exactMap.set(s, t);
  };

  for (const pair of pairs) {
    addPair(pair.source, pair.target);
    // Split separator-joined footer links like "Help · Privacy" -> "帮助 · 隐私"
    for (const sep of [' · ', ' | ', ' • ', '·']) {
      if (pair.source.includes(sep) && pair.target.includes(sep)) {
        const sParts = pair.source.split(sep).map((p) => p.trim());
        const tParts = pair.target.split(sep).map((p) => p.trim());
        if (sParts.length === tParts.length && sParts.length > 1) {
          sParts.forEach((sp, idx) => addPair(sp, tParts[idx]));
        }
      }
    }
    // Also map individual sentences when source & target split into equal sentence counts
    const sSentences = pair.source.split(/(?<=[.!?])\s+/).map((p) => p.trim()).filter(Boolean);
    const tSentences = pair.target.split(/(?<=[。！？.!?])\s*/).map((p) => p.trim()).filter(Boolean);
    if (sSentences.length > 1 && sSentences.length === tSentences.length) {
      sSentences.forEach((ss, idx) => addPair(ss, tSentences[idx]));
    }
  }
  return exactMap;
}

const SKIP_TRANSLATE_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'PRE', 'CODE']);
const BLOCK_MATCH_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,td,th,a,button,span,div';
const HAS_BLOCK_CHILD_SELECTOR = 'table,tr,td,th,div,p,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote,section,article';

function isSkippableTextNode(node: Text): boolean {
  let parent: HTMLElement | null = node.parentElement;
  while (parent) {
    if (SKIP_TRANSLATE_TAGS.has(parent.tagName)) return true;
    parent = parent.parentElement;
  }
  const trimmed = normalizeTextWs(node.nodeValue || '');
  if (!trimmed) return true;
  // Skip bare URLs, email addresses, numbers, punctuation-only strings
  if (/^(https?:\/\/\S+|[\w.+-]+@[\w.-]+\.\w+|[\d\s\-:+/.·•,|()[\]{}]+)$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function replacePreservingEdges(original: string, translated: string): string {
  const leading = original.match(/^\s*/)?.[0] || '';
  const trailing = original.match(/\s*$/)?.[0] || '';
  return `${leading}${translated}${trailing}`;
}

export function extractTranslatableSegments(html: string): string[] {
  if (!html || typeof DOMParser === 'undefined') return [];
  const clean = sanitizeMailHtml(html);
  const doc = new DOMParser().parseFromString(clean, 'text/html');
  const seen = new Set<string>();
  const out: string[] = [];

  const pushText = (raw: string | null | undefined) => {
    const t = normalizeMatchKey(raw || '');
    if (!t || t.length < 2) return;
    // Skip bare URLs, email addresses, pure numbers, punctuation-only strings
    if (/^(https?:\/\/\S+|[\w.+-]+@[\w.-]+\.\w+|[\d\s\-:+/.·•,|()[\]{}]+)$/i.test(t)) return;
    if (seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };

  // Collect leaf block texts first (matches buttons, headings, paragraphs, links cleanly)
  const blocks = Array.from(doc.body.querySelectorAll(BLOCK_MATCH_SELECTOR));
  for (const el of blocks) {
    if (el.querySelector(HAS_BLOCK_CHILD_SELECTOR)) continue;
    if (el.tagName === 'IMG') continue;
    let skip = false;
    let parent: HTMLElement | null = el as HTMLElement;
    while (parent) {
      if (SKIP_TRANSLATE_TAGS.has(parent.tagName)) {
        skip = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (skip) continue;
    // If block contains <br>, extract each visual line individually so mixed-link lines translate 1:1
    if (el.querySelector('br')) {
      let buf = '';
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === 'BR') {
          if (buf.trim().length <= 420) pushText(buf);
          buf = '';
        } else {
          buf += child.textContent || '';
        }
      }
      if (buf.trim().length <= 420) pushText(buf);
    } else {
      const text = el.textContent || '';
      if (text.trim().length <= 420) {
        pushText(text);
      }
    }
    if (out.length >= 48) return out;
  }

  // Also grab any standalone text nodes outside blocks
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node && out.length < 48) {
    const tNode = node as Text;
    if (!isSkippableTextNode(tNode)) {
      const parentText = normalizeMatchKey(tNode.parentElement?.textContent || '');
      if (!seen.has(parentText)) {
        pushText(tNode.nodeValue);
      }
    }
    node = walker.nextNode();
  }

  return out;
}

function applyTranslationsToDoc(doc: Document, pairs: EmailTranslationPair[]): void {
  const exactMap = buildTranslationLookup(pairs);
  if (exactMap.size === 0) return;

  const replacedNodes = new WeakSet<Node>();
  const deferredLinkBlocks: Array<{ el: Element; hit: string }> = [];

  // Pass 1: Leaf/inline block exact match (keeps buttons, links, styles, and <br> layout intact)
  const blocks = Array.from(doc.body.querySelectorAll(BLOCK_MATCH_SELECTOR));
  for (const el of blocks) {
    if (el.querySelector(HAS_BLOCK_CHILD_SELECTOR)) continue;
    const text = normalizeMatchKey(el.textContent || '');
    if (!text) continue;
    const hit = exactMap.get(text);
    if (!hit) continue;

    // Collect direct/descendant text nodes inside this block
    const textNodes: Text[] = [];
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      const tNode = current as Text;
      if (!isSkippableTextNode(tNode)) textNodes.push(tNode);
      current = walker.nextNode();
    }
    if (textNodes.length === 0) continue;

    const hasEmbeddedLink = el.tagName !== 'A' && Boolean(el.querySelector('a'));
    if (hasEmbeddedLink) {
      if (!el.querySelector('img')) {
        deferredLinkBlocks.push({ el, hit });
      }
      continue;
    }

    if (textNodes.length === 1) {
      textNodes[0].nodeValue = replacePreservingEdges(textNodes[0].nodeValue || '', hit);
      replacedNodes.add(textNodes[0]);
    } else if (!el.querySelector('img')) {
      textNodes[0].nodeValue = replacePreservingEdges(textNodes[0].nodeValue || '', hit);
      replacedNodes.add(textNodes[0]);
      for (let i = 1; i < textNodes.length; i += 1) {
        textNodes[i].nodeValue = '';
        replacedNodes.add(textNodes[i]);
      }
    }
  }

  // Pass 2: Individual text-node exact match (handles inline links, labels, footer segments)
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const tNode = node as Text;
    if (!replacedNodes.has(tNode) && !isSkippableTextNode(tNode)) {
      const raw = tNode.nodeValue || '';
      const norm = normalizeMatchKey(raw);
      const hit = exactMap.get(norm);
      if (hit) {
        tNode.nodeValue = replacePreservingEdges(raw, hit);
        replacedNodes.add(tNode);
      }
    }
    node = walker.nextNode();
  }

  // Pass 3: Handle <br>-separated lines and mixed-sentence blocks with inline links
  // (e.g. "If you didn't request...<br>Need a hand? Contact <a>Anthropic Support</a>.")
  const collectTextNodesFromList = (nodes: Node[], includePunctuation = false): Text[] => {
    const res: Text[] = [];
    for (const root of nodes) {
      if (root.nodeType === Node.TEXT_NODE) {
        const tn = root as Text;
        const raw = tn.nodeValue || '';
        const keepPunct = includePunctuation && raw.trim().length > 0 && !isInsideSkippedTag(tn);
        if (!isSkippableTextNode(tn) || keepPunct) res.push(tn);
      } else if (root.nodeType === Node.ELEMENT_NODE) {
        const w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let cur = w.nextNode();
        while (cur) {
          const tn = cur as Text;
          const raw = tn.nodeValue || '';
          const keepPunct = includePunctuation && raw.trim().length > 0 && !isInsideSkippedTag(tn);
          if (!isSkippableTextNode(tn) || keepPunct) res.push(tn);
          cur = w.nextNode();
        }
      }
    }
    return res;
  };

  const isInsideSkippedTag = (node: Text): boolean => {
    let parent: HTMLElement | null = node.parentElement;
    while (parent) {
      if (SKIP_TRANSLATE_TAGS.has(parent.tagName)) return true;
      parent = parent.parentElement;
    }
    return false;
  };

  for (const el of blocks) {
    if (el.querySelector(HAS_BLOCK_CHILD_SELECTOR) || el.querySelector('img') || !el.querySelector('br')) {
      continue;
    }
    const groups: Node[][] = [[]];
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName === 'BR') {
        groups.push([]);
      } else {
        groups[groups.length - 1].push(child);
      }
    }
    for (const group of groups) {
      if (group.length === 0) continue;
      const lineText = normalizeMatchKey(group.map((n) => n.textContent || '').join(''));
      const hit = exactMap.get(lineText);
      if (!hit) continue;
      const textNodes = collectTextNodesFromList(group);
      if (textNodes.length === 0 || textNodes.some((tn) => replacedNodes.has(tn))) continue;
      const allLineNodes = collectTextNodesFromList(group, true);
      textNodes[0].nodeValue = replacePreservingEdges(textNodes[0].nodeValue || '', hit);
      replacedNodes.add(textNodes[0]);
      for (const tn of allLineNodes) {
        if (tn !== textNodes[0]) {
          tn.nodeValue = '';
          replacedNodes.add(tn);
        }
      }
    }
  }

  for (const { el, hit } of deferredLinkBlocks) {
    const textNodes = collectTextNodesFromList(Array.from(el.childNodes));
    if (textNodes.length === 0 || textNodes.some((tn) => replacedNodes.has(tn))) continue;
    const allLineNodes = collectTextNodesFromList(Array.from(el.childNodes), true);
    const links = el.querySelectorAll('a');
    if (links.length === 1) {
      const anchor = links[0];
      const anchorText = normalizeTextWs(anchor.textContent || '');
      const fullText = normalizeTextWs(el.textContent || '');
      // Keep the anchor clickable when it wraps most of the block; otherwise replace text nodes cleanly
      if (anchorText && fullText && anchorText.length >= fullText.length * 0.6) {
        allLineNodes.forEach((tn) => {
          tn.nodeValue = '';
          replacedNodes.add(tn);
        });
        anchor.textContent = hit;
      } else {
        textNodes[0].nodeValue = replacePreservingEdges(textNodes[0].nodeValue || '', hit);
        replacedNodes.add(textNodes[0]);
        for (const tn of allLineNodes) {
          if (tn !== textNodes[0]) {
            tn.nodeValue = '';
            replacedNodes.add(tn);
          }
        }
      }
    }
  }
}

interface ShadowHtmlProps {
  html: string;
  isDark: boolean;
  blockExternalImages?: boolean;
  disableProxy?: boolean;
  heightPx?: number | null;
  resizing?: boolean;
  translationPairs?: EmailTranslationPair[] | null;
}

function parseCssColorToLuminance(raw: string): number | null {
  const c = raw.trim().toLowerCase().replace(/\s*!important\s*$/, '');
  if (!c) return null;
  const named: Record<string, [number, number, number]> = {
    black: [0, 0, 0],
    windowtext: [0, 0, 0],
    charcoal: [54, 69, 79],
    navy: [0, 0, 128],
    darkblue: [0, 0, 139],
    darkgreen: [0, 100, 0],
    maroon: [128, 0, 0],
    midnightblue: [25, 25, 112],
    dimgray: [105, 105, 105],
    dimgrey: [105, 105, 105]
  };
  let rgb: [number, number, number] | null = named[c] || null;
  if (!rgb) {
    const hex3 = c.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    if (hex3) {
      rgb = [
        Number.parseInt(hex3[1] + hex3[1], 16),
        Number.parseInt(hex3[2] + hex3[2], 16),
        Number.parseInt(hex3[3] + hex3[3], 16)
      ];
    }
  }
  if (!rgb) {
    const hex6 = c.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})[0-9a-f]{0,2}$/i);
    if (hex6) {
      rgb = [
        Number.parseInt(hex6[1], 16),
        Number.parseInt(hex6[2], 16),
        Number.parseInt(hex6[3], 16)
      ];
    }
  }
  if (!rgb) {
    const rgbMatch = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgbMatch) {
      rgb = [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
    }
  }
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => Math.max(0, Math.min(255, v)) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ShadowHtml({
  html,
  isDark,
  blockExternalImages = false,
  disableProxy = false,
  heightPx = null,
  resizing = false,
  translationPairs = null
}: ShadowHtmlProps) {
  const { lang } = useI18n();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const measurerHostRef = useRef<HTMLDivElement | null>(null);
  const shadowRootRef = useRef<ShadowRoot | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [autoHeightPx, setAutoHeightPx] = useState<number | null>(null);

  const blockedImageLabel = blockExternalImages
    ? tr(lang, {
        zh: '[已拦截外链图片]',
        'zh-TW': '[已攔截外連圖片]',
        en: '[External image blocked]',
        ja: '[外部画像をブロックしました]',
        ko: '[외부 이미지 차단됨]',
        de: '[Externes Bild blockiert]',
        fr: '[Image externe bloquée]',
        es: '[Imagen externa bloqueada]'
      })
    : '';

  const prepared = useMemo(() => {
    const clean = sanitizeMailHtml(html || '');
    const doc = new DOMParser().parseFromString(clean, 'text/html');

    let hasLightBg = false;
    if (isDark) {
      // Check only root wrapper elements so a tiny white badge inside a dark email does not force a white canvas
      const isValidLightRgb = (value: string): boolean => {
        const m = value.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([\d.]+))?\s*\)/i);
        if (!m) return false;
        const r = Number(m[1]);
        const g = Number(m[2]);
        const b = Number(m[3]);
        const a = m[4] === undefined ? 1 : Number(m[4]);
        if (r > 255 || g > 255 || b > 255 || Number.isNaN(a) || a <= 0.1) return false;
        return r >= 180 && g >= 180 && b >= 180;
      };
      const isLightToken = (value: string): boolean => {
        const v = value.trim().toLowerCase();
        if (!v || v === 'transparent' || v === 'none' || v === 'inherit' || v === 'initial') return false;
        if (/^(?:#[def]{3}|#[def][0-9a-f]{5}|white|whitesmoke|ivory|snow|linen|ghostwhite|aliceblue|seashell|beige)$/i.test(v)) {
          return true;
        }
        return isValidLightRgb(v);
      };
      const candidates: Element[] = [doc.body];
      for (const child of Array.from(doc.body.children)) {
        const tag = child.tagName.toLowerCase();
        if (tag === 'table' || tag === 'div' || tag === 'center' || tag === 'section' || tag === 'main') {
          candidates.push(child);
        }
      }
      for (const el of candidates) {
        const bgcolor = el.getAttribute('bgcolor') || '';
        if (bgcolor && isLightToken(bgcolor)) {
          hasLightBg = true;
          break;
        }
        const style = el.getAttribute('style') || '';
        const bgMatch = style.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
        if (bgMatch) {
          const bgVal = bgMatch[1].trim();
          if (isLightToken(bgVal) || isValidLightRgb(bgVal)) {
            hasLightBg = true;
            break;
          }
          const hexMatch = bgVal.match(/#[0-9a-f]{3,6}\b/i);
          if (hexMatch && isLightToken(hexMatch[0])) {
            hasLightBg = true;
            break;
          }
        }
      }
    }
    const effectiveDark = isDark && !hasLightBg;

    for (const img of doc.querySelectorAll('img')) {
      const rawSrc = (img.getAttribute('src') || '').trim();
      const src = rawSrc.startsWith('//') ? `https:${rawSrc}` : rawSrc;
      const isSignedProxy = src.startsWith('/api/proxy/image?');
      const isSignedAttachment = src.startsWith('/api/proxy/attachment?');
      if (isSignedAttachment) {
        img.setAttribute('referrerpolicy', 'no-referrer');
      } else if (/^https?:\/\//i.test(src) || isSignedProxy) {
        if (blockExternalImages) {
          img.removeAttribute('src');
          img.setAttribute('alt', img.getAttribute('alt') || blockedImageLabel);
        } else if (isSignedProxy) {
          img.setAttribute('referrerpolicy', 'no-referrer');
        } else if ((disableProxy && /^https?:\/\//i.test(src)) || /^https:\/\//i.test(src)) {
          // Unsigned remote images cannot be loaded directly under app CSP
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
      let cleaned = st.replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static');
      if (blockExternalImages || disableProxy) {
        cleaned = cleaned.replace(/background(-image)?\s*:[^;]*url\s*\([^)]*\)[^;]*/gi, '');
      } else {
        // Keep only HMAC-signed same-origin proxy URLs in CSS background/background-image
        cleaned = cleaned
          .split(';')
          .map((decl) => decl.trim())
          .filter((decl) => {
            if (!/url\s*\(/i.test(decl)) return Boolean(decl);
            const idx = decl.indexOf(':');
            if (idx <= 0) return false;
            const prop = decl.slice(0, idx).trim().toLowerCase();
            if (prop !== 'background' && prop !== 'background-image') return false;
            const matches = Array.from(decl.matchAll(/url\(\s*(?:'([^']*)'|"([^"]*)"|([^)'"\s]+))\s*\)/gi));
            if (matches.length === 0) return false;
            return matches.every((m) => {
              const u = (m[1] ?? m[2] ?? m[3] ?? '').trim();
              return u.startsWith('/api/proxy/image?') || u.startsWith('/api/proxy/attachment?');
            });
          })
          .join('; ');
      }
      if (cleaned.trim()) el.setAttribute('style', cleaned);
      else el.removeAttribute('style');
    });

    for (const a of doc.querySelectorAll('a')) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }

    if (effectiveDark) {
      // Neutralize dark inline text colors (e.g. Outlook's default color:black / #000000) on dark canvas
      doc.querySelectorAll('font[color]').forEach((el) => {
        const lum = parseCssColorToLuminance(el.getAttribute('color') || '');
        if (lum !== null && lum < 0.3) {
          el.removeAttribute('color');
        }
      });
      doc.querySelectorAll('[style]').forEach((el) => {
        const st = el.getAttribute('style') || '';
        if (!/(?:^|;)\s*color\s*:/i.test(st)) return;
        const bgMatch = st.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
        if (bgMatch) {
          const bgVal = bgMatch[1].trim().toLowerCase();
          if (bgVal && bgVal !== 'transparent' && bgVal !== 'none' && bgVal !== 'inherit' && bgVal !== 'initial') {
            return;
          }
        }
        const rewritten = st
          .split(';')
          .map((decl) => {
            const idx = decl.indexOf(':');
            if (idx <= 0) return decl;
            const prop = decl.slice(0, idx).trim().toLowerCase();
            if (prop !== 'color') return decl;
            const lum = parseCssColorToLuminance(decl.slice(idx + 1));
            return lum !== null && lum < 0.3 ? 'color: inherit' : decl;
          })
          .join(';');
        el.setAttribute('style', rewritten);
      });
    }

    if (translationPairs && translationPairs.length > 0) {
      applyTranslationsToDoc(doc, translationPairs);
    }

    // Clone the already-parsed DOM body for inert measurement instead of running DOMParser a second time
    const measureRoot = doc.body.cloneNode(true) as HTMLElement;
    for (const img of measureRoot.querySelectorAll('img')) {
      img.removeAttribute('src');
      img.removeAttribute('srcset');
      img.setAttribute(
        'src',
        "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>"
      );
    }
    for (const el of measureRoot.querySelectorAll('[id], [name], [tabindex]')) {
      el.removeAttribute('id');
      el.removeAttribute('name');
      el.removeAttribute('tabindex');
    }
    for (const a of measureRoot.querySelectorAll('a')) {
      a.removeAttribute('href');
    }
    for (const el of measureRoot.querySelectorAll('[style]')) {
      const st = el.getAttribute('style') || '';
      if (/url\s*\(/i.test(st)) {
        el.setAttribute('style', st.replace(/url\s*\([^)]*\)/gi, 'none'));
      }
    }

    return {
      bodyHtml: doc.body.innerHTML,
      measureBodyHtml: measureRoot.innerHTML,
      effectiveDark
    };
  }, [html, isDark, blockExternalImages, disableProxy, blockedImageLabel, translationPairs]);

  const effectiveDark = prepared.effectiveDark;

  const baseCss = useMemo(() => {
    const textColor = effectiveDark ? '#F1F5F9' : '#0F172A';
    const linkColor = effectiveDark ? '#3B9EFF' : '#007AFF';
    const bgColor = effectiveDark ? 'transparent' : '#FFFFFF';
    const borderColor = effectiveDark ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.18)';

    return `
  html, body, .sm-measure-root {
    margin: 0;
    padding: 2px 0;
    background: ${bgColor};
    color: ${textColor};
    font-family: "Microsoft YaHei", "微软雅黑", sans-serif;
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
  }, [effectiveDark]);

  const srcDoc = useMemo(() => {
    return `<!doctype html>
<html style="color-scheme: ${effectiveDark ? 'dark' : 'light'};">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  :root {
    color-scheme: ${effectiveDark ? 'dark' : 'light'};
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
  }, [prepared, baseCss, effectiveDark]);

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
  }, [prepared, baseCss, heightPx]);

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
          colorScheme: effectiveDark ? 'dark' : 'light',
          height: `${effectiveHeight}px`,
          ...(resizing ? { pointerEvents: 'none' } : {})
        }}
        className={`block w-full rounded-xl border-0 ${effectiveDark ? 'bg-transparent' : 'bg-white'}`}
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
