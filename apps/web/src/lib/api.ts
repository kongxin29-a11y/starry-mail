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
  UserSummary,
  VerifyPolicyMode
} from '@starry-mail/shared';

import { getSavedLang, tr, type AppLang } from './i18n.tsx';

const TOKEN_STORAGE_KEY = 'starrymail.token';
const LEGACY_TOKEN_STORAGE_KEY = 'relaymail.token';
const TAB_LOGGED_OUT_KEY = 'starrymail.tabLoggedOut';

export function getSavedToken(): string {
  try {
    const tabToken =
      sessionStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(LEGACY_TOKEN_STORAGE_KEY);
    if (tabToken) return tabToken;
    // Stay logged out in this tab across refreshes after explicit logout
    if (sessionStorage.getItem(TAB_LOGGED_OUT_KEY) === '1') return '';
    // Seed a brand-new tab / reopened browser once from the last active session
    const shared =
      localStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY) || '';
    if (shared) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, shared);
    }
    return shared;
  } catch {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY) || '';
  }
}

export function setSavedToken(token: string): void {
  try {
    if (token) {
      sessionStorage.removeItem(TAB_LOGGED_OUT_KEY);
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
      // Remember latest login for future browser reopens; already-open tabs keep their own sessionStorage
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
    } else {
      const prevTabToken =
        sessionStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(LEGACY_TOKEN_STORAGE_KEY) || '';
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
      sessionStorage.setItem(TAB_LOGGED_OUT_KEY, '1');
      if (prevTabToken && localStorage.getItem(TOKEN_STORAGE_KEY) === prevTabToken) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
      if (prevTabToken && localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY) === prevTabToken) {
        localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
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

async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const headers = new Headers(init?.headers);
  const token = getSavedToken();
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (init?.json !== undefined) headers.set('content-type', 'application/json');

  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body
  });

  const data = (await response.json().catch(() => ({}))) as any;
  if (!response.ok || data?.ok === false) {
    const fallback = tr(getSavedLang(), {
      zh: '请求失败',
      'zh-TW': '請求失敗',
      en: 'Request failed',
      ja: 'リクエストに失敗しました',
      ko: '요청에 실패했습니다',
      de: 'Anfrage fehlgeschlagen',
      fr: 'Échec de la requête',
      es: 'Error en la solicitud'
    });
    throw new ApiError(response.status, data?.message || `${fallback} (${response.status})`, data?.code);
  }
  return data as T;
}

