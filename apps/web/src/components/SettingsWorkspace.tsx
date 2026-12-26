import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  BarChart3,
  Bell,
  Check,
  Copy,
  Dices,
  Eraser,
  Eye,
  EyeOff,
  FileText,
  Filter,
  FlaskConical,
  Globe,
  History,
  Info,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Ticket,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  Volume2,
  X
} from 'lucide-react';
import type {
  AdminAnalyticsSummary,
  AdminUserItem,
  AliasItem,
  AuditLogItem,
  BrevoKeyDiagnostic,
  InviteCodeItem,
  InviteUsageItem,
  PermissionKey,
  RoleGroup,
  SendQuotaMode,
  SystemConfigPublic,
  UserSummary,
  VerifyPolicyMode,
  WorkspaceSection
} from '@starry-mail/shared';
import { api, setSavedToken } from '../lib/api.ts';
import { getInitial } from '../lib/format.ts';
import { APP_LANGUAGE_OPTIONS, localizeRoleName, tr, useI18n, type AppLang, type I18nKey } from '../lib/i18n.tsx';
import { playNotificationChime } from '../lib/sound.ts';
import { AuditLogsPanel } from './AuditLogsPanel.tsx';
import { SetupCheckPanel } from './SetupCheckPanel.tsx';
import { AdminAnalysisTab } from './settings/AdminAnalysisTab.tsx';
import { AdminInvitesTab } from './settings/AdminInvitesTab.tsx';
import { AdminPermissionsTab } from './settings/AdminPermissionsTab.tsx';
import { AdminSystemTab } from './settings/AdminSystemTab.tsx';
import { AdminUsersTab } from './settings/AdminUsersTab.tsx';
import { PersonalSettingsTab } from './settings/PersonalSettingsTab.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import { MailToolsPanel } from './MailToolsPanel.tsx';

interface SettingsWorkspaceProps {
  section: Exclude<WorkspaceSection, 'mail'>;
  user: UserSummary;
  config: SystemConfigPublic;
  aliases: AliasItem[];
  isDark: boolean;
  autoTranslateEnabled: boolean;
  onToggleAutoTranslate: (next: boolean) => void;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenMobilePod: () => void;
  onToggleTheme: () => void;
  onConfigUpdated: (config: SystemConfigPublic) => void;
  onUserUpdated: (user: UserSummary) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  onCopyText: (val: string, label?: string) => void;
  onInboundSimulated: () => void;
  onLogout: () => void;
  allEmailsSlot?: ReactNode;
  onRefreshAllEmails?: () => void;
  onSelectAllEmails?: (
    owner?: { id: number; email: string } | null,
    initialQuery?: string,
    alias?: { id: number; address: string } | null
  ) => void;
}

type SysCategory = 'access' | 'storage' | 'mail' | 'security' | 'notify' | 'custom' | 'audit' | 'update';

