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
import { api, connectRealtime, getSavedToken, setSavedToken, type FolderCounts } from './lib/api.ts';
import { copyText } from './lib/format.ts';
import { isSoundEnabled, playNotificationChime, playSendSound, setupAudioUnlock } from './lib/sound.ts';
import { tr, useI18n } from './lib/i18n.tsx';
import { AuthView } from './components/AuthView.tsx';
import { OpticalBackdrop } from './components/OpticalBackdrop.tsx';
import { NavigationPod } from './components/NavigationPod.tsx';
import { IdentityShelfPod } from './components/IdentityShelfPod.tsx';
import { AdminMailDirectoryPod } from './components/AdminMailDirectoryPod.tsx';
import { StagePod } from './components/StagePod.tsx';
import { ReadingModalSheet } from './components/ReadingModalSheet.tsx';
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
  autoTranslate: true,
  defaultTheme: 'light',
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
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const SESSION_CACHE_FOLDERS = ['unified', 'otp', 'sent', 'drafts', 'starred', 'spam', 'trash'] as const;

function clearTabAccountCaches(): void {
  writeCachedJson(USER_CACHE_KEY, null);
  writeCachedJson('starrymail.aliasesCache', null);
  writeCachedJson('starrymail.countsCache', null);
  writeCachedJson('starrymail.directoryCache', null);
  clearAdminDataCache();
  SESSION_CACHE_FOLDERS.forEach((f) => writeCachedJson(`starrymail.emailsCache.${f}`, null));
}