export const api = {
  bootstrap: () => request<{ ok: true; config: SystemConfigPublic }>('/api/bootstrap'),

  login: (email: string, password: string, turnstileToken?: string) =>
    request<{ ok: true; token: string; user: UserSummary }>('/api/auth/login', {
      method: 'POST',
      json: { email, password, ...(turnstileToken ? { turnstileToken } : {}) }
    }),

  logout: () =>
    request<{ ok: true }>('/api/auth/logout', {
      method: 'POST'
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

  checkUpdate: () =>
    request<{
      ok: true;
      currentVersion: string;
      latestVersion: string;
      hasUpdate: boolean;
      releaseUrl: string;
      releaseNotes: string;
      publishedAt: string | null;
      canAutoSync: boolean;
      checkError?: string;
    }>('/api/admin/update/check'),

  applyUpdate: () =>
    request<{ ok: boolean; message?: string; mergeType?: string }>('/api/admin/update/apply', {
      method: 'POST'
    }),

  forgotPassword: (payload: { email: string; turnstileToken?: string }) =>
    request<{ ok: boolean }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  resetPassword: (payload: { email: string; code?: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  generateRecoveryCode: () =>
    request<{ ok: boolean; recoveryCode: string }>('/api/me/recovery-code', {
      method: 'POST'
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

  getEmails: (params: {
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
    if (params.ownerUserId) query.set('ownerUserId', String(params.ownerUserId));
    if (params.allType && params.allType !== 'all') query.set('allType', params.allType);
    if (params.memberOnly) query.set('memberOnly', 'true');
    if (params.customAliasOnly) query.set('customAliasOnly', 'true');
    if (params.sort) query.set('sort', params.sort);
    if (params.q) query.set('q', params.q);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.offset) query.set('offset', String(params.offset));
    return request<{ ok: true; items: EmailRecord[]; total: number; counts: FolderCounts }>(`/api/emails?${query.toString()}`);
  },

  getEmailDetail: (id: number) =>
    request<{ ok: true; email: EmailRecord; thread: EmailRecord[] }>(`/api/emails/${id}`),

  fetchEmailAttachment: async (
    emailId: number,
    attId: string,
    onProgress?: (percent: number) => void
  ): Promise<{ url: string; blob: Blob }> => {
    const token = getSavedToken();
    const res = await fetch(`/api/emails/${emailId}/attachments/${encodeURIComponent(attId)}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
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
  },

  fetchEmailAttachmentBlobUrl: async (emailId: number, attId: string): Promise<string> => {
    const res = await api.fetchEmailAttachment(emailId, attId);
    return res.url;
  },

  downloadProtectedFile: async (path: string, fallbackName: string): Promise<void> => {
    const token = getSavedToken();
    const res = await fetch(path, {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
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
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  translateEmail: (id: number, force = false, targetLang?: AppLang) =>
    request<{ ok: true; skipped: boolean; translation: EmailTranslation | null }>(`/api/emails/${id}/translate`, {
      method: 'POST',
      json: { force, ...(targetLang ? { targetLang } : {}) }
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
    request<{ ok: true; count: number }>('/api/emails/trash/empty', {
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
    defaultTheme?: 'light' | 'dark';
    noticeEnabled?: boolean;
  noticeSpeed?: number;
    noticeTitle?: string;
    noticeContent?: string;
    domains?: string[];
    brevoApiKeys?: string[];
    resendApiKey?: string;
    s3Enabled?: boolean;
    s3Endpoint?: string;
    s3Region?: string;
    s3Bucket?: string;
    s3AccessKeyId?: string;
    s3SecretAccessKey?: string;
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
    turnstileEnabled?: boolean;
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
    request<{ ok: true; deleted: number }>('/api/admin/emails/cleanup', {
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
        realtimeBound: boolean;
        brevoWebhookSecret: boolean;
        primaryDomain: string;
        dns: { mx: boolean; spf: boolean; dmarc: boolean };
      };
    }>('/api/admin/setup-check'),

  totpSetup: () =>
    request<{ ok: true; secret: string; otpauthUrl: string }>('/api/me/totp/setup', { method: 'POST' }),

  totpEnable: (code: string) =>
    request<{ ok: true; enabled: boolean }>('/api/me/totp/enable', {
      method: 'POST',
      body: JSON.stringify({ code })
    }),

  totpDisable: () =>
    request<{ ok: true; enabled: boolean }>('/api/me/totp/disable', { method: 'POST' }),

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
  token: string,
  onEvent: (event: { type: string; payload: Record<string, unknown> }) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (!token) return () => {};
  let active = true;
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
    if (!active || retryTimer !== null) return;
    const delay = retryDelay;
    retryDelay = Math.min(8000, Math.round(retryDelay * 1.5));
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      openSocket();
    }, delay);
  };

  const openSocket = async () => {
    if (!active) return;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let wsQuery = `token=${encodeURIComponent(token)}`;
    try {
      const ticketRes = await fetch('/api/me/ws-ticket', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` }
      });
      if (ticketRes.ok) {
        const ticketData = (await ticketRes.json().catch(() => null)) as { ticket?: string } | null;
        if (ticketData?.ticket) {
          wsQuery = `ticket=${encodeURIComponent(ticketData.ticket)}`;
        }
      }
    } catch {
      // Fallback to token query parameter if ticket endpoint is unreachable
    }
    if (!active) return;
    const wsUrl = `${proto}//${window.location.host}/ws?${wsQuery}`;
    const ws = new WebSocket(wsUrl);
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

    ws.onclose = () => {
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (socket === ws) {
        socket = null;
        onStatusChange?.(false);
      }
      scheduleReconnect();
    };
  };

  const handleOnline = () => {
    retryDelay = 1500;
    if (!socket || socket.readyState === WebSocket.CLOSED) {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      openSocket();
    }
  };

  window.addEventListener('online', handleOnline);
  openSocket();

  return () => {
    active = false;
    window.removeEventListener('online', handleOnline);
    clearTimers();
    socket?.close();
  };
}
