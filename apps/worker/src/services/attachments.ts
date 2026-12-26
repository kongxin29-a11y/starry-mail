import type { AttachmentMeta, UserRole } from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { chunk } from '../lib/db-utils.ts';

export interface AttachmentUploadInput {
  filename: string;
  mimeType: string;
  content?: string | ArrayBuffer | Uint8Array;
  contentId?: string;
  size?: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toBytes(content: string | ArrayBuffer | Uint8Array): Uint8Array {
  if (content instanceof Uint8Array) return content;
  if (content instanceof ArrayBuffer) return new Uint8Array(content);
  return base64ToBytes(content);
}

export async function saveEmailAttachments(
  env: Env,
  emailId: number,
  items: AttachmentUploadInput[]
): Promise<AttachmentMeta[]> {
  if (!items || items.length === 0) return [];
  const now = new Date().toISOString();
  const saved: AttachmentMeta[] = [];

  for (const item of items) {
    const filename = (item.filename || 'attachment').trim() || 'attachment';
    const mimeType = (item.mimeType || 'application/octet-stream').trim();

    if (!item.content) {
      saved.push({
        filename,
        mimeType,
        size: Number(item.size || 0),
        contentId: item.contentId,
        downloadable: false
      });
      continue;
    }

    const bytes = toBytes(item.content);
    const id = crypto.randomUUID();
    let storageKey: string | null = null;
    let inlineBase64: string | null = null;

    if (env.R2) {
      storageKey = `attachments/${emailId}/${id}/${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      await env.R2.put(storageKey, bytes, {
        httpMetadata: { contentType: mimeType }
      });
    } else if (bytes.byteLength <= 700 * 1024) {
      // Keep base64 payload safely below D1's 1 MB row/statement limit
      inlineBase64 = bytesToBase64(bytes);
    }

    let downloadable = Boolean(storageKey || inlineBase64);
    if (downloadable) {
      try {
        await env.DB.prepare(
          `INSERT INTO email_attachments (id, email_id, filename, mime_type, size, storage_key, inline_base64, content_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(id, emailId, filename, mimeType, bytes.byteLength, storageKey, inlineBase64, item.contentId || null, now)
          .run();
      } catch {
        downloadable = false;
        inlineBase64 = null;
      }
    }

    saved.push({
      id: downloadable ? id : undefined,
      filename,
      mimeType,
      size: bytes.byteLength,
      contentId: item.contentId,
      storageKey,
      downloadable
    });
  }

  return saved;
}

export async function getEmailAttachmentBinary(
  env: Env,
  emailId: number,
  attachmentId: string,
  userId: number,
  role: UserRole
): Promise<{ filename: string; mimeType: string; size: number; body: Uint8Array | ReadableStream }> {
  const attRow = await env.DB.prepare(
    `SELECT a.id, a.filename, a.mime_type, a.size, a.storage_key, a.inline_base64, e.user_id
     FROM email_attachments a
     INNER JOIN emails e ON e.id = a.email_id
     WHERE a.id = ? AND a.email_id = ?`
  )
    .bind(attachmentId, emailId)
    .first<{
      id: string;
      filename: string;
      mime_type: string;
      size: number;
      storage_key: string | null;
      inline_base64: string | null;
      user_id: number;
    }>();

  if (!attRow || (attRow.user_id !== userId && role !== 'admin')) {
    throw new HttpError(404, '附件不存在或无权限访问', 'ATTACHMENT_NOT_FOUND');
  }

  if (attRow.storage_key && env.R2) {
    const obj = await env.R2.get(attRow.storage_key);
    if (obj) {
      return {
        filename: attRow.filename,
        mimeType: attRow.mime_type || 'application/octet-stream',
        size: obj.size ?? Number(attRow.size || 0),
        body: obj.body
      };
    }
  }

  if (attRow.inline_base64) {
    const bytes = base64ToBytes(attRow.inline_base64);
    return {
      filename: attRow.filename,
      mimeType: attRow.mime_type || 'application/octet-stream',
      size: bytes.byteLength,
      body: bytes
    };
  }

  throw new HttpError(404, '附件内容不可用或未挂载存储桶', 'ATTACHMENT_BODY_MISSING');
}

export async function deleteEmailAttachments(env: Env, emailIds: number[]): Promise<void> {
  if (!emailIds || emailIds.length === 0) return;
  for (const part of chunk(emailIds, 80)) {
    const placeholders = part.map(() => '?').join(',');
    const { results } = await env.DB.prepare(
      `SELECT storage_key FROM email_attachments WHERE email_id IN (${placeholders}) AND storage_key IS NOT NULL`
    )
      .bind(...part)
      .all<{ storage_key: string }>();

    if (env.R2 && results.length > 0) {
      const keys = results.map((r) => r.storage_key);
      await env.R2.delete(keys).catch(() => {});
    }

    await env.DB.prepare(`DELETE FROM email_attachments WHERE email_id IN (${placeholders})`)
      .bind(...part)
      .run();
  }
}
