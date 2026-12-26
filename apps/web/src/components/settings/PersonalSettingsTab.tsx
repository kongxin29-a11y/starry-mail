import type { ComponentType, FormEvent } from 'react';
import { Bell, Check, Eye, EyeOff, Filter, KeyRound, LogOut, Moon, Palette, ShieldAlert, ShieldCheck, Sparkles, Sun, Trash2, User, UserCog } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { APP_LANGUAGE_OPTIONS, tr, useI18n } from '../../lib/i18n.tsx';
import { playNotificationChime } from '../../lib/sound.ts';
import { GlassSelect } from '../GlassSelect.tsx';
import { MailToolsPanel } from '../MailToolsPanel.tsx';
import { ApiKeysCard } from './ApiKeysCard.tsx';

function getInitial(name: string, email?: string): string {
  const s = (name || email || '?').trim();
  return s.slice(0, 1).toUpperCase();
}

export interface PersonalSettingsTabProps {
  user: any;
  isAdmin: boolean;
  config: any;
  aliases: any[];
  effectiveRole: any;
  avatarUrl: string;
  setAvatarUrl: (v: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
  onUserUpdated: (u?: any) => void;
  localizeRoleName: (name: string | undefined, lang: any) => string;
  SEND_MODE_LABEL_KEYS: Record<string, any>;
  personalTab: 'account' | 'prefs' | 'tools';
  setPersonalTab: (v: 'account' | 'prefs' | 'tools') => void;
  setShowNoticeModal: (v: boolean) => void;
  handleSaveProfile: (e: FormEvent) => void;
  saving: boolean;
  displayName: string;
  setDisplayName: (v: string) => void;
  showPwdBox: boolean;
  setShowPwdBox: (v: boolean | ((prev: boolean) => boolean)) => void;
  currentPassword: string;
  setCurrentPassword: (v: string) => void;
  newPassword: string;
  setNewPassword: (v: string) => void;
  generatedRecoveryCode: string;
  setGeneratedRecoveryCode: (v: string) => void;
  showCurrentPwd: boolean;
  setShowCurrentPwd: (v: boolean | ((prev: boolean) => boolean)) => void;
  showNewPwd: boolean;
  setShowNewPwd: (v: boolean | ((prev: boolean) => boolean)) => void;
  totpEnabled: boolean;
  setTotpEnabled: (v: boolean) => void;
  totpSecret: string;
  setTotpSecret: (v: string) => void;
  setTotpOtpAuth: (v: string) => void;
  totpCode: string;
  setTotpCode: (v: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  handleChangeLanguage: (lang: any) => void;
  defaultStartFolder: string;
  setDefaultStartFolder: (v: any) => void;
  desktopNotifyEnabled: boolean;
  handleToggleDesktopNotify: () => void | Promise<void>;
  notifySoundEnabled: boolean;
  setNotifySoundEnabled: (v: boolean) => void;
  autoTranslateEnabled: boolean;
  onToggleAutoTranslate: (v: boolean) => void;
  SettingSwitchRow: ComponentType<{ title: string; desc: string; checked: boolean; onChange: (v: boolean) => void }>;
  showSelfDelete: boolean;
  setShowSelfDelete: (v: boolean | ((prev: boolean) => boolean)) => void;
  deleteConfirmPassword: string;
  setDeleteConfirmPassword: (v: string) => void;
  onLogout: () => void;
}

export function PersonalSettingsTab({
  user,
  isAdmin,
  config,
  aliases,
  effectiveRole,
  avatarUrl,
  setAvatarUrl,
  onNotify,
  onUserUpdated,
  localizeRoleName,
  SEND_MODE_LABEL_KEYS,
  personalTab,
  setPersonalTab,
  setShowNoticeModal,
  handleSaveProfile,
  saving,
  displayName,
  setDisplayName,
  showPwdBox,
  setShowPwdBox,
  currentPassword,
  setCurrentPassword,
  newPassword,
  setNewPassword,
  generatedRecoveryCode,
  setGeneratedRecoveryCode,
  showCurrentPwd,
  setShowCurrentPwd,
  showNewPwd,
  setShowNewPwd,
  totpEnabled,
  setTotpEnabled,
  totpSecret,
  setTotpSecret,
  setTotpOtpAuth,
  totpCode,
  setTotpCode,
  isDark,
  onToggleTheme,
  handleChangeLanguage,
  defaultStartFolder,
  setDefaultStartFolder,
  desktopNotifyEnabled,
  handleToggleDesktopNotify,
  notifySoundEnabled,
  setNotifySoundEnabled,
  autoTranslateEnabled,
  onToggleAutoTranslate,
  SettingSwitchRow,
  showSelfDelete,
  setShowSelfDelete,
  deleteConfirmPassword,
  setDeleteConfirmPassword,
  onLogout
}: PersonalSettingsTabProps) {
  const { t, lang } = useI18n();
  return (
    <>
              {/* Hero Profile (Full width, original generous scale) */}
              <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <label className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[22px] bg-[var(--accent)] text-2xl font-bold text-white shadow-[0_12px_28px_-6px_rgba(0,122,255,0.45)]">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        getInitial(user.name || user.email)
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[10px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                        {tr(lang, { zh: '更换', 'zh-TW': '更換', en: 'Edit', ja: '変更', ko: '변경', de: 'Ändern', fr: 'Modifier', es: 'Cambiar' })}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            const img = new Image();
                            img.onload = () => {
                              const canvas = document.createElement('canvas');
                              canvas.width = 160;
                              canvas.height = 160;
                              const ctx = canvas.getContext('2d');
                              if (!ctx) return;
                              const size = Math.min(img.width, img.height);
                              const sx = (img.width - size) / 2;
                              const sy = (img.height - size) / 2;
                              ctx.drawImage(img, sx, sy, size, size, 0, 0, 160, 160);
                              const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
                              setAvatarUrl(dataUrl);
                              window.dispatchEvent(
                                new CustomEvent('starrymail:avatar-changed', {
                                  detail: { userId: user.id, avatarUrl: dataUrl }
                                })
                              );
                              onNotify(tr(lang, { zh: '头像已更新', 'zh-TW': '頭像已更新', en: 'Avatar updated', ja: 'アバターを更新しました', ko: '프로필 사진이 업데이트되었습니다', de: 'Avatar aktualisiert', fr: 'Avatar mis à jour', es: 'Avatar actualizado' }));
                              void api.updateProfile({ avatarUrl: dataUrl }).then((res) => onUserUpdated(res.user)).catch(() => {});
                            };
                            img.src = String(reader.result || '');
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-[var(--ink)]">{user.name || user.email}</h2>
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)]">
                          {user.roleGroupName ? localizeRoleName(user.roleGroupName, lang) : isAdmin ? t('superAdmin') : t('standardMember')}
                        </span>
                      </div>
                      <div className="mt-1 truncate font-mono text-[13px] text-[var(--ink-muted)]">{user.email}</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs">
                    <div className="min-w-[136px] rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-4 py-2.5">
                      <div className="text-[11px] text-[var(--ink-muted)]">{t('aliasQuotaLabel')}</div>
                      <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink)]">
                        {aliases.length} /{' '}
                        {effectiveRole?.maxAliases && effectiveRole.maxAliases > 0 && !isAdmin
                          ? t('aliasUnitSuffix', { count: effectiveRole.maxAliases })
                          : t('unlimited')}
                      </div>
                    </div>
                    <div className="min-w-[136px] rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-4 py-2.5">
                      <div className="text-[11px] text-[var(--ink-muted)]">{t('mailSendQuotaLabel')}</div>
                      <div className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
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