export function App() {
  const { lang, t } = useI18n();
  const [config, setConfig] = useState<SystemConfigPublic>(
    () => readConfigCache() || DEFAULT_CONFIG
  );
  const [user, setUser] = useState<UserSummary | null>(() =>
    getSavedToken() ? readCachedJson<UserSummary>(USER_CACHE_KEY) : null
  );
  const [isDark, setIsDark] = useState(() => localStorage.getItem('relaymail.theme') === 'dark');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [userAutoTranslate, setUserAutoTranslate] = useState<'inherit' | 'on' | 'off'>(() => {
    const saved = localStorage.getItem('relaymail.autoTranslate');
    return saved === 'true' ? 'on' : saved === 'false' ? 'off' : 'inherit';
  });

  const [aliases, setAliases] = useState<AliasItem[]>(() =>
    getSavedToken() ? readCachedJson<AliasItem[]>('starrymail.aliasesCache') || [] : []
  );
  const [counts, setCounts] = useState<FolderCounts>(() =>
    getSavedToken() ? readCachedJson<FolderCounts>('starrymail.countsCache') || EMPTY_COUNTS : EMPTY_COUNTS
  );
  const [section, setSection] = useState<WorkspaceSection>('mail');
  const [folder, setFolder] = useState<MailboxFolder>(() =>
    localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified'
  );
  const [activeAliasId, setActiveAliasId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [emails, setEmails] = useState<EmailRecord[]>(() => {
    if (!getSavedToken()) return [];
    const startFolder = localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified';
    return readCachedJson<EmailRecord[]>(`starrymail.emailsCache.${startFolder}`) || [];
  });
  const [emailsTotal, setEmailsTotal] = useState(0);
  const [emailLimit, setEmailLimit] = useState(80);
  const [allType, setAllType] = useState<'all' | 'inbound' | 'outbound' | 'trash' | 'noone'>('all');
  const [allSort, setAllSort] = useState<'asc' | 'desc'>('desc');
  const [allOwnerFilter, setAllOwnerFilter] = useState<{ id: number; email: string } | null>(null);
  const [allAliasFilter, setAllAliasFilter] = useState<{ id: number; address: string } | null>(null);
  const [allMemberOnly, setAllMemberOnly] = useState(false);
  const [allCustomAliasOnly, setAllCustomAliasOnly] = useState(false);
  const [allGrouped, setAllGrouped] = useState(true);
  const [auditDirectory, setAuditDirectory] = useState<AdminDirectoryUser[]>(() =>
    getSavedToken() ? readCachedJson<AdminDirectoryUser[]>('starrymail.directoryCache') || [] : []
  );
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);

  const [selectedEmail, setSelectedEmail] = useState<EmailRecord | null>(null);
  const [selectedThread, setSelectedThread] = useState<EmailRecord[]>([]);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);

  const [composerOpen, setComposerOpen] = useState(false);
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
      // Remove legacy unscoped global avatar key so accounts never bleed avatars
      localStorage.removeItem('starrymail.avatar');
    } catch {
      // ignore
    }
    let mounted = true;
    const token = getSavedToken();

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
      })
      .catch(() => {
        if (mounted) notify(t('serviceConnectFailed'), true);
      });

    if (token) {
      void api
        .getProfile()
        .then((profile) => {
          if (!mounted) return;
          setUser(profile.user);
          writeCachedJson(USER_CACHE_KEY, profile.user);
        })
        .catch(() => {
          setSavedToken('');
          writeCachedJson(USER_CACHE_KEY, null);
          if (mounted) setUser(null);
        });
    }

    void bootPromise;
    return () => {
      mounted = false;
    };
  }, [notify, t]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const boot = await api.bootstrap();
      setConfig(boot.config);
      writeConfigCache(boot.config);
    } catch {
      // ignore background config refresh errors
    }
  }, []);

  const loadAliases = useCallback(async () => {
    const res = await api.getAliases();
    setAliases(res.aliases);
    writeCachedJson('starrymail.aliasesCache', res.aliases);
  }, []);

  const loadDirectory = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    if (auditDirectory.length === 0) setDirectoryLoading(true);
    try {
      const res = await api.adminGetEmailDirectory();
      setAuditDirectory(res.directory);
      writeCachedJson('starrymail.directoryCache', res.directory);
    } catch {
      // ignore background directory load error
    } finally {
      setDirectoryLoading(false);
    }
  }, [user, auditDirectory.length]);

  const emailsReqSeqRef = useRef(0);
  const emailsCacheRef = useRef<Record<string, { items: EmailRecord[]; total: number }>>({});
  const prevInboundIdRef = useRef<number | null>(null);
  const lastReceiveChimeRef = useRef(0);

  useEffect(() => {
    setupAudioUnlock();
  }, []);

  const loadEmails = useCallback(async (opts?: { silent?: boolean }) => {
    const reqSeq = ++emailsReqSeqRef.current;
    const cacheKey = `${folder}:${folder === 'unified' ? activeAliasId ?? 'all' : folder === 'all' ? `${allOwnerFilter?.id ?? 'all'}:${allAliasFilter?.id ?? 'all'}` : 'all'}`;
    if (!opts?.silent && emailsCacheRef.current[cacheKey] === undefined) {
      // keep silent so right panel never flashes loading
    }
    try {
      const res = await api.getEmails({
        folder,
        aliasId: folder === 'unified' ? activeAliasId : folder === 'all' ? allAliasFilter?.id || null : null,
        ownerUserId: folder === 'all' ? allOwnerFilter?.id || null : null,
        allType: folder === 'all' ? allType : undefined,
        memberOnly: folder === 'all' ? allMemberOnly : undefined,
        customAliasOnly: folder === 'all' ? allCustomAliasOnly : undefined,
        sort: folder === 'all' ? allSort : undefined,
        q: searchQuery.trim() || undefined,
        limit: emailLimit
      });
      if (reqSeq !== emailsReqSeqRef.current) return;
      if (!searchQuery.trim()) {
        emailsCacheRef.current[cacheKey] = { items: res.items, total: res.total };
        if (activeAliasId === null && folder !== 'all') {
          const compact = res.items.slice(0, 40).map((item) => ({ ...item, htmlBody: '' }));
          writeCachedJson(`starrymail.emailsCache.${folder}`, compact);
        }
        writeCachedJson('starrymail.countsCache', res.counts);
      }
      if (folder === 'unified' && activeAliasId === null && !searchQuery.trim()) {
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
      setEmails(res.items);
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
    emailLimit,
    searchQuery,
    notify,
    t
  ]);

  useEffect(() => {
    if (!user) return;
    void loadAliases();
    void loadEmails();
    if (folder === 'all' && user.role === 'admin') {
      void loadDirectory();
    }
  }, [user, folder, loadAliases, loadEmails, loadDirectory]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    const timer = window.setTimeout(() => {
      void loadDirectory();
    }, 180);
    return () => window.clearTimeout(timer);
    // Prefetch admin directory once per session so opening All Emails is instant
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (!user) return;
    const token = getSavedToken();
    const syncSilent = () => {
      void loadAliases();
      void loadEmails({ silent: true });
      if (user.role === 'admin' && folder === 'all') {
        void loadDirectory();
      }
    };

    let wsConnected = false;
    let lastFallbackPoll = Date.now();
    const disconnect = connectRealtime(
      token,
      (event) => {
      if (event.type === 'email:new') {
        syncSilent();
        const eventUserId = typeof event.payload.userId === 'number' ? event.payload.userId : null;
        const isOwnEvent = eventUserId === null || eventUserId === user.id;
        if (!isOwnEvent) return;
        const otp = typeof event.payload.otpCode === 'string' ? event.payload.otpCode : null;
        if (otp) {
          notify(t('newOtpNotify', { code: otp }), false, otp);
        } else if (event.payload.direction !== 'outbound') {
          notify(t('newEmailNotify', { subject: String(event.payload.subject || '') }));
        }
        if (event.payload.direction !== 'outbound' && isSoundEnabled()) {
          lastReceiveChimeRef.current = Date.now();
          playNotificationChime();
        }
        if (
          event.payload.direction !== 'outbound' &&
          localStorage.getItem('relaymail.desktopNotify') === 'true' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          const senderLabel = String(event.payload.fromName || event.payload.fromAddress || '').trim();
          const subj = String(event.payload.subject || '').trim();
          const notifBody = [senderLabel, subj].filter(Boolean).join(' · ');
          const notif = new Notification(otp ? t('notifOtpTitle', { code: otp }) : t('notifEmailTitle'), {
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
        }
      } else if (event.type === 'email:status') {
        void loadEmails({ silent: true });
        if (user.role === 'admin' && folder === 'all') {
          void loadDirectory();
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
      void loadEmails({ silent: true });
      if (user.role === 'admin' && folder === 'all') {
        void loadDirectory();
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
  }, [user, folder, loadAliases, loadEmails, loadDirectory, notify, t]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
        } else if (selectedEmail && !composerOpen) {
          setSelectedEmail(null);
          setSelectedThread([]);
        } else if (section !== 'mail' && !composerOpen) {
          handleSelectSection('mail');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, selectedEmail, composerOpen, section]);

  function handleSelectView(nextFolder: MailboxFolder, nextAliasId: number | null = null) {
    if (nextFolder !== folder || nextAliasId !== activeAliasId) {
      emailsReqSeqRef.current++;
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
    setEmailLimit(80);
    if (nextFolder !== 'all') {
      setAllOwnerFilter(null);
      setAllAliasFilter(null);
    }
    setCheckedIds([]);
    setSelectedEmail(null);
    setSelectedThread([]);

  }

  function handleOpenAllEmails(
    owner?: { id: number; email: string } | null,
    initialQuery?: string,
    alias?: { id: number; address: string } | null
  ) {
    setSection('manage-all-emails');
    setFolder('all');
    setActiveAliasId(null);
    setEmailLimit(80);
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
    setSelectedEmail(null);
    setSelectedThread([]);

  }

  async function handleSelectEmail(email: EmailRecord) {
    setSelectedEmail(email);
    setSelectedThread([email]);
    try {
      const res = await api.getEmailDetail(email.id);
      setSelectedEmail(res.email);
      setSelectedThread(res.thread);
      if (!email.isRead) {
        setEmails((prev) => prev.map((row) => (row.id === email.id ? { ...row, isRead: true } : row)));
        void loadAliases();
        void loadEmails();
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
    if (!alreadyExists) {
      setAliases((prev) => {
        if (prev.some((a) => a.address.toLowerCase() === optimisticAddress)) return prev;
        const next = [...prev, tempAlias];
        writeCachedJson('starrymail.aliasesCache', next);
        return next;
      });
      void copyText(optimisticAddress).then((copied) => {
        notify(
          copied
            ? t('mintedAndCopied', { address: optimisticAddress })
            : t('mintedOnly', { address: optimisticAddress })
        );
      });
    }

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
    setEmails((prev) => prev.filter((e) => !idSet.has(e.id)));
    const deletedAtIso = new Date().toISOString();
    Object.entries(emailsCacheRef.current).forEach(([key, entry]) => {
      if (key === 'trash:all') return;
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
    if (removed.length > 0 && folder === 'trash') {
      setCounts((prev) => ({
        ...prev,
        trashCount: Math.max(0, prev.trashCount - removed.length)
      }));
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
    const prevCount = emails.length;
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

  const handleLogout = useCallback(() => {
    void api.logout().catch(() => {});
    setSavedToken('');
    clearTabAccountCaches();
    setUser(null);
    setSection('mail');
    setFolder(localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified');
    setActiveAliasId(null);
    setAllOwnerFilter(null);
    setAllAliasFilter(null);
    setAuditDirectory([]);
    setEmails([]);
    setAliases([]);
    setCounts(EMPTY_COUNTS);
    emailsCacheRef.current = {};
  }, []);

  if (!user) {
    return (
      <AuthView
        config={config}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRefreshConfig={refreshBootstrap}
        onAuthenticated={(authenticatedUser) => {
          clearTabAccountCaches();
          emailsCacheRef.current = {};
          setAliases([]);
          setCounts(EMPTY_COUNTS);
          setEmails([]);
          setAuditDirectory([]);
          setUser(authenticatedUser);
          writeCachedJson(USER_CACHE_KEY, authenticatedUser);
        }}
      />
    );
  }

  const isAdmin = user.role === 'admin' || Boolean(user.effectiveRole?.permissions.includes('admin:console'));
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
  const effectiveMintDomains = allowedDomains.length ? allowedDomains : config.domains;

  const effectiveAutoTranslate =
    userAutoTranslate === 'on' ? true : userAutoTranslate === 'off' ? false : config.autoTranslate;

  const activeAlias = aliases.find((a) => a.id === activeAliasId) || null;
  const selectedIndex = selectedEmail ? emails.findIndex((e) => e.id === selectedEmail.id) : -1;
  const hasPrev = selectedIndex > 0;
  const hasNext = selectedIndex >= 0 && selectedIndex < emails.length - 1;

  const renderStagePod = (stageFolder: MailboxFolder) => (
    <StagePod
      folder={stageFolder}
      onOpenMobilePod={() => {}}
      onOpenMobileShelf={() => {}}
      activeAlias={activeAlias}
      items={emails}
      loading={feedLoading}
      searchQuery={searchQuery}
      selectedEmailId={selectedEmail?.id || null}
      checkedIds={checkedIds}

      onSearchChange={setSearchQuery}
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
      onToggleCheckAll={() =>
        setCheckedIds((prev) => (prev.length === emails.length ? [] : emails.map((e) => e.id)))
      }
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
        if ((stageFolder === 'all' || folder === 'all') && user.role === 'admin') {
          void loadDirectory();
        }
      }}
      onClearAliasFilter={() => setActiveAliasId(null)}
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
        setAllType(next);
        setCheckedIds([]);
      }}
      onToggleAllSort={() => setAllSort((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
      onToggleAllGrouped={() => setAllGrouped((prev) => !prev)}
      onSelectOwnerFilter={(owner) => {
        setAllOwnerFilter(owner);
        setCheckedIds([]);
      }}
      onSelectAllAliasFilter={(alias) => {
        setAllAliasFilter(alias);
        setCheckedIds([]);
      }}
      onLoadMore={() => setEmailLimit((prev) => Math.min(200, prev + 80))}
      onNotify={(msg, isErr) => notify(msg, isErr)}
    />
  );

  const noticeTickerText = [config.noticeTitle, config.noticeContent?.replace(/\s*\n+\s*/g, ' · ')]
    .filter(Boolean)
    .join('：');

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
      <div className="relative z-10 mx-auto flex min-h-0 flex-1 w-full max-w-[1720px] gap-3.5 p-3.5 overflow-hidden">
        {/* Pod 1: Unfolded Navigation Rail (adaptive width) */}
        <div className="w-[196px] xl:w-[216px] shrink-0">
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
          <div className="w-[348px] xl:w-[368px] shrink-0">
            {folder === 'all' ? (
              <AdminMailDirectoryPod
                directory={auditDirectory}
                loading={directoryLoading}
                selectedOwnerId={allOwnerFilter?.id ?? null}
                selectedAliasId={allAliasFilter?.id ?? null}
                memberOnly={allMemberOnly}
                customAliasOnly={allCustomAliasOnly}
                onToggleMemberOnly={() => {
                  setAllMemberOnly((v) => !v);
                  setAllOwnerFilter(null);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onToggleCustomAliasOnly={() => {
                  setAllCustomAliasOnly((v) => !v);
                  setAllAliasFilter(null);
                  setCheckedIds([]);
                }}
                onSelectTarget={(owner, alias) => {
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
              onOpenMobilePod={() => {}}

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
                if (user.role === 'admin') {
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
                        setAllMemberOnly((v) => !v);
                        setAllOwnerFilter(null);
                        setAllAliasFilter(null);
                        setCheckedIds([]);
                      }}
                      onToggleCustomAliasOnly={() => {
                        setAllCustomAliasOnly((v) => !v);
                        setAllAliasFilter(null);
                        setCheckedIds([]);
                      }}
                      onSelectTarget={(owner, alias) => {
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
              email={selectedEmail}
              thread={selectedThread}
              isDark={isDark}
              autoTranslateEnabled={effectiveAutoTranslate}
              hasPrev={hasPrev}
              hasNext={hasNext}
              onPrev={() => hasPrev && void handleSelectEmail(emails[selectedIndex - 1])}
              onNext={() => hasNext && void handleSelectEmail(emails[selectedIndex + 1])}
              onClose={() => {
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
          isAdmin={user.role === 'admin'}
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
          onRandomMint={() => void handleMintAlias({ domain: config.domains[0] || 'example.com' })}
          onOpenCompose={() => {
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
