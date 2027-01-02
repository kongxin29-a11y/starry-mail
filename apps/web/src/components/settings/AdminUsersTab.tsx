import type { FormEvent } from 'react';
import type { AdminUserItem, RoleGroup, SystemConfigPublic, UserSummary } from '@starry-mail/shared';
import { ArrowDownUp, Eye, EyeOff, Search, Trash2, UserPlus } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { getErrorMessage } from '../../lib/errors.ts';
import { formatDateShort, getInitial } from '../../lib/format.ts';
import { tr, useI18n, type AppLang } from '../../lib/i18n.tsx';
import { glassConfirm } from '../GlassDialog.tsx';
import { GlassCheckbox } from '../GlassCheckbox.tsx';
import { GlassSelect } from '../GlassSelect.tsx';

export interface AdminUsersTabProps {
  user: UserSummary;
  config: SystemConfigPublic;
  userSearch: string;
  setUserSearch: (v: string) => void;
  userStatusFilter: 'all' | 'active' | 'disabled';
  setUserStatusFilter: (v: 'all' | 'active' | 'disabled') => void;
  userSort: 'asc' | 'desc';
  setUserSort: (v: 'asc' | 'desc') => void;
  loadAdminData: (sortOverride?: 'asc' | 'desc', scope?: 'all' | 'analysis' | 'users' | 'roles' | 'invites') => Promise<void>;
  selectedUserIds: number[];
  setSelectedUserIds: (v: number[] | ((prev: number[]) => number[])) => void;
  setUsersList: (fn: (prev: AdminUserItem[]) => AdminUserItem[]) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  showAddUser: boolean;
  setShowAddUser: (fn: (v: boolean) => boolean) => void;
  handleCreateUser: (e: FormEvent) => void;
  createUserLocal: string;
  setCreateUserLocal: (v: string) => void;
  createUserDomain: string;
  setCreateUserDomain: (v: string) => void;
  createUserPwd: string;
  setCreateUserPwd: (v: string) => void;
  createUserRoleId: number | '';
  setCreateUserRoleId: (v: number | '') => void;
  roles: RoleGroup[];
  nonAdminRoles: RoleGroup[];
  localizeRoleName: (name: string | undefined, lang: AppLang) => string;
  saving: boolean;
  filteredUsers: AdminUserItem[];
  onSelectAllEmails?: (owner?: { id: number; email: string } | null, initialQuery?: string, alias?: { id: number; address: string } | null) => void;
  prefetchUserAliases: (userId: number) => void;
  handleOpenUserAliases: (u: AdminUserItem) => void;
  setDetailsModalUser: (u: AdminUserItem | null) => void;
  resetPwdUserId: number | null;
  setResetPwdUserId: (v: number | null | ((prev: number | null) => number | null)) => void;
  resetPwdValue: string;
  setResetPwdValue: (v: string) => void;
  showAdminResetPwd: boolean;
  setShowAdminResetPwd: (fn: (v: boolean) => boolean) => void;
}