              {/* Clean Horizontal Category Tabs */}
              <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1 w-fit">
                {(
                  [
                    { id: 'account', label: tr(lang, { zh: '账号与安全', 'zh-TW': '帳號與安全', en: 'Account & Security', ja: 'アカウントとセキュリティ', ko: '계정 및 보안', de: 'Konto & Sicherheit', fr: 'Compte & sécurité', es: 'Cuenta y seguridad' }), icon: UserCog },
                    { id: 'prefs', label: tr(lang, { zh: '外观与提醒', 'zh-TW': '外觀與提醒', en: 'Appearance & Alerts', ja: '外観と通知', ko: '화면 및 알림', de: 'Darstellung & Hinweise', fr: 'Apparence & alertes', es: 'Apariencia y avisos' }), icon: Sun },
                    { id: 'tools', label: tr(lang, { zh: '过滤规则与模板', 'zh-TW': '過濾規則與範本', en: 'Filters & Templates', ja: 'フィルタとテンプレート', ko: '필터 및 템플릿', de: 'Filter & Vorlagen', fr: 'Filtres & modèles', es: 'Filtros y plantillas' }), icon: Filter }
                  ] as const
                ).map((item) => {
                  const IconComp = item.icon;
                  const active = personalTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPersonalTab(item.id)}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] whitespace-nowrap transition cursor-pointer ${
                        active
                          ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                          : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <IconComp className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab 1: 账号与安全 */}
              {personalTab === 'account' && (
                <div className="space-y-5">
                  {/* 公告信息（置于账户与密码上方） */}
                  {(config.noticeEnabled || config.noticeContent) && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 sm:p-6">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--accent)]">
                          <Sparkles className="h-4 w-4 shrink-0" />
                          <span>
                            {t('noticeBannerPrefix')} · {config.noticeTitle}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
                          {config.noticeContent}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowNoticeModal(true)}
                        className="liquid-pill inline-flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        {tr(lang, { zh: '查看站点公告', 'zh-TW': '查看站點公告', en: 'View announcement', ja: 'お知らせを見る', ko: '공지 보기', de: 'Ankündigung ansehen', fr: 'Voir l’annonce', es: 'Ver anuncio' })}
                      </button>
                    </div>
                  )}

                  {/* 账户与密码 */}
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('accountAndPassword')}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {tr(lang, {
                            zh: '修改显示名称、查看登录主邮箱或变更密码',
                            'zh-TW': '修改顯示名稱、查看登入主信箱或變更密碼',
                            en: 'Update display name, view primary email, or change password',
                            ja: '表示名の変更、メインメールの確認、パスワード変更',
                            ko: '표시 이름 수정, 기본 이메일 확인 또는 비밀번호 변경',
                            de: 'Anzeigename ändern, Hauptadresse ansehen oder Passwort ändern',
                            fr: 'Modifier le nom, voir l’adresse principale ou changer le mot de passe',
                            es: 'Cambiar nombre visible, ver correo principal o cambiar contraseña'
                          })}
                        </p>
                      </div>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{t('save')}</span>
                      </button>
                    </div>

                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <div className="flex min-h-[60px] flex-wrap items-center justify-between gap-3 py-3 text-[13px]">
                        <span className="font-medium text-[var(--ink)]">{t('usernameLabel')}</span>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="h-10 w-full sm:w-80 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="flex min-h-[60px] items-center justify-between gap-3 py-3 text-[13px]">
                        <span className="font-medium text-[var(--ink)]">{t('emailLabel')}</span>
                        <span className="font-mono text-[13px] text-[var(--ink-secondary)]">{user.email}</span>
                      </div>

