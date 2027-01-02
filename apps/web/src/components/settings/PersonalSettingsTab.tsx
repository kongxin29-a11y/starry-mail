import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { Check, Copy, Eye, EyeOff, Filter, LogOut, Moon, ShieldAlert, Sparkles, Sun, Trash2, UserCog } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { copyText, getInitial } from '../../lib/format.ts';
import { APP_LANGUAGE_OPTIONS, localizeNoticeContent, localizeNoticeTitle, tr, useI18n } from '../../lib/i18n.tsx';
import { playNotificationChime } from '../../lib/sound.ts';
import { glassConfirm, glassPrompt } from '../GlassDialog.tsx';
import { GlassSelect } from '../GlassSelect.tsx';
import { MailToolsPanel } from '../MailToolsPanel.tsx';
import { ApiKeysCard } from './ApiKeysCard.tsx';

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
  const [recoveryEmailInput, setRecoveryEmailInput] = useState<string>(user?.recoveryEmail || '');
  useEffect(() => {
    setRecoveryEmailInput(user?.recoveryEmail || '');
  }, [user?.id, user?.recoveryEmail]);
  const [recoveryEmailPwd, setRecoveryEmailPwd] = useState('');
  const [savingRecoveryEmail, setSavingRecoveryEmail] = useState(false);
  const [totpDisablePwd, setTotpDisablePwd] = useState('');
  const [totpOtpAuthLocal, setTotpOtpAuthLocal] = useState('');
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
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
                            onNotify(tr(lang, { zh: '仅支持 JPEG / PNG / WebP 图片', 'zh-TW': '僅支援 JPEG / PNG / WebP 圖片', en: 'Only JPEG / PNG / WebP images supported', ja: 'JPEG / PNG / WebP 画像のみ対応', ko: 'JPEG / PNG / WebP 이미지만 지원', de: 'Nur JPEG / PNG / WebP unterstützt', fr: 'Seuls JPEG / PNG / WebP sont pris en charge', es: 'Solo se admiten imágenes JPEG / PNG / WebP' }), true);
                            return;
                          }
                          if (file.size > 5 * 1024 * 1024) {
                            onNotify(tr(lang, { zh: '图片过大（请小于 5 MB）', 'zh-TW': '圖片過大（請小於 5 MB）', en: 'Image too large (max 5 MB)', ja: '画像が大きすぎます（5MB未満）', ko: '이미지가 너무 큽니다 (최대 5MB)', de: 'Bild zu groß (max. 5 MB)', fr: 'Image trop lourde (max 5 Mo)', es: 'Imagen demasiado grande (máx. 5 MB)' }), true);
                            return;
                          }
                          const prevAvatar = avatarUrl;
                          const reader = new FileReader();
                          reader.onerror = () => {
                            onNotify(tr(lang, { zh: '读取图片文件失败，请重新选择', 'zh-TW': '讀取圖片檔案失敗', en: 'Failed to read image file', ja: '画像の読み込みに失敗しました', ko: '이미지 파일을 읽지 못했습니다', de: 'Bilddatei konnte nicht gelesen werden', fr: 'Échec de lecture de l’image', es: 'Error al leer la imagen' }), true);
                          };
                          reader.onload = () => {
                            const img = new Image();
                            img.onerror = () => {
                              onNotify(tr(lang, { zh: '图片已损坏或格式不受支持', 'zh-TW': '圖片已損壞或格式不支援', en: 'Invalid or corrupted image file', ja: '無効または破損した画像ファイルです', ko: '손상되었거나 지원되지 않는 이미지입니다', de: 'Ungültige oder beschädigte Bilddatei', fr: 'Image invalide ou corrompue', es: 'Imagen no válida o dañada' }), true);
                            };
                            img.onload = () => {
                              const canvas = document.createElement('canvas');
                              canvas.width = 160;
                              canvas.height = 160;
                              const ctx = canvas.getContext('2d');
                              if (!ctx) return;
                              ctx.fillStyle = '#FFFFFF';
                              ctx.fillRect(0, 0, 160, 160);
                              const size = Math.min(img.width, img.height);
                              const sx = (img.width - size) / 2;
                              const sy = (img.height - size) / 2;
                              ctx.drawImage(img, sx, sy, size, size, 0, 0, 160, 160);
                              const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
                              void api
                                .updateProfile({ avatarUrl: dataUrl })
                                .then((res) => {
                                  setAvatarUrl(dataUrl);
                                  onUserUpdated(res.user);
                                  window.dispatchEvent(
                                    new CustomEvent('starrymail:avatar-changed', {
                                      detail: { userId: user.id, avatarUrl: dataUrl }
                                    })
                                  );
                                  onNotify(tr(lang, { zh: '头像已更新', 'zh-TW': '頭像已更新', en: 'Avatar updated', ja: 'アバターを更新しました', ko: '프로필 사진이 업데이트되었습니다', de: 'Avatar aktualisiert', fr: 'Avatar mis à jour', es: 'Avatar actualizado' }));
                                })
                                .catch((err: any) => {
                                  setAvatarUrl(prevAvatar);
                                  onNotify(err?.message || t('operationFailed'), true);
                                });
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
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.updateProfile({ avatarUrl: '' });
                              setAvatarUrl('');
                              onUserUpdated(res.user);
                              window.dispatchEvent(
                                new CustomEvent('starrymail:avatar-changed', {
                                  detail: { userId: user.id, avatarUrl: '' }
                                })
                              );
                              onNotify(tr(lang, { zh: '已移除头像', 'zh-TW': '已移除頭像', en: 'Avatar removed', ja: 'アバターを削除しました', ko: '프로필 사진이 제거되었습니다', de: 'Avatar entfernt', fr: 'Avatar supprimé', es: 'Avatar eliminado' }));
                            } catch (err: any) {
                              onNotify(err?.message || t('operationFailed'), true);
                            }
                          }}
                          className="mt-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          {tr(lang, { zh: '移除头像', 'zh-TW': '移除頭像', en: 'Remove avatar', ja: 'アバターを削除', ko: '프로필 사진 제거', de: 'Avatar entfernen', fr: 'Supprimer l’avatar', es: 'Quitar avatar' })}
                        </button>
                      )}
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
                  {config.noticeEnabled && (config.noticeTitle || config.noticeContent) && (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-5 sm:p-6">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--accent)]">
                          <Sparkles className="h-4 w-4 shrink-0" />
                          <span>
                            {t('noticeBannerPrefix')} · {localizeNoticeTitle(config.noticeTitle, lang)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
                          {localizeNoticeContent(config.noticeContent, lang)}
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
                          </div>
                        )}
                      </div>
                    </div>
                  </form>

                  {/* Independent Security Card (outside profile <form> so Enter never triggers profile save) */}
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {isAdmin
                          ? tr(lang, {
                              zh: '恢复码与两步验证',
                              'zh-TW': '恢復碼與兩步驟驗證',
                              en: 'Recovery Code & 2FA',
                              ja: 'リカバリーコード・二段階認証',
                              ko: '복구 코드 및 2단계 인증',
                              de: 'Wiederherstellungscode & 2FA',
                              fr: 'Code de secours & 2FA',
                              es: 'Código de recuperación y 2FA'
                            })
                          : tr(lang, {
                              zh: '备用邮箱、恢复码与两步验证',
                              'zh-TW': '備用信箱、恢復碼與兩步驟驗證',
                              en: 'Recovery Email, Code & 2FA',
                              ja: '予備メール・リカバリーコード・二段階認証',
                              ko: '복구 이메일, 코드 및 2단계 인증',
                              de: 'Wiederherstellungs-E-Mail, Code & 2FA',
                              fr: 'E-mail de secours, code & 2FA',
                              es: 'Correo de recuperación, código y 2FA'
                            })}
                      </h3>
                      {isAdmin && (
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {tr(lang, {
                            zh: '管理员账号不启用备用邮箱找回，如需重置登录密码请在 Cloudflare 环境变量中修改 ADMIN_PASSWORD。',
                            'zh-TW': '管理員帳號不啟用備用信箱找回，如需重設密碼請於 Cloudflare 環境變數中修改 ADMIN_PASSWORD。',
                            en: 'Recovery email is disabled for admin accounts. Reset via the ADMIN_PASSWORD environment variable in Cloudflare.',
                            ja: '管理者アカウントは予備メールによる再設定に非対応です。Cloudflare の ADMIN_PASSWORD 環境変数で変更してください。',
                            ko: '관리자 계정은 복구 이메일 재설정을 지원하지 않습니다. Cloudflare 환경 변수 ADMIN_PASSWORD에서 변경하세요.',
                            de: 'Wiederherstellungs-E-Mail ist für Admins deaktiviert. Passwort über ADMIN_PASSWORD in Cloudflare zurücksetzen.',
                            fr: 'L’e-mail de secours est désactivé pour les administrateurs. Modifiez ADMIN_PASSWORD dans Cloudflare.',
                            es: 'El correo de recuperación está deshabilitado para administradores. Cambia ADMIN_PASSWORD en Cloudflare.'
                          })}
                        </p>
                      )}
                    </div>
                            {/* Backup recovery email binding */}
                            {!isAdmin && (
                              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5 text-xs">
                                <input
                                  type="email"
                                  value={recoveryEmailInput}
                                  onChange={(e) => setRecoveryEmailInput(e.target.value)}
                                  placeholder={tr(lang, { zh: '备用找回邮箱（需为站外邮箱）', 'zh-TW': '備用找回信箱（需為站外信箱）', en: 'External recovery email', ja: '外部リカバリーメール', ko: '외부 복구 이메일', de: 'Externe Wiederherstellungs-E-Mail', fr: 'E-mail de récupération externe', es: 'Correo de recuperación externo' })}
                                  className="h-8 min-w-[200px] flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] outline-none"
                                />
                                <input
                                  type="password"
                                  value={recoveryEmailPwd}
                                  onChange={(e) => setRecoveryEmailPwd(e.target.value)}
                                  placeholder={t('currentPasswordPlaceholder')}
                                  className="h-8 w-40 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] outline-none"
                                />
                                <button
                                  type="button"
                                  disabled={savingRecoveryEmail}
                                  onClick={async () => {
                                    if (!recoveryEmailPwd.trim()) {
                                      onNotify(t('currentPasswordPlaceholder'), true);
                                      return;
                                    }
                                    setSavingRecoveryEmail(true);
                                    try {
                                      const res = await api.updateRecoveryEmail(recoveryEmailInput.trim(), recoveryEmailPwd);
                                      onUserUpdated({ ...user, recoveryEmail: res.recoveryEmail });
                                      setRecoveryEmailPwd('');
                                      onNotify(tr(lang, { zh: '备用邮箱已保存', 'zh-TW': '備用信箱已儲存', en: 'Recovery email saved', ja: '予備メールを保存しました', ko: '복구 이메일이 저장되었습니다', de: 'Wiederherstellungs-E-Mail gespeichert', fr: 'E-mail de secours enregistré', es: 'Correo de recuperación guardado' }));
                                    } catch (err: any) {
                                      onNotify(err?.message || t('operationFailed'), true);
                                    } finally {
                                      setSavingRecoveryEmail(false);
                                    }
                                  }}
                                  className="h-8 rounded-lg bg-[var(--accent-soft)] px-3 text-xs font-medium text-[var(--accent)] hover:opacity-85 cursor-pointer"
                                >
                                  {t('save')}
                                </button>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {generatedRecoveryCode ? (
                                  <span>
                                    {tr(lang, { zh: '新恢复码（请妥善保存）：', 'zh-TW': '新恢復碼（請妥善保存）：', en: 'New recovery code: ', ja: '新しいリカバリーコード：', ko: '새 복구 코드: ', de: 'Neuer Wiederherstellungscode: ', fr: 'Nouveau code : ', es: 'Nuevo código: ' })}
                                    <code className="ml-1 font-mono font-bold text-[var(--accent)]">
                                      {generatedRecoveryCode}
                                    </code>
                                  </span>
                                ) : (
                                  <span>
                                    {tr(lang, { zh: '老账号可在此生成一次性恢复码，用于忘记密码时自主找回', 'zh-TW': '舊帳號可於此產生一次性恢復碼，用於忘記密碼時自主找回', en: 'Generate a one-time recovery code for password reset', ja: 'パスワード再設定用の一回限りリカバリーコードを生成', ko: '비밀번호 재설정용 일회용 복구 코드 생성', de: 'Einmaligen Wiederherstellungscode zum Passwort-Reset erstellen', fr: 'Générer un code de récupération à usage unique', es: 'Generar un código de recuperación de un solo uso' })}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  const pwd =
                                    (await glassPrompt({
                                      title: tr(lang, {
                                        zh: '验证当前密码',
                                        'zh-TW': '驗證目前密碼',
                                        en: 'Verify Current Password',
                                        ja: '現在のパスワードを確認',
                                        ko: '현재 비밀번호 확인',
                                        de: 'Aktuelles Passwort bestätigen',
                                        fr: 'Vérifier le mot de passe actuel',
                                        es: 'Verificar contraseña actual'
                                      }),
                                      message: tr(lang, {
                                        zh: '为保障账号安全，生成新的一次性恢复码前请先输入当前登录密码。',
                                        'zh-TW': '為保障帳號安全，產生新的一次性恢復碼前請先輸入目前登入密碼。',
                                        en: 'For your security, enter your current password before generating a new recovery code.',
                                        ja: 'セキュリティのため、新しいリカバリーコードを生成する前に現在のパスワードを入力してください。',
                                        ko: '보안을 위해 새 복구 코드를 생성하기 전에 현재 비밀번호를 입력하세요.',
                                        de: 'Bitte geben Sie zur Sicherheit Ihr aktuelles Passwort ein.',
                                        fr: 'Pour votre sécurité, saisissez votre mot de passe actuel.',
                                        es: 'Por seguridad, introduce tu contraseña actual.'
                                      }),
                                      placeholder: t('currentPasswordPlaceholder'),
                                      isPassword: true
                                    })) || '';
                                  if (!pwd.trim()) {
                                    return;
                                  }
                                  try {
                                    const res = await api.generateRecoveryCode(pwd);
                                    setGeneratedRecoveryCode(res.recoveryCode);
                                    const copied = await copyText(res.recoveryCode);
                                    onNotify(
                                      copied
                                        ? `${tr(lang, { zh: '已生成并复制恢复码：', 'zh-TW': '已產生並複製恢復碼：', en: 'Recovery code copied: ', ja: '生成してコピーしました：', ko: '생성 및 복사됨: ', de: 'Kopiert: ', fr: 'Copié : ', es: 'Copiado: ' })}${res.recoveryCode}`
                                        : `${tr(lang, { zh: '已生成恢复码（请手动复制）：', 'zh-TW': '已產生恢復碼（請手動複製）：', en: 'Recovery code generated (copy manually): ', ja: '生成済み（手動コピー）：', ko: '생성됨 (수동 복사): ', de: 'Erstellt (manuell kopieren): ', fr: 'Généré (copie manuelle) : ', es: 'Generado (copia manual): ' })}${res.recoveryCode}`
                                    );
                                  } catch (err: any) {
                                    onNotify(err?.message || t('operationFailed'), true);
                                  }
                                }}
                                className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-85 cursor-pointer"
                              >
                                {generatedRecoveryCode
                                  ? tr(lang, { zh: '重新生成', 'zh-TW': '重新產生', en: 'Regenerate', ja: '再生成', ko: '재생성', de: 'Neu erstellen', fr: 'Régénérer', es: 'Regenerar' })
                                  : tr(lang, { zh: '生成恢复码', 'zh-TW': '產生恢復碼', en: 'Generate Recovery Code', ja: 'リカバリーコード生成', ko: '복구 코드 생성', de: 'Code erstellen', fr: 'Générer le code', es: 'Generar código' })}
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] px-3.5 py-2.5">
                              <div className="text-xs text-[var(--ink-secondary)]">
                                {totpEnabled ? (
                                  <span className="font-medium text-emerald-500">
                                    {tr(lang, { zh: '两步验证 (TOTP) 已开启', 'zh-TW': '兩步驟驗證 (TOTP) 已開啟', en: 'TOTP 2FA Enabled', ja: '二段階認証 (TOTP) 有効', ko: '2단계 인증 (TOTP) 활성화됨', de: 'TOTP-2FA aktiviert', fr: '2FA TOTP activée', es: '2FA TOTP activada' })}
                                  </span>
                                ) : totpSecret ? (
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span>{tr(lang, { zh: '密钥：', 'zh-TW': '金鑰：', en: 'Secret: ', ja: 'シークレット：', ko: '시크릿: ', de: 'Geheimnis: ', fr: 'Clé : ', es: 'Clave: ' })}</span>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const ok = await copyText(totpSecret);
                                          onNotify(
                                            ok
                                              ? tr(lang, { zh: '已复制 TOTP 密钥', 'zh-TW': '已複製 TOTP 金鑰', en: 'TOTP secret copied', ja: 'TOTP シークレットをコピーしました', ko: 'TOTP 시크릿 복사됨', de: 'TOTP-Geheimnis kopiert', fr: 'Clé TOTP copiée', es: 'Clave TOTP copiada' })
                                              : t('operationFailed'),
                                            !ok
                                          );
                                        }}
                                        title={tr(lang, { zh: '点击复制密钥', 'zh-TW': '點擊複製金鑰', en: 'Click to copy secret', ja: 'クリックしてコピー', ko: '클릭하여 복사', de: 'Zum Kopieren klicken', fr: 'Cliquer pour copier', es: 'Clic para copiar' })}
                                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono font-bold text-[var(--accent)] hover:bg-[var(--accent-soft)] break-all cursor-pointer"
                                      >
                                        <span>{totpSecret}</span>
                                        <Copy className="h-3 w-3 shrink-0 opacity-75" />
                                      </button>
                                      {totpOtpAuthLocal && (
                                        <button
                                          type="button"
                                          title={tr(lang, {
                                            zh: '复制标准验证器绑定链接（otpauth://），可用于 Google/微软验证器、1Password、Bitwarden 等支持链接导入的应用',
                                            'zh-TW': '複製標準驗證器綁定連結（otpauth://），可用於 Google/微軟驗證器、1Password、Bitwarden 等應用',
                                            en: 'Copy standard otpauth:// URI for authenticator apps like Google/Microsoft Authenticator, 1Password, or Bitwarden',
                                            ja: 'Google/Microsoft Authenticator、1Password、Bitwarden 向けの標準 otpauth:// リンクをコピー',
                                            ko: 'Google/Microsoft Authenticator, 1Password, Bitwarden용 표준 otpauth:// 링크 복사',
                                            de: 'Standard-otpauth://-Link für Authenticator-Apps kopieren',
                                            fr: 'Copier le lien standard otpauth:// pour votre application d’authentification',
                                            es: 'Copiar el enlace estándar otpauth:// para tu app autenticadora'
                                          })}
                                          onClick={async () => {
                                            const ok = await copyText(totpOtpAuthLocal);
                                            onNotify(
                                              ok
                                                ? tr(lang, { zh: '已复制验证器绑定链接', 'zh-TW': '已複製驗證器綁定連結', en: 'Authenticator link copied', ja: '認証アプリ用リンクをコピーしました', ko: '인증기 연결 링크 복사됨', de: 'Authenticator-Link kopiert', fr: 'Lien d’authentification copié', es: 'Enlace del autenticador copiado' })
                                                : t('operationFailed'),
                                              !ok
                                            );
                                          }}
                                          className="inline-flex items-center gap-1 rounded-md bg-[var(--surface-chip)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                                        >
                                          <Copy className="h-3 w-3 shrink-0" />
                                          <span>
                                            {tr(lang, {
                                              zh: '复制绑定链接',
                                              'zh-TW': '複製綁定連結',
                                              en: 'Copy setup link',
                                              ja: '設定リンクをコピー',
                                              ko: '연결 링크 복사',
                                              de: 'Einrichtungslink kopieren',
                                              fr: 'Copier le lien',
                                              es: 'Copiar enlace'
                                            })}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={totpCode}
                                        onChange={(e) => setTotpCode(e.target.value)}
                                        placeholder={tr(lang, { zh: '输入 6 位动态码...', 'zh-TW': '輸入 6 位動態碼...', en: '6-digit code...', ja: '6桁のコード...', ko: '6자리 코드...', de: '6-stelliger Code...', fr: 'Code à 6 chiffres...', es: 'Código de 6 dígitos...' })}
                                        className="h-7 w-36 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await api.totpEnable(totpCode.trim());
                                            setTotpEnabled(true);
                                            setTotpSecret('');
                                            setTotpOtpAuthLocal('');
                                            setTotpCode('');
                                            onNotify(tr(lang, { zh: '两步验证已开启', 'zh-TW': '兩步驟驗證已開啟', en: '2FA enabled', ja: '二段階認証を有効にしました', ko: '2단계 인증이 활성화되었습니다', de: '2FA aktiviert', fr: '2FA activée', es: '2FA activada' }));
                                          } catch (err: any) {
                                            onNotify(err?.message || t('operationFailed'), true);
                                          }
                                        }}
                                        className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-white cursor-pointer"
                                      >
                                        {tr(lang, { zh: '确认开启', 'zh-TW': '確認開啟', en: 'Enable', ja: '有効化', ko: '활성화', de: 'Aktivieren', fr: 'Activer', es: 'Activar' })}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await api.totpCancel();
                                            setTotpSecret('');
                                            setTotpOtpAuthLocal('');
                                            setTotpCode('');
                                          } catch (err: any) {
                                            onNotify(err?.message || t('operationFailed'), true);
                                          }
                                        }}
                                        className="h-7 rounded-lg bg-[var(--surface-chip)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer"
                                      >
                                        {t('cancel')}
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <span>
                                    {tr(lang, { zh: '为账号绑定 TOTP 动态口令（Google/微软验证器）', 'zh-TW': '為帳號綁定 TOTP 動態口令（Google/微軟驗證器）', en: 'Bind TOTP 2FA Authenticator (Google / Microsoft)', ja: 'TOTP 二段階認証（Google / Microsoft）を設定', ko: 'TOTP 2단계 인증기 연결 (Google / Microsoft)', de: 'TOTP-2FA-Authenticator verbinden', fr: 'Associer un authentificateur TOTP', es: 'Vincular autenticador TOTP 2FA' })}
                                  </span>
                                )}
                              </div>
                              {totpEnabled ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="password"
                                    value={totpDisablePwd}
                                    onChange={(e) => setTotpDisablePwd(e.target.value)}
                                    placeholder={tr(lang, { zh: '密码 / 6 位动态码 / 恢复码', 'zh-TW': '密碼 / 6 位動態碼 / 恢復碼', en: 'Password, 6-digit code, or recovery code', ja: 'パスワード / 6桁コード / 復元コード', ko: '비밀번호 / 6자리 코드 / 복구 코드', de: 'Passwort, 6-stelliger Code oder Wiederherstellungscode', fr: 'Mot de passe, code 6 chiffres ou secours', es: 'Contraseña, código 6 dígitos o recuperación' })}
                                    className="h-7 w-48 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)] outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const val = totpDisablePwd.trim();
                                      if (!val) {
                                        onNotify(tr(lang, { zh: '请输入登录密码、6 位动态码或一次性恢复码以关闭两步验证', 'zh-TW': '請輸入登入密碼、6 位動態碼或一次性恢復碼以關閉兩步驟驗證', en: 'Enter password, 6-digit code, or recovery code to disable 2FA', ja: 'パスワード・6桁コード・リカバリーコードのいずれかを入力してください', ko: '비밀번호, 6자리 코드 또는 복구 코드를 입력하세요', de: 'Passwort, 6-stelliger Code oder Wiederherstellungscode erforderlich', fr: 'Entrez mot de passe, code à 6 chiffres ou code de secours', es: 'Introduce contraseña, código de 6 dígitos o de recuperación' }), true);
                                        return;
                                      }
                                      try {
                                        const isOtp = /^\d{6}$/.test(val);
                                        const isFormattedRec = /^SR-[A-F0-9]{4}-/i.test(val);
                                        const isHexRec = !isFormattedRec && /^[A-F0-9]{8,16}$/i.test(val);
                                        await api.totpDisable(
                                          isOtp
                                            ? { code: val, password: val }
                                            : isFormattedRec
                                            ? { recoveryCode: val }
                                            : isHexRec
                                            ? { recoveryCode: val, password: val }
                                            : { password: val }
                                        );
                                        setTotpEnabled(false);
                                        setTotpDisablePwd('');
                                        onNotify(tr(lang, { zh: '两步验证已关闭', 'zh-TW': '兩步驟驗證已關閉', en: '2FA disabled', ja: '二段階認証を無効にしました', ko: '2단계 인증이 비활성화되었습니다', de: '2FA deaktiviert', fr: '2FA désactivée', es: '2FA desactivada' }));
                                      } catch (err: any) {
                                        onNotify(err?.message || t('operationFailed'), true);
                                      }
                                    }}
                                    className="rounded-lg bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-400 cursor-pointer"
                                  >
                                    {tr(lang, { zh: '关闭 2FA', 'zh-TW': '關閉 2FA', en: 'Disable 2FA', ja: '2FA を無効化', ko: '2FA 끄기', de: '2FA deaktivieren', fr: 'Désactiver 2FA', es: 'Desactivar 2FA' })}
                                  </button>
                                </div>
                              ) : !totpSecret ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await api.totpSetup();
                                      setTotpSecret(res.secret);
                                      setTotpOtpAuthLocal(res.otpauthUrl);
                                      const ok = await copyText(res.secret);
                                      onNotify(
                                        ok
                                          ? tr(lang, { zh: '已生成 TOTP 密钥并复制', 'zh-TW': '已產生 TOTP 金鑰並複製', en: 'TOTP secret copied', ja: 'TOTP シークレットをコピーしました', ko: 'TOTP 시크릿이 복사되었습니다', de: 'TOTP-Geheimnis kopiert', fr: 'Clé TOTP copiée', es: 'Clave TOTP copiada' })
                                          : tr(lang, { zh: '已生成 TOTP 密钥，请手动复制', 'zh-TW': '已產生 TOTP 金鑰，請手動複製', en: 'TOTP secret ready (copy manually)', ja: 'TOTP シークレット生成済み', ko: 'TOTP 시크릿 생성됨', de: 'TOTP-Geheimnis bereit', fr: 'Clé TOTP prête', es: 'Clave TOTP lista' })
                                      );
                                    } catch (err: any) {
                                      onNotify(err?.message || t('operationFailed'), true);
                                    }
                                  }}
                                  className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                                >
                                  {tr(lang, { zh: '开启两步验证', 'zh-TW': '開啟兩步驟驗證', en: 'Setup 2FA', ja: '二段階認証を設定', ko: '2단계 인증 설정', de: '2FA einrichten', fr: 'Configurer 2FA', es: 'Configurar 2FA' })}
                                </button>
                              ) : null}
                            </div>
                  </div>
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
                  <ApiKeysCard isAdmin={isAdmin} onNotify={onNotify} />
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
                      onClick={async () => {
                        const confirmed = await glassConfirm({
                          title: tr(lang, { zh: '下线所有设备', 'zh-TW': '登出所有裝置', en: 'Sign out all devices', ja: '全端末ログアウト', ko: '모든 기기 로그아웃', de: 'Alle Geräte abmelden', fr: 'Tout déconnecter', es: 'Cerrar todas las sesiones' }),
                          message: tr(lang, { zh: '确定强制下线所有设备并退出当前会话吗？', 'zh-TW': '確定強制登出所有裝置並退出目前工作階段嗎？', en: 'Sign out all devices including this session?', ja: 'すべての端末からログアウトしますか？', ko: '현재 세션을 포함한 모든 기기에서 로그아웃할까요?', de: 'Alle Geräte einschließlich dieser Sitzung abmelden?', fr: 'Déconnecter tous les appareils ?', es: '¿Cerrar sesión en todos los dispositivos?' }),
                          danger: true
                        });
                        if (!confirmed) return;
                        try {
                          await api.logoutAllSessions();
                          onNotify(tr(lang, { zh: '已强制下线所有设备', 'zh-TW': '已強制登出所有裝置', en: 'All devices signed out', ja: '全端末からログアウトしました', ko: '모든 기기에서 로그아웃되었습니다', de: 'Alle Geräte abgemeldet', fr: 'Tous les appareils déconnectés', es: 'Sesión cerrada en todos los dispositivos' }));
                          onLogout();
                        } catch (err: any) {
                          onNotify(err?.message || t('operationFailed'), true);
                        }
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-chip)] px-4 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>{tr(lang, { zh: '下线所有设备', 'zh-TW': '登出所有裝置', en: 'Sign out all devices', ja: '全端末ログアウト', ko: '모든 기기 로그아웃', de: 'Alle Geräte abmelden', fr: 'Tout déconnecter', es: 'Cerrar todas las sesiones' })}</span>
                    </button>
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
