import type { AttachmentMeta, UserRole } from '@relay-mail/shared';
import { HttpError, type Env } from '../env.ts';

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
    } else if (bytes.byteLength <= 2 * 1024 * 1024) {
      inlineBase64 = bytesToBase64(bytes);
    }

    const downloadable = Boolean(storageKey || inlineBase64);
    if (downloadable) {
      await env.DB.prepare(
        `INSERT INTO email_attachments (id, email_id, filename, mime_type, size, storage_key, inline_base64, content_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(id, emailId, filename, mimeType, bytes.byteLength, storageKey, inlineBase64, item.contentId || null, now)
        .run();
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
): Promise<{ filename: string; mimeType: string; bytes: Uint8Array }> {
  const emailRow = await env.DB.prepare('SELECT id, user_id FROM emails WHERE id = ?')
    .bind(emailId)
    .first<{ id: number; user_id: number }>();

  if (!emailRow || (emailRow.user_id !== userId && role !== 'admin')) {
    throw new HttpError(404, '邮件不存在或无权限访问附件', 'ATTACHMENT_NOT_FOUND');
  }

  const attRow = await env.DB.prepare(
    'SELECT id, filename, mime_type, storage_key, inline_base64 FROM email_attachments WHERE id = ? AND email_id = ?'
  )
    .bind(attachmentId, emailId)
    .first<{
      id: string;
      filename: string;
      mime_type: string;
      storage_key: string | null;
      inline_base64: string | null;
    }>();

  if (!attRow) {
    throw new HttpError(404, '附件不存在', 'ATTACHMENT_NOT_FOUND');
  }

  if (attRow.storage_key && env.R2) {
    const obj = await env.R2.get(attRow.storage_key);
    if (obj) {
      const buf = await obj.arrayBuffer();
      return {
        filename: attRow.filename,
        mimeType: attRow.mime_type || 'application/octet-stream',
        bytes: new Uint8Array(buf)
      };
    }
  }

  if (attRow.inline_base64) {
    return {
      filename: attRow.filename,
      mimeType: attRow.mime_type || 'application/octet-stream',
      bytes: base64ToBytes(attRow.inline_base64)
    };
  }

  throw new HttpError(404, '附件内容不可用或未挂载存储桶', 'ATTACHMENT_BODY_MISSING');
}

export async function deleteEmailAttachments(env: Env, emailIds: number[]): Promise<void> {
  if (!emailIds || emailIds.length === 0) return;
  const placeholders = emailIds.map(() => '?').join(',');
  const { results } = await env.DB.prepare(
    `SELECT storage_key FROM email_attachments WHERE email_id IN (${placeholders}) AND storage_key IS NOT NULL`
  )
    .bind(...emailIds)
    .all<{ storage_key: string }>();

  if (env.R2 && results.length > 0) {
    const keys = results.map((r) => r.storage_key);
    await env.R2.delete(keys).catch(() => {});
  }

  await env.DB.prepare(`DELETE FROM email_attachments WHERE email_id IN (${placeholders})`)
    .bind(...emailIds)
    .run();
}
