import type { SystemConfigPublic } from '@starry-mail/shared';
import type { FolderCounts } from './api.ts';

export const EMPTY_COUNTS: FolderCounts = {
  unifiedUnread: 0,
  otpCount: 0,
  unreadCount: 0,
  starredCount: 0,
  sentCount: 0,
  draftCount: 0,
  spamCount: 0,
  trashCount: 0
};

export const CONFIG_CACHE_KEY = 'starrymail.configCache';
export const USER_CACHE_KEY = 'starrymail.userCache';

export const DEFAULT_CONFIG: SystemConfigPublic = {
  siteName: 'StarryMail',
  allowRegister: true,
  requireInviteCode: false,
  allowMintAlias: true,
  minEmailPrefix: 1,
  reservedPrefixes: [],
  globalBanSenders: [],
  receiveEnabled: true,
  sendEnabled: true,
  otpAutoExtract: true,
  autoTranslate: false,
  defaultTheme: 'light',
  defaultLang: 'zh',
  noticeEnabled: false,
  noticeSpeed: 18,
  noticeTitle: '',
  noticeContent: '',
  domains: [],
  hasBrevoApiKey: false,
  brevoKeysMasked: [],
  brevoKeyCount: 0,
  webhookPath: '/api/webhooks/brevo',
  trashRetentionDays: 30,
  allowCatchAll: true,
  internalDirectSend: true,
  registerVerify: 'close',
  loginVerify: 'close',
  addVerify: 'close',
  registerVerifyCount: 3,
  loginVerifyCount: 3,
  addVerifyCount: 3,
  turnstileSiteKey: '',
  hasTurnstileSecret: false,
  tgBotEnabled: false,
  tgChatId: '',
  hasTgBotToken: false,
  forwardEnabled: false,
  forwardEmails: [],
  forwardRuleMode: 'all',
  forwardRuleEmails: [],
  customWebhookEnabled: false,
  customWebhookUrl: '',
  hasCustomWebhookSecret: false,
  hasR2Storage: false
};

export function readCachedJson<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeCachedJson(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function readConfigCache(): SystemConfigPublic | null {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    return raw ? (JSON.parse(raw) as SystemConfigPublic) : null;
  } catch {
    return null;
  }
}

export function writeConfigCache(value: SystemConfigPublic): void {
  try {
    const publicSafe: SystemConfigPublic = {
      ...value,
      reservedPrefixes: [],
      globalBanSenders: [],
      tgChatId: '',
      customWebhookUrl: '',
      webhookPath: ''
    };
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(publicSafe));
  } catch {
    // ignore storage quota errors
  }
}

const SESSION_CACHE_FOLDERS = ['unified', 'unread', 'otp', 'sent', 'drafts', 'starred', 'spam', 'trash'] as const;

export function clearTabAccountCaches(): void {
  writeCachedJson(USER_CACHE_KEY, null);
  writeCachedJson('starrymail.aliasesCache', null);
  writeCachedJson('starrymail.countsCache', null);
  writeCachedJson('starrymail.directoryCache', null);
  try {
    sessionStorage.removeItem('starrymail.adminCache');
  } catch {
    // ignore storage access errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('starrymail:clear-admin-cache'));
  }
  SESSION_CACHE_FOLDERS.forEach((f) => writeCachedJson(`starrymail.emailsCache.${f}`, null));
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('starrymail.emailsCache.')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // ignore storage access errors
  }
}