function GlassToggle({
  checked,
  onChange,
  ariaLabel
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  const { lang } = useI18n();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => {
        const next = !checked;
        onChange(next);
        const label = ariaLabel || '';
        const msg = next
          ? tr(lang, {
              zh: `已开启：${label}`,
              'zh-TW': `已開啟：${label}`,
              en: `Enabled: ${label}`,
              ja: `有効にしました：${label}`,
              ko: `켜짐: ${label}`,
              de: `Aktiviert: ${label}`,
              fr: `Activé : ${label}`,
              es: `Activado: ${label}`
            })
          : tr(lang, {
              zh: `已关闭：${label}`,
              'zh-TW': `已關閉：${label}`,
              en: `Disabled: ${label}`,
              ja: `無効にしました：${label}`,
              ko: `꺼짐: ${label}`,
              de: `Deaktiviert: ${label}`,
              fr: `Désactivé : ${label}`,
              es: `Desactivado: ${label}`
            });
        window.dispatchEvent(new CustomEvent('starrymail:toast', { detail: { message: msg } }));
      }}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 ${
        checked
          ? 'border-[var(--accent)] bg-[var(--accent)]'
          : 'border-[var(--hairline)] bg-[var(--surface-chip)]'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

function SettingSwitchRow({
  title,
  desc,
  checked,
  onChange
}: {
  title: string;
  desc?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-4 py-2.5 text-[13px]">
      <div className="min-w-0">
        <div className="font-medium text-[var(--ink)]">{title}</div>
        {desc && <div className="mt-0.5 text-[11.5px] leading-snug text-[var(--ink-muted)]">{desc}</div>}
      </div>
      <GlassToggle checked={checked} onChange={onChange} ariaLabel={title} />
    </div>
  );
}

const PERMISSION_OPTION_DEFS: Array<{ key: PermissionKey; labelKey: I18nKey; descKey: I18nKey }> = [
  { key: 'alias:mint', labelKey: 'permAliasMintLabel', descKey: 'permAliasMintDesc' },
  { key: 'alias:delete', labelKey: 'permAliasDeleteLabel', descKey: 'permAliasDeleteDesc' },
  { key: 'email:send', labelKey: 'permEmailSendLabel', descKey: 'permEmailSendDesc' },
  { key: 'email:trash_restore', labelKey: 'permTrashRestoreLabel', descKey: 'permTrashRestoreDesc' },
  { key: 'email:permanent_delete', labelKey: 'permPermDeleteLabel', descKey: 'permPermDeleteDesc' },
  { key: 'email:translate', labelKey: 'permEmailTranslateLabel', descKey: 'permEmailTranslateDesc' },
  { key: 'user:delete', labelKey: 'permUserDeleteLabel', descKey: 'permUserDeleteDesc' },
  { key: 'admin:console', labelKey: 'permAdminLabel', descKey: 'permAdminDesc' }
];

const SEND_MODE_LABEL_KEYS: Record<SendQuotaMode, I18nKey> = {
  unlimited: 'sendModeUnlimited',
  day: 'sendModeDay',
  count: 'sendModeCount',
  internal: 'sendModeInternal',
  ban: 'sendModeBan'
};

function formatDateShort(iso: string | null, permanentLabel: string): string {
  if (!iso) return permanentLabel;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const ADMIN_CACHE_KEY = 'starrymail.adminCache';

interface AdminDataCacheShape {
  roles: RoleGroup[];
  usersList: AdminUserItem[];
  invites: InviteCodeItem[];
  analytics: AdminAnalyticsSummary | null;
}

function readAdminCache(): AdminDataCacheShape {
  try {
    const raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminDataCacheShape>;
      return {
        roles: Array.isArray(parsed.roles) ? parsed.roles : [],
        usersList: Array.isArray(parsed.usersList) ? parsed.usersList : [],
        invites: Array.isArray(parsed.invites) ? parsed.invites : [],
        analytics: parsed.analytics ?? null
      };
    }
  } catch {
    // ignore storage parse error
  }
  return { roles: [], usersList: [], invites: [], analytics: null };
}

function writeAdminCache(next: AdminDataCacheShape): void {
  try {
    sessionStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
}

const adminDataCache: AdminDataCacheShape = readAdminCache();

export function clearAdminDataCache(): void {
  adminDataCache.roles = [];
  adminDataCache.usersList = [];
  adminDataCache.invites = [];
  adminDataCache.analytics = null;
  try {
    sessionStorage.removeItem(ADMIN_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function SettingsWorkspace({
  section,
  user,
  config,
  aliases,
  isDark,
  autoTranslateEnabled,
  onToggleAutoTranslate,
  onSelectSection,
  onOpenMobilePod,
  onToggleTheme,
  onConfigUpdated,
  onUserUpdated,
  onNotify,
  onCopyText,
  onInboundSimulated,
  onLogout,
  allEmailsSlot,
  onRefreshAllEmails,
  onSelectAllEmails
}: SettingsWorkspaceProps) {
  const { lang, setLang, t } = useI18n();
  const isAdmin = user.role === 'admin';
  const [saving, setSaving] = useState(false);

  // 1. 个人设置
  const [personalTab, setPersonalTab] = useState<'account' | 'prefs' | 'tools'>('account');
  const [displayName, setDisplayName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showAdminResetPwd, setShowAdminResetPwd] = useState(false);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpOtpAuth, setTotpOtpAuth] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [showPwdBox, setShowPwdBox] = useState(false);
  const [defaultStartFolder, setDefaultStartFolder] = useState(
    () => localStorage.getItem('relaymail.startFolder') || 'unified'
  );
  const [desktopNotifyEnabled, setDesktopNotifyEnabled] = useState(
    () => localStorage.getItem('relaymail.desktopNotify') === 'true'
  );
  const [notifySoundEnabled, setNotifySoundEnabled] = useState(
    () => localStorage.getItem('starrymail.notifySound') !== 'false'
  );
  const [deleteConfirmPassword, setDeleteConfirmPassword] = useState('');
  const [showSelfDelete, setShowSelfDelete] = useState(false);

  // 2. 分析页 + 本地测试
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary | null>(() => adminDataCache.analytics);
  const [showSimLab, setShowSimLab] = useState(false);
  const [simTo, setSimTo] = useState(aliases[0]?.address || user.email);
  const [simFrom, setSimFrom] = useState('verify@github.com');
  const [simSubject, setSimSubject] = useState('Your verification code is 839204');
  const [simBody, setSimBody] = useState('Hi there,\n\nUse verification code 839204 to complete login.');

  // 3. 用户列表
  const [usersList, setUsersList] = useState<AdminUserItem[]>(() => adminDataCache.usersList);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [userSort, setUserSort] = useState<'desc' | 'asc'>('desc');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [showAddUser, setShowAddUser] = useState(false);
  const [createUserLocal, setCreateUserLocal] = useState('');
  const [createUserDomain, setCreateUserDomain] = useState(config.domains[0] || 'example.com');
  const [createUserPwd, setCreateUserPwd] = useState('');
  const [createUserRoleId, setCreateUserRoleId] = useState<number | ''>('');
  const [resetPwdUserId, setResetPwdUserId] = useState<number | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [aliasesModalUser, setAliasesModalUser] = useState<AdminUserItem | null>(null);
  const [userAliasesList, setUserAliasesList] = useState<AliasItem[]>([]);
  const [aliasesLoading, setAliasesLoading] = useState(false);
  const [detailsModalUser, setDetailsModalUser] = useState<AdminUserItem | null>(null);

  // 4. 权限控制
  const [roles, setRoles] = useState<RoleGroup[]>(() => adminDataCache.roles);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const selectedRoleIdRef = useRef<number | null>(null);
  const [newRoleName, setNewRoleName] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<PermissionKey[]>([]);
  const [roleMaxAliases, setRoleMaxAliases] = useState(0);
  const [roleSendMode, setRoleSendMode] = useState<SendQuotaMode>('unlimited');
  const [roleSendLimit, setRoleSendLimit] = useState(0);
  const [roleDomainsText, setRoleDomainsText] = useState('');
  const [roleBansText, setRoleBansText] = useState('');
  const [roleSortOrder, setRoleSortOrder] = useState(10);

  // 5. 注册密钥
  const [invites, setInvites] = useState<InviteCodeItem[]>(() => adminDataCache.invites);
  const [inviteSearch, setInviteSearch] = useState('');
  const [showAddInvite, setShowAddInvite] = useState(false);
  const [customInviteCode, setCustomInviteCode] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState<number | ''>('');
  const [inviteMaxUses, setInviteMaxUses] = useState(5);
  const [inviteExpireDate, setInviteExpireDate] = useState('');
  const [historyModalInvite, setHistoryModalInvite] = useState<InviteCodeItem | null>(null);
  const [inviteHistory, setInviteHistory] = useState<InviteUsageItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // 6. 系统设置
  const [sysCategory, setSysCategory] = useState<SysCategory>('access');
  const [siteName, setSiteName] = useState(config.siteName);
  const [domainsText, setDomainsText] = useState(config.domains.join(', '));
  const [brevoKeysText, setBrevoKeysText] = useState('');
  const [resendApiKeyInput, setResendApiKeyInput] = useState('');
  const [s3Enabled, setS3Enabled] = useState(Boolean(config.s3Enabled));
  const [s3Endpoint, setS3Endpoint] = useState(config.s3Endpoint || '');
  const [s3Region, setS3Region] = useState(config.s3Region || 'auto');
  const [s3Bucket, setS3Bucket] = useState(config.s3Bucket || '');
  const [s3AccessKeyId, setS3AccessKeyId] = useState(config.s3AccessKeyId || '');
  const [s3SecretInput, setS3SecretInput] = useState('');
  const [allowRegister, setAllowRegister] = useState(config.allowRegister);
  const [requireInviteCode, setRequireInviteCode] = useState(config.requireInviteCode);
  const [allowMintAlias, setAllowMintAlias] = useState(config.allowMintAlias);
  const [reservedPrefixesText, setReservedPrefixesText] = useState(config.reservedPrefixes.join(', '));
  const [otpAutoExtract, setOtpAutoExtract] = useState(config.otpAutoExtract);
  const [workersAiOtpEnabled, setWorkersAiOtpEnabled] = useState(Boolean(config.workersAiOtpEnabled));
  const [autoTranslate, setAutoTranslate] = useState(config.autoTranslate);
  const [defaultTheme, setDefaultTheme] = useState<'light' | 'dark'>(config.defaultTheme);
  const [retentionDays, setRetentionDays] = useState(config.trashRetentionDays);
  const [auditRetentionDays, setAuditRetentionDays] = useState(config.auditLogRetentionDays ?? 7);
  const [noticeEnabled, setNoticeEnabled] = useState(config.noticeEnabled);
  const [noticeTitle, setNoticeTitle] = useState(config.noticeTitle);
  const [noticeContent, setNoticeContent] = useState(config.noticeContent);
  const [noticeSpeed, setNoticeSpeed] = useState(config.noticeSpeed || 18);
  const [refreshingAdmin, setRefreshingAdmin] = useState(false);
  const [allowCatchAll, setAllowCatchAll] = useState(config.allowCatchAll);
  const [internalDirectSend, setInternalDirectSend] = useState(config.internalDirectSend);
  const [minEmailPrefix, setMinEmailPrefix] = useState(config.minEmailPrefix);
  const [globalBanSendersText, setGlobalBanSendersText] = useState(config.globalBanSenders.join(', '));
  const [receiveEnabled, setReceiveEnabled] = useState(config.receiveEnabled);
  const [sendEnabled, setSendEnabled] = useState(config.sendEnabled);
  const [registerVerify, setRegisterVerify] = useState<VerifyPolicyMode>(config.registerVerify);
  const [loginVerify, setLoginVerify] = useState<VerifyPolicyMode>(config.loginVerify);
  const [addVerify, setAddVerify] = useState<VerifyPolicyMode>(config.addVerify);
  const [registerVerifyCount, setRegisterVerifyCount] = useState(config.registerVerifyCount);
  const [loginVerifyCount, setLoginVerifyCount] = useState(config.loginVerifyCount);
  const [addVerifyCount, setAddVerifyCount] = useState(config.addVerifyCount);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState(config.turnstileSiteKey);
  const [turnstileSecretKey, setTurnstileSecretKey] = useState('');
  const [tgBotEnabled, setTgBotEnabled] = useState(config.tgBotEnabled);
  const [tgBotToken, setTgBotToken] = useState('');
  const [tgChatId, setTgChatId] = useState(config.tgChatId);
  const [forwardEnabled, setForwardEnabled] = useState(config.forwardEnabled);
  const [forwardEmailsText, setForwardEmailsText] = useState(config.forwardEmails.join(', '));
  const [forwardRuleMode, setForwardRuleMode] = useState<'all' | 'rule'>(config.forwardRuleMode);
  const [forwardRuleEmailsText, setForwardRuleEmailsText] = useState(config.forwardRuleEmails.join(', '));
  const [customWebhookEnabled, setCustomWebhookEnabled] = useState(config.customWebhookEnabled);
  const [customWebhookUrl, setCustomWebhookUrl] = useState(config.customWebhookUrl);
  const [customWebhookSecret, setCustomWebhookSecret] = useState('');
  const [showNoticeModal, setShowNoticeModal] = useState(false);
  const [brevoDiagnostics, setBrevoDiagnostics] = useState<BrevoKeyDiagnostic[]>([]);
  const [showBrevoDiagnostics, setShowBrevoDiagnostics] = useState(false);
  const [revealedBrevoKeys, setRevealedBrevoKeys] = useState<Record<string, boolean>>({});
  const [checkingBrevo, setCheckingBrevo] = useState(false);
  const [testSendTo, setTestSendTo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [copiedHook, setCopiedHook] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(() => user.avatarUrl || '');
  const [blockExternalImagesPref, setBlockExternalImagesPref] = useState(
    () => localStorage.getItem('starrymail.blockExternalImages') === 'true'
  );

  useEffect(() => {
    setAvatarUrl(user.avatarUrl || '');
  }, [user.id, user.avatarUrl]);

  useEffect(() => {
    const syncAvatar = (evt: Event) => {
      const detail = (evt as CustomEvent<{ userId?: number; avatarUrl?: string }>).detail;
      if (detail && detail.userId === user.id) {
        setAvatarUrl(detail.avatarUrl || '');
      }
    };
    window.addEventListener('starrymail:avatar-changed', syncAvatar);
    return () => window.removeEventListener('starrymail:avatar-changed', syncAvatar);
  }, [user.id]);

  const syncRoleEditor = useCallback((roleObj: RoleGroup | undefined) => {
    if (!roleObj) return;
    selectedRoleIdRef.current = roleObj.id;
    setSelectedRoleId(roleObj.id);
    setRoleName(roleObj.name);
    setRoleDesc(roleObj.description);
    setRolePerms(roleObj.permissions);
    setRoleMaxAliases(roleObj.maxAliases);
    setRoleSendMode(roleObj.sendMode);
    setRoleSendLimit(roleObj.sendLimit);
    setRoleDomainsText(roleObj.availDomains.join(', '));
    setRoleBansText(roleObj.banPatterns.join(', '));
    setRoleSortOrder(roleObj.sortOrder);
  }, []);

  const createUserRoleIdRef = useRef<number | ''>('');
  const userAliasesCacheRef = useRef<Map<number, AliasItem[]>>(new Map());
  const loadedScopesRef = useRef<Set<string>>(new Set());

  const loadAdminData = useCallback(
    async (
      sortOverride?: 'asc' | 'desc',
      scope: 'all' | 'analysis' | 'users' | 'roles' | 'invites' = 'all'
    ) => {
      if (!isAdmin) return;
      try {
        const needRoles = scope === 'all' || scope === 'users' || scope === 'roles' || scope === 'invites';
        const needUsers = scope === 'all' || scope === 'users';
        const needInvites = scope === 'all' || scope === 'invites';
        const needAnalytics = scope === 'all' || scope === 'analysis';
        const needAudit = scope === 'all';

        const [rolesRes, usersRes, invitesRes, analyticsRes, auditRes] = await Promise.all([
          needRoles ? api.adminGetRoles() : Promise.resolve(null),
          needUsers ? api.adminGetUsers(sortOverride ?? userSort) : Promise.resolve(null),
          needInvites ? api.adminGetInvites() : Promise.resolve(null),
          needAnalytics ? api.adminGetAnalytics() : Promise.resolve(null),
          needAudit ? api.adminGetAuditLogs(100).catch(() => ({ logs: [] as AuditLogItem[] })) : Promise.resolve(null)
        ]);

        if (scope === 'all') {
          loadedScopesRef.current.add('analysis');
          loadedScopesRef.current.add('users');
          loadedScopesRef.current.add('roles');
          loadedScopesRef.current.add('invites');
        } else {
          loadedScopesRef.current.add(scope);
        }

        if (rolesRes) {
          adminDataCache.roles = rolesRes.roles;
          setRoles(rolesRes.roles);
          const target =
            rolesRes.roles.find((r) => r.id === selectedRoleIdRef.current) ||
            rolesRes.roles.find((r) => r.isDefault) ||
            rolesRes.roles[0];
          syncRoleEditor(target);

          if (!createUserRoleIdRef.current) {
            const def = rolesRes.roles.find((r) => r.isDefault) || rolesRes.roles[0];
            if (def) {
              createUserRoleIdRef.current = def.id;
              setCreateUserRoleId(def.id);
            }
          }
        }
        if (usersRes) {
          adminDataCache.usersList = usersRes.users;
          setUsersList(usersRes.users);
        }
        if (invitesRes) {
          adminDataCache.invites = invitesRes.invites;
          setInvites(invitesRes.invites);
        }
        if (analyticsRes) {
          adminDataCache.analytics = analyticsRes.analytics;
          setAnalytics(analyticsRes.analytics);
        }
        if (auditRes) {
          setAuditLogs(auditRes.logs);
        }
        writeAdminCache(adminDataCache);
      } catch (err: any) {
        onNotify(err?.message || t('loadAdminFailed'), true);
      }
    },
    [isAdmin, userSort, syncRoleEditor, onNotify, t]
  );

  useEffect(() => {
    setDisplayName(user.name);
    setSiteName(config.siteName);
    setDomainsText(config.domains.join(', '));
    setAllowRegister(config.allowRegister);
    setRequireInviteCode(config.requireInviteCode);
    setAllowMintAlias(config.allowMintAlias);
    setReservedPrefixesText(config.reservedPrefixes.join(', '));
    setOtpAutoExtract(config.otpAutoExtract);
    setWorkersAiOtpEnabled(Boolean(config.workersAiOtpEnabled));
    setAutoTranslate(config.autoTranslate);
    setDefaultTheme(config.defaultTheme);
    setRetentionDays(config.trashRetentionDays);
    setAuditRetentionDays(config.auditLogRetentionDays ?? 7);
    setNoticeEnabled(config.noticeEnabled);
    setNoticeTitle(config.noticeTitle);
    setNoticeContent(config.noticeContent);
    setNoticeSpeed(config.noticeSpeed || 18);
    setAllowCatchAll(config.allowCatchAll);
    setInternalDirectSend(config.internalDirectSend);
    setMinEmailPrefix(config.minEmailPrefix);
    setGlobalBanSendersText(config.globalBanSenders.join(', '));
    setReceiveEnabled(config.receiveEnabled);
    setSendEnabled(config.sendEnabled);
    setRegisterVerify(config.registerVerify);
    setLoginVerify(config.loginVerify);
    setAddVerify(config.addVerify);
    setRegisterVerifyCount(config.registerVerifyCount);
    setLoginVerifyCount(config.loginVerifyCount);
    setAddVerifyCount(config.addVerifyCount);
    setTurnstileSiteKey(config.turnstileSiteKey);
    setTgBotEnabled(config.tgBotEnabled);
    setTgChatId(config.tgChatId);
    setForwardEnabled(config.forwardEnabled);
    setForwardEmailsText(config.forwardEmails.join(', '));
    setForwardRuleMode(config.forwardRuleMode);
    setForwardRuleEmailsText(config.forwardRuleEmails.join(', '));
    setCustomWebhookEnabled(config.customWebhookEnabled);
    setCustomWebhookUrl(config.customWebhookUrl);
    setSimTo(aliases[0]?.address || user.email);
  }, [user, config, aliases]);

  const handleRefreshAuditLogs = useCallback(async () => {
    if (!isAdmin) return;
    setAuditLoading(true);
    try {
      const res = await api.adminGetAuditLogs(150);
      setAuditLogs(res.logs);
    } catch (err: any) {
      onNotify(err?.message || t('loadAdminFailed'), true);
    } finally {
      setAuditLoading(false);
    }
  }, [isAdmin, onNotify, t]);

  useEffect(() => {
    if (!isAdmin || section !== 'manage-users' || usersList.length === 0) return;
    const toPrefetch = usersList.slice(0, 20).filter((u) => !userAliasesCacheRef.current.has(u.id));
    if (toPrefetch.length === 0) return;
    let cancelled = false;
    void Promise.all(
      toPrefetch.map((u) =>
        api
          .adminGetUserAliases(u.id)
          .then((res) => {
            if (!cancelled) {
              userAliasesCacheRef.current.set(u.id, res.aliases);
            }
          })
          .catch(() => {})
      )
    );
    return () => {
      cancelled = true;
    };
  }, [isAdmin, section, usersList]);

  useEffect(() => {
    if (!isAdmin || section !== 'manage-system' || sysCategory !== 'audit') return;
    void api
      .adminGetAuditLogs(100)
      .then((res) => setAuditLogs(res.logs))
      .catch(() => {});
  }, [isAdmin, section, sysCategory]);

  useEffect(() => {
    if (!isAdmin || section !== 'manage-system' || sysCategory !== 'mail') return;
    if (!config.hasBrevoApiKey || brevoDiagnostics.length > 0 || brevoKeysText.trim()) return;
    void api
      .adminCheckBrevoKeys([])
      .then((res) => setBrevoDiagnostics(res.diagnostics))
      .catch(() => {});
  }, [isAdmin, section, sysCategory, config.hasBrevoApiKey, brevoDiagnostics.length, brevoKeysText]);

  useEffect(() => {
    if (!isAdmin) return;
    if (section === 'manage-analysis' && !loadedScopesRef.current.has('analysis')) {
      void loadAdminData(undefined, 'analysis');
    } else if (section === 'manage-users' && !loadedScopesRef.current.has('users')) {
      void loadAdminData(undefined, 'users');
    } else if (section === 'manage-permissions' && !loadedScopesRef.current.has('roles')) {
      void loadAdminData(undefined, 'roles');
    } else if (section === 'manage-regkey' && !loadedScopesRef.current.has('invites')) {
      void loadAdminData(undefined, 'invites');
    }
  }, [isAdmin, section, loadAdminData]);

  function handleChangeLanguage(nextLang: string) {
    const chosen = nextLang as AppLang;
    setLang(chosen);
    const msgMap: Record<AppLang, string> = {
      zh: '已切换为简体中文',
      'zh-TW': '已切換為繁體中文',
      en: 'Switched to English',
      ja: '日本語に切り替えました',
      ko: '한국어로 전환되었습니다',
      de: 'Zu Deutsch gewechselt',
      fr: 'Langue changée en français',
      es: 'Idioma cambiado a español'
    };
    onNotify(msgMap[chosen]);
  }

  const topTabs: Array<{
    key: Exclude<WorkspaceSection, 'mail'>;
    label: string;
    icon: typeof UserCog;
    admin?: boolean;
  }> = [
    { key: 'settings-personal', label: t('personalSettings'), icon: UserCog },
    { key: 'manage-analysis', label: t('analysisPage'), icon: BarChart3, admin: true },
    { key: 'manage-users', label: t('userList'), icon: Users, admin: true },
    { key: 'manage-all-emails', label: t('allEmails'), icon: Globe, admin: true },
    { key: 'manage-permissions', label: t('roleControl'), icon: ShieldCheck, admin: true },
    { key: 'manage-regkey', label: t('regKeys'), icon: Ticket, admin: true },
    { key: 'manage-system', label: t('systemSettings'), icon: SlidersHorizontal, admin: true }
  ];

  const webhookFullUrl = `${window.location.origin}${config.webhookPath}`;
  const effectiveRole = user.effectiveRole;
  const currentRole = roles.find((r) => r.id === selectedRoleId);

  const nonAdminRoles = roles.filter((r) => !r.permissions.includes('admin:console'));

  const filteredUsers = usersList.filter((u) => {
    const matchesStatus = userStatusFilter === 'all' || u.status === userStatusFilter;
    const q = userSearch.trim().toLowerCase();
    const matchesQuery = !q || u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredInvites = invites.filter((inv) => {
    const q = inviteSearch.trim().toLowerCase();
    return !q || inv.code.toLowerCase().includes(q);
  });

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateProfile({
        name: displayName.trim(),
        currentPassword: newPassword ? currentPassword : undefined,
        newPassword: newPassword || undefined
      });
      if (res.token) setSavedToken(res.token);
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setShowPwdBox(false);
      onNotify(t('saveSuccess'));
    } catch (err: any) {
      onNotify(err?.message || t('updateFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDesktopNotify() {
    if (!desktopNotifyEnabled && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        onNotify(t('desktopNotifyDenied'), true);
        return;
      }
    }
    const next = !desktopNotifyEnabled;
    setDesktopNotifyEnabled(next);
    localStorage.setItem('relaymail.desktopNotify', String(next));
    onNotify(next ? t('desktopNotifyOn') : t('desktopNotifyOff'));
  }

  async function handleSaveSystemSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const domains = domainsText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const reservedPrefixes = reservedPrefixesText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const keysInput = brevoKeysText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const forwardEmails = forwardEmailsText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const forwardRuleEmails = forwardRuleEmailsText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const globalBanSenders = globalBanSendersText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.adminUpdateConfig({
        siteName,
        domains,
        allowRegister,
        requireInviteCode,
        allowMintAlias,
        reservedPrefixes,
        otpAutoExtract,
        workersAiOtpEnabled,
        autoTranslate,
        defaultTheme,
        trashRetentionDays: Number(retentionDays) || 30,
        auditLogRetentionDays: Number(auditRetentionDays) || 7,
        ...(resendApiKeyInput.trim() ? { resendApiKey: resendApiKeyInput.trim() } : {}),
        s3Enabled,
        s3Endpoint: s3Endpoint.trim(),
        s3Region: s3Region.trim() || 'auto',
        s3Bucket: s3Bucket.trim(),
        s3AccessKeyId: s3AccessKeyId.trim(),
        ...(s3SecretInput.trim() ? { s3SecretAccessKey: s3SecretInput.trim() } : {}),
        noticeEnabled,
        noticeTitle,
        noticeContent,
        noticeSpeed,
        allowCatchAll,
        internalDirectSend,
        minEmailPrefix: Math.min(32, Math.max(1, Number(minEmailPrefix) || 1)),
        globalBanSenders,
        receiveEnabled,
        sendEnabled,
        registerVerify,
        loginVerify,
        addVerify,
        registerVerifyCount: Math.max(1, Number(registerVerifyCount) || 1),
        loginVerifyCount: Math.max(1, Number(loginVerifyCount) || 1),
        addVerifyCount: Math.max(1, Number(addVerifyCount) || 1),
        turnstileSiteKey,
        ...(turnstileSecretKey.trim() ? { turnstileSecretKey: turnstileSecretKey.trim() } : {}),
        tgBotEnabled,
        ...(tgBotToken.trim() ? { tgBotToken: tgBotToken.trim() } : {}),
        tgChatId,
        forwardEnabled,
        forwardEmails,
        forwardRuleMode,
        forwardRuleEmails,
        customWebhookEnabled,
        customWebhookUrl,
        ...(customWebhookSecret.trim() ? { customWebhookSecret: customWebhookSecret.trim() } : {}),
        ...(keysInput.length > 0 ? { brevoApiKeys: keysInput } : {})
      });
      onConfigUpdated(res.config);
      setBrevoKeysText('');
      setTurnstileSecretKey('');
      setTgBotToken('');
      setCustomWebhookSecret('');
      onNotify(t('saveSuccess'));
    } catch (err: any) {
      onNotify(err?.message || t('saveConfigFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (!newRoleName.trim()) {
      onNotify(
        tr(lang, {
          zh: '请先输入新身份名称',
          'zh-TW': '請先輸入新身份名稱',
          en: 'Please enter a role name first',
          ja: 'ロール名を入力してください',
          ko: '새 역할 이름을 입력하세요',
          de: 'Bitte zuerst einen Rollennamen eingeben',
          fr: 'Veuillez d’abord saisir un nom de rôle',
          es: 'Introduzca primero el nombre del rol'
        }),
        true
      );
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminCreateRole({
        name: newRoleName.trim(),
        description: t('defaultNewRoleDesc'),
        permissions: ['alias:mint', 'email:send', 'email:trash_restore'],
        maxAliases: 10,
        sendMode: 'day',
        sendLimit: 20
      });
      setNewRoleName('');
      setRoles((prev) => [...prev, res.role]);
      syncRoleEditor(res.role);
      onNotify(t('addSuccessWithTarget', { target: res.role.name }));
    } catch (err: any) {
      onNotify(err?.message || t('addFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRole(e: FormEvent) {
    e.preventDefault();
    if (!selectedRoleId) return;
    setSaving(true);
    try {
      const availDomains = roleDomainsText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const banPatterns = roleBansText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await api.adminUpdateRole(selectedRoleId, {
        name: roleName.trim(),
        description: roleDesc.trim(),
        permissions: rolePerms,
        maxAliases: Number(roleMaxAliases) || 0,
        sendMode: roleSendMode,
        sendLimit: Number(roleSendLimit) || 0,
        availDomains,
        banPatterns,
        sortOrder: Number(roleSortOrder) || 10
      });
      setRoles((prev) => prev.map((r) => (r.id === res.role.id ? res.role : r)));
      syncRoleEditor(res.role);
      onNotify(t('saveSuccess'));
    } catch (err: any) {
      onNotify(err?.message || t('saveFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    if (!createUserLocal.trim() || createUserPwd.length < 6) {
      onNotify(t('addUserValidationError'), true);
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminCreateUser({
        localPart: createUserLocal.trim(),
        domain: createUserDomain,
        password: createUserPwd,
        roleId: createUserRoleId ? Number(createUserRoleId) : undefined
      });
      setUsersList((prev) => [res.user, ...prev]);
      setCreateUserLocal('');
      setCreateUserPwd('');
      setShowAddUser(false);
      onNotify(t('addSuccessWithTarget', { target: res.user.email }));
    } catch (err: any) {
      onNotify(err?.message || t('addUserFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateInvite(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.adminCreateInvite({
        code: customInviteCode.trim() || undefined,
        roleId: inviteRoleId ? Number(inviteRoleId) : null,
        maxUses: Math.max(1, inviteMaxUses),
        expiresAt: inviteExpireDate.trim() || null
      });
      setInvites((prev) => [res.invite, ...prev]);
      setCustomInviteCode('');
      setInviteExpireDate('');
      setShowAddInvite(false);
      onCopyText(res.invite.code, t('regKeyCopiedNotify', { code: res.invite.code }));
    } catch (err: any) {
      onNotify(err?.message || t('regKeyCreateFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  const prefetchUserAliases = useCallback((userId: number) => {
    if (userAliasesCacheRef.current.has(userId)) return;
    void api
      .adminGetUserAliases(userId)
      .then((res) => {
        userAliasesCacheRef.current.set(userId, res.aliases);
      })
      .catch(() => {});
  }, []);

  async function handleOpenUserAliases(targetUser: AdminUserItem) {
    setAliasesModalUser(targetUser);
    const cached = userAliasesCacheRef.current.get(targetUser.id);
    if (cached) {
      setUserAliasesList(cached);
      setAliasesLoading(false);
    } else {
      setAliasesLoading(true);
      setUserAliasesList([]);
    }
    try {
      const res = await api.adminGetUserAliases(targetUser.id);
      userAliasesCacheRef.current.set(targetUser.id, res.aliases);
      setUserAliasesList(res.aliases);
    } catch (err: any) {
      if (!cached) {
        onNotify(err?.message || t('loadAdminFailed'), true);
      }
    } finally {
      setAliasesLoading(false);
    }
  }

  async function handleOpenInviteHistory(inv: InviteCodeItem) {
    setHistoryModalInvite(inv);
    setHistoryLoading(true);
    setInviteHistory([]);
    try {
      const res = await api.adminGetInviteHistory(inv.id);
      setInviteHistory(res.history);
    } catch (err: any) {
      onNotify(err?.message || t('loadAdminFailed'), true);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleRunSimulator(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.adminSimulateInbound({
        toAddress: simTo,
        fromName: simFrom.split('@')[0],
        fromAddress: simFrom,
        subject: simSubject,
        textBody: simBody
      });
      if (res.accepted) {
        onNotify(res.email?.otpCode ? t('simSuccessOtp', { code: res.email.otpCode }) : t('simSuccess'));
        onInboundSimulated();
        void loadAdminData();
      } else {
        const msg =
          res.reason === 'alias_muted'
            ? t('simBlockedMuted')
            : res.reason === 'sender_blocked'
            ? t('simBlockedRule')
            : t('simBlockedMissing');
        onNotify(msg, true);
      }
    } catch (err: any) {
      onNotify(err?.message || t('simFailed'), true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="liquid-pod relative flex h-full w-full flex-col overflow-hidden rounded-[20px] sm:rounded-[26px]">
      {/* Header Bar */}
      <header className="flex flex-nowrap items-center justify-between gap-2 border-b border-[var(--hairline-soft)] px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectSection('mail')}
            className="liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="whitespace-nowrap">{t('backToInbox')}</span>
          </button>

          {/* Direct 1-Level Switcher */}
          <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1">
            {topTabs
              .filter((t) => !t.admin || isAdmin)
              .map((tabItem) => {
                const IconComp = tabItem.icon;
                const active = section === tabItem.key;
                return (
                  <button
                    key={tabItem.key}
                    type="button"
                    onClick={() => onSelectSection(tabItem.key)}
                    className={`inline-flex h-7.5 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12.5px] whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5 shrink-0" />
                    <span>{tabItem.label}</span>
                  </button>
                );
              })}
          </div>
        </div>

        {isAdmin && section !== 'settings-personal' && (
          <button
            type="button"
            onClick={() => {
              setRefreshingAdmin(true);
              if (section === 'manage-all-emails') onRefreshAllEmails?.();
              else if (section === 'manage-analysis') void loadAdminData(undefined, 'analysis');
              else if (section === 'manage-users') void loadAdminData(undefined, 'users');
              else if (section === 'manage-permissions') void loadAdminData(undefined, 'roles');
              else if (section === 'manage-regkey') void loadAdminData(undefined, 'invites');
              else if (section === 'manage-system' && sysCategory === 'audit') void handleRefreshAuditLogs();
              else void loadAdminData();
              setTimeout(() => setRefreshingAdmin(false), 650);
            }}
            className={`liquid-pill inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium whitespace-nowrap transition cursor-pointer ${
              refreshingAdmin
                ? 'border-[var(--accent-border)] text-[var(--accent)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingAdmin ? 'animate-spin' : ''}`} />
            <span>{t('refresh')}</span>
          </button>
        )}
      </header>

      {section === 'manage-all-emails' && isAdmin ? (
        <div className="flex min-h-0 flex-1 overflow-hidden p-3 pb-20 sm:p-4 lg:pb-4">
          {allEmailsSlot}
        </div>
      ) : (
      /* Scrollable Body */
      <div className="thin-scroll flex-1 overflow-y-auto px-4 py-5 pb-24 lg:pb-8 sm:px-8 sm:py-7">
        <div className="mx-auto max-w-[1320px] space-y-6">
          {/* ==================== 1. 个人设置 (Full-width categorized layout) ==================== */}
          {section === 'settings-personal' && (
            <PersonalSettingsTab
              user={user}
              isAdmin={isAdmin}
              config={config}
              aliases={aliases}
              effectiveRole={effectiveRole}
              avatarUrl={avatarUrl}
              setAvatarUrl={setAvatarUrl}
              onNotify={onNotify}
              onUserUpdated={onUserUpdated}
              localizeRoleName={localizeRoleName}
              SEND_MODE_LABEL_KEYS={SEND_MODE_LABEL_KEYS}
              personalTab={personalTab}
              setPersonalTab={setPersonalTab}
              setShowNoticeModal={setShowNoticeModal}
              handleSaveProfile={handleSaveProfile}
              saving={saving}
              displayName={displayName}
              setDisplayName={setDisplayName}
              showPwdBox={showPwdBox}
              setShowPwdBox={setShowPwdBox}
              currentPassword={currentPassword}
              setCurrentPassword={setCurrentPassword}
              newPassword={newPassword}
              setNewPassword={setNewPassword}
              generatedRecoveryCode={generatedRecoveryCode}
              setGeneratedRecoveryCode={setGeneratedRecoveryCode}
              showCurrentPwd={showCurrentPwd}
              setShowCurrentPwd={setShowCurrentPwd}
              showNewPwd={showNewPwd}
              setShowNewPwd={setShowNewPwd}
              totpEnabled={totpEnabled}
              setTotpEnabled={setTotpEnabled}
              totpSecret={totpSecret}
              setTotpSecret={setTotpSecret}
              setTotpOtpAuth={setTotpOtpAuth}
              totpCode={totpCode}
              setTotpCode={setTotpCode}
              isDark={isDark}
              onToggleTheme={onToggleTheme}
              handleChangeLanguage={handleChangeLanguage}
              defaultStartFolder={defaultStartFolder}
              setDefaultStartFolder={setDefaultStartFolder}
              desktopNotifyEnabled={desktopNotifyEnabled}
              handleToggleDesktopNotify={handleToggleDesktopNotify}
              notifySoundEnabled={notifySoundEnabled}
              setNotifySoundEnabled={setNotifySoundEnabled}
              autoTranslateEnabled={autoTranslateEnabled}
              onToggleAutoTranslate={onToggleAutoTranslate}
              SettingSwitchRow={SettingSwitchRow}
              showSelfDelete={showSelfDelete}
              setShowSelfDelete={setShowSelfDelete}
              deleteConfirmPassword={deleteConfirmPassword}
              setDeleteConfirmPassword={setDeleteConfirmPassword}
              onLogout={onLogout}
            />
          )}
          {section === 'manage-analysis' && isAdmin && (
            <AdminAnalysisTab
              analytics={analytics}
              aliases={aliases}
              onNotify={onNotify}
              totpEnabled={totpEnabled}
              setTotpEnabled={setTotpEnabled}
              totpSecret={totpSecret}
              setTotpSecret={setTotpSecret}
              totpOtpAuth={totpOtpAuth}
              setTotpOtpAuth={setTotpOtpAuth}
              totpCode={totpCode}
              setTotpCode={setTotpCode}
              showSimLab={showSimLab}
              setShowSimLab={setShowSimLab}
              handleRunSimulator={handleRunSimulator}
              simTo={simTo}
              setSimTo={setSimTo}
              simFrom={simFrom}
              setSimFrom={setSimFrom}
              simSubject={simSubject}
              setSimSubject={setSimSubject}
              simBody={simBody}
              setSimBody={setSimBody}
              saving={saving}
            />
          )}
          {section === 'manage-users' && isAdmin && (
            <AdminUsersTab
              user={user}
              config={config}
              userSearch={userSearch}
              setUserSearch={setUserSearch}
              userStatusFilter={userStatusFilter}
              setUserStatusFilter={setUserStatusFilter}
              userSort={userSort}
              setUserSort={setUserSort}
              loadAdminData={loadAdminData}
              selectedUserIds={selectedUserIds}
              setSelectedUserIds={setSelectedUserIds}
              setUsersList={setUsersList}
              onNotify={onNotify}
              showAddUser={showAddUser}
              setShowAddUser={setShowAddUser}
              handleCreateUser={handleCreateUser}
              createUserLocal={createUserLocal}
              setCreateUserLocal={setCreateUserLocal}
              createUserDomain={createUserDomain}
              setCreateUserDomain={setCreateUserDomain}
              createUserPwd={createUserPwd}
              setCreateUserPwd={setCreateUserPwd}
              createUserRoleId={createUserRoleId}
              setCreateUserRoleId={setCreateUserRoleId}
              roles={roles}
              nonAdminRoles={nonAdminRoles}
              localizeRoleName={localizeRoleName}
              saving={saving}
              filteredUsers={filteredUsers}
              onSelectAllEmails={onSelectAllEmails}
              prefetchUserAliases={prefetchUserAliases}
              handleOpenUserAliases={handleOpenUserAliases}
              setDetailsModalUser={setDetailsModalUser}
              resetPwdUserId={resetPwdUserId}
              setResetPwdUserId={setResetPwdUserId}
              resetPwdValue={resetPwdValue}
              setResetPwdValue={setResetPwdValue}
              showAdminResetPwd={showAdminResetPwd}
              setShowAdminResetPwd={setShowAdminResetPwd}
            />
          )}
          {section === 'manage-permissions' && isAdmin && (
            <AdminPermissionsTab
              handleCreateRole={handleCreateRole}
              newRoleName={newRoleName}
              setNewRoleName={setNewRoleName}
              saving={saving}
              roles={roles}
              selectedRoleId={selectedRoleId}
              syncRoleEditor={syncRoleEditor}
              localizeRoleName={localizeRoleName}
              SEND_MODE_LABEL_KEYS={SEND_MODE_LABEL_KEYS}
              currentRole={currentRole}
              handleSaveRole={handleSaveRole}
              onNotify={onNotify}
              loadAdminData={loadAdminData}
              roleName={roleName}
              setRoleName={setRoleName}
              roleDesc={roleDesc}
              setRoleDesc={setRoleDesc}
              roleSortOrder={roleSortOrder}
              setRoleSortOrder={setRoleSortOrder}
              roleDomainsText={roleDomainsText}
              setRoleDomainsText={setRoleDomainsText}
              roleBansText={roleBansText}
              setRoleBansText={setRoleBansText}
              roleMaxAliases={roleMaxAliases}
              setRoleMaxAliases={setRoleMaxAliases}
              roleSendMode={roleSendMode}
              setRoleSendMode={setRoleSendMode}
              roleSendLimit={roleSendLimit}
              setRoleSendLimit={setRoleSendLimit}
              PERMISSION_OPTION_DEFS={PERMISSION_OPTION_DEFS}
              rolePerms={rolePerms}
              setRolePerms={setRolePerms}
            />
          )}
          {section === 'manage-regkey' && isAdmin && (
            <AdminInvitesTab
              inviteSearch={inviteSearch}
              setInviteSearch={setInviteSearch}
              onNotify={onNotify}
              loadAdminData={loadAdminData}
              showAddInvite={showAddInvite}
              setShowAddInvite={setShowAddInvite}
              handleCreateInvite={handleCreateInvite}
              customInviteCode={customInviteCode}
              setCustomInviteCode={setCustomInviteCode}
              inviteRoleId={inviteRoleId}
              setInviteRoleId={setInviteRoleId}
              nonAdminRoles={nonAdminRoles}
              localizeRoleName={localizeRoleName}
              inviteMaxUses={inviteMaxUses}
              setInviteMaxUses={setInviteMaxUses}
              inviteExpireDate={inviteExpireDate}
              setInviteExpireDate={setInviteExpireDate}
              saving={saving}
              filteredInvites={filteredInvites}
              onCopyText={onCopyText}
              handleOpenInviteHistory={handleOpenInviteHistory}
              setInvites={setInvites}
            />
          )}
          {section === 'manage-system' && isAdmin && (
            <AdminSystemTab
              handleSaveSystemSettings={handleSaveSystemSettings}
              sysCategory={sysCategory}
              setSysCategory={setSysCategory}
              saving={saving}
              SettingSwitchRow={SettingSwitchRow}
              GlassToggle={GlassToggle}
              allowRegister={allowRegister}
              setAllowRegister={setAllowRegister}
              requireInviteCode={requireInviteCode}
              setRequireInviteCode={setRequireInviteCode}
              allowMintAlias={allowMintAlias}
              setAllowMintAlias={setAllowMintAlias}
              reservedPrefixesText={reservedPrefixesText}
              setReservedPrefixesText={setReservedPrefixesText}
              minEmailPrefix={minEmailPrefix}
              setMinEmailPrefix={setMinEmailPrefix}
              config={config}
              domainsText={domainsText}
              setDomainsText={setDomainsText}
              retentionDays={retentionDays}
              setRetentionDays={setRetentionDays}
              auditRetentionDays={auditRetentionDays}
              setAuditRetentionDays={setAuditRetentionDays}
              showBrevoDiagnostics={showBrevoDiagnostics}
              setShowBrevoDiagnostics={setShowBrevoDiagnostics}
              checkingBrevo={checkingBrevo}
              setCheckingBrevo={setCheckingBrevo}
              brevoKeysText={brevoKeysText}
              setBrevoKeysText={setBrevoKeysText}
              resendApiKeyInput={resendApiKeyInput}
              setResendApiKeyInput={setResendApiKeyInput}
              s3Enabled={s3Enabled}
              setS3Enabled={setS3Enabled}
              s3Endpoint={s3Endpoint}
              setS3Endpoint={setS3Endpoint}
              s3Region={s3Region}
              setS3Region={setS3Region}
              s3Bucket={s3Bucket}
              setS3Bucket={setS3Bucket}
              s3AccessKeyId={s3AccessKeyId}
              setS3AccessKeyId={setS3AccessKeyId}
              s3SecretInput={s3SecretInput}
              setS3SecretInput={setS3SecretInput}
              brevoDiagnostics={brevoDiagnostics}
              setBrevoDiagnostics={setBrevoDiagnostics}
              onNotify={onNotify}
              revealedBrevoKeys={revealedBrevoKeys}
              setRevealedBrevoKeys={setRevealedBrevoKeys}
              onCopyText={onCopyText}
              testSendTo={testSendTo}
              setTestSendTo={setTestSendTo}
              sendingTest={sendingTest}
              setSendingTest={setSendingTest}
              aliases={aliases}
              user={user}
              webhookFullUrl={webhookFullUrl}
              setCopiedHook={setCopiedHook}
              copiedHook={copiedHook}
              blockExternalImagesPref={blockExternalImagesPref}
              setBlockExternalImagesPref={setBlockExternalImagesPref}
              totpEnabled={totpEnabled}
              setTotpEnabled={setTotpEnabled}
              totpSecret={totpSecret}
              setTotpSecret={setTotpSecret}
              setTotpOtpAuth={setTotpOtpAuth}
              totpCode={totpCode}
              setTotpCode={setTotpCode}
              allowCatchAll={allowCatchAll}
              setAllowCatchAll={setAllowCatchAll}
              receiveEnabled={receiveEnabled}
              setReceiveEnabled={setReceiveEnabled}
              sendEnabled={sendEnabled}
              setSendEnabled={setSendEnabled}
              internalDirectSend={internalDirectSend}
              setInternalDirectSend={setInternalDirectSend}
              globalBanSendersText={globalBanSendersText}
              setGlobalBanSendersText={setGlobalBanSendersText}
              otpAutoExtract={otpAutoExtract}
              setOtpAutoExtract={setOtpAutoExtract}
              workersAiOtpEnabled={workersAiOtpEnabled}
              setWorkersAiOtpEnabled={setWorkersAiOtpEnabled}
              autoTranslate={autoTranslate}
              setAutoTranslate={setAutoTranslate}
              registerVerify={registerVerify}
              setRegisterVerify={setRegisterVerify}
              registerVerifyCount={registerVerifyCount}
              setRegisterVerifyCount={setRegisterVerifyCount}
              loginVerify={loginVerify}
              setLoginVerify={setLoginVerify}
              loginVerifyCount={loginVerifyCount}
              setLoginVerifyCount={setLoginVerifyCount}
              addVerify={addVerify}
              setAddVerify={setAddVerify}
              addVerifyCount={addVerifyCount}
              setAddVerifyCount={setAddVerifyCount}
              turnstileSiteKey={turnstileSiteKey}
              setTurnstileSiteKey={setTurnstileSiteKey}
              turnstileSecretKey={turnstileSecretKey}
              setTurnstileSecretKey={setTurnstileSecretKey}
              tgBotEnabled={tgBotEnabled}
              setTgBotEnabled={setTgBotEnabled}
              tgBotToken={tgBotToken}
              setTgBotToken={setTgBotToken}
              tgChatId={tgChatId}
              setTgChatId={setTgChatId}
              customWebhookEnabled={customWebhookEnabled}
              setCustomWebhookEnabled={setCustomWebhookEnabled}
              customWebhookUrl={customWebhookUrl}
              setCustomWebhookUrl={setCustomWebhookUrl}
              customWebhookSecret={customWebhookSecret}
              setCustomWebhookSecret={setCustomWebhookSecret}
              forwardEnabled={forwardEnabled}
              setForwardEnabled={setForwardEnabled}
              forwardEmailsText={forwardEmailsText}
              setForwardEmailsText={setForwardEmailsText}
              forwardRuleMode={forwardRuleMode}
              setForwardRuleMode={setForwardRuleMode}
              forwardRuleEmailsText={forwardRuleEmailsText}
              setForwardRuleEmailsText={setForwardRuleEmailsText}
              siteName={siteName}
              setSiteName={setSiteName}
              handleChangeLanguage={handleChangeLanguage}
              defaultTheme={defaultTheme}
              setDefaultTheme={setDefaultTheme}
              noticeEnabled={noticeEnabled}
              setNoticeEnabled={setNoticeEnabled}
              noticeTitle={noticeTitle}
              setNoticeTitle={setNoticeTitle}
              noticeContent={noticeContent}
              setNoticeContent={setNoticeContent}
              noticeSpeed={noticeSpeed}
              setNoticeSpeed={setNoticeSpeed}
              auditLogs={auditLogs}
              auditLoading={auditLoading}
              handleRefreshAuditLogs={handleRefreshAuditLogs}
              setAuditLogs={setAuditLogs}
            />
          )}
        </div>
      </div>
      )}

      {/* Modal 1: Admin User Aliases */}
      {aliasesModalUser && (
        <div
          onClick={() => setAliasesModalUser(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-sheet flex max-h-[80vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[24px]"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline-soft)] px-5 py-3.5">
              <h3 className="truncate text-sm font-semibold text-[var(--ink)]">
                {t('userAliasesModalTitle', { email: aliasesModalUser.email })}
              </h3>
              <button
                type="button"
                onClick={() => setAliasesModalUser(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="thin-scroll flex-1 divide-y divide-[var(--hairline-soft)] overflow-y-auto px-5 py-2">
              {aliasesLoading ? (
                <div className="py-8 text-center text-xs text-[var(--ink-muted)]">{t('processing')}</div>
              ) : userAliasesList.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--ink-muted)]">{t('noUserAliases')}</div>
              ) : (
                userAliasesList.map((al) => (
                  <div key={al.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-[var(--ink)]">{al.address}</span>
                        {al.isPrimary && (
                          <span className="rounded-full border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                            {t('primaryAliasTag')}
                          </span>
                        )}
                        {al.status === 'muted' && (
                          <span className="rounded-full bg-[var(--amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--amber)]">
                            {t('mutedTag')}
                          </span>
                        )}
                      </div>
                      {al.label && <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{al.label}</div>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const targetUser = aliasesModalUser;
                          setAliasesModalUser(null);
                          onSelectAllEmails?.(
                            { id: targetUser.id, email: targetUser.email },
                            undefined,
                            { id: al.id, address: al.address }
                          );
                        }}
                        className="liquid-pill rounded-full px-3 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                      >
                        {t('viewUserEmailsBtn')}
                      </button>
                      {!al.isPrimary && (
                        <button
                          type="button"
                          onClick={async () => {
                            const uid = aliasesModalUser.id;
                            await api.adminDeleteUserAlias(uid, al.id);
                            setUserAliasesList((prev) => {
                              const next = prev.filter((row) => row.id !== al.id);
                              userAliasesCacheRef.current.set(uid, next);
                              return next;
                            });
                            onNotify(t('deleteSuccess'));
                            void loadAdminData();
                          }}
                          className="rounded-full bg-[var(--danger-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--danger)] cursor-pointer"
                        >
                          {t('delete')}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Admin User Details & Send Quota Reset */}
      {detailsModalUser && (
        <div
          onClick={() => setDetailsModalUser(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-sheet flex w-full max-w-[560px] flex-col overflow-hidden rounded-[24px]"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline-soft)] px-5 py-3.5">
              <h3 className="truncate text-sm font-semibold text-[var(--ink)]">
                {t('userDetailsModalTitle', { email: detailsModalUser.email })}
              </h3>
              <button
                type="button"
                onClick={() => setDetailsModalUser(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-[var(--surface-chip)] p-3">
                  <div className="text-[var(--ink-muted)]">{t('statInbound')}</div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-[var(--ink)]">
                    {detailsModalUser.inboundCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-chip)] p-3">
                  <div className="text-[var(--ink-muted)]">{t('statOutbound')}</div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-[var(--ink)]">
                    {detailsModalUser.outboundCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-chip)] p-3">
                  <div className="text-[var(--ink-muted)]">{t('statAliases')}</div>
                  <div className="mt-1 text-lg font-bold tabular-nums text-[var(--ink)]">
                    {detailsModalUser.aliasCount}
                  </div>
                </div>
              </div>

              {detailsModalUser.effectiveRole && (
                <div className="space-y-2.5 rounded-2xl border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-muted)]">{t('roleIdentityAria')}</span>
                    <span className="font-semibold text-[var(--ink)]">
                      {detailsModalUser.effectiveRole.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-muted)]">{t('aliasLimitLabel')}</span>
                    <span className="font-medium text-[var(--ink)]">
                      {detailsModalUser.effectiveRole.maxAliases > 0 && detailsModalUser.role !== 'admin'
                        ? t('aliasUnitSuffix', { count: detailsModalUser.effectiveRole.maxAliases })
                        : t('unlimited')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--ink-muted)]">{t('sendLimitModeLabel')}</span>
                    <span className="font-medium text-[var(--ink)]">
                      {detailsModalUser.role === 'admin'
                        ? t('unlimited')
                        : `${t(SEND_MODE_LABEL_KEYS[detailsModalUser.effectiveRole.sendMode])}${
                            (detailsModalUser.effectiveRole.sendMode === 'day' ||
                              detailsModalUser.effectiveRole.sendMode === 'count') &&
                            detailsModalUser.effectiveRole.sendLimit > 0
                              ? t('sendQuotaCountSuffix', { count: detailsModalUser.effectiveRole.sendLimit })
                              : ''
                          }`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="shrink-0 text-[var(--ink-muted)]">{t('userDomainsLabel')}</span>
                    <span className="truncate font-medium text-[var(--ink)]">
                      {detailsModalUser.effectiveRole.availDomains.length > 0 && detailsModalUser.role !== 'admin'
                        ? detailsModalUser.effectiveRole.availDomains.join(', ')
                        : t('allDomainsAllowed')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="shrink-0 text-[var(--ink-muted)]">{t('userBanRulesLabel')}</span>
                    <span className="truncate font-medium text-[var(--ink)]">
                      {detailsModalUser.effectiveRole.banPatterns.length > 0
                        ? detailsModalUser.effectiveRole.banPatterns.join(', ')
                        : t('noneTag')}
                    </span>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[var(--ink-muted)]">{t('userPermissionsLabel')}</div>
                    <div className="flex flex-nowrap items-center gap-1 overflow-x-auto">
                      {PERMISSION_OPTION_DEFS.filter(
                        (p) =>
                          detailsModalUser.role === 'admin' ||
                          detailsModalUser.effectiveRole!.permissions.includes(p.key)
                      ).map((p) => (
                        <span
                          key={p.key}
                          className="rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)] whitespace-nowrap shrink-0"
                        >
                          {t(p.labelKey)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                {detailsModalUser.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.adminResetUserSendQuota(detailsModalUser.id);
                      onNotify(t('resetSendQuotaSuccess', { email: detailsModalUser.email }));
                      void loadAdminData();
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 font-semibold text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('resetSendQuotaBtn')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Invite Usage History */}
      {historyModalInvite && (
        <div
          onClick={() => setHistoryModalInvite(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-sheet flex max-h-[80vh] w-full max-w-[500px] flex-col overflow-hidden rounded-[24px]"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline-soft)] px-5 py-3.5">
              <h3 className="truncate font-mono text-sm font-semibold text-[var(--ink)]">
                {t('historyModalTitle', { code: historyModalInvite.code })}
              </h3>
              <button
                type="button"
                onClick={() => setHistoryModalInvite(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="thin-scroll flex-1 divide-y divide-[var(--hairline-soft)] overflow-y-auto px-5 py-2">
              {historyLoading ? (
                <div className="py-8 text-center text-xs text-[var(--ink-muted)]">{t('processing')}</div>
              ) : inviteHistory.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--ink-muted)]">{t('noUsageHistory')}</div>
              ) : (
                inviteHistory.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                    <span className="truncate font-semibold text-[var(--ink)]">{item.userEmail}</span>
                    <span className="shrink-0 text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {formatDateShort(item.usedAt, '')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {showNoticeModal && (
        <div
          onClick={() => setShowNoticeModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-sheet w-full max-w-md rounded-[24px] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <span>{config.noticeTitle || t('noticeBannerPrefix')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowNoticeModal(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--ink-secondary)]">
              {config.noticeContent}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
