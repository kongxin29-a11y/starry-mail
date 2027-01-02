import type { FormEvent } from 'react';
import type { PermissionKey, RoleGroup, SendQuotaMode } from '@starry-mail/shared';
import { Check, Info, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { getErrorMessage } from '../../lib/errors.ts';
import { useI18n, type AppLang, type I18nKey } from '../../lib/i18n.tsx';
import { glassConfirm } from '../GlassDialog.tsx';
import { GlassCheckbox } from '../GlassCheckbox.tsx';
import { GlassNumberInput } from '../GlassNumberInput.tsx';
import { GlassSelect } from '../GlassSelect.tsx';

export interface AdminPermissionsTabProps {
  handleCreateRole: (e: FormEvent) => void;
  newRoleName: string;
  setNewRoleName: (v: string) => void;
  saving: boolean;
  roles: RoleGroup[];
  selectedRoleId: number | null;
  syncRoleEditor: (role: RoleGroup) => void;
  localizeRoleName: (name: string | undefined, lang: AppLang) => string;
  SEND_MODE_LABEL_KEYS: Record<SendQuotaMode, I18nKey>;
  currentRole?: RoleGroup | null;
  handleSaveRole: (e: FormEvent) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  loadAdminData: (sortOverride?: 'asc' | 'desc', scope?: 'all' | 'analysis' | 'users' | 'roles' | 'invites') => Promise<void>;
  roleName: string;
  setRoleName: (v: string) => void;
  roleDesc: string;
  setRoleDesc: (v: string) => void;
  roleSortOrder: number;
  setRoleSortOrder: (v: number) => void;
  roleDomainsText: string;
  setRoleDomainsText: (v: string) => void;
  roleBansText: string;
  setRoleBansText: (v: string) => void;
  roleMaxAliases: number;
  setRoleMaxAliases: (v: number) => void;
  roleSendMode: SendQuotaMode;
  setRoleSendMode: (v: SendQuotaMode) => void;
  roleSendLimit: number;
  setRoleSendLimit: (v: number) => void;
  PERMISSION_OPTION_DEFS: Array<{ key: PermissionKey; labelKey: I18nKey; descKey?: I18nKey }>;
  rolePerms: PermissionKey[];
  setRolePerms: (fn: (prev: PermissionKey[]) => PermissionKey[]) => void;
}

export function AdminPermissionsTab({
  handleCreateRole,
  newRoleName,
  setNewRoleName,
  saving,
  roles,
  selectedRoleId,
  syncRoleEditor,
  localizeRoleName,
  SEND_MODE_LABEL_KEYS,
  currentRole,
  handleSaveRole,
  onNotify,
  loadAdminData,
  roleName,
  setRoleName,
  roleDesc,
  setRoleDesc,
  roleSortOrder,
  setRoleSortOrder,
  roleDomainsText,
  setRoleDomainsText,
  roleBansText,
  setRoleBansText,
  roleMaxAliases,
  setRoleMaxAliases,
  roleSendMode,
  setRoleSendMode,
  roleSendLimit,
  setRoleSendLimit,
  PERMISSION_OPTION_DEFS,
  rolePerms,
  setRolePerms
}: AdminPermissionsTabProps) {
  const { t, lang } = useI18n();
  return (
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
                      aria-label={t('addRoleTitle')}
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
                            <div className="truncate">{localizeRoleName(r.name, lang)}</div>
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
                        <span className="text-sm font-semibold text-[var(--ink)]">{localizeRoleName(currentRole.name, lang)}</span>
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
                              try {
                                await api.adminSetDefaultRole(currentRole.id);
                                onNotify(t('setAsDefaultNotify', { name: localizeRoleName(currentRole.name, lang) }));
                                void loadAdminData();
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, t('operationFailed')), true);
                              }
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
                              if (!(await glassConfirm({ title: t('delete'), message: `${t('delete')}「${localizeRoleName(currentRole.name, lang)}」?`, danger: true }))) return;
                              try {
                                await api.adminDeleteRole(currentRole.id);
                                onNotify(t('deleteSuccess'));
                                void loadAdminData();
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, t('operationFailed')), true);
                              }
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
                          disabled={Boolean(currentRole.isSystem)}
                          onChange={(e) => setRoleName(e.target.value)}
                          className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none disabled:opacity-60"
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
                        <GlassNumberInput
                          size="sm"
                          min={0}
                          max={9999}
                          value={roleSortOrder}
                          ariaLabel={t('roleSortLabel')}
                          onChange={(val) => setRoleSortOrder(Math.max(0, Math.min(9999, Number(val) || 0)))}
                          className="w-full"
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
                        <GlassNumberInput
                          size="sm"
                          min={0}
                          max={99999}
                          value={roleMaxAliases}
                          ariaLabel={t('maxAliasesLabel')}
                          onChange={(val) => setRoleMaxAliases(Math.max(0, Math.min(99999, Number(val) || 0)))}
                          className="w-full"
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
                        <GlassNumberInput
                          size="sm"
                          min={0}
                          max={99999}
                          disabled={roleSendMode !== 'day' && roleSendMode !== 'count'}
                          value={roleSendLimit}
                          ariaLabel={t('sendCountLabel')}
                          onChange={(val) => setRoleSendLimit(Math.max(0, Math.min(99999, Number(val) || 0)))}
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 text-xs font-semibold text-[var(--ink)]">{t('functionPermissions')}</div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {PERMISSION_OPTION_DEFS.map((perm) => {
                          const checked = rolePerms.includes(perm.key);
                          const lockedAdminPerm = !currentRole.isSystem && perm.key === 'admin:console';
                          const togglePerm = () => {
                            if (lockedAdminPerm) return;
                            setRolePerms((prev) =>
                              prev.includes(perm.key)
                                ? prev.filter((k) => k !== perm.key)
                                : [...prev, perm.key]
                            );
                          };
                          return (
                            <div
                              key={perm.key}
                              onClick={togglePerm}
                              className={`flex items-start gap-2.5 rounded-xl bg-[var(--surface-chip)] p-2.5 text-xs select-none ${
                                lockedAdminPerm ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--glass-hover)]'
                              }`}
                            >
                              <GlassCheckbox
                                size="sm"
                                checked={checked}
                                disabled={lockedAdminPerm}
                                stopPropagation
                                ariaLabel={t(perm.labelKey)}
                                onChange={togglePerm}
                                className="mt-0.5"
                              />
                              <div>
                                <div className="font-medium text-[var(--ink)]">{t(perm.labelKey)}</div>
                                <div className="text-[10.5px] text-[var(--ink-muted)]">{perm.descKey ? t(perm.descKey) : ''}</div>
                              </div>
                            </div>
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
  );
}
