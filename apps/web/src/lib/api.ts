import type {
  AdminAnalyticsSummary,
  AdminDirectoryUser,
  AdminUserItem,
  AliasItem,
  AuditLogItem,
  BrevoKeyDiagnostic,
  EmailRecipient,
  EmailRecord,
  EmailTranslation,
  InviteCodeItem,
  InviteUsageItem,
  MailboxFolder,
  MailRuleAction,
  MailRuleItem,
  PermissionKey,
  ReplyTemplateItem,
  RoleGroup,
  SendQuotaMode,
  SystemConfigPublic,
  TranslateProviderMode,
  UserSummary,
  VerifyPolicyMode
} from '@starry-mail/shared';

import { getSavedLang, tr, type AppLang } from './i18n.tsx';
import { localizeApiErrorCode } from './i18n-errors.ts';

const LEGACY_TOKEN_KEYS = ['starrymail.token', 'relaymail.token', 'starrymail.tabLoggedOut'] as const;
export const LOGOUT_SIGNAL_KEY = 'starrymail.logoutSignal';

export function clearLegacyTokenStorage(): void {
  for (const key of LEGACY_TOKEN_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }
}

export function broadcastLogoutSignal(): void {
  try {
    localStorage.setItem(LOGOUT_SIGNAL_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export interface FolderCounts {
  unifiedUnread: number;
  otpCount: number;
  unreadCount: number;
  starredCount: number;
  sentCount: number;
  draftCount: number;
  spamCount: number;
  trashCount: number;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setOnUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

const AUTH_EXEMPT_401_PATHS = new Set(['/api/auth/login', '/api/auth/register', '/api/auth/reset-password']);

async function request<T>(path: string, init?: RequestInit & { json?: unknown; timeoutMs?: number }): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.json !== undefined) headers.set('content-type', 'application/json');

  const timeoutMs = init?.timeoutMs ?? 15_000;
  const signal =
    init?.signal ||
    (timeoutMs > 0 && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined);
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
    signal,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body
  });

  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    code?: string;
    message?: string;
    [key: string]: unknown;
  };
  if (!response.ok || data?.ok === false) {
    if (response.status === 401 && !AUTH_EXEMPT_401_PATHS.has(path)) {
      unauthorizedHandler?.();
    }
    const currentLang = getSavedLang();
    const fallback = tr(currentLang, {
      zh: '请求失败',
      'zh-TW': '請求失敗',
      en: 'Request failed',
      ja: 'リクエストに失敗しました',
      ko: '요청에 실패했습니다',
      de: 'Anfrage fehlgeschlagen',
      fr: 'Échec de la requête',
      es: 'Error en la solicitud'
    });
    const localized = localizeApiErrorCode(data?.code, data?.message, currentLang);
    throw new ApiError(response.status, localized || data?.message || `${fallback} (${response.status})`, data?.code);
  }
  return data as T;
}

function createTimeoutSignal(timeoutMs: number): { signal?: AbortSignal; cleanup: () => void } {
  if (timeoutMs <= 0) return { cleanup: () => {} };
  if (typeof AbortController !== 'undefined') {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Request timed out', 'TimeoutError'));
    }, timeoutMs);
    return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
  }
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  return { cleanup: () => {} };
}

