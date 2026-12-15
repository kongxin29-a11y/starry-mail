import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Inbox, Layers, Megaphone, PenLine, Settings } from 'lucide-react';
import type {
  AdminDirectoryUser,
  AliasItem,
  EmailRecord,
  MailboxFolder,
  SystemConfigPublic,
  UserSummary,
  WorkspaceSection
} from '@relay-mail/shared';
import { api, connectRealtime, getSavedToken, setSavedToken, type FolderCounts } from './lib/api.ts';
import { copyText } from './lib/format.ts';
import { useI18n } from './lib/i18n.tsx';
import { AuthView } from './components/AuthView.tsx';
import { OpticalBackdrop } from './components/OpticalBackdrop.tsx';
import { NavigationPod } from './components/NavigationPod.tsx';
import { IdentityShelfPod } from './components/IdentityShelfPod.tsx';
import { AdminMailDirectoryPod } from './components/AdminMailDirectoryPod.tsx';
import { StagePod } from './components/StagePod.tsx';
import { ReadingModalSheet } from './components/ReadingModalSheet.tsx';
import { ComposerModal } from './components/ComposerModal.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { SettingsWorkspace } from './components/SettingsWorkspace.tsx';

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
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeCachedJson(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function App() {
  const { t } = useI18n();
  const [config, setConfig] = useState<SystemConfigPublic>(
    () => readCachedJson<SystemConfigPublic>(CONFIG_CACHE_KEY) || DEFAULT_CONFIG
  );
  const [user, setUser] = useState<UserSummary | null>(() =>
    getSavedToken() ? readCachedJson<UserSummary>(USER_CACHE_KEY) : null
  );
  const [isDark, setIsDark] = useState(() => localStorage.getItem('relaymail.theme') === 'dark');
  const [userAutoTranslate, setUserAutoTranslate] = useState<'inherit' | 'on' | 'off'>(() => {
    const saved = localStorage.getItem('relaymail.autoTranslate');
    return saved === 'true' ? 'on' : saved === 'false' ? 'off' : 'inherit';
  });

  const [aliases, setAliases] = useState<AliasItem[]>([]);
  const [counts, setCounts] = useState<FolderCounts>(EMPTY_COUNTS);
  const [section, setSection] = useState<WorkspaceSection>('mail');
  const [folder, setFolder] = useState<MailboxFolder>(() =>
    localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified'
  );
  const [activeAliasId, setActiveAliasId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [emailsTotal, setEmailsTotal] = useState(0);
  const [emailLimit, setEmailLimit] = useState(80);
  const [allType, setAllType] = useState<'all' | 'inbound' | 'outbound' | 'trash' | 'noone'>('all');
  const [allSort, setAllSort] = useState<'asc' | 'desc'>('desc');
  const [allOwnerFilter, setAllOwnerFilter] = useState<{ id: number; email: string } | null>(null);
  const [allAliasFilter, setAllAliasFilter] = useState<{ id: number; address: string } | null>(null);
  const [allMemberOnly, setAllMemberOnly] = useState(false);
  const [allCustomAliasOnly, setAllCustomAliasOnly] = useState(false);
  const [allGrouped, setAllGrouped] = useState(true);
  const [auditDirectory, setAuditDirectory] = useState<AdminDirectoryUser[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);

  const [selectedEmail, setSelectedEmail] = useState<EmailRecord | null>(null);
  const [selectedThread, setSelectedThread] = useState<EmailRecord[]>([]);
  const [checkedIds, setCheckedIds] = useState<number[]>([]);

  const [mobileDrawer, setMobileDrawer] = useState<'nav' | 'shelf' | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'new' | 'reply' | 'forward' | 'draft'>('new');
  const [composerTarget, setComposerTarget] = useState<EmailRecord | null>(null);
  const [composerAliasId, setComposerAliasId] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback((message: string, isError = false, otpCode?: string | null) => {
    const id = Date.now();
    setToast({ id, message, isError, otpCode });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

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
    let mounted = true;
    (async () => {
      try {
        const boot = await api.bootstrap();
        if (!mounted) return;
        setConfig(boot.config);
        writeCachedJson(CONFIG_CACHE_KEY, boot.config);
        if (!localStorage.getItem('relaymail.theme')) {
          const nextDark = boot.config.defaultTheme === 'dark';
          setIsDark(nextDark);
          document.documentElement.classList.toggle('dark', nextDark);
          document.getElementById('theme-color-meta')?.setAttribute('content', nextDark ? '#0B101B' : '#DCE4F0');
        }
        const token = getSavedToken();
        if (token) {
          try {
            const profile = await api.getProfile();
            if (mounted) {
              setUser(profile.user);
              writeCachedJson(USER_CACHE_KEY, profile.user);
            }
          } catch {
            setSavedToken('');
            writeCachedJson(USER_CACHE_KEY, null);
            if (mounted) setUser(null);
          }
        }
      } catch {
        notify(t('serviceConnectFailed'), true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [notify, t]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const boot = await api.bootstrap();
      setConfig(boot.config);
      writeCachedJson(CONFIG_CACHE_KEY, boot.config);
    } catch {
      // ignore background config refresh errors
    }
  }, []);

  const loadAliases = useCallback(async () => {
    const res = await api.getAliases();
    setAliases(res.aliases);
  }, []);

  const loadDirectory = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setDirectoryLoading(true);
    try {
      const res = await api.adminGetEmailDirectory();
      setAuditDirectory(res.directory);
    } catch {
      // ignore background directory load error
    } finally {
      setDirectoryLoading(false);
    }
  }, [user]);

  const loadEmails = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setFeedLoading(true);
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
      setEmails(res.items);
      setEmailsTotal(res.total);
      setCounts(res.counts);
    } catch (err: any) {
      if (!opts?.silent) {
        notify(err?.message || t('loadEmailsFailed'), true);
      }
    } finally {
      if (!opts?.silent) setFeedLoading(false);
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
    if (!user) return;
    const token = getSavedToken();
    const syncSilent = () => {
      void loadAliases();
      void loadEmails({ silent: true });
      if (user.role === 'admin' && folder === 'all') {
        void loadDirectory();
      }
    };

    const disconnect = connectRealtime(token, (event) => {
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
        if (
          event.payload.direction !== 'outbound' &&
          localStorage.getItem('relaymail.desktopNotify') === 'true' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(otp ? t('notifOtpTitle', { code: otp }) : t('notifEmailTitle'), {
            body: String(event.payload.subject || '')
          });
        }
      } else if (event.type === 'email:status') {
        void loadEmails({ silent: true });
        if (user.role === 'admin' && folder === 'all') {
          void loadDirectory();
        }
      } else if (event.type === 'reconnected') {
        syncSilent();
      }
    });

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadEmails({ silent: true });
        if (user.role === 'admin' && folder === 'all') {
          void loadDirectory();
        }
      }
    }, 5000);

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
    setMobileDrawer(null);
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
    setMobileDrawer(null);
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
    setMobileDrawer(null);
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
    try {
      const res = await api.mintAlias(payload);
      await loadAliases();
      void refreshBootstrap();
      const copied = await copyText(res.alias.address);
      notify(copied ? t('mintedAndCopied', { address: res.alias.address }) : t('mintedOnly', { address: res.alias.address }));
    } catch (err: any) {
      void refreshBootstrap();
      if (!(err?.code === 'TURNSTILE_REQUIRED' && config?.turnstileSiteKey)) {
        notify(err?.message || t('mintFailed'), true);
      }
      throw err;
    }
  }

  async function handleToggleAliasMute(alias: AliasItem) {
    const nextStatus = alias.status === 'muted' ? 'active' : 'muted';
    await api.updateAlias(alias.id, { status: nextStatus });
    await loadAliases();
    notify(
      nextStatus === 'muted'
        ? t('mutedNotify', { address: alias.address })
        : t('resumedNotify', { address: alias.address })
    );
  }

  async function handleToggleAliasPin(alias: AliasItem) {
    await api.updateAlias(alias.id, { pinned: alias.pinnedOrder <= 0 });
    await loadAliases();
  }

  async function handleUpdateAliasLabel(alias: AliasItem, label: string) {
    await api.updateAlias(alias.id, { label });
    await loadAliases();
  }

  async function handleDeleteAlias(alias: AliasItem) {
    await api.deleteAlias(alias.id);
    if (activeAliasId === alias.id) setActiveAliasId(null);
    await loadAliases();
    notify(t('deletedAliasNotify', { address: alias.address }));
  }

  async function handleToggleStar(email: EmailRecord) {
    const nextStar = !email.isStarred;
    setEmails((prev) => prev.map((e) => (e.id === email.id ? { ...e, isStarred: nextStar } : e)));
    if (selectedEmail?.id === email.id) {
      setSelectedEmail({ ...selectedEmail, isStarred: nextStar });
    }
    await api.toggleStar(email.id, nextStar);
    void loadEmails();
  }

  async function handleTrash(ids: number[]) {
    await api.trashEmails(ids);
    setCheckedIds([]);
    if (selectedEmail && ids.includes(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    await loadEmails();
    await loadAliases();
    notify(t('trashedNotify', { count: ids.length }));
  }

  async function handleRestore(ids: number[]) {
    await api.restoreEmails(ids);
    setCheckedIds([]);
    if (selectedEmail && ids.includes(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    await loadEmails();
    await loadAliases();
    notify(t('restoredNotify', { count: ids.length }));
  }

  async function handlePermanentDelete(ids: number[]) {
    await api.permanentDelete(ids);
    setCheckedIds([]);
    if (selectedEmail && ids.includes(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    await loadEmails();
    notify(t('permDeletedNotify', { count: ids.length }));
  }

  async function handleEmptyTrash() {
    const res = await api.emptyTrash();
    setCheckedIds([]);
    setSelectedEmail(null);
    setSelectedThread([]);
    await loadEmails();
    notify(t('emptiedTrashNotify', { count: res.count }));
  }

  async function handleMarkSpam(ids: number[], isSpam: boolean) {
    await api.markSpam(ids, isSpam);
    setCheckedIds([]);
    if (selectedEmail && ids.includes(selectedEmail.id)) {
      setSelectedEmail(null);
      setSelectedThread([]);
    }
    await loadEmails();
    await loadAliases();
    notify(isSpam ? t('spamMarkedNotify') : t('spamRestoredNotify'));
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

  async function handleQuickReply(
    email: EmailRecord,
    payload: {
      fromAliasId: number;
      to: Array<{ address: string }>;
      cc: Array<{ address: string }>;
      bcc: Array<{ address: string }>;
      subject: string;
      textBody: string;
      htmlBody: string;
      attachments: Array<{ name: string; content: string }>;
      mode: 'shared' | 'individual';
    }
  ) {
    const senderAlias = aliases.find((a) => a.id === payload.fromAliasId);
    await api.sendEmail({
      fromAliasId: payload.fromAliasId,
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      subject: payload.subject,
      textBody: payload.textBody,
      htmlBody: payload.htmlBody,
      attachments: payload.attachments.length ? payload.attachments : undefined,
      mode: payload.mode,
      inReplyTo: email.externalMessageId || undefined,
      referencesHeader: [email.referencesHeader, email.externalMessageId].filter(Boolean).join(' ') || undefined
    });
    notify(t('repliedWithAliasNotify', { address: senderAlias?.address || email.aliasAddress }));
    const refreshed = await api.getEmailDetail(email.id);
    setSelectedEmail(refreshed.email);
    setSelectedThread(refreshed.thread);
    void loadEmails();
  }

  async function handleQuickSaveDraft(payload: {
    fromAliasId: number;
    to: Array<{ address: string }>;
    cc: Array<{ address: string }>;
    bcc: Array<{ address: string }>;
    subject: string;
    textBody: string;
    htmlBody: string;
  }) {
    await api.saveDraft(payload);
    await loadEmails();
    notify(t('savedDraftNotify'));
  }

  if (!user) {
    return (
      <AuthView
        config={config}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onRefreshConfig={refreshBootstrap}
        onAuthenticated={(authenticatedUser) => {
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
      activeAlias={activeAlias}
      items={emails}
      loading={feedLoading}
      searchQuery={searchQuery}
      selectedEmailId={selectedEmail?.id || null}
      checkedIds={checkedIds}
      onOpenMobilePod={() => setMobileDrawer('nav')}
      onOpenMobileShelf={() => setMobileDrawer('shelf')}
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
        void api.markRead(checkedIds, isRead).then(() => {
          setCheckedIds([]);
          void loadEmails();
          void loadAliases();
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
      <div className="relative z-10 mx-auto flex min-h-0 flex-1 w-full max-w-[1720px] gap-3.5 p-3.5 max-lg:gap-0 max-lg:p-2 overflow-hidden">
        {/* Mobile Scrim */}
        {mobileDrawer && (
          <div
            onClick={() => setMobileDrawer(null)}
            className="fixed inset-0 z-30 bg-slate-950/25 backdrop-blur-sm lg:hidden"
          />
        )}

        {/* Pod 1: Unfolded Navigation Rail (216px) */}
        <div
          className={`w-[216px] shrink-0 max-lg:fixed max-lg:inset-y-2 max-lg:left-2 max-lg:z-40 max-lg:w-[min(82vw,268px)] max-lg:transition-transform ${
            mobileDrawer === 'nav' ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-[114%]'
          }`}
        >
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
              setMobileDrawer(null);
            }}
            onToggleTheme={toggleTheme}
            onLogout={() => {
              setSavedToken('');
              writeCachedJson(USER_CACHE_KEY, null);
              setUser(null);
              setSection('mail');
              setFolder(localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified');
              setActiveAliasId(null);
              setAllOwnerFilter(null);
              setAllAliasFilter(null);
              setAuditDirectory([]);
              setEmails([]);
            }}
            onCloseMobile={() => setMobileDrawer(null)}
            canSend={canSend}
          />
        </div>

        {/* Pod 2: Alias Identity Shelf (normal mail) OR Mobile Admin Audit Directory drawer (manage-all-emails) */}
        {(section === 'mail' || (section === 'manage-all-emails' && mobileDrawer === 'shelf')) && (
          <div
            className={`w-[288px] shrink-0 max-lg:fixed max-lg:inset-y-2 max-lg:left-2 max-lg:z-40 max-lg:w-[min(88vw,310px)] max-lg:transition-transform ${
              section === 'manage-all-emails' ? 'lg:hidden' : ''
            } ${mobileDrawer === 'shelf' ? 'max-lg:translate-x-0' : 'max-lg:-translate-x-[114%]'}`}
          >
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
                  setMobileDrawer(null);
                }}
                onCloseMobile={() => setMobileDrawer(null)}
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
                  setMobileDrawer(null);
                }}
                onMintAlias={handleMintAlias}
                onCopyAddress={(addr) => void handleCopy(addr)}
                onToggleAliasMute={(alias) => void handleToggleAliasMute(alias)}
                onToggleAliasPin={(alias) => void handleToggleAliasPin(alias)}
                onUpdateAliasLabel={(alias, label) => void handleUpdateAliasLabel(alias, label)}
                onDeleteAlias={(alias) => void handleDeleteAlias(alias)}
                onCloseMobile={() => setMobileDrawer(null)}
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

        {/* Pod 3: Floating Airy Stage (Mail Stream OR Native VisionOS Settings Workspace) */}
        <div className="relative min-w-0 flex-1">
          {section === 'mail' ? (
            renderStagePod(folder)
          ) : (
            <SettingsWorkspace
              section={section}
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
              onOpenMobilePod={() => setMobileDrawer('nav')}
              onToggleTheme={toggleTheme}
              onConfigUpdated={(nextCfg) => {
                setConfig(nextCfg);
                writeCachedJson(CONFIG_CACHE_KEY, nextCfg);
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
                  <div className="hidden h-full w-[272px] shrink-0 lg:block">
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
              onLogout={() => {
                setSavedToken('');
                writeCachedJson(USER_CACHE_KEY, null);
                setUser(null);
                setSection('mail');
                setFolder(localStorage.getItem('relaymail.startFolder') === 'otp' ? 'otp' : 'unified');
                setActiveAliasId(null);
                setAllOwnerFilter(null);
                setAllAliasFilter(null);
                setAuditDirectory([]);
                setEmails([]);
              }}
            />
          )}

          {selectedEmail && (section === 'mail' || section === 'manage-all-emails') && (
            <ReadingModalSheet
              email={selectedEmail}
              thread={selectedThread}
              aliases={aliases}
              recentContacts={recentContacts}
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
              onQuickReplySend={handleQuickReply}
              onQuickSaveDraft={handleQuickSaveDraft}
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
        initialMode={composerMode}
        targetEmail={composerTarget}
        defaultAliasId={composerAliasId ?? activeAliasId}
        onClose={() => {
          setComposerOpen(false);
          setComposerAliasId(null);
        }}
        onSend={async (payload) => {
          await api.sendEmail(payload);
          await loadEmails();
          notify(t('queuedEmailNotify'));
        }}
        onSaveDraft={async (payload) => {
          await api.saveDraft(payload);
          await loadEmails();
          notify(t('savedDraftNotify'));
        }}
      />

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

      {/* Floating iOS-style Mobile Bottom Glass Dock (< lg) */}
      {!selectedEmail && !composerOpen && !mobileDrawer && (
        <nav
          aria-label={t('mobileDockLabel')}
          className="liquid-sheet fixed bottom-3 left-1/2 z-20 flex max-w-[calc(100vw-20px)] -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-1.5 shadow-xl lg:hidden"
        >
          <button
            type="button"
            onClick={() => handleSelectView('unified', null)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition cursor-pointer ${
              section === 'mail'
                ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>{t('mobileInbox')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('mail');
              setMobileDrawer('shelf');
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t('mobileAliases')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setComposerMode('new');
              setComposerTarget(null);
              setComposerAliasId(activeAliasId);
              setComposerOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-xs font-semibold text-white shadow-sm cursor-pointer"
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>{t('mobileCompose')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectSection('settings-personal')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition cursor-pointer ${
              section !== 'mail'
                ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-xs'
                : 'text-[var(--ink-secondary)]'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{t('mobileSettings')}</span>
          </button>
        </nav>
      )}

      {toast && (
        <div
          className={`liquid-sheet fixed right-5 bottom-20 lg:bottom-5 max-sm:left-4 max-sm:right-4 z-50 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium shadow-2xl ${
            toast.isError ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
          }`}
        >
          <span>{toast.message}</span>
          {toast.otpCode && (
            <button
              type="button"
              onClick={() => void handleCopy(toast.otpCode!, t('otpCopiedNotify', { code: toast.otpCode! }))}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              <span>{t('copy')}</span>
            </button>
          )}
        </div>
      )}
      </div>
    </div>
  );
}
