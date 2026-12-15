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
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Ticket,
  Trash2,
  UserCog,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import type {
  AdminAnalyticsSummary,
  AdminUserItem,
  AliasItem,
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
} from '@relay-mail/shared';
import { api, setSavedToken } from '../lib/api.ts';
import { getInitial } from '../lib/format.ts';
import { APP_LANGUAGE_OPTIONS, useI18n, type AppLang, type I18nKey } from '../lib/i18n.tsx';
import { GlassSelect } from './GlassSelect.tsx';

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

type SysCategory = 'all' | 'basic' | 'mail' | 'notify' | 'custom';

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
  const [displayName, setDisplayName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPwdBox, setShowPwdBox] = useState(false);
  const [defaultStartFolder, setDefaultStartFolder] = useState(
    () => localStorage.getItem('relaymail.startFolder') || 'unified'
  );
  const [desktopNotifyEnabled, setDesktopNotifyEnabled] = useState(
    () => localStorage.getItem('relaymail.desktopNotify') === 'true'
  );
  const [deleteConfirmPassword, setDeleteConfirmPassword] = useState('');
  const [showSelfDelete, setShowSelfDelete] = useState(false);

  // 2. 分析页 + 本地测试
  const [analytics, setAnalytics] = useState<AdminAnalyticsSummary | null>(null);
  const [showSimLab, setShowSimLab] = useState(false);
  const [simTo, setSimTo] = useState(aliases[0]?.address || user.email);
  const [simFrom, setSimFrom] = useState('verify@github.com');
  const [simSubject, setSimSubject] = useState('Your verification code is 839204');
  const [simBody, setSimBody] = useState('Hi there,\n\nUse verification code 839204 to complete login.');

  // 3. 用户列表
  const [usersList, setUsersList] = useState<AdminUserItem[]>([]);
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
  const [roles, setRoles] = useState<RoleGroup[]>([]);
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
  const [invites, setInvites] = useState<InviteCodeItem[]>([]);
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
  const [sysCategory, setSysCategory] = useState<SysCategory>('all');
  const [siteName, setSiteName] = useState(config.siteName);
  const [domainsText, setDomainsText] = useState(config.domains.join(', '));
  const [brevoKeysText, setBrevoKeysText] = useState('');
  const [allowRegister, setAllowRegister] = useState(config.allowRegister);
  const [requireInviteCode, setRequireInviteCode] = useState(config.requireInviteCode);
  const [allowMintAlias, setAllowMintAlias] = useState(config.allowMintAlias);
  const [reservedPrefixesText, setReservedPrefixesText] = useState(config.reservedPrefixes.join(', '));
  const [otpAutoExtract, setOtpAutoExtract] = useState(config.otpAutoExtract);
  const [autoTranslate, setAutoTranslate] = useState(config.autoTranslate);
  const [defaultTheme, setDefaultTheme] = useState<'light' | 'dark'>(config.defaultTheme);
  const [retentionDays, setRetentionDays] = useState(config.trashRetentionDays);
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
  const [checkingBrevo, setCheckingBrevo] = useState(false);
  const [testSendTo, setTestSendTo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [copiedHook, setCopiedHook] = useState(false);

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

  const loadAdminData = useCallback(
    async (sortOverride?: 'asc' | 'desc') => {
      if (!isAdmin) return;
      try {
        const [rolesRes, usersRes, invitesRes, analyticsRes] = await Promise.all([
          api.adminGetRoles(),
          api.adminGetUsers(sortOverride ?? userSort),
          api.adminGetInvites(),
          api.adminGetAnalytics()
        ]);
        setRoles(rolesRes.roles);
        setUsersList(usersRes.users);
        setInvites(invitesRes.invites);
        setAnalytics(analyticsRes.analytics);

        const target =
          rolesRes.roles.find((r) => r.id === selectedRoleIdRef.current) ||
          rolesRes.roles.find((r) => r.isDefault) ||
          rolesRes.roles[0];
        syncRoleEditor(target);

        if (!createUserRoleId) {
          const def = rolesRes.roles.find((r) => r.isDefault) || rolesRes.roles[0];
          if (def) setCreateUserRoleId(def.id);
        }
      } catch (err: any) {
        onNotify(err?.message || t('loadAdminFailed'), true);
      }
    },
    [isAdmin, userSort, createUserRoleId, syncRoleEditor, onNotify, t]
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
    setAutoTranslate(config.autoTranslate);
    setDefaultTheme(config.defaultTheme);
    setRetentionDays(config.trashRetentionDays);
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

  useEffect(() => {
    if (isAdmin && section !== 'settings-personal') {
      void loadAdminData();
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
        autoTranslate,
        defaultTheme,
        trashRetentionDays: Number(retentionDays) || 30,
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
      onNotify('请先输入新身份名称', true);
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

  async function handleOpenUserAliases(targetUser: AdminUserItem) {
    setAliasesModalUser(targetUser);
    setAliasesLoading(true);
    setUserAliasesList([]);
    try {
      const res = await api.adminGetUserAliases(targetUser.id);
      setUserAliasesList(res.aliases);
    } catch (err: any) {
      onNotify(err?.message || t('loadAdminFailed'), true);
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
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--hairline-soft)] px-3.5 py-3 sm:px-6 sm:py-4">
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobilePod}
            className="liquid-pill flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full text-[var(--ink)] lg:hidden cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('mail')}
            className="liquid-pill inline-flex h-9 sm:h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('backToInbox')}</span>
          </button>

          {/* Direct 1-Level Switcher matching cloud-mail pages */}
          <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1">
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
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition cursor-pointer ${
                      active
                        ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                        : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <IconComp className="h-4 w-4" />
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
              else void loadAdminData();
              setTimeout(() => setRefreshingAdmin(false), 650);
            }}
            className={`liquid-pill hidden sm:inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition cursor-pointer ${
              refreshingAdmin
                ? 'border-[var(--accent-border)] text-[var(--accent)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <RefreshCw className={`h-4 w-4 ${refreshingAdmin ? 'animate-spin' : ''}`} />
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
          {/* ==================== 1. 个人设置 (setting/index.vue) ==================== */}
          {section === 'settings-personal' && (
            <>
              {/* Hero Profile */}
              <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent)] text-base font-bold text-white shadow-[0_10px_24px_-6px_rgba(0,122,255,0.45)]">
                      {getInitial(user.name || user.email)}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-[var(--ink)]">{user.name || user.email}</h2>
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                          {user.roleGroupName || (isAdmin ? t('superAdmin') : t('standardMember'))}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--ink-muted)]">{user.email}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <div className="rounded-xl bg-[var(--surface-chip)] px-3 py-2">
                      <div className="text-[10.5px] text-[var(--ink-muted)]">{t('aliasQuotaLabel')}</div>
                      <div className="mt-0.5 font-semibold text-[var(--ink)] tabular-nums">
                        {aliases.length} /{' '}
                        {effectiveRole?.maxAliases && effectiveRole.maxAliases > 0 && !isAdmin
                          ? t('aliasUnitSuffix', { count: effectiveRole.maxAliases })
                          : t('unlimited')}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-chip)] px-3 py-2">
                      <div className="text-[10.5px] text-[var(--ink-muted)]">{t('mailSendQuotaLabel')}</div>
                      <div className="mt-0.5 font-semibold text-[var(--ink)]">
                        {isAdmin ? t('unlimited') : t(SEND_MODE_LABEL_KEYS[effectiveRole?.sendMode || 'unlimited'])}
                        {!isAdmin &&
                        effectiveRole &&
                        (effectiveRole.sendMode === 'day' || effectiveRole.sendMode === 'count')
                          ? t('sendQuotaCountSuffix', { count: effectiveRole.sendLimit })
                          : ''}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 账户与密码 */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3"
              >
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-sm font-semibold text-[var(--ink)]">{t('accountAndPassword')}</h3>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{t('save')}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('usernameLabel')}</span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-8 w-full sm:w-64 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('emailLabel')}</span>
                  <span className="font-medium text-[var(--ink)]">{user.email}</span>
                </div>

                <div className="border-t border-[var(--hairline-soft)] pt-3 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[var(--ink-secondary)]">{t('passwordLabel')}</span>
                    <button
                      type="button"
                      onClick={() => setShowPwdBox((v) => !v)}
                      className="liquid-pill h-8 rounded-full px-3.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                    >
                      {showPwdBox ? t('collapseChangePwd') : t('changePassword')}
                    </button>
                  </div>

                  {showPwdBox && (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder={t('currentPasswordPlaceholder')}
                        className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={t('newPasswordPlaceholder')}
                        className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                    </div>
                  )}
                </div>
              </form>

              {/* 主题样式与偏好 */}
              <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('themeAndPreferences')}</h3>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('themeStyle')}</span>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--amber)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--accent)]" />}
                    <span>{isDark ? t('themeDark') : t('themeLight')}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('preferredLanguage')}</span>
                  <GlassSelect
                    value={lang}
                    onChange={handleChangeLanguage}
                    variant="pill"
                    size="sm"
                    align="right"
                    minMenuWidth={180}
                    ariaLabel={t('preferredLanguage')}
                    options={APP_LANGUAGE_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                      badge: opt.nativeBadge
                    }))}
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('defaultStartPage')}</span>
                  <GlassSelect
                    value={defaultStartFolder}
                    onChange={(nextFolder) => {
                      setDefaultStartFolder(nextFolder);
                      localStorage.setItem('relaymail.startFolder', nextFolder);
                      onNotify(t('settingSuccess'));
                    }}
                    variant="pill"
                    size="sm"
                    align="right"
                    minMenuWidth={148}
                    ariaLabel={t('defaultStartPage')}
                    options={[
                      { value: 'unified', label: t('inbox') },
                      { value: 'otp', label: t('otpVault') }
                    ]}
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <span className="font-medium text-[var(--ink-secondary)]">{t('desktopNotification')}</span>
                  <button
                    type="button"
                    onClick={() => void handleToggleDesktopNotify()}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 font-semibold cursor-pointer ${
                      desktopNotifyEnabled
                        ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                        : 'liquid-pill text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{desktopNotifyEnabled ? t('enabled') : t('disabled')}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3 text-xs">
                  <div>
                    <div className="font-medium text-[var(--ink-secondary)]">{t('autoBilingualTitle')}</div>
                    <div className="text-[10.5px] text-[var(--ink-muted)]">{t('autoBilingualDesc')}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoTranslateEnabled;
                      onToggleAutoTranslate(next);
                      onNotify(next ? t('autoBilingualOn') : t('autoBilingualOff'));
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 font-semibold cursor-pointer ${
                      autoTranslateEnabled
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'liquid-pill text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Languages className="h-3.5 w-3.5" />
                    <span>{autoTranslateEnabled ? t('enabled') : t('disabled')}</span>
                  </button>
                </div>
              </div>

              {/* 公告信息 */}
              {(config.noticeEnabled || config.noticeContent) && (
                <div className="rounded-[22px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {t('noticeBannerPrefix')} · {config.noticeTitle}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
                      {config.noticeContent}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNoticeModal(true)}
                    className="liquid-pill inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                  >
                    查看站点公告
                  </button>
                </div>
              )}

              {/* 退出与删除账户 */}
              <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.logoutAllSessions();
                        onNotify(t('logoutAllNotify'));
                        onLogout();
                      }}
                      className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>{t('logoutAllDevices')}</span>
                    </button>

                    {!isAdmin && (effectiveRole?.permissions.includes('user:delete') ?? true) && (
                      <button
                        type="button"
                        onClick={() => setShowSelfDelete((v) => !v)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-3.5 font-semibold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('deleteAccount')}</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={onLogout}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-4 font-semibold text-[var(--danger)] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{t('signOut')}</span>
                  </button>
                </div>

                {showSelfDelete && !isAdmin && (
                  <div className="mt-2 space-y-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 text-xs">
                    <div className="text-[var(--danger)]">{t('deleteAccountWarn')}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        value={deleteConfirmPassword}
                        onChange={(e) => setDeleteConfirmPassword(e.target.value)}
                        placeholder={t('deleteAccountPwdPlaceholder')}
                        className="h-8 min-w-[200px] flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deleteSelfAccount(deleteConfirmPassword);
                            onNotify(t('accountDeletedNotify'));
                            onLogout();
                          } catch (err: any) {
                            onNotify(err?.message || t('deleteFailed'), true);
                          }
                        }}
                        className="h-8 rounded-lg bg-[var(--danger)] px-3.5 font-semibold text-white cursor-pointer"
                      >
                        {t('confirmDelete')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ==================== 2. 分析页 (analysis/index.vue) ==================== */}
          {section === 'manage-analysis' && isAdmin && (
            <>
              <div>
                <h2 className="text-xl font-semibold text-[var(--ink)]">{t('analysisPage')}</h2>
                <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{t('analysisDesc')}</p>
              </div>

              {analytics && (
                <>
                  {/* 4 Classic Statistic Cards matching cloud-mail */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5">
                      <div className="flex items-center justify-between text-[13px] text-[var(--ink-muted)]">
                        <span>{t('statInbound')}</span>
                        <Mail className="h-4 w-4 text-[var(--accent)]" />
                      </div>
                      <div className="mt-2.5 text-3xl font-bold tabular-nums text-[var(--ink)]">
                        {analytics.inboundEmails}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">
                            {analytics.inboundEmails - analytics.inboundTrash}
                          </strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statDeleted')} <strong className="text-[var(--danger)]">{analytics.inboundTrash}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5">
                      <div className="flex items-center justify-between text-[13px] text-[var(--ink-muted)]">
                        <span>{t('statOutbound')}</span>
                        <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                      </div>
                      <div className="mt-2.5 text-3xl font-bold tabular-nums text-[var(--ink)]">
                        {analytics.outboundEmails}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">
                            {analytics.outboundEmails - analytics.outboundTrash}
                          </strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statDeleted')}{' '}
                          <strong className="text-[var(--danger)]">{analytics.outboundTrash}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5">
                      <div className="flex items-center justify-between text-[13px] text-[var(--ink-muted)]">
                        <span>{t('statAliases')}</span>
                        <Users className="h-4 w-4 text-[var(--accent)]" />
                      </div>
                      <div className="mt-2.5 text-3xl font-bold tabular-nums text-[var(--ink)]">
                        {analytics.totalAliases}
                      </div>
                      <div className="mt-2 text-xs text-[var(--ink-muted)]">
                        {t('statOtpExtracted', { count: analytics.otpEmails })}
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5">
                      <div className="flex items-center justify-between text-[13px] text-[var(--ink-muted)]">
                        <span>{t('statUsers')}</span>
                        <UserCog className="h-4 w-4 text-[var(--accent)]" />
                      </div>
                      <div className="mt-2.5 text-3xl font-bold tabular-nums text-[var(--ink)]">
                        {analytics.totalUsers}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-xs">
                        <span className="text-[var(--ink-muted)]">
                          {t('statNormal')}{' '}
                          <strong className="text-[var(--emerald)]">{analytics.activeUsers}</strong>
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {t('statBanned')}{' '}
                          <strong className="text-[var(--danger)]">{analytics.disabledUsers}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Distribution Bars */}
                  <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{t('mailCompositionTitle')}</h3>
                      <span className="text-xs text-[var(--ink-muted)]">
                        {t('totalEmailsUnit', { count: analytics.totalEmails })}
                      </span>
                    </div>

                    {[
                      { label: t('barInbound'), count: analytics.inboundEmails, color: 'bg-[var(--accent)]' },
                      { label: t('barOutbound'), count: analytics.outboundEmails, color: 'bg-[var(--emerald)]' },
                      { label: t('barOtp'), count: analytics.otpEmails, color: 'bg-indigo-500' },
                      { label: t('barTrash'), count: analytics.trashEmails, color: 'bg-[var(--amber)]' }
                    ].map((bar) => {
                      const pct = analytics.totalEmails > 0 ? Math.round((bar.count / analytics.totalEmails) * 100) : 0;
                      return (
                        <div key={bar.label} className="space-y-1 text-xs">
                          <div className="flex justify-between text-[var(--ink-secondary)]">
                            <span>{bar.label}</span>
                            <span className="tabular-nums font-semibold">
                              {bar.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-chip)]">
                            <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {/* Daily 7-Day Trend & Top Senders */}
                  {analytics.dailyTrend && analytics.dailyTrend.length > 0 && (
                    <div className="grid gap-4 lg:grid-cols-2">
                      <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-[var(--ink)]">近 7 天收发趋势</h3>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--ink-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                              收件
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[var(--emerald)]" />
                              发件
                            </span>
                          </div>
                        </div>
                        <div className="flex h-36 items-end justify-between gap-2 pt-2">
                          {(() => {
                            const maxDay = Math.max(
                              1,
                              ...analytics.dailyTrend.map((d) => Math.max(d.inbound, d.outbound))
                            );
                            return analytics.dailyTrend.map((d) => (
                              <div key={d.date} className="flex flex-1 flex-col items-center gap-1.5">
                                <div className="flex h-24 w-full items-end justify-center gap-1">
                                  <div
                                    title={`收件 ${d.inbound}`}
                                    className="w-2.5 rounded-t bg-[var(--accent)] transition-all"
                                    style={{ height: `${Math.max(4, Math.round((d.inbound / maxDay) * 100))}%` }}
                                  />
                                  <div
                                    title={`发件 ${d.outbound}`}
                                    className="w-2.5 rounded-t bg-[var(--emerald)] transition-all"
                                    style={{ height: `${Math.max(4, Math.round((d.outbound / maxDay) * 100))}%` }}
                                  />
                                </div>
                                <span className="text-[10px] tabular-nums text-[var(--ink-muted)]">
                                  {d.date.slice(5)}
                                </span>
                              </div>
                            ));
                          })()}
                        </div>
                      </div>

                      <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3">
                        <h3 className="text-sm font-semibold text-[var(--ink)]">Top 发件来源分布</h3>
                        {(!analytics.topSenders || analytics.topSenders.length === 0) ? (
                          <div className="py-8 text-center text-xs text-[var(--ink-muted)]">暂无入站发件数据</div>
                        ) : (
                          <div className="space-y-2.5">
                            {analytics.topSenders.map((item) => {
                              const pct =
                                analytics.inboundEmails > 0
                                  ? Math.round((item.count / analytics.inboundEmails) * 100)
                                  : 0;
                              return (
                                <div key={item.sender} className="space-y-1 text-xs">
                                  <div className="flex justify-between gap-2 text-[var(--ink-secondary)]">
                                    <span className="truncate font-mono">{item.sender}</span>
                                    <span className="shrink-0 tabular-nums font-semibold">
                                      {item.count} ({pct}%)
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-chip)]">
                                    <div
                                      className="h-full rounded-full bg-indigo-500"
                                      style={{ width: `${Math.max(4, pct)}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Collapsible Local Inbound Test Tool */}
              <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                    <FlaskConical className="h-4 w-4 text-[var(--accent)]" />
                    <span>{t('simLabTitle')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSimLab((v) => !v)}
                    className="liquid-pill h-7 rounded-full px-3 text-[11px] font-medium text-[var(--accent)] cursor-pointer"
                  >
                    {showSimLab ? t('collapse') : t('expandTest')}
                  </button>
                </div>

                {showSimLab && (
                  <form onSubmit={handleRunSimulator} className="mt-4 space-y-3 border-t border-[var(--hairline-soft)] pt-4">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('simRecipient')}
                        </label>
                        <input
                          type="email"
                          value={simTo}
                          onChange={(e) => setSimTo(e.target.value)}
                          placeholder="user@example.com"
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                        {aliases.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {aliases.slice(0, 4).map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => setSimTo(a.address)}
                                className={`rounded-full px-2 py-0.5 text-[10.5px] transition cursor-pointer ${
                                  simTo === a.address
                                    ? 'bg-[var(--accent)] font-semibold text-white'
                                    : 'bg-[var(--surface-chip)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                {a.address}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('simSender')}
                        </label>
                        <input
                          type="email"
                          value={simFrom}
                          onChange={(e) => setSimFrom(e.target.value)}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                        {t('simSubject')}
                      </label>
                      <input
                        type="text"
                        value={simSubject}
                        onChange={(e) => setSimSubject(e.target.value)}
                        className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                        {t('simBody')}
                      </label>
                      <textarea
                        rows={2}
                        value={simBody}
                        onChange={(e) => setSimBody(e.target.value)}
                        className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-2.5 text-xs text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        <span>{t('runSimButton')}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}

          {/* ==================== 3. 用户列表 (user/index.vue) ==================== */}
          {section === 'manage-users' && isAdmin && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-[var(--ink)]">{t('userList')}</h2>
                  <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{t('userListDesc')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] px-3">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={t('searchUserPlaceholder')}
                      className="h-full w-36 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                  </div>

                  <GlassSelect
                    value={userStatusFilter}
                    onChange={(v) => setUserStatusFilter(v as 'all' | 'active' | 'disabled')}
                    variant="pill"
                    minMenuWidth={112}
                    ariaLabel={t('filterUserStatus')}
                    options={[
                      { value: 'all', label: t('allStatuses') },
                      { value: 'active', label: t('normal'), dotColor: 'emerald' },
                      { value: 'disabled', label: t('banned'), dotColor: 'amber' }
                    ]}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      const nextSort = userSort === 'desc' ? 'asc' : 'desc';
                      setUserSort(nextSort);
                      void loadAdminData(nextSort);
                    }}
                    title={userSort === 'desc' ? t('sortDescTitle') : t('sortAscTitle')}
                    className="liquid-pill flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                  </button>

                  {selectedUserIds.length > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await api.adminBatchDeleteUsers(selectedUserIds);
                        setUsersList((prev) => prev.filter((row) => !selectedUserIds.includes(row.id)));
                        setSelectedUserIds([]);
                        onNotify(t('batchDeletedNotify', { count: res.deleted }));
                      }}
                      className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3.5 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('batchDeleteBtn', { count: selectedUserIds.length })}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowAddUser((v) => !v)}
                    className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>{t('addUser')}</span>
                  </button>
                </div>
              </div>

              {showAddUser && (
                <form
                  onSubmit={handleCreateUser}
                  className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3"
                >
                  <div className="text-[13px] font-semibold text-[var(--ink)]">{t('addUser')}</div>
                  <div className="grid gap-2.5 sm:grid-cols-[1fr_150px_1fr_170px_auto]">
                    <input
                      type="text"
                      value={createUserLocal}
                      onChange={(e) => setCreateUserLocal(e.target.value)}
                      placeholder={t('emailPrefixPlaceholder')}
                      className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                    />
                    <GlassSelect
                      value={createUserDomain}
                      onChange={(val) => setCreateUserDomain(val)}
                      className="w-full"
                      minMenuWidth={156}
                      ariaLabel={t('selectDomainAria')}
                      options={config.domains.map((d) => ({ value: d, label: `@${d}` }))}
                    />
                    <input
                      type="password"
                      value={createUserPwd}
                      onChange={(e) => setCreateUserPwd(e.target.value)}
                      placeholder={t('passwordMin6Placeholder')}
                      className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                    />
                    <GlassSelect
                      value={createUserRoleId ? String(createUserRoleId) : ''}
                      onChange={(val) => setCreateUserRoleId(val ? Number(val) : '')}
                      className="w-full"
                      minMenuWidth={168}
                      ariaLabel={t('roleIdentityAria')}
                      options={roles.map((r) => ({
                        value: String(r.id),
                        label: r.name,
                        badge: r.isDefault ? t('defaultTag') : undefined
                      }))}
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 rounded-xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-white cursor-pointer"
                    >
                      {t('add')}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] divide-y divide-[var(--hairline-soft)]">
                {filteredUsers.length === 0 && (
                  <div className="p-8 text-center text-[13px] text-[var(--ink-muted)]">{t('noMatchingUsers')}</div>
                )}
                {filteredUsers.map((u) => {
                  const isChecked = selectedUserIds.includes(u.id);
                  return (
                    <div key={u.id} className="space-y-2.5 px-5 py-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            disabled={u.id === user.id}
                            checked={isChecked}
                            onChange={() =>
                              setSelectedUserIds((prev) =>
                                prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                              )
                            }
                            className="h-4 w-4 shrink-0 accent-[var(--accent)] cursor-pointer disabled:opacity-30"
                          />
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-chip)] text-[13px] font-bold text-[var(--ink)]">
                            {getInitial(u.name || u.email)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[13.5px] font-semibold text-[var(--ink)]">{u.email}</span>
                              {u.name && (
                                <span className="hidden sm:inline rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                                  {u.name}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-[var(--ink-muted)] tabular-nums">
                              {t('userStatsLine', {
                                inbound: u.inboundCount,
                                outbound: u.outboundCount,
                                aliases: u.aliasCount,
                                date: formatDateShort(u.createdAt, t('permanentValid'))
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <GlassSelect
                            value={u.roleId ? String(u.roleId) : ''}
                            disabled={u.id === user.id}
                            variant="pill"
                            size="sm"
                            align="right"
                            minMenuWidth={164}
                            ariaLabel={t('setRoleForUserAria', { email: u.email })}
                            onChange={async (val) => {
                              const roleId = Number(val);
                              try {
                                await api.adminUpdateUser(u.id, { roleId });
                                onNotify(t('changedRoleNotify', { email: u.email }));
                                void loadAdminData();
                              } catch (err: any) {
                                onNotify(err?.message || t('changeFailed'), true);
                              }
                            }}
                            options={roles.map((r) => ({
                              value: String(r.id),
                              label: r.name,
                              badge: r.isDefault ? t('defaultTag') : undefined
                            }))}
                          />

                          <button
                            type="button"
                            onClick={() => onSelectAllEmails?.({ id: u.id, email: u.email })}
                            className="liquid-pill h-8 rounded-full px-3 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            {t('viewUserEmailsBtn')}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleOpenUserAliases(u)}
                            className="liquid-pill h-8 rounded-full px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            {t('userAliasesBtn')}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDetailsModalUser(u)}
                            className="liquid-pill h-8 rounded-full px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            {t('userDetailsBtn')}
                          </button>

                          {u.id !== user.id && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetPwdUserId((prev) => (prev === u.id ? null : u.id));
                                  setResetPwdValue('');
                                }}
                                className="liquid-pill h-8 rounded-full px-3 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                              >
                                {t('resetPasswordBtn')}
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  const nextStatus = u.status === 'active' ? 'disabled' : 'active';
                                  await api.adminUpdateUser(u.id, { status: nextStatus });
                                  setUsersList((prev) =>
                                    prev.map((row) => (row.id === u.id ? { ...row, status: nextStatus } : row))
                                  );
                                  onNotify(nextStatus === 'active' ? t('userEnabledNotify') : t('userBannedNotify'));
                                }}
                                className={`h-8 rounded-full px-3 text-[11px] font-semibold cursor-pointer ${
                                  u.status === 'active'
                                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                                    : 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                }`}
                              >
                                {u.status === 'active' ? t('normal') : t('banned')}
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  await api.adminDeleteUser(u.id);
                                  setUsersList((prev) => prev.filter((row) => row.id !== u.id));
                                  setSelectedUserIds((prev) => prev.filter((id) => id !== u.id));
                                  onNotify(t('deletedUserNotify', { email: u.email }));
                                }}
                                title={t('deleteUserTitle')}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {resetPwdUserId === u.id && (
                        <div className="flex items-center gap-2 pl-12 pt-1">
                          <input
                            type="password"
                            value={resetPwdValue}
                            onChange={(e) => setResetPwdValue(e.target.value)}
                            placeholder={t('enterNewPwdMin6')}
                            className="h-8 w-56 rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (resetPwdValue.length < 6) {
                                onNotify(t('pwdMin6Error'), true);
                                return;
                              }
                              await api.adminUpdateUser(u.id, { password: resetPwdValue });
                              setResetPwdUserId(null);
                              setResetPwdValue('');
                              onNotify(t('resetPwdSuccess', { email: u.email }));
                            }}
                            className="h-8 rounded-lg bg-[var(--accent)] px-3 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            {t('savePassword')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==================== 4. 权限控制 (role/index.vue) ==================== */}
          {section === 'manage-permissions' && isAdmin && (
            <>
              <div>
                <h2 className="text-xl font-semibold text-[var(--ink)]">{t('roleControl')}</h2>
                <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{t('roleControlDesc')}</p>
              </div>

              <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
                {/* Left Role List */}
                <div className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-3.5 space-y-2.5">
                  <form onSubmit={handleCreateRole} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newRoleName}
                      onChange={(e) => setNewRoleName(e.target.value)}
                      placeholder={t('newRolePlaceholder')}
                      className="h-8 min-w-0 flex-1 rounded-full border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white cursor-pointer"
                      title={t('addRoleTitle')}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </form>

                  <div className="space-y-1">
                    {roles.map((r) => {
                      const active = r.id === selectedRoleId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => syncRoleEditor(r)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition cursor-pointer ${
                            active
                              ? 'bg-[var(--glass-selected)] font-semibold text-[var(--ink)] shadow-sm'
                              : 'text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate">{r.name}</div>
                            <div className="mt-0.5 truncate text-[10.5px] text-[var(--ink-muted)]">
                              {t('roleSummaryMeta', {
                                aliases: r.maxAliases > 0 ? t('roleQuotaSuffix', { count: r.maxAliases }) : t('unlimited'),
                                sendMode: t(SEND_MODE_LABEL_KEYS[r.sendMode])
                              })}
                            </div>
                          </div>
                          {r.isDefault && (
                            <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                              {t('defaultTag')}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Role Editor */}
                {currentRole && (
                  <form
                    key={currentRole.id}
                    onSubmit={handleSaveRole}
                    className="rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline-soft)] pb-3">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                        <span className="text-sm font-semibold text-[var(--ink)]">{currentRole.name}</span>
                        {currentRole.isDefault && (
                          <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                            {t('defaultTag')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {!currentRole.isDefault && !currentRole.permissions.includes('admin:console') && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminSetDefaultRole(currentRole.id);
                              onNotify(t('setAsDefaultNotify', { name: currentRole.name }));
                              void loadAdminData();
                            }}
                            className="liquid-pill h-8 rounded-full px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            {t('setAsDefault')}
                          </button>
                        )}
                        {!currentRole.isSystem && !currentRole.isDefault && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminDeleteRole(currentRole.id);
                              onNotify(t('deleteSuccess'));
                              void loadAdminData();
                            }}
                            className="h-8 rounded-full bg-[var(--danger-soft)] px-3 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                          >
                            {t('delete')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('roleNameLabel')}
                        </label>
                        <input
                          type="text"
                          value={roleName}
                          onChange={(e) => setRoleName(e.target.value)}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('roleDescLabel')}
                        </label>
                        <input
                          type="text"
                          value={roleDesc}
                          onChange={(e) => setRoleDesc(e.target.value)}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('roleSortLabel')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={9999}
                          value={roleSortOrder}
                          onChange={(e) => setRoleSortOrder(Number(e.target.value))}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('availDomainsLabel')}
                        </label>
                        <input
                          type="text"
                          value={roleDomainsText}
                          onChange={(e) => setRoleDomainsText(e.target.value)}
                          placeholder={t('availDomainsPlaceholder')}
                          className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('banPatternsLabel')}
                        </label>
                        <input
                          type="text"
                          value={roleBansText}
                          onChange={(e) => setRoleBansText(e.target.value)}
                          placeholder={t('banPatternsPlaceholder')}
                          className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                        <Info className="h-3.5 w-3.5" />
                        <span>{t('roleSummaryBannerTitle')}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[var(--ink-secondary)]">
                        <span>
                          {t('aliasLimitLabel')}:{' '}
                          <strong className="text-[var(--ink)]">
                            {roleMaxAliases > 0 ? t('aliasUnitSuffix', { count: roleMaxAliases }) : t('unlimited')}
                          </strong>
                        </span>
                        <span>
                          {t('sendLimitModeLabel')}:{' '}
                          <strong className="text-[var(--ink)]">
                            {t(SEND_MODE_LABEL_KEYS[roleSendMode])}
                            {(roleSendMode === 'day' || roleSendMode === 'count') && roleSendLimit > 0
                              ? t('sendQuotaCountSuffix', { count: roleSendLimit })
                              : ''}
                          </strong>
                        </span>
                        <span>
                          {t('userDomainsLabel')}:{' '}
                          <strong className="text-[var(--ink)]">
                            {roleDomainsText.trim() || t('allDomainsAllowed')}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('maxAliasesLabel')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99999}
                          value={roleMaxAliases}
                          onChange={(e) => setRoleMaxAliases(Number(e.target.value))}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('sendLimitModeLabel')}
                        </label>
                        <GlassSelect
                          value={roleSendMode}
                          onChange={(val) => setRoleSendMode(val as SendQuotaMode)}
                          className="w-full"
                          minMenuWidth={184}
                          ariaLabel={t('sendLimitModeLabel')}
                          options={[
                            { value: 'unlimited', label: t('unlimited'), dotColor: 'emerald' },
                            { value: 'day', label: t('sendModeLimitDay'), dotColor: 'accent' },
                            { value: 'count', label: t('sendModeLimitCount'), dotColor: 'accent' },
                            { value: 'internal', label: t('sendModeLimitInternal'), dotColor: 'amber' },
                            { value: 'ban', label: t('sendModeLimitBan'), dotColor: 'muted' }
                          ]}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                          {t('sendCountLabel')}
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={99999}
                          disabled={roleSendMode !== 'day' && roleSendMode !== 'count'}
                          value={roleSendLimit}
                          onChange={(e) => setRoleSendLimit(Number(e.target.value))}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none disabled:opacity-45"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-semibold text-[var(--ink)]">{t('functionPermissions')}</div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {PERMISSION_OPTION_DEFS.map((perm) => {
                          const checked = rolePerms.includes(perm.key);
                          return (
                            <label
                              key={perm.key}
                              className="flex items-start gap-2.5 rounded-xl bg-[var(--surface-chip)] p-2.5 text-xs cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setRolePerms((prev) =>
                                    prev.includes(perm.key)
                                      ? prev.filter((k) => k !== perm.key)
                                      : [...prev, perm.key]
                                  )
                                }
                                className="mt-0.5 accent-[var(--accent)]"
                              />
                              <div>
                                <div className="font-medium text-[var(--ink)]">{t(perm.labelKey)}</div>
                                <div className="text-[10.5px] text-[var(--ink-muted)]">{t(perm.descKey)}</div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{t('save')}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}

          {/* ==================== 5. 注册密钥 (reg-key/index.vue) ==================== */}
          {section === 'manage-regkey' && isAdmin && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-[var(--ink)]">{t('regKeys')}</h2>
                  <p className="mt-0.5 text-[13px] text-[var(--ink-muted)]">{t('regKeysDesc')}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--glass-border)] bg-[var(--surface-input)] px-3">
                    <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={inviteSearch}
                      onChange={(e) => setInviteSearch(e.target.value)}
                      placeholder={t('searchRegKeyPlaceholder')}
                      className="h-full w-36 bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.adminCleanupInvites();
                      onNotify(t('cleanedInvitesNotify', { count: res.count }));
                      void loadAdminData();
                    }}
                    className="liquid-pill inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>{t('cleanInvalidBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddInvite((v) => !v)}
                    className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('addRegKey')}</span>
                  </button>
                </div>
              </div>

              {showAddInvite && (
                <form
                  onSubmit={handleCreateInvite}
                  className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 space-y-3"
                >
                  <div className="text-[13px] font-semibold text-[var(--ink)]">{t('addRegKey')}</div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_110px_180px_auto]">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('customRegKeyPlaceholder')}
                      </label>
                      <div className="flex h-10 items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] pr-1.5">
                        <input
                          type="text"
                          value={customInviteCode}
                          onChange={(e) => setCustomInviteCode(e.target.value)}
                          placeholder={t('customRegKeyPlaceholder')}
                          className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-[13px] text-[var(--ink)] outline-none"
                        />
                        <button
                          type="button"
                          title={t('genRandomCodeTitle')}
                          onClick={() =>
                            setCustomInviteCode(`RM-${Math.random().toString(36).slice(2, 10).toUpperCase()}`)
                          }
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Dices className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('bindRoleLabel')}
                      </label>
                      <GlassSelect
                        value={inviteRoleId ? String(inviteRoleId) : ''}
                        onChange={(val) => setInviteRoleId(val ? Number(val) : '')}
                        className="w-full"
                        minMenuWidth={180}
                        ariaLabel={t('bindRoleLabel')}
                        options={[
                          { value: '', label: t('followDefaultRole') },
                          ...roles.map((r) => ({
                            value: String(r.id),
                            label: r.name,
                            badge: r.isDefault ? t('defaultTag') : undefined
                          }))
                        ]}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('maxUsesPlaceholder')}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99999}
                        value={inviteMaxUses}
                        onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                        placeholder={t('maxUsesPlaceholder')}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('expireDateLabel')}
                      </label>
                      <input
                        type="date"
                        value={inviteExpireDate}
                        onChange={(e) => setInviteExpireDate(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-[13px] text-[var(--ink)] outline-none"
                      />
                    </div>

                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={saving}
                        className="h-10 w-full lg:w-auto rounded-xl bg-[var(--accent)] px-5 text-[13px] font-semibold text-white cursor-pointer"
                      >
                        {t('add')}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {filteredInvites.length === 0 ? (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-10 text-center text-[13px] text-[var(--ink-muted)]">
                  {t('noRegKeys')}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredInvites.map((inv) => {
                    const remaining = Math.max(0, inv.maxUses - inv.usedCount);
                    const isExpired = inv.expiresAt ? new Date(inv.expiresAt).getTime() < Date.now() : false;
                    return (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between gap-3 rounded-[22px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-4 text-xs"
                      >
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onCopyText(inv.code, t('copySuccessCode', { code: inv.code }))}
                              className="font-mono text-[14.5px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                            >
                              {inv.code}
                            </button>
                            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                              {inv.roleName || t('followDefaultRole')}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--ink-muted)]">
                            <span>
                              {t('remainingUsesLabel')}
                              {remaining > 0 ? (
                                <strong className="text-[var(--ink)]">{remaining}</strong>
                              ) : (
                                <strong className="text-[var(--danger)]">{t('exhausted')}</strong>
                              )}
                            </span>
                            <span>
                              {t('expiresAtLabel')}
                              {isExpired ? (
                                <strong className="text-[var(--danger)]">{t('expired')}</strong>
                              ) : (
                                <strong className="text-[var(--ink)]">
                                  {formatDateShort(inv.expiresAt, t('permanentValid'))}
                                </strong>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleOpenInviteHistory(inv)}
                            title={t('historyBtn')}
                            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopyText(inv.code, t('copySuccessCode', { code: inv.code }))}
                            title={t('copy')}
                            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminDeleteInvite(inv.id);
                              setInvites((prev) => prev.filter((x) => x.id !== inv.id));
                              onNotify(t('deleteSuccess'));
                            }}
                            title={t('delete')}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--danger-soft)] text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* ==================== 6. 系统设置 (sys-setting/index.vue) ==================== */}
          {section === 'manage-system' && isAdmin && (
            <form onSubmit={handleSaveSystemSettings} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1">
                  {(
                    [
                      { id: 'all', label: t('sysCatAll') },
                      { id: 'basic', label: t('sysCatBasic') },
                      { id: 'mail', label: t('sysCatMail') },
                      { id: 'notify', label: t('sysCatNotifySec') },
                      { id: 'custom', label: t('sysCatCustom') }
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSysCategory(cat.id)}
                      className={`h-7 rounded-full px-3 text-xs transition cursor-pointer ${
                        sysCategory === cat.id
                          ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                          : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{t('saveSettings')}</span>
                </button>
              </div>

              {/* 基本设置 */}
              {(sysCategory === 'all' || sysCategory === 'basic') && (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                  <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('sysCatBasic')}</h3>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('allowRegisterTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('allowRegisterDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowRegister}
                      onChange={(e) => setAllowRegister(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('requireInviteTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('requireInviteDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={requireInviteCode}
                      onChange={(e) => setRequireInviteCode(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('multiAliasTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('multiAliasDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowMintAlias}
                      onChange={(e) => setAllowMintAlias(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-col gap-3 border-t border-[var(--hairline-soft)] pt-3.5 text-[13px] sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex-1">
                      <label className="mb-1.5 block font-medium text-[var(--ink)]">{t('reservedPrefixesLabel')}</label>
                      <input
                        type="text"
                        value={reservedPrefixesText}
                        onChange={(e) => setReservedPrefixesText(e.target.value)}
                        placeholder="admin, root, postmaster, abuse, support"
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none"
                      />
                    </div>
                    <div className="w-full sm:w-44">
                      <label className="mb-1.5 block font-medium text-[var(--ink)]">{t('minEmailPrefixLabel')}</label>
                      <input
                        type="number"
                        min={1}
                        max={32}
                        value={minEmailPrefix}
                        onChange={(e) => setMinEmailPrefix(Math.max(1, Number(e.target.value) || 1))}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-center text-[13px] text-[var(--ink)] outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 邮件设置（Brevo 替代 Resend） */}
              {(sysCategory === 'all' || sysCategory === 'mail') && (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('mailSettingsHeading')}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        config.hasR2Storage
                          ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                          : 'bg-[var(--surface-chip)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {config.hasR2Storage ? t('r2StorageActive') : t('r2StorageFallback')}
                    </span>
                  </div>

                  <div className="text-[13px] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-medium text-[var(--ink)]">{t('brevoKeysLabel')}</label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--ink-muted)]">
                          {t('brevoKeysConfigured', { count: config.brevoKeyCount })} {config.brevoKeysMasked.join(', ')}
                        </span>
                        <button
                          type="button"
                          disabled={checkingBrevo}
                          onClick={async () => {
                            setCheckingBrevo(true);
                            try {
                              const keysInput = brevoKeysText
                                .split(/[\n,;]+/)
                                .map((s) => s.trim())
                                .filter(Boolean);
                              const res = await api.adminCheckBrevoKeys(keysInput);
                              setBrevoDiagnostics(res.diagnostics);
                            } catch (err: any) {
                              onNotify(err?.message || t('operationFailed'), true);
                            } finally {
                              setCheckingBrevo(false);
                            }
                          }}
                          className="liquid-pill h-7 rounded-full px-3 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                        >
                          {checkingBrevo ? t('brevoCheckingText') : t('checkBrevoKeysBtn')}
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={brevoKeysText}
                      onChange={(e) => setBrevoKeysText(e.target.value)}
                      placeholder={t('brevoKeysPlaceholder')}
                      className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3 text-[13px] font-mono text-[var(--ink)] outline-none"
                    />

                    {brevoDiagnostics.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {brevoDiagnostics.map((d, idx) => (
                          <div
                            key={`${d.maskedKey}-${idx}`}
                            className={`rounded-xl border px-3 py-2 text-xs ${
                              d.valid
                                ? 'border-[var(--emerald)]/30 bg-[var(--emerald-soft)] text-[var(--ink)]'
                                : 'border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]'
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono font-semibold">
                              <span>{d.maskedKey}</span>
                              <span>{d.valid ? 'OK' : 'ERROR'}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] opacity-85">
                              {d.valid
                                ? `${d.accountEmail || ''} · ${d.planType || 'free'}${typeof d.creditsRemaining === 'number' ? ` · 额度 ${d.creditsRemaining}` : ''}`
                                : d.error}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface-chip)] p-3">
                      <span className="text-xs font-semibold text-[var(--ink)]">{t('brevoTestSendTitle')}</span>
                      <input
                        type="email"
                        value={testSendTo}
                        onChange={(e) => setTestSendTo(e.target.value)}
                        placeholder={t('brevoTestToPlaceholder')}
                        className="h-8 min-w-[200px] flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={sendingTest || !testSendTo.trim()}
                        onClick={async () => {
                          setSendingTest(true);
                          try {
                            await api.adminSendBrevoTest(aliases[0]?.address || user.email, testSendTo.trim());
                            onNotify(t('testMailSentNotify'));
                          } catch (err: any) {
                            onNotify(err?.message || t('operationFailed'), true);
                          } finally {
                            setSendingTest(false);
                          }
                        }}
                        className="inline-flex h-8 items-center rounded-full bg-[var(--accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                      >
                        {t('sendTestMailBtn')}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[var(--surface-chip)] p-4 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--ink)]">{t('brevoWebhookTitle')}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onCopyText(webhookFullUrl, t('copiedWebhookNotify'));
                          setCopiedHook(true);
                          window.setTimeout(() => setCopiedHook(false), 1200);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--glass-strong)] px-3 py-1 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        {copiedHook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{t('copy')}</span>
                      </button>
                    </div>
                    <div className="mt-1.5 font-mono text-xs text-[var(--ink-muted)] break-all">{webhookFullUrl}</div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('otpExtractTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('otpExtractDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={otpAutoExtract}
                      onChange={(e) => setOtpAutoExtract(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('autoCleanTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('autoCleanDesc')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={retentionDays}
                        onChange={(e) => setRetentionDays(Number(e.target.value))}
                        className="h-9 w-22 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-center text-[13px] text-[var(--ink)] outline-none"
                      />
                      <span className="text-[var(--ink-muted)]">{t('daysUnit')}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('receiveEnabledTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('receiveEnabledDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={receiveEnabled}
                      onChange={(e) => setReceiveEnabled(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('sendEnabledTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('sendEnabledDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={sendEnabled}
                      onChange={(e) => setSendEnabled(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('allowCatchAllTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('allowCatchAllDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={allowCatchAll}
                      onChange={(e) => setAllowCatchAll(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('internalDirectSendTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('internalDirectSendDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={internalDirectSend}
                      onChange={(e) => setInternalDirectSend(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>

                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <label className="mb-1.5 block font-medium text-[var(--ink)]">{t('globalBanSendersLabel')}</label>
                    <input
                      type="text"
                      value={globalBanSendersText}
                      onChange={(e) => setGlobalBanSendersText(e.target.value)}
                      placeholder="spam.example.com, bad@domain.com"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--hairline-soft)] pt-3.5 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('sysAutoTranslateTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('sysAutoTranslateDesc')}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoTranslate}
                      onChange={(e) => setAutoTranslate(e.target.checked)}
                      className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* 通知与安全（Turnstile + Telegram + 邮件转发 + Webhook） */}
              {(sysCategory === 'all' || sysCategory === 'notify') && (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                  <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('sysCatNotifySec')}</h3>

                  {/* Turnstile (3 independent selectors: 注册验证 / 登录验证 / 添加验证) */}
                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 space-y-3 text-[13px]">
                    <div>
                      <div className="font-medium text-[var(--ink)]">{t('turnstileTitle')}</div>
                      <div className="text-xs text-[var(--ink-muted)]">{t('turnstileDesc')}</div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-3">
                      {(
                        [
                          {
                            id: 'reg',
                            label: t('regVerifyLabel'),
                            mode: registerVerify,
                            setMode: setRegisterVerify,
                            count: registerVerifyCount,
                            setCount: setRegisterVerifyCount
                          },
                          {
                            id: 'login',
                            label: t('loginVerifyLabel'),
                            mode: loginVerify,
                            setMode: setLoginVerify,
                            count: loginVerifyCount,
                            setCount: setLoginVerifyCount
                          },
                          {
                            id: 'add',
                            label: t('addVerifyLabel'),
                            mode: addVerify,
                            setMode: setAddVerify,
                            count: addVerifyCount,
                            setCount: setAddVerifyCount
                          }
                        ] as const
                      ).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-chip)] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--ink)]">{item.label}</span>
                            <GlassSelect
                              value={item.mode}
                              onChange={(val) => item.setMode(val as VerifyPolicyMode)}
                              variant="chip"
                              align="right"
                              minMenuWidth={112}
                              ariaLabel={item.label}
                              options={[
                                { value: 'open', label: t('verifyModeOpen') },
                                { value: 'close', label: t('verifyModeClose') },
                                { value: 'rule', label: t('verifyModeRule') }
                              ]}
                            />
                          </div>
                          {item.mode === 'rule' && (
                            <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-2">
                              <span className="text-[11px] text-[var(--ink-muted)]">{t('verifyRuleCountLabel')}</span>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={item.count}
                                onChange={(e) => item.setCount(Math.max(1, Number(e.target.value) || 1))}
                                className="h-7 w-16 rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-2 text-center text-xs text-[var(--ink)] outline-none"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {(registerVerify !== 'close' ||
                      loginVerify !== 'close' ||
                      addVerify !== 'close' ||
                      Boolean(turnstileSiteKey) ||
                      config.hasTurnstileSecret) && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={turnstileSiteKey}
                          onChange={(e) => setTurnstileSiteKey(e.target.value)}
                          placeholder={t('turnstileSiteKeyLabel')}
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                        <input
                          type="password"
                          value={turnstileSecretKey}
                          onChange={(e) => setTurnstileSecretKey(e.target.value)}
                          placeholder={
                            config.hasTurnstileSecret ? `${t('turnstileSecretKeyLabel')} (已配置)` : t('turnstileSecretKeyLabel')
                          }
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Telegram Bot */}
                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 space-y-2.5 text-[13px]">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-[var(--ink)]">{t('tgBotTitle')}</div>
                        <div className="text-xs text-[var(--ink-muted)]">{t('tgBotDesc')}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={tgBotEnabled}
                        onChange={(e) => setTgBotEnabled(e.target.checked)}
                        className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                    {tgBotEnabled && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="password"
                          value={tgBotToken}
                          onChange={(e) => setTgBotToken(e.target.value)}
                          placeholder={config.hasTgBotToken ? `${t('tgBotTokenLabel')} (已配置)` : t('tgBotTokenLabel')}
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                        <input
                          type="text"
                          value={tgChatId}
                          onChange={(e) => setTgChatId(e.target.value)}
                          placeholder={t('tgChatIdLabel')}
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                      </div>
                    )}
                  </div>

                  {/* Email Auto-Forwarding */}
                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 space-y-2.5 text-[13px]">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-[var(--ink)]">{t('emailForwardTitle')}</div>
                        <div className="text-xs text-[var(--ink-muted)]">{t('emailForwardDesc')}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={forwardEnabled}
                        onChange={(e) => setForwardEnabled(e.target.checked)}
                        className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                    {forwardEnabled && (
                      <div className="space-y-2.5">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={forwardEmailsText}
                            onChange={(e) => setForwardEmailsText(e.target.value)}
                            placeholder={t('forwardEmailsPlaceholder')}
                            className="h-9 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                          />
                          <GlassSelect
                            value={forwardRuleMode}
                            onChange={(val) => setForwardRuleMode(val as 'all' | 'rule')}
                            variant="default"
                            align="right"
                            minMenuWidth={150}
                            ariaLabel={t('forwardRuleModeLabel')}
                            className="sm:w-44 shrink-0"
                            options={[
                              { value: 'all', label: t('forwardModeAll') },
                              { value: 'rule', label: t('forwardModeRule') }
                            ]}
                          />
                        </div>
                        {forwardRuleMode === 'rule' && (
                          <input
                            type="text"
                            value={forwardRuleEmailsText}
                            onChange={(e) => setForwardRuleEmailsText(e.target.value)}
                            placeholder={t('forwardRuleEmailsLabel')}
                            className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                          />
                        )}
                      </div>
                    )}
                  </div>

                  {/* Custom Webhook */}
                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 space-y-2.5 text-[13px]">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium text-[var(--ink)]">{t('customWebhookTitle')}</div>
                        <div className="text-xs text-[var(--ink-muted)]">{t('customWebhookDesc')}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={customWebhookEnabled}
                        onChange={(e) => setCustomWebhookEnabled(e.target.checked)}
                        className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                    {customWebhookEnabled && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="url"
                          value={customWebhookUrl}
                          onChange={(e) => setCustomWebhookUrl(e.target.value)}
                          placeholder={t('customWebhookUrlLabel')}
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                        <input
                          type="password"
                          value={customWebhookSecret}
                          onChange={(e) => setCustomWebhookSecret(e.target.value)}
                          placeholder={
                            config.hasCustomWebhookSecret ? `${t('customWebhookSecretLabel')} (已配置)` : t('customWebhookSecretLabel')
                          }
                          className="h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 个性化、语言切换与公告 */}
              {(sysCategory === 'all' || sysCategory === 'custom') && (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                  <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('sysCustomTitle')}</h3>

                  <div className="grid gap-4 sm:grid-cols-3 border-t border-[var(--hairline-soft)] pt-3.5">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                        {t('siteTitleLabel')}
                      </label>
                      <input
                        type="text"
                        value={siteName}
                        onChange={(e) => setSiteName(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                        {t('preferredLanguage')}
                      </label>
                      <GlassSelect
                        value={lang}
                        onChange={handleChangeLanguage}
                        className="w-full"
                        minMenuWidth={180}
                        ariaLabel={t('preferredLanguage')}
                        options={APP_LANGUAGE_OPTIONS.map((opt) => ({
                          value: opt.value,
                          label: opt.label,
                          badge: opt.nativeBadge
                        }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[var(--ink-secondary)]">
                        {t('defaultThemeLabel')}
                      </label>
                      <GlassSelect
                        value={defaultTheme}
                        onChange={(val) => setDefaultTheme(val as 'light' | 'dark')}
                        className="w-full"
                        ariaLabel={t('defaultThemeLabel')}
                        options={[
                          { value: 'light', label: t('themeLight'), dotColor: 'accent' },
                          { value: 'dark', label: t('themeDark'), dotColor: 'muted' }
                        ]}
                      />
                    </div>
                  </div>

                  <div className="border-t border-[var(--hairline-soft)] pt-3.5 space-y-3 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[var(--ink)]">{t('systemNoticeLabel')}</span>
                      <input
                        type="checkbox"
                        checked={noticeEnabled}
                        onChange={(e) => setNoticeEnabled(e.target.checked)}
                        className="h-[18px] w-[18px] accent-[var(--accent)] cursor-pointer"
                      />
                    </div>
                    <input
                      type="text"
                      value={noticeTitle}
                      onChange={(e) => setNoticeTitle(e.target.value)}
                      placeholder={t('noticeTitlePlaceholder')}
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none"
                    />
                    <textarea
                      rows={2}
                      value={noticeContent}
                      onChange={(e) => setNoticeContent(e.target.value)}
                      placeholder={t('noticeContentPlaceholder')}
                      className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3.5 text-[13px] text-[var(--ink)] outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 py-2.5">
                      <span className="text-[12px] font-medium text-[var(--ink-secondary)]">
                        滚动速度（周期秒数，越小越快）
                      </span>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={4}
                          max={40}
                          step={1}
                          value={noticeSpeed}
                          onChange={(e) => setNoticeSpeed(Number(e.target.value))}
                          className="w-32 accent-[var(--accent)] cursor-pointer"
                        />
                        <span className="w-10 text-right font-mono text-xs font-semibold text-[var(--accent)]">
                          {noticeSpeed}s
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </form>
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
                            await api.adminDeleteUserAlias(aliasesModalUser.id, al.id);
                            setUserAliasesList((prev) => prev.filter((row) => row.id !== al.id));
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
                    <div className="flex flex-wrap gap-1.5">
                      {PERMISSION_OPTION_DEFS.filter(
                        (p) =>
                          detailsModalUser.role === 'admin' ||
                          detailsModalUser.effectiveRole!.permissions.includes(p.key)
                      ).map((p) => (
                        <span
                          key={p.key}
                          className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent)]"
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