export function AdminUsersTab({
  user,
  config,
  userSearch,
  setUserSearch,
  userStatusFilter,
  setUserStatusFilter,
  userSort,
  setUserSort,
  loadAdminData,
  selectedUserIds,
  setSelectedUserIds,
  setUsersList,
  onNotify,
  showAddUser,
  setShowAddUser,
  handleCreateUser,
  createUserLocal,
  setCreateUserLocal,
  createUserDomain,
  setCreateUserDomain,
  createUserPwd,
  setCreateUserPwd,
  createUserRoleId,
  setCreateUserRoleId,
  roles,
  nonAdminRoles,
  localizeRoleName,
  saving,
  filteredUsers,
  onSelectAllEmails,
  prefetchUserAliases,
  handleOpenUserAliases,
  setDetailsModalUser,
  resetPwdUserId,
  setResetPwdUserId,
  resetPwdValue,
  setResetPwdValue,
  showAdminResetPwd,
  setShowAdminResetPwd
}: AdminUsersTabProps) {
  const { t, lang } = useI18n();
  return (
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
                    aria-label={userSort === 'desc' ? t('sortDescTitle') : t('sortAscTitle')}
                    className="liquid-pill flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                  </button>

                  {selectedUserIds.length > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          !(await glassConfirm({
                            title: t('batchDeleteBtn', { count: selectedUserIds.length }),
                            message: tr(lang, {
                              zh: `确定永久删除选中的 ${selectedUserIds.length} 个用户吗？此操作不可撤销。`,
                              'zh-TW': `確定永久刪除選取的 ${selectedUserIds.length} 位使用者嗎？`,
                              en: `Permanently delete ${selectedUserIds.length} selected users? This cannot be undone.`,
                              ja: `選択した ${selectedUserIds.length} 人のユーザーを完全削除しますか？`,
                              ko: `선택한 사용자 ${selectedUserIds.length}명을 영구 삭제할까요?`,
                              de: `${selectedUserIds.length} ausgewählte Benutzer endgültig löschen?`,
                              fr: `Supprimer définitivement ${selectedUserIds.length} utilisateurs ?`,
                              es: `¿Eliminar definitivamente ${selectedUserIds.length} usuarios?`
                            }),
                            danger: true
                          }))
                        ) {
                          return;
                        }
                        try {
                          const res = await api.adminBatchDeleteUsers(selectedUserIds);
                          setUsersList((prev) => prev.filter((row) => !selectedUserIds.includes(row.id)));
                          setSelectedUserIds([]);
                          onNotify(t('batchDeletedNotify', { count: res.deleted }));
                        } catch (err: unknown) {
                          onNotify(getErrorMessage(err, t('operationFailed')), true);
                        }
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
                      options={nonAdminRoles.map((r) => ({
                        value: String(r.id),
                        label: localizeRoleName(r.name, lang),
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
                          {u.role === 'admin' ? (
                            <span className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          ) : (
                            <GlassCheckbox
                              disabled={u.id === user.id}
                              checked={isChecked}
                              ariaLabel={u.email}
                              onChange={() =>
                                setSelectedUserIds((prev) =>
                                  prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                )
                              }
                            />
                          )}
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.name || u.email}
                              className="h-9 w-9 shrink-0 rounded-full object-cover border border-[var(--hairline-soft)]"
                            />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-chip)] text-[13px] font-bold text-[var(--ink)]">
                              {getInitial(u.name || u.email)}
                            </span>
                          )}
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
                          {u.role === 'admin' || u.id === user.id ? (
                            <span className="liquid-pill inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-[var(--ink-secondary)]">
                              {localizeRoleName(
                                u.effectiveRole?.name ||
                                  roles.find((r) => r.id === u.roleId)?.name ||
                                  '超级管理员',
                                lang
                              )}
                            </span>
                          ) : (
                            <GlassSelect
                              value={u.roleId ? String(u.roleId) : ''}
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
                                } catch (err: unknown) {
                                  onNotify(getErrorMessage(err, t('changeFailed')), true);
                                }
                              }}
                              options={nonAdminRoles.map((r) => ({
                                value: String(r.id),
                                label: localizeRoleName(r.name, lang),
                                badge: r.isDefault ? t('defaultTag') : undefined
                              }))}
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectAllEmails?.({ id: u.id, email: u.email })}
                            className="liquid-pill h-8 rounded-full px-3 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            {t('viewUserEmailsBtn')}
                          </button>

                          <button
                            type="button"
                            onMouseEnter={() => prefetchUserAliases(u.id)}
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
                                  try {
                                    await api.adminUpdateUser(u.id, { status: nextStatus });
                                    setUsersList((prev) =>
                                      prev.map((row) => (row.id === u.id ? { ...row, status: nextStatus } : row))
                                    );
                                    onNotify(nextStatus === 'active' ? t('userEnabledNotify') : t('userBannedNotify'));
                                  } catch (err: unknown) {
                                    onNotify(getErrorMessage(err, t('operationFailed')), true);
                                  }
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
                                  if (
                                    !(await glassConfirm({
                                      title: t('deleteUserTitle'),
                                      message: tr(lang, {
                                        zh: `确定永久删除用户「${u.email}」及其全部邮箱与邮件吗？`,
                                        'zh-TW': `確定永久刪除使用者「${u.email}」及其全部信箱與郵件嗎？`,
                                        en: `Permanently delete user "${u.email}" and all their data?`,
                                        ja: `ユーザー「${u.email}」と全データを完全削除しますか？`,
                                        ko: `사용자 "${u.email}" 및 모든 데이터를 영구 삭제할까요?`,
                                        de: `Benutzer "${u.email}" und alle Daten endgültig löschen?`,
                                        fr: `Supprimer définitivement "${u.email}" et toutes ses données ?`,
                                        es: `¿Eliminar definitivamente a "${u.email}" y todos sus datos?`
                                      }),
                                      danger: true
                                    }))
                                  ) {
                                    return;
                                  }
                                  try {
                                    await api.adminDeleteUser(u.id);
                                    setUsersList((prev) => prev.filter((row) => row.id !== u.id));
                                    setSelectedUserIds((prev) => prev.filter((id) => id !== u.id));
                                    onNotify(t('deletedUserNotify', { email: u.email }));
                                  } catch (err: unknown) {
                                    onNotify(getErrorMessage(err, t('operationFailed')), true);
                                  }
                                }}
                                aria-label={t('deleteUserTitle')}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {resetPwdUserId === u.id && (
                        <div className="flex flex-wrap items-center gap-2 pl-0 sm:pl-12 pt-1">
                          <div className="flex h-8 min-w-0 flex-1 sm:flex-none sm:w-56 max-w-full items-center rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-3 focus-within:border-[var(--accent)]">
                            <input
                              type={showAdminResetPwd ? 'text' : 'password'}
                              value={resetPwdValue}
                              onChange={(e) => setResetPwdValue(e.target.value)}
                              placeholder={t('enterNewPwdMin6')}
                              className="w-full bg-transparent text-xs text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowAdminResetPwd((v) => !v)}
                              className="ml-2 shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              {showAdminResetPwd ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              if (resetPwdValue.length < 6) {
                                onNotify(t('pwdMin6Error'), true);
                                return;
                              }
                              try {
                                await api.adminUpdateUser(u.id, { password: resetPwdValue });
                                setResetPwdUserId(null);
                                setResetPwdValue('');
                                onNotify(t('resetPwdSuccess', { email: u.email }));
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, t('operationFailed')), true);
                              }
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
  );
}