                      <div className="py-3 text-[13px] space-y-3">
                        <div className="flex min-h-[38px] items-center justify-between gap-3">
                          <span className="font-medium text-[var(--ink)]">{t('passwordLabel')}</span>
                          <button
                            type="button"
                            onClick={() => setShowPwdBox((v) => !v)}
                            className="liquid-pill h-9 rounded-full px-4 text-xs font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            {showPwdBox ? t('collapseChangePwd') : t('changePassword')}
                          </button>
                        </div>

                        {showPwdBox && (
                          <div className="space-y-3 pb-1">
                            <div className="grid gap-3 sm:grid-cols-2">
                            <div className="flex h-10 items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 focus-within:border-[var(--accent)]">
                              <input
                                type={showCurrentPwd ? 'text' : 'password'}
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder={t('currentPasswordPlaceholder')}
                                className="w-full bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowCurrentPwd((v) => !v)}
                                className="ml-2 shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                              >
                                {showCurrentPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                            <div className="flex h-10 items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 focus-within:border-[var(--accent)]">
                              <input
                                type={showNewPwd ? 'text' : 'password'}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder={t('newPasswordPlaceholder')}
                                className="w-full bg-transparent text-[13px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowNewPwd((v) => !v)}
                                className="ml-2 shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                              >
                                {showNewPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                            </div>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {generatedRecoveryCode ? (
                                  <span>
                                    {lang.startsWith('zh') ? '新恢复码（请妥善保存）：' : 'Recovery Code: '}
                                    <code className="ml-1 font-mono font-bold text-[var(--accent)]">
                                      {generatedRecoveryCode}
                                    </code>
                                  </span>
                                ) : (
                                  <span>
                                    {lang.startsWith('zh')
                                      ? '老账号可在此生成一次性恢复码，用于忘记密码时自主找回'
                                      : 'Generate a one-time recovery code for password reset'}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await api.generateRecoveryCode();
                                  setGeneratedRecoveryCode(res.recoveryCode);
                                  void navigator.clipboard.writeText(res.recoveryCode);
                                  onNotify(
                                    lang.startsWith('zh')
                                      ? `已生成并复制恢复码：${res.recoveryCode}`
                                      : `Recovery code copied: ${res.recoveryCode}`
                                  );
                                }}
                                className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-85 cursor-pointer"
                              >
                                {generatedRecoveryCode
                                  ? lang.startsWith('zh')
                                    ? '重新生成'
                                    : 'Regenerate'
                                  : lang.startsWith('zh')
                                  ? '生成恢复码'
                                  : 'Generate Recovery Code'}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {totpEnabled ? (
                                  <span className="font-medium text-emerald-500">
                                    {lang.startsWith('zh') ? '两步验证 (TOTP) 已开启' : 'TOTP 2FA Enabled'}
                                  </span>
                                ) : totpSecret ? (
                                  <div className="space-y-1">
                                    <div>
                                      {lang.startsWith('zh') ? '密钥：' : 'Secret: '}
                                      <code className="font-mono font-bold text-[var(--accent)]">{totpSecret}</code>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <input
                                        type="text"
                                        value={totpCode}
                                        onChange={(e) => setTotpCode(e.target.value)}
                                        placeholder={lang.startsWith('zh') ? '输入 6 位动态码...' : '6-digit code...'}
                                        className="h-7 w-32 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await api.totpEnable(totpCode.trim());
                                            setTotpEnabled(true);
                                            setTotpSecret('');
                                            setTotpOtpAuth('');
                                            setTotpCode('');
                                            onNotify(lang.startsWith('zh') ? '两步验证已开启' : '2FA enabled');
                                          } catch (err: any) {
                                            onNotify(err?.message || '验证失败', true);
                                          }
                                        }}
                                        className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white cursor-pointer"
                                      >
                                        {lang.startsWith('zh') ? '确认开启' : 'Enable'}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <span>
                                    {lang.startsWith('zh') ? '为账号绑定 TOTP 动态口令（Google/微软验证器）' : 'Bind TOTP 2FA Authenticator'}
                                  </span>
                                )}
                              </div>
                              {totpEnabled ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.totpDisable();
                                    setTotpEnabled(false);
                                    onNotify(lang.startsWith('zh') ? '两步验证已关闭' : '2FA disabled');
                                  }}
                                  className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-400 cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '关闭 2FA' : 'Disable 2FA'}
                                </button>
                              ) : !totpSecret ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await api.totpSetup();
                                    setTotpSecret(res.secret);
                                    setTotpOtpAuth(res.otpauthUrl);
                                    void navigator.clipboard.writeText(res.secret);
                                    onNotify(lang.startsWith('zh') ? '已生成 TOTP 密钥并复制' : 'TOTP secret copied');
                                  }}
                                  className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                                >
                                  {lang.startsWith('zh') ? '开启两步验证' : 'Setup 2FA'}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {/* Tab 2: 外观与提醒 */}
              {personalTab === 'prefs' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '外观与语言', 'zh-TW': '外觀與語言', en: 'Appearance & Language', ja: '外観と言語', ko: '화면 및 언어', de: 'Darstellung & Sprache', fr: 'Apparence & langue', es: 'Apariencia e idioma' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '仅对当前设备浏览器生效', 'zh-TW': '僅對目前裝置瀏覽器生效', en: 'Applies only to this browser on this device', ja: 'この端末の現在のブラウザにのみ適用されます', ko: '현재 기기의 이 브라우저에만 적용됩니다', de: 'Gilt nur für diesen Browser auf diesem Gerät', fr: 'S’applique uniquement à ce navigateur', es: 'Solo se aplica a este navegador' })}
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <div className="flex min-h-[60px] items-center justify-between gap-4 py-3 text-[13px]">
                        <span className="font-medium text-[var(--ink)]">{t('themeStyle')}</span>
                        <button
                          type="button"
                          onClick={onToggleTheme}
                          className="liquid-pill inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                        >
                          {isDark ? <Sun className="h-3.5 w-3.5 text-[var(--amber)]" /> : <Moon className="h-3.5 w-3.5 text-[var(--accent)]" />}
                          <span>{isDark ? t('themeDark') : t('themeLight')}</span>
                        </button>
                      </div>

                      <div className="flex min-h-[60px] items-center justify-between gap-4 py-3 text-[13px]">
                        <span className="font-medium text-[var(--ink)]">{t('preferredLanguage')}</span>
                        <GlassSelect
                          value={lang}
                          onChange={handleChangeLanguage}
                          variant="pill"
                          size="sm"
                          align="right"
                          minMenuWidth={184}
                          ariaLabel={t('preferredLanguage')}
                          options={APP_LANGUAGE_OPTIONS.map((opt) => ({
                            value: opt.value,
                            label: opt.label,
                            badge: opt.nativeBadge
                          }))}
                        />
                      </div>

                      <div className="flex min-h-[60px] items-center justify-between gap-4 py-3 text-[13px]">
                        <span className="font-medium text-[var(--ink)]">{t('defaultStartPage')}</span>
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
                          minMenuWidth={152}
                          ariaLabel={t('defaultStartPage')}
                          options={[
                            { value: 'unified', label: t('inbox') },
                            { value: 'otp', label: t('otpVault') }
                          ]}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '提醒与阅读', 'zh-TW': '提醒與閱讀', en: 'Alerts & Reading', ja: '通知と閲覧', ko: '알림 및 읽기', de: 'Benachrichtigungen & Lesen', fr: 'Alertes & lecture', es: 'Alertas y lectura' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '控制来信通知、提示音及自动双语翻译', 'zh-TW': '控制來信通知、提示音與自動雙語翻譯', en: 'Configure desktop alerts, sound chimes, and bilingual translation', ja: 'デスクトップ通知、通知音、自動二言語翻訳を設定', ko: '데스크톱 알림, 알림음 및 자동 번역 설정', de: 'Desktop-Benachrichtigungen, Hinweistöne und Übersetzung steuern', fr: 'Gérer les alertes, sons et la traduction bilingue', es: 'Configurar avisos, sonidos y traducción bilingüe' })}
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <SettingSwitchRow
                        title={t('desktopNotification')}
                        desc={tr(lang, { zh: '收到新邮件或验证码时弹出浏览器系统通知', 'zh-TW': '收到新郵件或驗證碼時彈出瀏覽器系統通知', en: 'Show browser system notifications when new emails or OTP codes arrive', ja: '新着メールや認証コードの受信時にブラウザ通知を表示', ko: '새 메일이나 인증 코드 수신 시 브라우저 알림 표시', de: 'Systembenachrichtigungen bei neuen E-Mails oder Codes anzeigen', fr: 'Afficher une notification navigateur pour les nouveaux messages ou codes', es: 'Mostrar notificación del navegador al recibir correos o códigos' })}
                        checked={desktopNotifyEnabled}
                        onChange={() => void handleToggleDesktopNotify()}
                      />
                      <SettingSwitchRow
                        title={tr(lang, { zh: '收发邮件提示音', 'zh-TW': '收發郵件提示音', en: 'New & sent mail sound', ja: '送受信の通知音', ko: '메일 송수신 알림음', de: 'Hinweiston beim Senden/Empfangen', fr: 'Son d’envoi et réception', es: 'Sonido al enviar y recibir' })}
                        desc={tr(lang, { zh: '收到新邮件或发送邮件成功时播放轻柔提示音', 'zh-TW': '收到新郵件或發送郵件成功時播放輕柔提示音', en: 'Play a gentle chime when receiving or sending email', ja: 'メールの受信または送信完了時に通知音を鳴らします', ko: '메일 수신 또는 발송 완료 시 부드러운 알림음을 재생합니다', de: 'Sanften Ton beim Empfangen oder Senden abspielen', fr: 'Jouer un son doux lors de la réception ou de l’envoi', es: 'Reproducir un tono suave al recibir o enviar correos' })}
                        checked={notifySoundEnabled}
                        onChange={(next) => {
                          setNotifySoundEnabled(next);
                          localStorage.setItem('starrymail.notifySound', String(next));
                          if (next) playNotificationChime();
                          onNotify(
                            next
                              ? tr(lang, { zh: '已开启收发邮件提示音', 'zh-TW': '已開啟收發郵件提示音', en: 'Notification sound enabled', ja: '通知音を有効にしました', ko: '알림음이 켜졌습니다', de: 'Hinweiston aktiviert', fr: 'Son activé', es: 'Sonido activado' })
                              : tr(lang, { zh: '已关闭收发邮件提示音', 'zh-TW': '已關閉收發郵件提示音', en: 'Notification sound muted', ja: '通知音をオフにしました', ko: '알림음이 꺼졌습니다', de: 'Hinweiston stummgeschaltet', fr: 'Son coupé', es: 'Sonido silenciado' })
                          );
                        }}
                      />
                      <SettingSwitchRow
                        title={t('autoBilingualTitle')}
                        desc={t('autoBilingualDesc')}
                        checked={autoTranslateEnabled}
                        onChange={(next) => {
                          onToggleAutoTranslate(next);
                          onNotify(next ? t('autoBilingualOn') : t('autoBilingualOff'));
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: 过滤规则与模板 */}
              {personalTab === 'tools' && (
                <div className="space-y-4">
                  <MailToolsPanel
                    user={user}
                    isAdmin={isAdmin}
                    section="all"
                    onUserUpdated={onUserUpdated}
                    onNotify={onNotify}
                  />
                  <ApiKeysCard onNotify={onNotify} />
                </div>
              )}

              {/* 退出登录 / 注销账户（始终固定置于个人设置最底部） */}
              <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div>
                    <div className="font-semibold text-[var(--ink)]">
                      {tr(lang, { zh: '会话与账号', 'zh-TW': '工作階段與帳號', en: 'Session & Account', ja: 'セッションとアカウント', ko: '세션 및 계정', de: 'Sitzung & Konto', fr: 'Session & compte', es: 'Sesión y cuenta' })}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {tr(lang, { zh: '退出仅影响当前浏览器标签页，不影响其他已登录账号', 'zh-TW': '登出僅影響目前瀏覽器分頁，不影響其他已登入帳號', en: 'Signing out only affects this tab without disturbing other open accounts', ja: 'ログアウトはこのタブのみに適用され、他のアカウントには影響しません', ko: '로그아웃은 현재 탭에만 적용되며 다른 로그인 계정에는 영향을 주지 않습니다', de: 'Abmelden betrifft nur diesen Tab, nicht andere angemeldete Konten', fr: 'La déconnexion n’affecte que cet onglet', es: 'Cerrar sesión solo afecta a esta pestaña' })}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!isAdmin && (effectiveRole?.permissions.includes('user:delete') ?? true) && (
                      <button
                        type="button"
                        onClick={() => setShowSelfDelete((v) => !v)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t('deleteAccount')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-5 text-xs font-semibold text-[var(--danger)] transition hover:opacity-90 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t('signOut')}</span>
                    </button>
                  </div>
                </div>

                {showSelfDelete && !isAdmin && (
                  <div className="space-y-2 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3.5 text-xs">
                    <div className="text-[var(--danger)]">{t('deleteAccountWarn')}</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="password"
                        value={deleteConfirmPassword}
                        onChange={(e) => setDeleteConfirmPassword(e.target.value)}
                        placeholder={t('deleteAccountPwdPlaceholder')}
                        className="h-9 min-w-[220px] flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs text-[var(--ink)] outline-none"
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
                        className="h-9 rounded-xl bg-[var(--danger)] px-4 font-semibold text-white cursor-pointer"
                      >
                        {t('confirmDelete')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
    </>
  );
}
