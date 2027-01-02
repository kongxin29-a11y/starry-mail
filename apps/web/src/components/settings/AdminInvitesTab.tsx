import type { FormEvent } from 'react';
import type { InviteCodeItem, RoleGroup } from '@starry-mail/shared';
import { Copy, Dices, Eraser, History, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { getErrorMessage } from '../../lib/errors.ts';
import { formatDateShort } from '../../lib/format.ts';
import { tr, useI18n, type AppLang } from '../../lib/i18n.tsx';
import { glassConfirm } from '../GlassDialog.tsx';
import { GlassDatePicker } from '../GlassDatePicker.tsx';
import { GlassNumberInput } from '../GlassNumberInput.tsx';
import { GlassSelect } from '../GlassSelect.tsx';

export interface AdminInvitesTabProps {
  inviteSearch: string;
  setInviteSearch: (v: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  loadAdminData: (sortOverride?: 'asc' | 'desc', scope?: 'all' | 'analysis' | 'users' | 'roles' | 'invites') => Promise<void>;
  showAddInvite: boolean;
  setShowAddInvite: (fn: (v: boolean) => boolean) => void;
  handleCreateInvite: (e: FormEvent) => void;
  customInviteCode: string;
  setCustomInviteCode: (v: string) => void;
  inviteRoleId: number | '';
  setInviteRoleId: (v: number | '') => void;
  nonAdminRoles: RoleGroup[];
  localizeRoleName: (name: string | undefined, lang: AppLang) => string;
  inviteMaxUses: number;
  setInviteMaxUses: (v: number) => void;
  inviteExpireDate: string;
  setInviteExpireDate: (v: string) => void;
  saving: boolean;
  filteredInvites: InviteCodeItem[];
  onCopyText: (text: string, label?: string) => void;
  handleOpenInviteHistory: (inv: InviteCodeItem) => void;
  setInvites: (fn: (prev: InviteCodeItem[]) => InviteCodeItem[]) => void;
}

export function AdminInvitesTab({
  inviteSearch,
  setInviteSearch,
  onNotify,
  loadAdminData,
  showAddInvite,
  setShowAddInvite,
  handleCreateInvite,
  customInviteCode,
  setCustomInviteCode,
  inviteRoleId,
  setInviteRoleId,
  nonAdminRoles,
  localizeRoleName,
  inviteMaxUses,
  setInviteMaxUses,
  inviteExpireDate,
  setInviteExpireDate,
  saving,
  filteredInvites,
  onCopyText,
  handleOpenInviteHistory,
  setInvites
}: AdminInvitesTabProps) {
  const { t, lang } = useI18n();
  return (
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
                      if (!(await glassConfirm({ title: t('cleanInvalidBtn'), message: `${t('cleanInvalidBtn')}?`, danger: true }))) return;
                      try {
                        const res = await api.adminCleanupInvites();
                        onNotify(t('cleanedInvitesNotify', { count: res.count }));
                        void loadAdminData();
                      } catch (err: unknown) {
                        onNotify(getErrorMessage(err, t('operationFailed')), true);
                      }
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
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_156px_196px_auto]">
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
                          aria-label={t('genRandomCodeTitle')}
                          onClick={() => {
                            const bytes = crypto.getRandomValues(new Uint8Array(4));
                            const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
                            setCustomInviteCode(`SM-${hex}`);
                          }}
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
                          ...nonAdminRoles.map((r) => ({
                            value: String(r.id),
                            label: localizeRoleName(r.name, lang),
                            badge: r.isDefault ? t('defaultTag') : undefined
                          }))
                        ]}
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('maxUsesPlaceholder')}
                        <span className="ml-1 opacity-75">
                          ({tr(lang, {
                            zh: '0 = 无限',
                            'zh-TW': '0 = 無限',
                            en: '0 = Unlimited',
                            ja: '0 = 無制限',
                            ko: '0 = 무제한',
                            de: '0 = Unbegrenzt',
                            fr: '0 = Illimité',
                            es: '0 = Ilimitado'
                          })})
                        </span>
                      </label>
                      <GlassNumberInput
                        min={0}
                        max={99999}
                        value={inviteMaxUses}
                        ariaLabel={t('maxUsesPlaceholder')}
                        onChange={(val) => setInviteMaxUses(Math.max(0, Math.min(99999, Number(val) || 0)))}
                        placeholder={t('maxUsesPlaceholder')}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                        {t('expireDateLabel')}
                      </label>
                      <GlassDatePicker
                        value={inviteExpireDate}
                        onChange={setInviteExpireDate}
                        ariaLabel={t('expireDateLabel')}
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
                    const isUnlimited = inv.maxUses <= 0;
                    const remaining = isUnlimited ? Infinity : Math.max(0, inv.maxUses - inv.usedCount);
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
                              {inv.roleName ? localizeRoleName(inv.roleName, lang) : t('followDefaultRole')}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--ink-muted)]">
                            <span>
                              {t('remainingUsesLabel')}
                              {isUnlimited ? (
                                <strong className="text-[var(--ink)]">
                                  {tr(lang, {
                                    zh: '无限',
                                    'zh-TW': '無限',
                                    en: 'Unlimited',
                                    ja: '無制限',
                                    ko: '무제한',
                                    de: 'Unbegrenzt',
                                    fr: 'Illimité',
                                    es: 'Ilimitado'
                                  })}
                                </strong>
                              ) : remaining > 0 ? (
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
                            aria-label={t('historyBtn')}
                            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onCopyText(inv.code, t('copySuccessCode', { code: inv.code }))}
                            aria-label={t('copy')}
                            className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!(await glassConfirm({ title: t('delete'), message: `${t('delete')}「${inv.code}」?`, danger: true }))) return;
                              try {
                                await api.adminDeleteInvite(inv.id);
                                setInvites((prev) => prev.filter((x) => x.id !== inv.id));
                                onNotify(t('deleteSuccess'));
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, t('operationFailed')), true);
                              }
                            }}
                            aria-label={t('delete')}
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
  );
}