export const api = {
  bootstrap: () => request<{ ok: true; config: SystemConfigPublic }>('/api/bootstrap'),

  login: (email: string, password: string, turnstileToken?: string, totpCode?: string) =>
    request<{ ok: true; token: string; user: UserSummary }>('/api/auth/login', {
      method: 'POST',
      json: {
        email,
        password,
        ...(turnstileToken ? { turnstileToken } : {}),
        ...(totpCode ? { totpCode } : {})
      }
    }),

  logout: () =>
    request<{ ok: true }>('/api/auth/logout', {
      method: 'POST',
      keepalive: true
    }),

  listApiKeys: () =>
    request<{
      ok: true;
      keys: Array<{
        id: string;
        name: string;
        keyPrefix: string;
        scopes: Array<'email:read' | 'otp:read' | 'user:write'>;
        expiresAt: string | null;
        lastUsedAt: string | null;
        revokedAt: string | null;
        createdAt: string;
      }>;
    }>('/api/me/api-keys'),

  createApiKey: (input: {
    name: string;
    scopes: Array<'email:read' | 'otp:read' | 'user:write'>;
    expiresInDays?: number;
  }) =>
    request<{
      ok: true;
      key: {
        id: string;
        name: string;
        keyPrefix: string;
        plainKey: string;
        scopes: Array<'email:read' | 'otp:read' | 'user:write'>;
        expiresAt: string | null;
        createdAt: string;
      };
    }>('/api/me/api-keys', {
      method: 'POST',
      json: input
    }),

  revokeApiKey: (id: string) =>
    request<{ ok: true }>(`/api/me/api-keys/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  deleteApiKey: (id: string) =>
    request<{ ok: true }>(`/api/me/api-keys/${encodeURIComponent(id)}/permanent`, {
      method: 'DELETE'
    }),

  forgotPassword: (payload: { email: string; turnstileToken?: string }) =>
    request<{ ok: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      json: payload
    }),

  resetPassword: (payload: { email: string; code?: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      json: payload
    }),

  generateRecoveryCode: (password: string) =>
    request<{ ok: boolean; recoveryCode: string }>('/api/me/recovery-code', {
      method: 'POST',
      json: { password }
    }),

  register: (payload: {
    localPart: string;
    domain: string;
    password: string;
    name?: string;
    inviteCode?: string;
    turnstileToken?: string;
  }) =>
    request<{ ok: true; token: string; user: UserSummary; recoveryCode?: string }>('/api/auth/register', {
      method: 'POST',
      json: payload
    }),

  getProfile: () => request<{ ok: true; user: UserSummary }>('/api/me/profile'),

  updateProfile: (payload: {
    name?: string;
    avatarUrl?: string;
    signature?: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    request<{ ok: true; user: UserSummary; token?: string }>('/api/me/profile', {
      method: 'PATCH',
      json: payload
    }),

  logoutAllSessions: () =>
    request<{ ok: true }>('/api/me/logout-all', {
      method: 'POST'
    }),

  deleteSelfAccount: (password: string) =>
    request<{ ok: true }>('/api/me/account', {
      method: 'DELETE',
      json: { password }
    }),

  getAliases: () => request<{ ok: true; aliases: AliasItem[] }>('/api/aliases'),

  mintAlias: (payload: { localPart?: string; domain?: string; label?: string; turnstileToken?: string }) =>
    request<{ ok: true; alias: AliasItem }>('/api/aliases', {
      method: 'POST',
      json: payload
    }),

  updateAlias: (
    id: number,
    patch: { label?: string; tag?: string; color?: string; status?: 'active' | 'muted'; pinned?: boolean }
  ) =>
    request<{ ok: true; alias: AliasItem }>(`/api/aliases/${id}`, {
      method: 'PATCH',
      json: patch
    }),

  deleteAlias: (id: number) =>
    request<{ ok: true }>(`/api/aliases/${id}`, {
      method: 'DELETE'
    }),

  getEmails: async (params: {
    folder: MailboxFolder;
    aliasId?: number | null;
    ownerUserId?: number | null;
    allType?: 'all' | 'inbound' | 'outbound' | 'trash' | 'noone';
    memberOnly?: boolean;
    customAliasOnly?: boolean;
    sort?: 'asc' | 'desc';
    q?: string;
    limit?: number;
    offset?: number;
  }) => {
    const query = new URLSearchParams({ folder: params.folder });
    if (params.aliasId) query.set('aliasId', String(params.aliasId));
    if (typeof params.ownerUserId === 'number' && params.ownerUserId >= 0) {
      query.set('ownerUserId', String(params.ownerUserId));
    }
    if (params.allType && params.allType !== 'all') query.set('allType', params.allType);
    if (params.memberOnly) query.set('memberOnly', 'true');
    if (params.customAliasOnly) query.set('customAliasOnly', 'true');
    if (params.sort) query.set('sort', params.sort);
    if (params.q) query.set('q', params.q);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    const res = await request<{
      ok: true;
      items: EmailRecord[];
      total: number;
      counts: FolderCounts;
      avatars?: Record<string, string>;
    }>(`/api/emails?${query.toString()}`);
    if (res.avatars && res.items.length > 0) {
      const avatars = res.avatars;
      res.items = res.items.map((item) => {
        const merged = item.fromAvatarUrl || avatars[(item.fromAddress || '').toLowerCase()] || null;
        return merged === item.fromAvatarUrl ? item : { ...item, fromAvatarUrl: merged };
      });
    }
    return res;
  },

  getEmailDetail: (id: number) =>
    request<{ ok: true; email: EmailRecord; thread: EmailRecord[] }>(`/api/emails/${id}`),

  fetchEmailAttachment: async (
    emailId: number,
    attId: string,
    onProgress?: (percent: number) => void
  ): Promise<{ url: string; blob: Blob }> => {
    const { signal, cleanup } = createTimeoutSignal(60_000);
    try {
      const res = await fetch(`/api/emails/${emailId}/attachments/${encodeURIComponent(attId)}`, {
        credentials: 'include',
        signal
      });
      if (!res.ok) {
        if (res.status === 401) unauthorizedHandler?.();
        throw new ApiError(
          res.status,
          tr(getSavedLang(), {
            zh: '附件加载失败',
            'zh-TW': '附件載入失敗',
            en: 'Failed to load attachment',
            ja: '添付ファイルの読み込みに失敗しました',
            ko: '첨부파일을 불러오지 못했습니다',
            de: 'Anhang konnte nicht geladen werden',
            fr: 'Échec du chargement de la pièce jointe',
            es: 'No se pudo cargar el adjunto'
          })
        );
      }
      const contentType = res.headers.get('content-type') || 'application/octet-stream';
      const total = Number(res.headers.get('content-length') || 0);
      let blob: Blob;
      if (res.body && total > 0 && onProgress) {
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let loaded = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            loaded += value.byteLength;
            onProgress(Math.min(99, Math.round((loaded / total) * 100)));
          }
        }
        blob = new Blob(chunks, { type: contentType });
        onProgress(100);
      } else {
        blob = await res.blob();
      }
      return { url: URL.createObjectURL(blob), blob };
    } finally {
      cleanup();
    }
  },

  downloadProtectedFile: async (path: string, fallbackName: string): Promise<void> => {
    let validPath = false;
    try {
      const parsed = new URL(path, 'https://local.invalid');
      const decoded = decodeURIComponent(parsed.pathname);
      validPath = parsed.origin === 'https://local.invalid' && decoded.startsWith('/api/') && !decoded.includes('..');
    } catch {
      validPath = false;
    }
    if (!validPath) {
      throw new ApiError(400, 'Invalid download path', 'INVALID_PATH');
    }
    const { signal, cleanup } = createTimeoutSignal(60_000);
    let blob: Blob;
    try {
      const res = await fetch(path, {
        credentials: 'include',
        signal
      });
      if (!res.ok) {
        if (res.status === 401) unauthorizedHandler?.();
        throw new ApiError(
          res.status,
          tr(getSavedLang(), {
            zh: '文件下载失败',
            'zh-TW': '檔案下載失敗',
            en: 'Failed to download file',
            ja: 'ファイルのダウンロードに失敗しました',
            ko: '파일 다운로드에 실패했습니다',
            de: 'Datei konnte nicht heruntergeladen werden',
            fr: 'Échec du téléchargement du fichier',
            es: 'No se pudo descargar el archivo'
          })
        );
      }
      blob = await res.blob();
    } finally {
      cleanup();
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  translateEmail: (id: number, force = false, targetLang?: AppLang, segments?: string[]) =>
    request<{ ok: true; skipped: boolean; translation: EmailTranslation | null }>(`/api/emails/${id}/translate`, {
      method: 'POST',
      timeoutMs: 60_000,
      json: {
        force,
        ...(targetLang ? { targetLang } : {}),
        ...(segments && segments.length > 0 ? { segments } : {})
      }
    }),

  sendEmail: (payload: {
    fromAliasId: number;
    to: EmailRecipient[];
    cc?: EmailRecipient[];
    bcc?: EmailRecipient[];
    subject: string;
    htmlBody?: string;
    textBody?: string;
    attachments?: Array<{ name: string; content: string }>;
    mode?: 'shared' | 'individual';
    draftId?: number;
    inReplyTo?: string;
    referencesHeader?: string;
  }) =>
    request<{ ok: true; email: EmailRecord; messageIds: string[] }>('/api/emails/send', {
      method: 'POST',
      timeoutMs: 45_000,
      json: payload
    }),

  saveDraft: (payload: {
    draftId?: number;
    fromAliasId: number;
    to: EmailRecipient[];
    cc?: EmailRecipient[];
    bcc?: EmailRecipient[];
    subject: string;
    htmlBody?: string;
    textBody?: string;
  }) =>
    request<{ ok: true; draft: EmailRecord }>('/api/emails/drafts', {
      method: 'POST',
      json: payload
    }),

  markRead: (ids: number[], isRead: boolean) =>
    request<{ ok: true }>('/api/emails/read', {
      method: 'POST',
      json: { ids, isRead }
    }),

  markSpam: (ids: number[], isSpam: boolean) =>
    request<{ ok: true; count: number }>('/api/emails/spam', {
      method: 'POST',
      json: { ids, isSpam }
    }),

  toggleStar: (id: number, isStarred: boolean) =>
    request<{ ok: true }>(`/api/emails/${id}/star`, {
      method: 'PATCH',
      json: { isStarred }
    }),

  trashEmails: (ids: number[]) =>
    request<{ ok: true; count: number }>('/api/emails/trash', {
      method: 'POST',
      json: { ids }
    }),

  restoreEmails: (ids: number[]) =>
    request<{ ok: true; count: number }>('/api/emails/restore', {
      method: 'POST',
      json: { ids }
    }),

  permanentDelete: (ids: number[]) =>
    request<{ ok: true; count: number }>('/api/emails/permanent-delete', {
      method: 'POST',
      json: { ids }
    }),

  emptyTrash: () =>
    request<{ ok: true; count: number; hasMore?: boolean }>('/api/emails/trash/empty', {
      method: 'DELETE'
    }),

  adminGetConfig: () => request<{ ok: true; config: SystemConfigPublic }>('/api/admin/config'),

  adminUpdateConfig: (payload: {
    siteName?: string;
    allowRegister?: boolean;
    requireInviteCode?: boolean;
    allowMintAlias?: boolean;
    reservedPrefixes?: string[];
    otpAutoExtract?: boolean;
    workersAiOtpEnabled?: boolean;
    autoTranslate?: boolean;
    translateProvider?: TranslateProviderMode;
    translateOpenaiBaseUrl?: string;
    translateOpenaiModel?: string;
    translateOpenaiApiKey?: string;
    translateDeeplApiKey?: string;
    defaultTheme?: 'light' | 'dark';
    defaultLang?: AppLang;
    noticeEnabled?: boolean;
    noticeSpeed?: number;
    noticeTitle?: string;
    noticeContent?: string;
    domains?: string[];
    brevoApiKeys?: string[];
    resendApiKey?: string;
    trashRetentionDays?: number;
    auditLogRetentionDays?: number;
    allowCatchAll?: boolean;
    internalDirectSend?: boolean;
    minEmailPrefix?: number;
    globalBanSenders?: string[];
    receiveEnabled?: boolean;
    sendEnabled?: boolean;
    registerVerify?: VerifyPolicyMode;
    loginVerify?: VerifyPolicyMode;
    addVerify?: VerifyPolicyMode;
    registerVerifyCount?: number;
    loginVerifyCount?: number;
    addVerifyCount?: number;
    turnstileSiteKey?: string;
    turnstileSecretKey?: string;
    tgBotEnabled?: boolean;
    tgBotToken?: string;
    tgChatId?: string;
    forwardEnabled?: boolean;
    forwardEmails?: string[];
    forwardRuleMode?: 'all' | 'rule';
    forwardRuleEmails?: string[];
    customWebhookEnabled?: boolean;
    customWebhookUrl?: string;
    customWebhookSecret?: string;
  }) =>
    request<{ ok: true; config: SystemConfigPublic }>('/api/admin/config', {
      method: 'PUT',
      json: payload
    }),

  adminGetRoles: () => request<{ ok: true; roles: RoleGroup[] }>('/api/admin/roles'),

  adminCreateRole: (payload: {
    name: string;
    description?: string;
    permissions?: PermissionKey[];
    maxAliases?: number;
    sendMode?: SendQuotaMode;
    sendLimit?: number;
    availDomains?: string[];
    banPatterns?: string[];
    sortOrder?: number;
  }) =>
    request<{ ok: true; role: RoleGroup }>('/api/admin/roles', {
      method: 'POST',
      json: payload
    }),

  adminUpdateRole: (
    id: number,
    payload: {
      name?: string;
      description?: string;
      permissions?: PermissionKey[];
      maxAliases?: number;
      sendMode?: SendQuotaMode;
      sendLimit?: number;
      availDomains?: string[];
      banPatterns?: string[];
      sortOrder?: number;
    }
  ) =>
    request<{ ok: true; role: RoleGroup }>(`/api/admin/roles/${id}`, {
      method: 'PUT',
      json: payload
    }),

  adminSetDefaultRole: (id: number) =>
    request<{ ok: true }>(`/api/admin/roles/${id}/default`, {
      method: 'PATCH'
    }),

  adminDeleteRole: (id: number) =>
    request<{ ok: true }>(`/api/admin/roles/${id}`, {
      method: 'DELETE'
    }),

  adminGetUsers: (sort: 'asc' | 'desc' = 'desc') =>
    request<{ ok: true; users: AdminUserItem[] }>(`/api/admin/users?sort=${sort}`),

  adminCreateUser: (payload: {
    localPart: string;
    domain?: string;
    password: string;
    name?: string;
    roleId?: number;
    role?: 'admin' | 'member';
  }) =>
    request<{ ok: true; user: AdminUserItem }>('/api/admin/users', {
      method: 'POST',
      json: payload
    }),

  adminUpdateUser: (
    id: number,
    patch: { status?: 'active' | 'disabled'; role?: 'admin' | 'member'; roleId?: number; password?: string }
  ) =>
    request<{ ok: true }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      json: patch
    }),

  adminDeleteUser: (id: number) =>
    request<{ ok: true }>(`/api/admin/users/${id}`, {
      method: 'DELETE'
    }),

  adminBatchDeleteUsers: (ids: number[]) =>
    request<{ ok: true; deleted: number }>('/api/admin/users/batch-delete', {
      method: 'POST',
      json: { ids }
    }),

  adminResetUserSendQuota: (id: number) =>
    request<{ ok: true; resetAt: string }>(`/api/admin/users/${id}/reset-send`, {
      method: 'POST'
    }),

  adminGetUserAliases: (id: number) =>
    request<{ ok: true; aliases: AliasItem[] }>(`/api/admin/users/${id}/aliases`),

  adminDeleteUserAlias: (userId: number, aliasId: number) =>
    request<{ ok: true }>(`/api/admin/users/${userId}/aliases/${aliasId}`, {
      method: 'DELETE'
    }),

  adminGetAnalytics: () => request<{ ok: true; analytics: AdminAnalyticsSummary }>('/api/admin/analytics'),

  adminGetEmailDirectory: () =>
    request<{ ok: true; directory: AdminDirectoryUser[] }>('/api/admin/email-directory'),

  adminCleanupEmails: (payload: {
    sender?: string;
    recipient?: string;
    subject?: string;
    ownerUserId?: number;
    onlyDeleted?: boolean;
    startDate?: string;
    endDate?: string;
    matchMode?: 'eq' | 'prefix' | 'contains';
  }) =>
    request<{ ok: true; deleted: number; hasMore?: boolean }>('/api/admin/emails/cleanup', {
      method: 'POST',
      json: payload
    }),

  adminCheckBrevoKeys: (keys?: string[]) =>
    request<{ ok: true; diagnostics: BrevoKeyDiagnostic[] }>('/api/admin/brevo/check', {
      method: 'POST',
      json: keys && keys.length > 0 ? { keys } : {}
    }),

  adminSendBrevoTest: (fromAddress: string, toAddress: string) =>
    request<{ ok: true; messageIds: string[] }>('/api/admin/brevo/test-send', {
      method: 'POST',
      json: { fromAddress, toAddress }
    }),

  adminTestTranslate: (payload?: { targetLang?: string; text?: string }) =>
    request<{
      ok: true;
      mode: string;
      aiBound?: boolean;
      provider: string;
      latencyMs: number;
      sample: string;
      translated: string;
      fallbackNote?: string;
    }>('/api/admin/translate/test', {
      method: 'POST',
      json: payload || {}
    }),

  adminTestNotify: (channel: 'telegram' | 'webhook') =>
    request<{ ok: true; channel: 'telegram' | 'webhook'; status?: number }>('/api/admin/notify/test', {
      method: 'POST',
      json: { channel }
    }),

  adminGetInvites: () => request<{ ok: true; invites: InviteCodeItem[] }>('/api/admin/invites'),

  adminCreateInvite: (payload: {
    code?: string;
    roleId?: number | null;
    maxUses?: number;
    expiresInDays?: number;
    expiresAt?: string | null;
  }) =>
    request<{ ok: true; invite: InviteCodeItem }>('/api/admin/invites', {
      method: 'POST',
      json: payload
    }),

  adminCleanupInvites: () =>
    request<{ ok: true; count: number }>('/api/admin/invites/cleanup', {
      method: 'DELETE'
    }),

  adminGetInviteHistory: (id: number) =>
    request<{ ok: true; history: InviteUsageItem[] }>(`/api/admin/invites/${id}/history`),

  adminDeleteInvite: (id: number) =>
    request<{ ok: true }>(`/api/admin/invites/${id}`, {
      method: 'DELETE'
    }),

  getMailRules: () => request<{ ok: true; rules: MailRuleItem[] }>('/api/me/rules'),

  createMailRule: (payload: {
    name: string;
    matchField: 'from' | 'subject' | 'alias';
    matchValue: string;
    action: MailRuleAction;
  }) =>
    request<{ ok: true; rule: MailRuleItem }>('/api/me/rules', {
      method: 'POST',
      json: payload
    }),

  toggleMailRule: (id: number, enabled: boolean) =>
    request<{ ok: true }>(`/api/me/rules/${id}`, {
      method: 'PATCH',
      json: { enabled }
    }),

  deleteMailRule: (id: number) =>
    request<{ ok: true }>(`/api/me/rules/${id}`, {
      method: 'DELETE'
    }),

  getReplyTemplates: () => request<{ ok: true; templates: ReplyTemplateItem[] }>('/api/me/templates'),

  createReplyTemplate: (payload: { title: string; content: string }) =>
    request<{ ok: true; template: ReplyTemplateItem }>('/api/me/templates', {
      method: 'POST',
      json: payload
    }),

  deleteReplyTemplate: (id: number) =>
    request<{ ok: true }>(`/api/me/templates/${id}`, {
      method: 'DELETE'
    }),

  adminSetupCheck: () =>
    request<{
      ok: true;
      checks: {
        jwtSecret: boolean;
        adminPassword: boolean;
        domainsConfigured: boolean;
        r2Bound: boolean;
        aiBound?: boolean;
        realtimeBound: boolean;
        brevoWebhookSecret: boolean;
        primaryDomain: string;
        dns: { mx: boolean; spf: boolean; dmarc: boolean };
      };
    }>('/api/admin/setup-check'),

  totpSetup: () =>
    request<{ ok: true; secret: string; otpauthUrl: string }>('/api/me/totp/setup', { method: 'POST' }),

  totpCancel: () =>
    request<{ ok: true }>('/api/me/totp/cancel', { method: 'POST' }),

  updateRecoveryEmail: (recoveryEmail: string, currentPassword: string) =>
    request<{ ok: true; recoveryEmail: string }>('/api/me/recovery-email', {
      method: 'PATCH',
      json: { recoveryEmail, currentPassword }
    }),

  totpEnable: (code: string) =>
    request<{ ok: true; enabled: boolean }>('/api/me/totp/enable', {
      method: 'POST',
      json: { code }
    }),

  totpDisable: (payload?: { code?: string; password?: string; recoveryCode?: string }) =>
    request<{ ok: true; enabled: boolean }>('/api/me/totp/disable', {
      method: 'POST',
      json: payload || {}
    }),

  adminGetAuditLogs: (limit = 1000) =>
    request<{ ok: true; logs: AuditLogItem[] }>(`/api/admin/audit-logs?limit=${limit}`),

  adminClearAuditLogs: () =>
    request<{ ok: true }>('/api/admin/audit-logs', {
      method: 'DELETE'
    }),
  adminDeleteAuditLog: (id: number) =>
    request<{ ok: true }>(`/api/admin/audit-logs/${id}`, {
      method: 'DELETE'
    }),
  adminBatchDeleteAuditLogs: (ids: number[]) =>
    request<{ ok: true; deleted: number }>('/api/admin/audit-logs/batch-delete', {
      method: 'POST',
      json: { ids }
    }),

  adminSimulateInbound: (payload: {
    toAddress: string;
    fromName?: string;
    fromAddress: string;
    subject: string;
    textBody: string;
    htmlBody?: string;
  }) =>
    request<{ ok: true; accepted: boolean; reason?: string; email?: EmailRecord }>('/api/admin/simulate-inbound', {
      method: 'POST',
      json: payload
    })
};

export function connectRealtime(
  isAuthenticatedOrGetter: boolean | (() => boolean),
  onEvent: (event: { type: string; payload: Record<string, unknown> }) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  const resolveAuthed = () =>
    typeof isAuthenticatedOrGetter === 'function' ? isAuthenticatedOrGetter() : isAuthenticatedOrGetter;
  if (!resolveAuthed()) return () => {};
  let active = true;
  let connecting = false;
  let authFailed = false;
  let socket: WebSocket | null = null;
  let retryTimer: number | null = null;
  let pingTimer: number | null = null;
  let hasOpenedOnce = false;
  let retryDelay = 1500;

  const clearTimers = () => {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (!active || authFailed || retryTimer !== null) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const jitter = Math.round(retryDelay * 0.2 * Math.random());
    const delay = retryDelay + jitter;
    retryDelay = Math.min(60_000, Math.round(retryDelay * 1.5));
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void openSocket();
    }, delay);
  };

  const openSocket = async () => {
    if (!resolveAuthed()) {
      authFailed = true;
      onStatusChange?.(false);
      return;
    }
    if (!active || authFailed || connecting) return;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    connecting = true;
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let wsQuery = '';
      try {
        const ticketRes = await fetch('/api/me/ws-ticket', {
          method: 'POST',
          credentials: 'include'
        });
        if (ticketRes.status === 401 || ticketRes.status === 403) {
          authFailed = true;
          onStatusChange?.(false);
          if (ticketRes.status === 401) unauthorizedHandler?.();
          return;
        }
        if (ticketRes.ok) {
          const ticketData = (await ticketRes.json().catch(() => null)) as { ticket?: string } | null;
          if (ticketData?.ticket) {
            wsQuery = `ticket=${encodeURIComponent(ticketData.ticket)}`;
          }
        }
      } catch {
        // Retry via reconnect timer if ticket endpoint is unreachable
      }
      if (!active) return;
      if (!wsQuery) {
        onStatusChange?.(false);
        scheduleReconnect();
        return;
      }
      const wsUrl = `${proto}//${window.location.host}/ws?${wsQuery}`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        onStatusChange?.(false);
        scheduleReconnect();
        return;
      }
      socket = ws;

      ws.onopen = () => {
        if (!active || socket !== ws) return;
        retryDelay = 1500;
        onStatusChange?.(true);
        if (pingTimer !== null) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          }
        }, 25000);
        if (hasOpenedOnce) {
          onEvent({ type: 'reconnected', payload: {} });
        }
        hasOpenedOnce = true;
      };

      ws.onmessage = (evt) => {
        const raw = String(evt.data || '');
        if (!raw || raw === 'pong') return;
        try {
          const parsed = JSON.parse(raw) as { type: string; payload: Record<string, unknown> };
          if (parsed?.type) onEvent(parsed);
        } catch {
          // Ignore invalid realtime message
        }
      };

      ws.onerror = () => {
        ws.close();
      };

      ws.onclose = (ev) => {
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (socket === ws) {
          socket = null;
          onStatusChange?.(false);
        }
        if (ev?.code === 4001) {
          if (resolveAuthed()) {
            // Back off via scheduleReconnect so a revoked session never tight-loops every 300ms
            scheduleReconnect();
          } else {
            authFailed = true;
          }
          return;
        }
        scheduleReconnect();
      };
    } finally {
      connecting = false;
    }
  };

  const handleOnline = () => {
    if (authFailed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    retryDelay = 1500;
    if (!socket || socket.readyState === WebSocket.CLOSED) {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      void openSocket();
    }
  };

  const handleVisibilityChange = () => {
    if (!active || authFailed) return;
    if (document.visibilityState === 'hidden') {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      return;
    }
    if (document.visibilityState === 'visible') {
      retryDelay = 1500;
      if (!socket || socket.readyState === WebSocket.CLOSED) {
        if (retryTimer !== null) {
          window.clearTimeout(retryTimer);
          retryTimer = null;
        }
        void openSocket();
      }
    }
  };

  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  void openSocket();

  return () => {
    active = false;
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    clearTimers();
    socket?.close();
  };
}
