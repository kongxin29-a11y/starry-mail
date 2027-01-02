import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Megaphone, WifiOff } from 'lucide-react';
import {
  generateRandomPrefix,
  type AdminDirectoryUser,
  type AliasItem,
  type EmailRecord,
  type MailboxFolder,
  type SystemConfigPublic,
  type UserSummary,
  type WorkspaceSection
} from '@starry-mail/shared';
import { api, broadcastLogoutSignal, clearLegacyTokenStorage, connectRealtime, LOGOUT_SIGNAL_KEY, setOnUnauthorized, type FolderCounts } from './lib/api.ts';
import { copyText } from './lib/format.ts';
import { isSoundEnabled, playNotificationChime, playSendSound, setupAudioUnlock } from './lib/sound.ts';
import { localizeNoticeContent, localizeNoticeTitle, tr, useI18n } from './lib/i18n.tsx';
import { AuthView } from './components/AuthView.tsx';
import { OpticalBackdrop } from './components/OpticalBackdrop.tsx';
import { NavigationPod } from './components/NavigationPod.tsx';
import { IdentityShelfPod } from './components/IdentityShelfPod.tsx';
import { AdminMailDirectoryPod } from './components/AdminMailDirectoryPod.tsx';
import { StagePod } from './components/StagePod.tsx';
import { clearAttachmentPreviewCache, ReadingModalSheet } from './components/ReadingModalSheet.tsx';
import { ComposerModal } from './components/ComposerModal.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { SettingsWorkspace, clearAdminDataCache } from './components/SettingsWorkspace.tsx';

interface ToastBanner {
  id: number;
  message: string;
  otpCode?: string | null;
  isError?: boolean;
}

const EMPTY_COUNTS: FolderCounts = {
  unifiedUnread: 0,
  otpCount: 0,
  unreadCount: 0,
  starredCount: 0,
  sentCount: 0,
  draftCount: 0,
  spamCount: 0,
  trashCount: 0
};

const CONFIG_CACHE_KEY = 'starrymail.configCache';
const USER_CACHE_KEY = 'starrymail.userCache';

