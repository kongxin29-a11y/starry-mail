import type { EmailRecord } from '@starry-mail/shared';
import { api } from './api.ts';

export interface CachedAttachmentPreview {
  url: string;
  kind: 'image' | 'pdf' | 'text';
  text?: string;
  isValidPdf?: boolean;
}

const MAX_CACHED_PREVIEWS = 24;
export const PREFETCH_MAX_BYTES = 2 * 1024 * 1024;
export const attachmentPreviewCache = new Map<string, CachedAttachmentPreview>();
export const attachmentInFlight = new Map<string, Promise<CachedAttachmentPreview>>();
export const attachmentProgressMap = new Map<string, number>();
let previewCacheEpoch = 0;

export function clearAttachmentPreviewCache(): void {
  previewCacheEpoch += 1;
  for (const entry of attachmentPreviewCache.values()) {
    try {
      URL.revokeObjectURL(entry.url);
    } catch {
      // ignore
    }
  }
  attachmentPreviewCache.clear();
  attachmentInFlight.clear();
  attachmentProgressMap.clear();
}

export function classifyPreviewableAttachment(att: { filename: string; mimeType: string }): 'image' | 'pdf' | 'text' | null {
  const mime = (att.mimeType || '').split(';')[0].trim().toLowerCase();
  const safeRasterImages = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp'
  ]);
  if (safeRasterImages.has(mime)) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'text/plain' || mime === 'text/csv' || mime === 'text/markdown') return 'text';
  return null;
}

function setCachedPreview(key: string, entry: CachedAttachmentPreview): void {
  if (attachmentPreviewCache.has(key)) {
    attachmentPreviewCache.delete(key);
  }
  attachmentPreviewCache.set(key, entry);
  while (attachmentPreviewCache.size > MAX_CACHED_PREVIEWS) {
    const oldestKey = attachmentPreviewCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = attachmentPreviewCache.get(oldestKey);
    if (oldest) URL.revokeObjectURL(oldest.url);
    attachmentPreviewCache.delete(oldestKey);
  }
}

export function loadAttachmentPreview(
  key: string,
  emailId: number,
  attId: string,
  kind: 'image' | 'pdf' | 'text',
  onProgress?: (percent: number) => void
): Promise<CachedAttachmentPreview> {
  const existing = attachmentPreviewCache.get(key);
  if (existing) return Promise.resolve(existing);
  const inflight = attachmentInFlight.get(key);
  if (inflight) return inflight;

  const epoch = previewCacheEpoch;
  const task = api
    .fetchEmailAttachment(emailId, attId, (pct) => {
      if (epoch !== previewCacheEpoch) return;
      attachmentProgressMap.set(key, pct);
      onProgress?.(pct);
    })
    .then(async ({ url, blob }) => {
      if (epoch !== previewCacheEpoch) {
        URL.revokeObjectURL(url);
        throw new Error('Preview cancelled due to account switch');
      }
      if (kind === 'text') {
        const text = await blob.text().catch(() => '');
        if (epoch !== previewCacheEpoch) {
          URL.revokeObjectURL(url);
          throw new Error('Preview cancelled due to account switch');
        }
        const entry: CachedAttachmentPreview = { url, kind: 'text', text: text.slice(0, 50000) };
        setCachedPreview(key, entry);
        return entry;
      }
      if (kind === 'pdf') {
        const headerBytes = new Uint8Array(await blob.slice(0, 5).arrayBuffer().catch(() => new ArrayBuffer(0)));
        const header = String.fromCharCode(...headerBytes);
        if (epoch !== previewCacheEpoch) {
          URL.revokeObjectURL(url);
          throw new Error('Preview cancelled due to account switch');
        }
        const entry: CachedAttachmentPreview = { url, kind: 'pdf', isValidPdf: header === '%PDF-' };
        setCachedPreview(key, entry);
        return entry;
      }
      if (kind === 'image') {
        const img = new Image();
        img.src = url;
        void img.decode?.().catch(() => {});
      }
      const entry: CachedAttachmentPreview = { url, kind };
      setCachedPreview(key, entry);
      return entry;
    })
    .finally(() => {
      if (attachmentInFlight.get(key) === task) {
        attachmentInFlight.delete(key);
        attachmentProgressMap.delete(key);
      }
    });

  attachmentInFlight.set(key, task);
  return task;
}

export function prefetchEmailAttachments(email: EmailRecord): void {
  if (!email.attachments?.length) return;
  for (const att of email.attachments) {
    if (!att.downloadable || !att.id) continue;
    if (att.size > PREFETCH_MAX_BYTES) continue;
    const kind = classifyPreviewableAttachment(att);
    if (!kind) continue;
    const key = `${email.id}:${att.id}`;
    if (attachmentPreviewCache.has(key) || attachmentInFlight.has(key)) continue;
    void loadAttachmentPreview(key, email.id, att.id, kind).catch(() => {});
  }
}
