import type {
  AdminAnalyticsSummary,
  AdminDirectoryUser,
  AdminUserItem,
  AliasItem,
  BrevoKeyDiagnostic,
  EmailRecipient,
  EmailRecord,
  EmailTranslation,
  InviteCodeItem,
  InviteUsageItem,
  MailboxFolder,
  PermissionKey,
  RoleGroup,
  SendQuotaMode,
  SystemConfigPublic,
  UserSummary,
  VerifyPolicyMode
} from '@relay-mail/shared';

import { getSavedLang, type AppLang } from './i18n.tsx';

const TOKEN_STORAGE_KEY = 'relaymail.token';

export function getSavedToken(): string {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export function setSavedToken(token: string): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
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
    headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body
  });

  const data = (await response.json().catch(() => ({}))) as any;
  if (!response.ok || data?.ok === false) {
    const fallback = getSavedLang() === 'en' ? 'Request failed' : '请求失败';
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

  register: (payload: {
    localPart: string;
    domain: string;
    password: string;
    name?: string;
    inviteCode?: string;
    turnstileToken?: string;
  }) =>
    request<{ ok: true; token: string; user: UserSummary }>('/api/auth/register', {
      method: 'POST',
      json: payload
    }),

  getProfile: () => request<{ ok: true; user: UserSummary }>('/api/me/profile'),

  updateProfile: (payload: { name?: string; currentPassword?: string; newPassword?: string }) =>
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

  updateAlias: (id: number, patch: { label?: string; status?: 'active' | 'muted'; pinned?: boolean }) =>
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

  fetchEmailAttachmentBlobUrl: async (emailId: number, attId: string): Promise<string> => {
    const token = getSavedToken();
    const res = await fetch(`/api/emails/${emailId}/attachments/${encodeURIComponent(attId)}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new ApiError(res.status, '附件加载失败');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  downloadProtectedFile: async (path: string, fallbackName: string): Promise<void> => {
    const token = getSavedToken();
    const res = await fetch(path, {
      headers: token ? { authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new ApiError(res.status, '文件下载失败');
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
    autoTranslate?: boolean;
    defaultTheme?: 'light' | 'dark';
    noticeEnabled?: boolean;
  noticeSpeed?: number;
    noticeTitle?: string;
    noticeContent?: string;
    domains?: string[];
    brevoApiKeys?: string[];
    trashRetentionDays?: number;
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
  onEvent: (event: { type: string; payload: Record<string, unknown> }) => void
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

  const openSocket = () => {
    if (!active) return;
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    socket = ws;

    ws.onopen = () => {
      if (!active || socket !== ws) return;
      retryDelay = 1500;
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
      if (socket === ws) socket = null;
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