const DEFAULT_CONFIG: SystemConfigPublic = {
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

function readCachedJson<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCachedJson(key: string, value: unknown): void {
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

function readConfigCache(): SystemConfigPublic | null {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    return raw ? (JSON.parse(raw) as SystemConfigPublic) : null;
  } catch {
    return null;
  }
}

function writeConfigCache(value: SystemConfigPublic): void {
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

function clearTabAccountCaches(): void {
  writeCachedJson(USER_CACHE_KEY, null);
  writeCachedJson('starrymail.aliasesCache', null);
  writeCachedJson('starrymail.countsCache', null);
  writeCachedJson('starrymail.directoryCache', null);
  clearAdminDataCache();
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

export function App() {
  const { lang, applyDefaultLang, t } = useI18n();
  const [config, setConfig] = useState<SystemConfigPublic>(
    () => readConfigCache() || DEFAULT_CONFIG
  );
  const [user, setUser] = useState<UserSummary | null>(() => readCachedJson<UserSummary>(USER_CACHE_KEY));
  const [authChecking, setAuthChecking] = useState(() => !readCachedJson<UserSummary>(USER_CACHE_KEY));
  const [isDark, setIsDark] = useState(() => localStorage.getItem('relaymail.theme') === 'dark');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [userAutoTranslate, setUserAutoTranslate] = useState<'inherit' | 'on' | 'off'>(() => {
    const saved = localStorage.getItem('relaymail.autoTranslate');
    return saved === 'true' ? 'on' : saved === 'false' ? 'off' : 'inherit';
  });

  const [aliases, setAliases] = useState<AliasItem[]>(() =>
    readCachedJson<AliasItem[]>('starrymail.aliasesCache') || []
  );
  const [counts, setCounts] = useState<FolderCounts>(() =>
    readCachedJson<FolderCounts>('starrymail.countsCache') || EMPTY_COUNTS
  );
  const [section, setSection] = useState<WorkspaceSection>('mail');
  const [folder, setFolder] = useState<MailboxFolder>(() =>
    localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified'
  );
  const [activeAliasId, setActiveAliasId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  useEffect(() => {
    if (!searchQuery.trim()) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [emails, setEmails] = useState<EmailRecord[]>(() => {
    const startFolder = localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified';
    return readCachedJson<EmailRecord[]>(`starrymail.emailsCache.${startFolder}`) || [];
  });
  const [emailsTotal, setEmailsTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const [allType, setAllType] = useState<'all' | 'inbound' | 'outbound' | 'trash' | 'noone'>('all');
  const [allSort, setAllSort] = useState<'asc' | 'desc'>('desc');
  const [allOwnerFilter, setAllOwnerFilter] = useState<{ id: number; email: string } | null>(null);
  const [allAliasFilter, setAllAliasFilter] = useState<{ id: number; address: string } | null>(null);
  const [allMemberOnly, setAllMemberOnly] = useState(false);
  const [allCustomAliasOnly, setAllCustomAliasOnly] = useState(false);
  const [allGrouped, setAllGrouped] = useState(true);
  const [auditDirectory, setAuditDirectory] = useState<AdminDirectoryUser[]>(() =>
    readCachedJson<AdminDirectoryUser[]>('starrymail.directoryCache') || []
  );
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);

  const [selectedEmail, setSelectedEmail] = useState<EmailRecord | null>(null);
  const [selectedThread, setSelectedThread] = useState<EmailRecord[]>([]);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);

  const [composerOpen, setComposerOpen] = useState(false);
  const [mobilePodOpen, setMobilePodOpen] = useState(false);
  const [mobileShelfOpen, setMobileShelfOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'new' | 'reply' | 'forward' | 'draft'>('new');
  const [composerTarget, setComposerTarget] = useState<EmailRecord | null>(null);
  const [composerAliasId, setComposerAliasId] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback((message: string, isError = false, otpCode?: string | null) => {
    const id = Date.now();
    setToast({ id, message, isError, otpCode });
    if (isSoundEnabled()) {
      playNotificationChime();
    }
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  useEffect(() => {
    const onCustomToast = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string; isError?: boolean }>).detail;
      if (detail?.message) {
        notify(detail.message, Boolean(detail.isError));
      }
    };
    window.addEventListener('starrymail:toast', onCustomToast);
    return () => window.removeEventListener('starrymail:toast', onCustomToast);
  }, [notify]);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('relaymail.theme', next ? 'dark' : 'light');
      document.getElementById('theme-color-meta')?.setAttribute('content', next ? '#0B101B' : '#DCE4F0');
      return next;
    });
  }, []);

  const handleCopy = useCallback(
    async (value: string, successLabel?: string) => {
      const ok = await copyText(value);
      notify(ok ? successLabel || t('copiedValue', { value }) : t('copyFailed'), !ok);
    },
    [notify, t]
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      // Remove legacy unscoped avatar and any legacy localStorage/sessionStorage JWT keys
      localStorage.removeItem('starrymail.avatar');
    } catch {
      // ignore
    }
    clearLegacyTokenStorage();
    let mounted = true;

    const bootPromise = api
      .bootstrap()
      .then((boot) => {
        if (!mounted) return;
        setConfig(boot.config);
        writeConfigCache(boot.config);
        if (!localStorage.getItem('relaymail.theme')) {
          const nextDark = boot.config.defaultTheme === 'dark';
          setIsDark(nextDark);
          document.documentElement.classList.toggle('dark', nextDark);
          document.getElementById('theme-color-meta')?.setAttribute('content', nextDark ? '#0B101B' : '#DCE4F0');
        }
        if (boot.config.defaultLang) {
          applyDefaultLang(boot.config.defaultLang);
        }
      })
      .catch(() => {
        if (mounted) notify(t('serviceConnectFailed'), true);
      });

    const authReqSeq = authSessionSeqRef.current;
    void api
      .getProfile()
      .then((profile) => {
        if (!mounted || authReqSeq !== authSessionSeqRef.current) return;
        setUser(profile.user);
        writeCachedJson(USER_CACHE_KEY, profile.user);
      })
      .catch((err: any) => {
        if (authReqSeq !== authSessionSeqRef.current) return;
        // Only clear session on explicit auth rejection (401/403), never on transient offline/5xx
        if (err?.status === 401 || err?.status === 403) {
          clearLegacyTokenStorage();
          clearTabAccountCaches();
          clearAttachmentPreviewCache();
          if (mounted) setUser(null);
        }
      })
      .finally(() => {
        if (mounted) setAuthChecking(false);
      });

    void bootPromise;
    return () => {
      mounted = false;
    };
  }, [notify, applyDefaultLang]);

  useEffect(() => {
    document.title = config.siteName || 'StarryMail';
  }, [config.siteName]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const boot = await api.bootstrap();
      setConfig(boot.config);
      writeConfigCache(boot.config);
    } catch {
      // ignore background config refresh errors
    }
  }, []);

  const aliasesReqSeqRef = useRef(0);
  const directoryReqSeqRef = useRef(0);
  const hasLoadedDirRef = useRef(auditDirectory.length > 0);
  const authSessionSeqRef = useRef(0);
  const detailReqSeqRef = useRef(0);
  const emailsReqSeqRef = useRef(0);
  const emailsContextEpochRef = useRef(0);
  const loadMoreReqSeqRef = useRef(0);
  const emailsCountRef = useRef(0);
  emailsCountRef.current = emails.length;
  const emailsCacheRef = useRef<Record<string, { items: EmailRecord[]; total: number }>>({});
  const prevInboundIdRef = useRef<number | null>(null);
  const lastReceiveChimeRef = useRef(0);
  const isAdminUser = Boolean(user && user.role === 'admin');

  const loadAliases = useCallback(async () => {
    const reqSeq = ++aliasesReqSeqRef.current;
    try {
      const res = await api.getAliases();
      if (reqSeq !== aliasesReqSeqRef.current) return;
      setAliases(res.aliases);
      writeCachedJson('starrymail.aliasesCache', res.aliases);
    } catch {
      // ignore background alias refresh errors
    }
  }, []);

  const loadDirectory = useCallback(async () => {
    if (!isAdminUser) return;
    const reqSeq = ++directoryReqSeqRef.current;
    if (!hasLoadedDirRef.current) setDirectoryLoading(true);
    try {
      const res = await api.adminGetEmailDirectory();
      if (reqSeq !== directoryReqSeqRef.current) return;
      hasLoadedDirRef.current = true;
      setAuditDirectory(res.directory);
      writeCachedJson('starrymail.directoryCache', res.directory);
    } catch {
      // ignore background directory load error
    } finally {
      if (reqSeq === directoryReqSeqRef.current) {
        setDirectoryLoading(false);
      }
    }
  }, [isAdminUser]);

  useEffect(() => {
    setupAudioUnlock();
  }, []);

  const loadEmails = useCallback(async (opts?: { silent?: boolean }) => {
    const reqSeq = ++emailsReqSeqRef.current;
    if (!opts?.silent) {
      emailsContextEpochRef.current += 1;
      loadMoreReqSeqRef.current += 1;
      setLoadingMore(false);
    }
    const cacheKey = `${folder}:${folder === 'unified' ? activeAliasId ?? 'all' : folder === 'all' ? `${allOwnerFilter?.id ?? 'all'}:${allAliasFilter?.id ?? 'all'}` : 'all'}`;
    if (!opts?.silent && emailsCacheRef.current[cacheKey] === undefined) {
      setFeedLoading(true);
    }
    const fetchLimit = opts?.silent ? Math.min(200, Math.max(80, emailsCountRef.current)) : 80;
    try {
      const res = await api.getEmails({
        folder,
        aliasId: folder === 'unified' ? activeAliasId : folder === 'all' ? allAliasFilter?.id || null : null,
        ownerUserId: folder === 'all' ? allOwnerFilter?.id || null : null,
        allType: folder === 'all' ? allType : undefined,
        memberOnly: folder === 'all' ? allMemberOnly : undefined,
        customAliasOnly: folder === 'all' ? allCustomAliasOnly : undefined,
        sort: folder === 'all' ? allSort : undefined,
        q: debouncedSearchQuery.trim() || undefined,
        limit: fetchLimit,
        offset: 0
      });
      if (reqSeq !== emailsReqSeqRef.current) return;
      if (!debouncedSearchQuery.trim()) {
        emailsCacheRef.current[cacheKey] = { items: res.items, total: res.total };
        if (activeAliasId === null && folder !== 'all') {
          const compact = res.items.slice(0, 40).map((item) => ({ ...item, htmlBody: '' }));
          writeCachedJson(`starrymail.emailsCache.${folder}`, compact);
        }
        writeCachedJson('starrymail.countsCache', res.counts);
      }
      if (folder === 'unified' && activeAliasId === null && !debouncedSearchQuery.trim()) {
        const newestInbound = res.items.find((item) => item.direction !== 'outbound');
        if (newestInbound) {
          if (
            prevInboundIdRef.current !== null &&
            newestInbound.id > prevInboundIdRef.current &&
            Date.now() - lastReceiveChimeRef.current > 3000 &&
            isSoundEnabled()
          ) {
            lastReceiveChimeRef.current = Date.now();
            playNotificationChime();
          }
          prevInboundIdRef.current = Math.max(prevInboundIdRef.current ?? 0, newestInbound.id);
        } else if (prevInboundIdRef.current === null) {
          prevInboundIdRef.current = 0;
        }
      }
      setEmails((prev) => {
        if (!opts?.silent || prev.length <= 200 || res.items.length < fetchLimit) return res.items;
        const freshIds = new Set(res.items.map((item) => item.id));
        const lastFreshId = res.items[res.items.length - 1]?.id;
        const boundaryIdx = lastFreshId !== undefined ? prev.findIndex((item) => item.id === lastFreshId) : -1;
        const olderTail =
          boundaryIdx >= 0
            ? prev.slice(boundaryIdx + 1).filter((item) => !freshIds.has(item.id))
            : prev.slice(res.items.length).filter((item) => !freshIds.has(item.id));
        return [...res.items, ...olderTail];
      });
      setEmailsTotal(res.total);
      setCounts(res.counts);
    } catch (err: any) {
      if (reqSeq !== emailsReqSeqRef.current) return;
      if (!opts?.silent) {
        notify(err?.message || t('loadEmailsFailed'), true);
      }
    } finally {
      if (reqSeq === emailsReqSeqRef.current && !opts?.silent) {
        setFeedLoading(false);
      }
    }
  }, [
    folder,
    activeAliasId,
    allAliasFilter,
    allOwnerFilter,
    allType,
    allMemberOnly,
    allCustomAliasOnly,
    allSort,
    debouncedSearchQuery,
    notify,
    t
  ]);

  const handleLoadMoreEmails = useCallback(async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    const ctxEpoch = emailsContextEpochRef.current;
    const moreSeq = ++loadMoreReqSeqRef.current;
    try {
      const res = await api.getEmails({
        folder,
        aliasId: folder === 'unified' ? activeAliasId : folder === 'all' ? allAliasFilter?.id || null : null,
        ownerUserId: folder === 'all' ? allOwnerFilter?.id || null : null,
        allType: folder === 'all' ? allType : undefined,
        memberOnly: folder === 'all' ? allMemberOnly : undefined,
        customAliasOnly: folder === 'all' ? allCustomAliasOnly : undefined,
        sort: folder === 'all' ? allSort : undefined,
        q: debouncedSearchQuery.trim() || undefined,
        limit: 80,
        offset: emails.length
      });
      if (ctxEpoch !== emailsContextEpochRef.current || moreSeq !== loadMoreReqSeqRef.current) return;
      setEmails((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const additions = res.items.filter((item) => !seen.has(item.id));
        return [...prev, ...additions];
      });
      setEmailsTotal(res.total);
      setCounts(res.counts);
    } catch (err: any) {
      if (ctxEpoch === emailsContextEpochRef.current && moreSeq === loadMoreReqSeqRef.current) {
        notify(err?.message || t('loadEmailsFailed'), true);
      }
    } finally {
      if (moreSeq === loadMoreReqSeqRef.current) {
        setLoadingMore(false);
      }
    }
  }, [
    loadingMore,
    folder,
    activeAliasId,
    allAliasFilter,
    allOwnerFilter,
    allType,
    allMemberOnly,
    allCustomAliasOnly,
    allSort,
    debouncedSearchQuery,
    emails.length,
    notify,
    t
  ]);

  useEffect(() => {
    if (!user) return;
    void loadAliases();
    void loadEmails();
    if (folder === 'all' && isAdminUser) {
      void loadDirectory();
    }
  }, [user, isAdminUser, folder, loadAliases, loadEmails, loadDirectory]);

  useEffect(() => {
    if (!user || !isAdminUser) return;
    const timer = window.setTimeout(() => {
      void loadDirectory();
    }, 180);
    return () => window.clearTimeout(timer);
    // Prefetch admin directory once per session so opening All Emails is instant
  }, [user?.id, isAdminUser]);

  const wsHandlersRef = useRef({
    folder,
    isAdminUser,
    userId: user?.id ?? 0,
    loadAliases,
    loadEmails,
    loadDirectory,
    notify,
    t
  });
  wsHandlersRef.current = {
    folder,
    isAdminUser,
    userId: user?.id ?? 0,
    loadAliases,
    loadEmails,
    loadDirectory,
    notify,
    t
  };

  useEffect(() => {
    if (!user?.id) return;
    const syncSilent = () => {
      const cur = wsHandlersRef.current;
      void cur.loadAliases();
      void cur.loadEmails({ silent: true });
      if (cur.isAdminUser && cur.folder === 'all') {
        void cur.loadDirectory();
      }
    };

    let wsConnected = false;
    let lastFallbackPoll = Date.now();
    const disconnect = connectRealtime(
      () => Boolean(wsHandlersRef.current.userId),
      (event) => {
        const cur = wsHandlersRef.current;
        if (event.type === 'email:new') {
          syncSilent();
          const eventUserId = typeof event.payload.userId === 'number' ? event.payload.userId : null;
          const isOwnEvent = eventUserId === null || eventUserId === cur.userId;
          if (!isOwnEvent) return;
          const otp = typeof event.payload.otpCode === 'string' ? event.payload.otpCode : null;
          if (otp) {
            cur.notify(cur.t('newOtpNotify', { code: otp }), false, otp);
          } else if (event.payload.direction !== 'outbound') {
            cur.notify(cur.t('newEmailNotify', { subject: String(event.payload.subject || '') }));
          }
          if (event.payload.direction !== 'outbound') {
            lastReceiveChimeRef.current = Date.now();
          }
          if (
            event.payload.direction !== 'outbound' &&
            localStorage.getItem('relaymail.desktopNotify') === 'true' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              const senderLabel = String(event.payload.fromName || event.payload.fromAddress || '').trim();
              const subj = String(event.payload.subject || '').trim();
              const notifBody = [senderLabel, subj].filter(Boolean).join(' · ');
              const notif = new Notification(otp ? cur.t('notifOtpTitle', { code: otp }) : cur.t('notifEmailTitle'), {
                body: notifBody,
                tag: otp ? `starrymail-otp-${otp}` : `starrymail-mail-${Date.now()}`
              });
              notif.onclick = () => {
                window.focus();
                if (otp) {
                  void copyText(otp);
                }
                notif.close();
              };
            } catch {
              // Android Chrome throws TypeError on new Notification(); ignore safely
            }
          }
        } else if (event.type === 'email:status') {
          void cur.loadEmails({ silent: true });
          if (cur.isAdminUser && cur.folder === 'all') {
            void cur.loadDirectory();
          }
        } else if (event.type === 'reconnected') {
          syncSilent();
        }
      },
      (connected) => {
        wsConnected = connected;
        if (connected) lastFallbackPoll = Date.now();
      }
    );

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      // When WebSocket is healthy, only run a gentle 60s safety sync instead of hammering every 10s
      if (wsConnected && Date.now() - lastFallbackPoll < 60000) return;
      lastFallbackPoll = Date.now();
      const cur = wsHandlersRef.current;
      void cur.loadEmails({ silent: true });
      if (cur.isAdminUser && cur.folder === 'all') {
        void cur.loadDirectory();
      }
    }, 10000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncSilent();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      disconnect();
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [user?.id, sessionEpoch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (mobilePodOpen || mobileShelfOpen) {
          setMobilePodOpen(false);
          setMobileShelfOpen(false);
        } else if (paletteOpen) {
          setPaletteOpen(false);
        } else if (selectedEmail && !composerOpen) {
          detailReqSeqRef.current += 1;
          setSelectedEmail(null);
          setSelectedThread([]);
        } else if (section !== 'mail' && !composerOpen) {
          handleSelectSection('mail');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobilePodOpen, mobileShelfOpen, paletteOpen, selectedEmail, composerOpen, section]);

  function handleSelectView(nextFolder: MailboxFolder, nextAliasId: number | null = null) {
    if (nextFolder !== folder || nextAliasId !== activeAliasId) {
      emailsReqSeqRef.current++;
      loadMoreReqSeqRef.current += 1;
      setLoadingMore(false);
      const nextKey = `${nextFolder}:${nextFolder === 'unified' ? nextAliasId ?? 'all' : 'all'}`;
      let cached = !searchQuery.trim() ? emailsCacheRef.current[nextKey] : undefined;
      if (!cached && !searchQuery.trim() && nextAliasId === null && nextFolder !== 'all') {
        const stored = readCachedJson<EmailRecord[]>(`starrymail.emailsCache.${nextFolder}`);
        if (stored) {
          cached = { items: stored, total: stored.length };
          emailsCacheRef.current[nextKey] = cached;
        }
      }
      setEmails(cached ? cached.items : []);
      setEmailsTotal(cached ? cached.total : 0);
      setFeedLoading(false);
    }
    setSection('mail');
    setFolder(nextFolder);
    setActiveAliasId(nextAliasId);
    if (nextFolder !== 'all') {
      setAllOwnerFilter(null);
      setAllAliasFilter(null);
    }
    setCheckedIds([]);
    detailReqSeqRef.current += 1;
    setSelectedEmail(null);
    setSelectedThread([]);

  }

  function handleOpenAllEmails(
    owner?: { id: number; email: string } | null,
    initialQuery?: string,
    alias?: { id: number; address: string } | null
  ) {
    emailsReqSeqRef.current += 1;
    loadMoreReqSeqRef.current += 1;
    setEmails([]);
    setEmailsTotal(0);
    setLoadingMore(false);
    setSection('manage-all-emails');
    setFolder('all');
    setActiveAliasId(null);
    setAllType('all');
    setAllOwnerFilter(owner ?? null);
    setAllAliasFilter(alias ?? null);
    if (initialQuery !== undefined) {
      setSearchQuery(initialQuery);
    } else if (!owner && !alias) {
      setSearchQuery('');
    } else if (alias) {
      setSearchQuery('');
    }
    setCheckedIds([]);
    detailReqSeqRef.current += 1;
    setSelectedEmail(null);
    setSelectedThread([]);

  }

  function handleSelectSection(nextSection: WorkspaceSection) {
    if (nextSection === 'manage-all-emails') {
      handleOpenAllEmails(null);
      return;
    }
    if (nextSection === 'mail' && folder === 'all') {
      setFolder('unified');
      setAllOwnerFilter(null);
      setAllAliasFilter(null);
    }
    setSection(nextSection);
    detailReqSeqRef.current += 1;
    setSelectedEmail(null);
    setSelectedThread([]);

  }

  async function handleSelectEmail(email: EmailRecord) {
    const reqSeq = ++detailReqSeqRef.current;
    setSelectedEmail(email);
    setSelectedThread([email]);
    try {
      const res = await api.getEmailDetail(email.id);
      if (reqSeq !== detailReqSeqRef.current) return;
      setSelectedEmail(res.email);
      setSelectedThread(res.thread);
      if (!email.isRead) {
        setEmails((prev) => prev.map((row) => (row.id === email.id ? { ...row, isRead: true } : row)));
        void loadAliases();
        void loadEmails({ silent: true });
      }
    } catch {
      // Keep optimistic preview
    }
  }

  async function handleMintAlias(payload: {
    localPart?: string;
    domain: string;
    label?: string;
    turnstileToken?: string;
  }) {
    const tempId = -Date.now() - Math.floor(Math.random() * 10000);
    const domain = payload.domain;
    let trimmedLocal = payload.localPart?.trim().toLowerCase() || '';
    if (!trimmedLocal) {
      const existingAddrs = new Set(aliases.map((a) => a.address.toLowerCase()));
      const minLen = Math.max(9, config.minEmailPrefix || 1);
      for (let i = 0; i < 6; i++) {
        const candidate = generateRandomPrefix(minLen);
        if (!existingAddrs.has(`${candidate}@${domain}`)) {
          trimmedLocal = candidate;
          break;
        }
      }
      if (!trimmedLocal) {
        trimmedLocal = `${generateRandomPrefix(Math.max(8, minLen))}.${Date.now().toString(36).slice(-3)}`;
      }
    }

    const requestPayload = { ...payload, localPart: trimmedLocal };
    const optimisticAddress = `${trimmedLocal}@${domain}`;
    const latestTs = aliases.reduce((maxTs, item) => {
      const ts = new Date(item.createdAt).getTime();
      return Number.isFinite(ts) && ts > maxTs ? ts : maxTs;
    }, 0);
    const optimisticCreatedAt = new Date(Math.max(Date.now(), latestTs + 1)).toISOString();

    const tempAlias: AliasItem = {
      id: tempId,
      userId: user?.id || 0,
      address: optimisticAddress,
      localPart: trimmedLocal,
      domain,
      label: payload.label?.trim() || '',
      isPrimary: false,
      status: 'active',
      pinnedOrder: 0,
      unreadCount: 0,
      lastReceivedAt: null,
      createdAt: optimisticCreatedAt
    };

    const alreadyExists = aliases.some((a) => a.address.toLowerCase() === optimisticAddress);
    if (alreadyExists) {
      notify(t('mintFailed'), true);
      return;
    }
    setAliases((prev) => {
      if (prev.some((a) => a.address.toLowerCase() === optimisticAddress)) return prev;
      const next = [...prev, tempAlias];
      writeCachedJson('starrymail.aliasesCache', next);
      return next;
    });

    try {
      const res = await api.mintAlias(requestPayload);
      setAliases((prev) => {
        const hasReal = prev.some((a) => a.id === res.alias.id);
        const next = prev
          .map((a) => (a.id === tempId ? res.alias : a))
          .filter((a, idx, arr) => (hasReal && a.id === tempId ? false : arr.findIndex((x) => x.id === a.id) === idx));
        writeCachedJson('starrymail.aliasesCache', next);
        return next;
      });
      setActiveAliasId((cur) => (cur === tempId ? res.alias.id : cur));
      // Only copy & celebrate after the server confirms creation (avoids fake email in clipboard)
      void copyText(res.alias.address).then((copied) => {
        notify(
          copied
            ? t('mintedAndCopied', { address: res.alias.address })
            : t('mintedOnly', { address: res.alias.address })
        );
      });
      if (config.addVerify === 'rule') {
        void refreshBootstrap();
      }
    } catch (err: any) {
      setAliases((prev) => {
        const next = prev.filter((a) => a.id !== tempId);
        writeCachedJson('starrymail.aliasesCache', next);
        return next;
      });
      setActiveAliasId((cur) => (cur === tempId ? null : cur));
      if (config.addVerify === 'rule') {
        void refreshBootstrap();
      }
      if (!(err?.code === 'TURNSTILE_REQUIRED' && config?.turnstileSiteKey)) {
        notify(err?.message || t('mintFailed'), true);
      }
      throw err;
    }
  }

  async function handleToggleAliasMute(alias: AliasItem) {
    const nextStatus: AliasItem['status'] = alias.status === 'muted' ? 'active' : 'muted';
    setAliases((prev) => {
      const next = prev.map((a) => (a.id === alias.id ? { ...a, status: nextStatus } : a));
      writeCachedJson('starrymail.aliasesCache', next);
      return next;
    });
    notify(
      nextStatus === 'muted'
        ? t('mutedNotify', { address: alias.address })
        : t('resumedNotify', { address: alias.address })
    );
    try {
      await api.updateAlias(alias.id, { status: nextStatus });
    } catch {
      void loadAliases();
    }
  }

  async function handleToggleAliasPin(alias: AliasItem) {
    const nextPinned = alias.pinnedOrder <= 0;
    setAliases((prev) => {
      const next = prev.map((a) => (a.id === alias.id ? { ...a, pinnedOrder: nextPinned ? 1 : 0 } : a));
      writeCachedJson('starrymail.aliasesCache', next);
      return next;
    });
    try {
      await api.updateAlias(alias.id, { pinned: nextPinned });
    } catch {
      void loadAliases();
    }
  }

  async function handleUpdateAliasMeta(
    alias: AliasItem,
    patch: { label?: string; tag?: string; color?: string }
  ) {
    setAliases((prev) => {
      const next = prev.map((a) => (a.id === alias.id ? { ...a, ...patch } : a));
      writeCachedJson('starrymail.aliasesCache', next);
      return next;
    });
    try {
      await api.updateAlias(alias.id, patch);
    } catch {
      void loadAliases();
    }
  }

  async function handleDeleteAlias(alias: AliasItem) {
    setAliases((prev) => prev.filter((a) => a.id !== alias.id));
    if (activeAliasId === alias.id) setActiveAliasId(null);
    if (alias.id < 0) return;
    try {
      await api.deleteAlias(alias.id);
      notify(t('deletedAliasNotify', { address: alias.address }));
    } catch (err: any) {
      void loadAliases();
      notify(err?.message || tr(lang, { zh: '删除失败', 'zh-TW': '刪除失敗', en: 'Delete failed', ja: '削除に失敗しました', ko: '삭제 실패', de: 'Löschen fehlgeschlagen', fr: 'Échec de la suppression', es: 'Error al eliminar' }), true);
    }
  }

  async function handleToggleStar(email: EmailRecord) {
    const nextStar = !email.isStarred;
    setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, isStarred: nextStar } : e)));
    Object.values(emailsCacheRef.current).forEach((entry) => {
      entry.items = entry.items.map((e) => (e.id === email.id ? { ...e, isStarred: nextStar } : e));
    });
    setCounts((prev) => ({
      ...prev,
      starredCount: Math.max(0, prev.starredCount + (nextStar ? 1 : -1))
    }));
    if (selectedEmail?.id === email.id) {
      setSelectedEmail({ ...selectedEmail, isStarred: nextStar });
    }
    try {
      await api.toggleStar(email.id, nextStar);
      void loadEmails({ silent: true });
    } catch {
      void loadEmails({ silent: true });
    }
  }

  async function handleTrash(ids: number[]) {
    const idSet = new Set(ids);
    const removed = emails.filter((e) => idSet.has(e.id));
    const deletedAtIso = new Date().toISOString();
    const keepInAllView = folder === 'all' && allType !== 'inbound' && allType !== 'outbound' && allType !== 'noone';
    if (keepInAllView) {
      setEmails((prev) => prev.map((e) => (idSet.has(e.id) ? { ...e, deletedAt: deletedAtIso } : e)));
    } else {
      setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
    }
    Object.entries(emailsCacheRef.current).forEach(([key, entry]) => {
      if (key === 'trash:all') return;
      if (key.startsWith('all:')) {
        entry.items = entry.items.map((e) => (idSet.has(e.id) ? { ...e, deletedAt: deletedAtIso } : e));
        return;
      }
      entry.items = entry.items.filter((e) => !idSet.has(e.id));
      entry.total = entry.items.length;
    });
    if (emailsCacheRef.current['trash:all'] && removed.length > 0) {
      const existingIds = new Set(emailsCacheRef.current['trash:all'].items.map((e) => e.id));
      const additions = removed
        .filter((e) => !existingIds.has(e.id))
        .map((e) => ({ ...e, deletedAt: deletedAtIso }));
      emailsCacheRef.current['trash:all'].items = [...additions, ...emailsCacheRef.current['trash:all'].items];
      emailsCacheRef.current['trash:all'].total = emailsCacheRef.current['trash:all'].items.length;
      writeCachedJson(
        'starrymail.emailsCache.trash',
        emailsCacheRef.current['trash:all'].items.slice(0, 40).map((item) => ({ ...item, htmlBody: '' }))
      );
    }
    if (activeAliasId === null && folder !== 'all') {
      const curKey = `${folder}:all`;
      if (emailsCacheRef.current[curKey]) {
        writeCachedJson(
          `starrymail.emailsCache.${folder}`,
          emailsCacheRef.current[curKey].items.slice(0, 40).map((item) => ({ ...item, htmlBody: '' }))
        );
      }
    }
    if (removed.length > 0) {
      if (!keepInAllView) {
        setEmailsTotal((prev) => Math.max(0, prev - removed.length));
      }
      const unreadDelta = removed.filter((e) => !e.isRead && !e.isDraft && !e.isSpam).length;
      const otpDelta = removed.filter((e) => Boolean(e.otpCode) && !e.isSpam).length;
      const starredDelta = removed.filter((e) => e.isStarred).length;
      const draftDelta = removed.filter((e) => e.isDraft).length;
      const spamDelta = removed.filter((e) => e.isSpam).length;
      setCounts((prev) => ({
        ...prev,
        unifiedUnread: Math.max(0, prev.unifiedUnread - unreadDelta),
        otpCount: Math.max(0, prev.otpCount - otpDelta),
        starredCount: Math.max(0, prev.starredCount - starredDelta),
        draftCount: Math.max(0, prev.draftCount - draftDelta),
        spamCount: Math.max(0, prev.spamCount - spamDelta),
        trashCount: prev.trashCount + removed.length
      }));
    }
    setCheckedIds([]);
    if (selectedEmail && idSet.has(selectedEmail.id)) {
      detailReqSeqRef.current += 1;
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    notify(t('trashedNotify', { count: ids.length }));
    try {
      await api.trashEmails(ids);
      void loadEmails({ silent: true });
      void loadAliases();
    } catch (err: any) {
      notify(err?.message || t('loadEmailsFailed'), true);
      void loadEmails({ silent: true });
    }
  }

  async function handleRestore(ids: number[]) {
    const idSet = new Set(ids);
    setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
    Object.values(emailsCacheRef.current).forEach((entry) => {
      entry.items = entry.items.filter((e) => !idSet.has(e.id));
    });
    setCheckedIds([]);
    if (selectedEmail && idSet.has(selectedEmail.id)) {
      detailReqSeqRef.current += 1;
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    notify(t('restoredNotify', { count: ids.length }));
    try {
      await api.restoreEmails(ids);
      void loadEmails({ silent: true });
      void loadAliases();
    } catch (err: any) {
      notify(err?.message || t('loadEmailsFailed'), true);
      void loadEmails({ silent: true });
    }
  }

  async function handlePermanentDelete(ids: number[]) {
    const idSet = new Set(ids);
    const removed = emails.filter((e) => idSet.has(e.id));
    setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
    Object.values(emailsCacheRef.current).forEach((entry) => {
      entry.items = entry.items.filter((e) => !idSet.has(e.id));
      entry.total = entry.items.length;
    });
    if (removed.length > 0) {
      setEmailsTotal((prev) => Math.max(0, prev - removed.length));
      if (folder === 'trash') {
        setCounts((prev) => ({
          ...prev,
          trashCount: Math.max(0, prev.trashCount - removed.length)
        }));
      }
    }
    setCheckedIds([]);
    if (selectedEmail && idSet.has(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    notify(t('permDeletedNotify', { count: ids.length }));
    try {
      await api.permanentDelete(ids);
      void loadEmails({ silent: true });
    } catch (err: any) {
      notify(err?.message || t('loadEmailsFailed'), true);
      void loadEmails({ silent: true });
    }
  }

  async function handleEmptyTrash() {
    const prevCount = Math.max(emails.length, emailsTotal, counts.trashCount);
    setEmails([]);
    setEmailsTotal(0);
    if (emailsCacheRef.current['trash:all']) {
      emailsCacheRef.current['trash:all'] = { items: [], total: 0 };
    }
    setCheckedIds([]);
    setSelectedEmail(null);
    setSelectedThread([]);
    setCounts((prev) => ({ ...prev, trashCount: 0 }));
    notify(t('emptiedTrashNotify', { count: prevCount }));
    try {
      await api.emptyTrash();
      void loadEmails({ silent: true });
    } catch (err: any) {
      notify(err?.message || t('loadEmailsFailed'), true);
      void loadEmails({ silent: true });
    }
  }

  async function handleMarkSpam(ids: number[], isSpam: boolean) {
    const idSet = new Set(ids);
    setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
    Object.values(emailsCacheRef.current).forEach((entry) => {
      entry.items = entry.items.filter((e) => !idSet.has(e.id));
    });
    setCheckedIds([]);
    if (selectedEmail && idSet.has(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    notify(isSpam ? t('spamMarkedNotify') : t('spamRestoredNotify'));
    try {
      await api.markSpam(ids, isSpam);
      void loadEmails({ silent: true });
      void loadAliases();
    } catch (err: any) {
      notify(err?.message || t('loadEmailsFailed'), true);
      void loadEmails({ silent: true });
    }
  }

  const recentContacts = useMemo(() => {
    const owned = new Set(aliases.map((a) => a.address.toLowerCase()));
    const set = new Set<string>();
    for (const item of emails) {
      if (item.fromAddress && !owned.has(item.fromAddress.toLowerCase())) {
        set.add(item.fromAddress.toLowerCase());
      }
      for (const rec of [...(item.toList || []), ...(item.ccList || []), ...(item.bccList || [])]) {
        if (rec.address && !owned.has(rec.address.toLowerCase())) {
          set.add(rec.address.toLowerCase());
        }
      }
      if (set.size >= 30) break;
    }
    return Array.from(set);
  }, [emails, aliases]);

  const resetAccountState = useCallback(() => {
    authSessionSeqRef.current += 1;
    aliasesReqSeqRef.current += 1;
    directoryReqSeqRef.current += 1;
    hasLoadedDirRef.current = false;
    detailReqSeqRef.current += 1;
    emailsReqSeqRef.current += 1;
    loadMoreReqSeqRef.current += 1;
    prevInboundIdRef.current = null;
    lastReceiveChimeRef.current = 0;
    clearTabAccountCaches();
    clearAttachmentPreviewCache();
    emailsCacheRef.current = {};
    setSection('mail');
    setFolder(localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified');
    setActiveAliasId(null);
    setAllType('all');
    setAllSort('desc');
    setAllGrouped(true);
    setAllOwnerFilter(null);
    setAllAliasFilter(null);
    setAllMemberOnly(false);
    setAllCustomAliasOnly(false);
    setLoadingMore(false);
    setEmailsTotal(0);
    setToast(null);
    setAuditDirectory([]);
    setEmails([]);
    setAliases([]);
    setCounts(EMPTY_COUNTS);
    setSelectedEmail(null);
    setSelectedThread([]);
    setCheckedIds([]);
    setSearchQuery('');
    setComposerOpen(false);
    setComposerMode('new');
    setComposerTarget(null);
    setComposerAliasId(null);
    setPaletteOpen(false);
    setMobilePodOpen(false);
    setMobileShelfOpen(false);
  }, []);

  const handleLogout = useCallback(
    (skipRemote = false) => {
      if (!skipRemote) {
        broadcastLogoutSignal();
        void api.logout().catch(() => {});
      }
      clearLegacyTokenStorage();
      resetAccountState();
      setUser(null);
    },
    [resetAccountState]
  );

  // Register global 401 session-expiry handler & cross-tab logout sync
  useEffect(() => {
    setOnUnauthorized(() => {
      handleLogout(true);
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOGOUT_SIGNAL_KEY && e.newValue) {
        handleLogout(true);
      } else if (e.key === 'relaymail.theme' && (e.newValue === 'dark' || e.newValue === 'light')) {
        const nextDark = e.newValue === 'dark';
        setIsDark(nextDark);
        document.documentElement.classList.toggle('dark', nextDark);
        document.getElementById('theme-color-meta')?.setAttribute('content', nextDark ? '#0B101B' : '#DCE4F0');
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      setOnUnauthorized(null);
      window.removeEventListener('storage', onStorage);
    };
  }, [handleLogout]);

  if (authChecking && !user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden">
        <OpticalBackdrop isDark={isDark} />
        <div className="relative z-10 h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        config={config}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRefreshConfig={refreshBootstrap}
        onAuthenticated={(authenticatedUser) => {
          resetAccountState();
          setSessionEpoch((n) => n + 1);
          setUser(authenticatedUser);
          writeCachedJson(USER_CACHE_KEY, authenticatedUser);
        }}
      />
    );
  }

  const isAdmin = isAdminUser;
  const perms = user.effectiveRole?.permissions || [];
  const canMintAlias = isAdmin || (config.allowMintAlias && perms.includes('alias:mint'));
  const canDeleteAlias = isAdmin || perms.includes('alias:delete');
  const canSend = isAdmin || (perms.includes('email:send') && user.effectiveRole?.sendMode !== 'ban');
  const canTrash = isAdmin || perms.includes('email:trash_restore');
  const canPermanentDelete = isAdmin || perms.includes('email:permanent_delete');
  const canTranslate = isAdmin || perms.includes('email:translate');
  const allowedDomains =
    !isAdmin && user.effectiveRole?.availDomains?.length
      ? config.domains.filter((d) => user.effectiveRole!.availDomains.includes(d))
      : config.domains;
  const effectiveMintDomains = allowedDomains;

  const effectiveAutoTranslate =
    userAutoTranslate === 'on' ? true : userAutoTranslate === 'off' ? false : config.autoTranslate;

  const activeAlias = aliases.find((a) => a.id === activeAliasId) || null;
  const selectedIndex = selectedEmail ? emails.findIndex((e) => e.id === selectedEmail.id) : -1;
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < emails.length - 1;

  const renderStagePod = (stageFolder: MailboxFolder) => (
    <StagePod
      userId={user.id}
      folder={stageFolder}
      onOpenMobilePod={() => setMobilePodOpen(true)}
      onOpenMobileShelf={() => setMobileShelfOpen(true)}
      activeAlias={activeAlias}
      items={emails}
      loading={feedLoading || loadingMore}
      searchQuery={searchQuery}
      selectedEmailId={selectedEmail?.id || null}
      checkedIds={checkedIds}

      onSearchChange={(nextQ) => {
        emailsReqSeqRef.current += 1;
        loadMoreReqSeqRef.current += 1;
        setLoadingMore(false);
        setSearchQuery(nextQ);
      }}
      onOpenPalette={() => setPaletteOpen(true)}
      onOpenCompose={() => {
        setComposerMode('new');
        setComposerTarget(null);
        setComposerAliasId(null);
        setComposerOpen(true);
      }}
      onToggleCheck={(id) =>
        setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
      }
      onToggleCheckAll={(visibleIds) => {
        const targetIds = visibleIds && visibleIds.length > 0 ? visibleIds : emails.map((e) => e.id);
        setCheckedIds((prev) => {
          const allSelected = targetIds.length > 0 && targetIds.every((id) => prev.includes(id));
          return allSelected ? prev.filter((id) => !targetIds.includes(id)) : targetIds;
        });
      }}
      onSelectEmail={(email) => void handleSelectEmail(email)}
      onToggleStar={(email) => void handleToggleStar(email)}
      onCopyOtp={(code) => void handleCopy(code, t('otpCopiedNotify', { code }))}
      onBatchRead={(isRead) => {
        const idSet = new Set(checkedIds);
        const idsToUpdate = [...checkedIds];
        setEmails((prev) => prev.map((e) => (idSet.has(e.id) ? { ...e, isRead } : e)));
        Object.values(emailsCacheRef.current).forEach((entry) => {
          entry.items = entry.items.map((e) => (idSet.has(e.id) ? { ...e, isRead } : e));
        });
        setCheckedIds([]);
        void api.markRead(idsToUpdate, isRead).then(() => {
          void loadEmails({ silent: true });
          void loadAliases();
        }).catch(() => {
          void loadEmails({ silent: true });
        });
      }}
      onTrash={(ids) => void handleTrash(ids)}
      onRestore={(ids) => void handleRestore(ids)}
      onPermanentDelete={(ids) => void handlePermanentDelete(ids)}
      onMarkSpam={(ids, isSpam) => void handleMarkSpam(ids, isSpam)}
      onEmptyTrash={() => void handleEmptyTrash()}
      onRefresh={() => {
        void loadEmails();
        if ((stageFolder === 'all' || folder === 'all') && isAdmin) {
          void loadDirectory();
        }
      }}
      onClearAliasFilter={() => handleSelectView('unified', null)}
      canSend={canSend}
      canTrash={canTrash}
      canPermanentDelete={canPermanentDelete}
      total={emailsTotal}
      allType={allType}
      allSort={allSort}
      allOwnerFilter={allOwnerFilter}
      allAliasFilter={allAliasFilter}
      allGrouped={allGrouped}
      onChangeAllType={(next) => {
        emailsReqSeqRef.current += 1;
        loadMoreReqSeqRef.current += 1;
        setLoadingMore(false);
        setEmails([]);
        setEmailsTotal(0);
        setAllType(next);
        setCheckedIds([]);
      }}
      onToggleAllSort={() => {
        emailsReqSeqRef.current += 1;
        loadMoreReqSeqRef.current += 1;
        setLoadingMore(false);
        setEmails([]);
        setAllSort((prev) => (prev === 'desc' ? 'asc' : 'desc'));
      }}
      onToggleAllGrouped={() => setAllGrouped((prev) => !prev)}
      onSelectOwnerFilter={(owner) => {
        emailsReqSeqRef.current += 1;
        loadMoreReqSeqRef.current += 1;
        setLoadingMore(false);
        setEmails([]);
        setEmailsTotal(0);
        setAllOwnerFilter(owner);
        setCheckedIds([]);
      }}
      onSelectAllAliasFilter={(alias) => {
        emailsReqSeqRef.current += 1;
        loadMoreReqSeqRef.current += 1;
        setLoadingMore(false);
        setEmails([]);
        setEmailsTotal(0);
        setAllAliasFilter(alias);
        setCheckedIds([]);
      }}
      onLoadMore={() => void handleLoadMoreEmails()}
      onNotify={(msg, isErr) => notify(msg, isErr)}
    />
  );

  const localizedNoticeTitle = localizeNoticeTitle(config.noticeTitle, lang);
  const localizedNoticeContent = localizeNoticeContent(config.noticeContent, lang);
  const noticeSep = lang === 'zh' || lang === 'zh-TW' || lang === 'ja' ? '：' : ': ';
  const noticeTickerText = [
    localizedNoticeTitle,
    localizedNoticeContent.replace(/\s*\n+\s*/g, ' · ')
  ]
    .filter(Boolean)
    .join(noticeSep);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden">
      <OpticalBackdrop isDark={isDark} />
      {!isOnline && (
        <div
          role="status"
          className="relative z-20 mx-auto w-full max-w-[1720px] shrink-0 px-3.5 pt-2.5 max-lg:px-2 max-lg:pt-2"
        >
          <div className="liquid-sheet flex items-center justify-center gap-2 rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-1.5 text-xs font-semibold text-[var(--danger)]">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>{tr(lang, { zh: '当前网络已断开，恢复连接后将自动同步邮件', 'zh-TW': '目前網路已中斷，恢復連線後將自動同步郵件', en: 'You are offline. Mail will sync automatically once reconnected.', ja: 'オフラインです。再接続後に自動で同期されます。', ko: '오프라인 상태입니다. 다시 연결되면 메일이 자동 동기화됩니다.', de: 'Sie sind offline. E-Mails werden nach Wiederherstellung synchronisiert.', fr: 'Vous êtes hors ligne. Les e-mails seront synchronisés dès la reconnexion.', es: 'Estás sin conexión. El correo se sincronizará al reconectar.' })}</span>
          </div>
        </div>
      )}
      {config.noticeEnabled && noticeTickerText && (
        <div
          role="alert"
          className="relative z-10 mx-auto w-full max-w-[1720px] shrink-0 px-3.5 pt-2.5 max-lg:px-2 max-lg:pt-2"
        >
          <div className="liquid-sheet flex items-center gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-1.5 dark:bg-amber-400/[0.08]">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <Megaphone className="h-3.5 w-3.5" />
              {t('noticeBannerPrefix')}
            </span>
            <div className="starry-marquee-wrap relative min-w-0 flex-1 overflow-hidden">
              <div
                className="starry-marquee-track text-xs font-medium text-[var(--ink-secondary)]"
                style={{ animationDuration: `${config.noticeSpeed || 18}s` }}
              >
                {[0, 1, 2, 3].map((i) => (
                  <span key={`a-${i}`} className="pr-14">
                    {noticeTickerText}
                  </span>
                ))}
                {[0, 1, 2, 3].map((i) => (
                  <span key={`b-${i}`} className="pr-14" aria-hidden="true">
                    {noticeTickerText}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer: Navigation Rail */}
      {mobilePodOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobilePodOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[260px] max-w-[82vw] p-3">
            <NavigationPod
              siteName={config.siteName}
              user={user}
              counts={counts}
              activeSection={section}
              activeFolder={folder}
              activeAliasId={activeAliasId}
              isDark={isDark}
              onSelectView={(nextFolder, aliasId) => {
                handleSelectView(nextFolder, aliasId);
                setMobilePodOpen(false);
              }}
              onSelectSection={(nextSec) => {
                handleSelectSection(nextSec);
                setMobilePodOpen(false);
              }}
              onOpenCompose={() => {
                setMobilePodOpen(false);
                setComposerMode('new');
                setComposerTarget(null);
                setComposerAliasId(null);
                setComposerOpen(true);
              }}
              onToggleTheme={toggleTheme}
              onUserUpdated={(nextUser) => {
                setUser(nextUser);
                writeCachedJson(USER_CACHE_KEY, nextUser);
              }}
              onLogout={() => {
                setMobilePodOpen(false);
                handleLogout();
              }}
              canSend={canSend}
            />
          </div>
        </div>
      )}

      {/* Mobile Drawer: Alias Identity Shelf / Admin Mail Directory */}
      {mobileShelfOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileShelfOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[340px] max-w-[90vw] p-3">
            {folder === 'all' ? (
              <AdminMailDirectoryPod
                directory={auditDirectory}
                loading={directoryLoading}
                selectedOwnerId={allOwnerFilter?.id ?? null}
                selectedAliasId={allAliasFilter?.id ?? null}
                memberOnly={allMemberOnly}
                customAliasOnly={allCustomAliasOnly}
                onToggleMemberOnly={() => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllMemberOnly((v) => !v);
                  setAllOwnerFilter(null);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onToggleCustomAliasOnly={() => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllCustomAliasOnly((v) => !v);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onSelectTarget={(owner, alias) => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllOwnerFilter(owner);
                  setAllAliasFilter(alias ?? null);
                  setCheckedIds([]);
                  setMobileShelfOpen(false);
                }}
                onCloseMobile={() => setMobileShelfOpen(false)}
              />
            ) : (
              <IdentityShelfPod
                domains={effectiveMintDomains}
                aliases={aliases}
                totalUnread={counts.unifiedUnread}
                activeFolder={folder}
                activeAliasId={activeAliasId}
                onSelectView={(nextFolder, aliasId) => {
                  handleSelectView(nextFolder, aliasId);
                  setMobileShelfOpen(false);
                }}
                onComposeFromAlias={(alias) => {
                  setMobileShelfOpen(false);
                  setComposerMode('new');
                  setComposerTarget(null);
                  setComposerAliasId(alias.id);
                  setComposerOpen(true);
                }}
                onMintAlias={handleMintAlias}
                onCopyAddress={(addr) => void handleCopy(addr)}
                onToggleAliasMute={(alias) => void handleToggleAliasMute(alias)}
                onToggleAliasPin={(alias) => void handleToggleAliasPin(alias)}
                onUpdateAliasMeta={(alias, patch) => void handleUpdateAliasMeta(alias, patch)}
                onDeleteAlias={(alias) => void handleDeleteAlias(alias)}
                onCloseMobile={() => setMobileShelfOpen(false)}
                canMintAlias={canMintAlias}
                canDeleteAlias={canDeleteAlias}
                canSend={canSend}
                turnstileSiteKey={config.turnstileSiteKey}
                addVerifyOpen={Boolean(config.addVerifyOpen)}
                isDark={isDark}
              />
            )}
          </div>
        </div>
      )}
      <div className="relative z-10 mx-auto flex min-h-0 flex-1 w-full max-w-[1720px] gap-3.5 p-3.5 overflow-hidden">
        {/* Pod 1: Unfolded Navigation Rail (adaptive width) */}
        <div className="hidden lg:block w-[196px] xl:w-[216px] shrink-0">
          <NavigationPod
            siteName={config.siteName}
            user={user}
            counts={counts}
            activeSection={section}
            activeFolder={folder}
            activeAliasId={activeAliasId}
            isDark={isDark}
            onSelectView={handleSelectView}
            onSelectSection={handleSelectSection}
            onOpenCompose={() => {
              setComposerMode('new');
              setComposerTarget(null);
              setComposerAliasId(null);
              setComposerOpen(true);
            }}
            onToggleTheme={toggleTheme}
            onUserUpdated={(nextUser) => {
              setUser(nextUser);
              writeCachedJson(USER_CACHE_KEY, nextUser);
            }}
            onLogout={handleLogout}
            canSend={canSend}
          />
        </div>

        {/* Pod 2: Alias Identity Shelf (Inbox only) */}
        {section === 'mail' && (folder === 'unified' || folder === 'all') && (
          <div className="hidden lg:block w-[348px] xl:w-[368px] shrink-0">
            {folder === 'all' ? (
              <AdminMailDirectoryPod
                directory={auditDirectory}
                loading={directoryLoading}
                selectedOwnerId={allOwnerFilter?.id ?? null}
                selectedAliasId={allAliasFilter?.id ?? null}
                memberOnly={allMemberOnly}
                customAliasOnly={allCustomAliasOnly}
                onToggleMemberOnly={() => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllMemberOnly((v) => !v);
                  setAllOwnerFilter(null);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onToggleCustomAliasOnly={() => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllCustomAliasOnly((v) => !v);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onSelectTarget={(owner, alias) => {
                  emailsReqSeqRef.current += 1;
                  loadMoreReqSeqRef.current += 1;
                  setLoadingMore(false);
                  setAllOwnerFilter(owner);
                  setAllAliasFilter(alias ?? null);
                  setCheckedIds([]);
                }}

              />
            ) : (
              <IdentityShelfPod
                domains={effectiveMintDomains}
                aliases={aliases}
                totalUnread={counts.unifiedUnread}
                activeFolder={folder}
                activeAliasId={activeAliasId}
                onSelectView={handleSelectView}
                onComposeFromAlias={(alias) => {
                  setComposerMode('new');
                  setComposerTarget(null);
                  setComposerAliasId(alias.id);
                  setComposerOpen(true);
              
                }}
                onMintAlias={handleMintAlias}
                onCopyAddress={(addr) => void handleCopy(addr)}
                onToggleAliasMute={(alias) => void handleToggleAliasMute(alias)}
                onToggleAliasPin={(alias) => void handleToggleAliasPin(alias)}
                onUpdateAliasMeta={(alias, patch) => void handleUpdateAliasMeta(alias, patch)}
                onDeleteAlias={(alias) => void handleDeleteAlias(alias)}

                canMintAlias={canMintAlias}
                canDeleteAlias={canDeleteAlias}
                canSend={canSend}
                turnstileSiteKey={config.turnstileSiteKey}
                addVerifyOpen={Boolean(config.addVerifyOpen)}
                isDark={isDark}
              />
            )}
          </div>
        )}

        {/* Pod 3: Floating Airy Stage (Mail Stream OR Native VisionOS Settings Workspace — kept mounted for 0ms switching) */}
        <div className="relative min-w-0 flex-1">
          <div className={section === 'mail' ? 'h-full' : 'hidden'}>
            {renderStagePod(folder)}
          </div>
          <div className={section !== 'mail' ? 'h-full' : 'hidden'}>
            <SettingsWorkspace
              section={section === 'mail' ? 'settings-personal' : section}
              user={user}
              config={config}
              aliases={aliases}
              isDark={isDark}
              autoTranslateEnabled={effectiveAutoTranslate}
              onToggleAutoTranslate={(next) => {
                localStorage.setItem('relaymail.autoTranslate', String(next));
                setUserAutoTranslate(next ? 'on' : 'off');
              }}
              onSelectSection={handleSelectSection}
              onOpenMobilePod={() => setMobilePodOpen(true)}

              onToggleTheme={toggleTheme}
              onConfigUpdated={(nextCfg) => {
                setConfig(nextCfg);
                writeConfigCache(nextCfg);
              }}
              onUserUpdated={(nextUser) => {
                setUser(nextUser);
                writeCachedJson(USER_CACHE_KEY, nextUser);
              }}
              onNotify={(msg, isErr) => notify(msg, isErr)}
              onCopyText={(val, label) => void handleCopy(val, label)}
              onInboundSimulated={() => {
                void loadAliases();
                void loadEmails();
              }}
              onSelectAllEmails={handleOpenAllEmails}
              onRefreshAllEmails={() => {
                void loadEmails();
                if (isAdmin) {
                  void loadDirectory();
                }
              }}
              allEmailsSlot={
                <div className="flex h-full min-h-0 w-full gap-3">
                  <div className="hidden h-full w-[320px] xl:w-[340px] shrink-0 lg:block">
                    <AdminMailDirectoryPod
                      directory={auditDirectory}
                      loading={directoryLoading}
                      selectedOwnerId={allOwnerFilter?.id ?? null}
                      selectedAliasId={allAliasFilter?.id ?? null}
                      memberOnly={allMemberOnly}
                      customAliasOnly={allCustomAliasOnly}
                      onToggleMemberOnly={() => {
                        emailsReqSeqRef.current += 1;
                        loadMoreReqSeqRef.current += 1;
                        setLoadingMore(false);
                        setAllMemberOnly((v) => !v);
                        setAllOwnerFilter(null);
                        setAllAliasFilter(null);
                        setCheckedIds([]);
                      }}
                      onToggleCustomAliasOnly={() => {
                        emailsReqSeqRef.current += 1;
                        loadMoreReqSeqRef.current += 1;
                        setLoadingMore(false);
                        setAllCustomAliasOnly((v) => !v);
                        setAllAliasFilter(null);
                        setCheckedIds([]);
                      }}
                      onSelectTarget={(owner, alias) => {
                        emailsReqSeqRef.current += 1;
                        loadMoreReqSeqRef.current += 1;
                        setLoadingMore(false);
                        setAllOwnerFilter(owner);
                        setAllAliasFilter(alias ?? null);
                        setCheckedIds([]);
                      }}
                    />
                  </div>
                  <div className="h-full min-w-0 flex-1">{renderStagePod('all')}</div>
                </div>
              }
              onLogout={handleLogout}
            />
          </div>

          {selectedEmail && (section === 'mail' || section === 'manage-all-emails') && (
            <ReadingModalSheet
              userId={user.id}
              email={selectedEmail}
              thread={selectedThread}
              isDark={isDark}
              autoTranslateEnabled={effectiveAutoTranslate}
              hasPrev={hasPrev}
              hasNext={hasNext}
              onPrev={() => hasPrev && void handleSelectEmail(emails[selectedIndex - 1])}
              onNext={() => hasNext && void handleSelectEmail(emails[selectedIndex + 1])}
              onClose={() => {
                detailReqSeqRef.current += 1;
                setSelectedEmail(null);
                setSelectedThread([]);
              }}
              onToggleStar={(email) => void handleToggleStar(email)}
              onTrash={(id) => void handleTrash([id])}
              onRestore={(id) => void handleRestore([id])}
              onPermanentDelete={(id) => void handlePermanentDelete([id])}
              onMarkSpam={(id, isSpam) => void handleMarkSpam([id], isSpam)}
              onOpenCompose={(mode, target) => {
                setComposerMode(mode);
                setComposerTarget(target || null);
                setComposerAliasId(null);
                setComposerOpen(true);
              }}
              onCopyOtp={(code) => void handleCopy(code, t('otpCopiedNotify', { code }))}
              onTranslationUpdated={(emailId, translation) => {
                setSelectedEmail((prev) => (prev && prev.id === emailId ? { ...prev, translation } : prev));
                setEmails((prev) =>
                  prev.map((item) => (item.id === emailId ? { ...item, translation } : item))
                );
              }}
              onNotify={(msg, isErr) => notify(msg, isErr)}
              canSend={canSend}
              canTrash={canTrash}
              canPermanentDelete={canPermanentDelete}
              canTranslate={canTranslate}
            />
          )}
        </div>

      {/* Overlays */}
      <ComposerModal
        open={composerOpen}
        aliases={aliases}
        recentContacts={recentContacts}
        isDark={isDark}
        signature={user.signature || ''}
        initialMode={composerMode}
        targetEmail={composerTarget}
        defaultAliasId={composerAliasId ?? activeAliasId}
        onClose={() => {
          setComposerOpen(false);
          setComposerAliasId(null);
        }}
        onSend={async (payload) => {
          setComposerOpen(false);
          setComposerAliasId(null);
          notify(t('queuedEmailNotify'));
          void api
            .sendEmail(payload)
            .then(() => {
              if (isSoundEnabled()) {
                playSendSound();
              }
              void loadEmails({ silent: true });
            })
            .catch(async (err: any) => {
              const isUncertain =
                err?.status === 504 ||
                String(err?.code || '').includes('UNCERTAIN') ||
                err?.name === 'TimeoutError' ||
                err?.name === 'AbortError';
              if (isUncertain) {
                const isGenericAbort =
                  err?.name === 'TimeoutError' ||
                  err?.name === 'AbortError' ||
                  /timed\s*out|aborted/i.test(String(err?.message || ''));
                notify(
                  (!isGenericAbort && err?.message) ||
                    tr(lang, {
                      zh: '发信请求超时，投递状态未知，请先检查已发送避免重复发信',
                      'zh-TW': '寄信請求逾時，投遞狀態未知，請先檢查已傳送避免重複寄信',
                      en: 'Send timed out; check Sent before retrying to avoid duplicate mail',
                      ja: '送信がタイムアウトしました。重複送信を防ぐため送信済みを確認してください',
                      ko: '전송 시간이 초과되었습니다. 중복 발송을 막기 위해 보낸메일함을 먼저 확인하세요',
                      de: 'Zeitüberschreitung beim Senden; bitte Gesendet prüfen, um Duplikate zu vermeiden',
                      fr: 'Délai dépassé ; vérifiez les messages envoyés avant de réessayer',
                      es: 'Tiempo de espera agotado; revisa Enviados antes de reintentar'
                    }),
                  true
                );
                void loadEmails({ silent: true });
                return;
              }
              let savedDraft = false;
              try {
                await api.saveDraft({
                  draftId: payload.draftId,
                  fromAliasId: payload.fromAliasId,
                  to: payload.to,
                  cc: payload.cc,
                  bcc: payload.bcc,
                  subject: payload.subject,
                  textBody: payload.textBody,
                  htmlBody: payload.htmlBody
                });
                savedDraft = true;
                void loadEmails({ silent: true });
              } catch {
                // ignore draft fallback error
              }
              const baseMsg = err?.message || tr(lang, { zh: '发送失败', 'zh-TW': '發送失敗', en: 'Send failed', ja: '送信に失敗しました', ko: '전송 실패', de: 'Senden fehlgeschlagen', fr: 'Échec de l’envoi', es: 'Error al enviar' });
              const draftHint = tr(lang, { zh: '已自动保存至草稿箱', 'zh-TW': '已自動儲存至草稿匣', en: 'Saved to Drafts automatically', ja: '下書きに自動保存しました', ko: '임시보관함에 자동 저장됨', de: 'Automatisch als Entwurf gespeichert', fr: 'Enregistré automatiquement dans les brouillons', es: 'Guardado automáticamente en Borradores' });
              notify(savedDraft ? `${baseMsg}（${draftHint}）` : baseMsg, true);
            });
        }}
        onSaveDraft={async (payload) => {
          await api.saveDraft(payload);
          await loadEmails();
          notify(t('savedDraftNotify'));
        }}
      />

      {paletteOpen && (
        <CommandPalette
          open={paletteOpen}
          isDark={isDark}
          isAdmin={isAdmin}
          canMintAlias={canMintAlias}
          canSend={canSend}
          aliases={aliases}
          emails={emails}
          onClose={() => setPaletteOpen(false)}
          onSelectAlias={(id) => handleSelectView('unified', id)}
          onSelectFolder={(next) => handleSelectView(next, null)}
          onSelectSection={handleSelectSection}
          onSelectEmail={(email) => {
            setSection('mail');
            void handleSelectEmail(email);
          }}
          onRandomMint={() => {
            if (!canMintAlias) return;
            const domain = effectiveMintDomains[0] || config.domains[0];
            if (!domain) return;
            void handleMintAlias({ domain }).catch((err: any) => {
              notify(err?.message || t('mintFailed'), true);
            });
          }}
          onOpenCompose={() => {
            if (!canSend) return;
            setComposerMode('new');
            setComposerTarget(null);
            setComposerAliasId(null);
            setComposerOpen(true);
          }}
          onToggleTheme={toggleTheme}
          onCopyText={(val) => void handleCopy(val)}
        />
      )}

      {toast && (
        <div
          className={`pointer-events-none fixed left-1/2 z-[100] -translate-x-1/2 px-4 ${
            config.noticeEnabled && noticeTickerText ? 'top-[52px]' : 'top-4'
          }`}
        >
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`liquid-sheet animate-toast-in pointer-events-auto flex max-w-[min(460px,calc(100vw-2rem))] items-center justify-between gap-2.5 rounded-full border px-4 py-2 text-[13px] font-medium shadow-[0_16px_40px_-10px_rgba(0,0,0,0.32)] ${
              toast.isError
                ? 'border-[var(--danger)]/50 bg-[var(--glass-strong)] text-[var(--danger)]'
                : 'border-[var(--accent)]/45 bg-[var(--glass-strong)] text-[var(--ink)]'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  toast.isError
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                }`}
              >
                {toast.isError ? (
                  <AlertCircle className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="truncate">{toast.message}</span>
            </div>
            {toast.otpCode && (
              <button
                type="button"
                onClick={() => void handleCopy(toast.otpCode!, t('otpCopiedNotify', { code: toast.otpCode! }))}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white transition-transform hover:bg-[var(--accent-hover)] active:scale-95 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                <span>{t('copy')}</span>
              </button>
            )}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
