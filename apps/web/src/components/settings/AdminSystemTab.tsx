import { useState } from 'react';
import type { TranslateProviderMode, VerifyPolicyMode } from '@starry-mail/shared';
import { Bell, Check, Copy, Globe, Mail, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { getErrorMessage } from '../../lib/errors.ts';
import { api } from '../../lib/api.ts';
import { APP_LANGUAGE_OPTIONS, preloadAllLocales, tr, useI18n } from '../../lib/i18n.tsx';
import { AuditLogsPanel } from '../AuditLogsPanel.tsx';
import { GlassNumberInput } from '../GlassNumberInput.tsx';
import { GlassRangeSlider } from '../GlassRangeSlider.tsx';
import { GlassSelect } from '../GlassSelect.tsx';
import { GlassTextarea } from '../GlassTextarea.tsx';
import { SetupCheckPanel } from '../SetupCheckPanel.tsx';
import { UpdateCheckTab } from './UpdateCheckTab.tsx';
import type { AdminSysCategory, AdminSystemTabProps } from './AdminSystemTab.types.ts';

export type { AdminSysCategory, AdminSystemTabProps };

export function AdminSystemTab(props: AdminSystemTabProps) {
  const { t, lang } = useI18n();
  const [testingTranslate, setTestingTranslate] = useState(false);
  const [testingNotify, setTestingNotify] = useState<'telegram' | 'webhook' | null>(null);
  const [translateTestResult, setTranslateTestResult] = useState<{
    ok: boolean;
    provider?: string;
    latencyMs?: number;
    sample?: string;
    translated?: string;
    fallbackNote?: string;
    error?: string;
  } | null>(null);
  const {
    handleSaveSystemSettings,
    sysCategory,
    setSysCategory,
    saving,
    SettingSwitchRow,
    GlassToggle,
    allowRegister,
    setAllowRegister,
    requireInviteCode,
    setRequireInviteCode,
    allowMintAlias,
    setAllowMintAlias,
    reservedPrefixesText,
    setReservedPrefixesText,
    minEmailPrefix,
    setMinEmailPrefix,
    config,
    adminConfigLoading = false,
    domainsText,
    setDomainsText,
    retentionDays,
    setRetentionDays,
    auditRetentionDays,
    setAuditRetentionDays,
    showBrevoDiagnostics,
    setShowBrevoDiagnostics,
    checkingBrevo,
    setCheckingBrevo,
    brevoKeysText,
    setBrevoKeysText,
    clearBrevoKeys,
    setClearBrevoKeys,
    resendApiKeyInput,
    setResendApiKeyInput,
    clearResendKey,
    setClearResendKey,
    brevoDiagnostics,
    setBrevoDiagnostics,
    onNotify,
    allowCatchAll,
    setAllowCatchAll,
    receiveEnabled,
    setReceiveEnabled,
    sendEnabled,
    setSendEnabled,
    internalDirectSend,
    setInternalDirectSend,
    globalBanSendersText,
    setGlobalBanSendersText,
    otpAutoExtract,
    setOtpAutoExtract,
    workersAiOtpEnabled,
    setWorkersAiOtpEnabled,
    autoTranslate,
    setAutoTranslate,
    translateProvider,
    setTranslateProvider,
    translateOpenaiBaseUrl,
    setTranslateOpenaiBaseUrl,
    translateOpenaiModel,
    setTranslateOpenaiModel,
    translateOpenaiApiKey,
    setTranslateOpenaiApiKey,
    clearTranslateOpenaiKey,
    setClearTranslateOpenaiKey,
    translateDeeplApiKey,
    setTranslateDeeplApiKey,
    clearTranslateDeeplKey,
    setClearTranslateDeeplKey,
    registerVerify,
    setRegisterVerify,
    registerVerifyCount,
    setRegisterVerifyCount,
    loginVerify,
    setLoginVerify,
    loginVerifyCount,
    setLoginVerifyCount,
    addVerify,
    setAddVerify,
    addVerifyCount,
    setAddVerifyCount,
    turnstileSiteKey,
    setTurnstileSiteKey,
    turnstileSecretKey,
    setTurnstileSecretKey,
    clearTurnstileSecret,
    setClearTurnstileSecret,
    tgBotEnabled,
    setTgBotEnabled,
    tgBotToken,
    setTgBotToken,
    clearTgBotToken,
    setClearTgBotToken,
    tgChatId,
    setTgChatId,
    customWebhookEnabled,
    setCustomWebhookEnabled,
    customWebhookUrl,
    setCustomWebhookUrl,
    customWebhookSecret,
    setCustomWebhookSecret,
    clearCustomWebhookSecret,
    setClearCustomWebhookSecret,
    forwardEnabled,
    setForwardEnabled,
    forwardEmailsText,
    setForwardEmailsText,
    forwardRuleMode,
    setForwardRuleMode,
    forwardRuleEmailsText,
    setForwardRuleEmailsText,
    siteName,
    setSiteName,
    handleChangeLanguage,
    defaultTheme,
    setDefaultTheme,
    noticeEnabled,
    setNoticeEnabled,
    noticeTitle,
    setNoticeTitle,
    noticeContent,
    setNoticeContent,
    noticeSpeed,
    setNoticeSpeed,
    auditLogs,
    auditLoading,
    handleRefreshAuditLogs,
    onAuditMutatingChange,
    setAuditLogs,
    onCopyText,
    testSendTo,
    setTestSendTo,
    sendingTest,
    setSendingTest,
    aliases,
    user,
    webhookFullUrl,
    setCopiedHook,
    copiedHook,
    blockExternalImagesPref,
    setBlockExternalImagesPref
  } = props;
  return (
    <>
            <form onSubmit={handleSaveSystemSettings} className="space-y-5">
              {/* Top Category Pill Bar + Save Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-subtle)] p-1">
                  {(
                    [
                      { id: 'access', label: tr(lang, { zh: '基础与注册', 'zh-TW': '基礎與註冊', en: 'General & Reg', ja: '基本と登録', ko: '기본 및 가입', de: 'Basis & Reg.', fr: 'Base & inscr.', es: 'Base y reg.' }), icon: SlidersHorizontal },
                      { id: 'storage', label: tr(lang, { zh: '域名与存储', 'zh-TW': '網域與儲存', en: 'Domains & Storage', ja: 'ドメインと保存', ko: '도메인 및 저장소', de: 'Domains & Speicher', fr: 'Domaines & stockage', es: 'Dominios y almacenamiento' }), icon: Globe },
                      { id: 'mail', label: tr(lang, { zh: '邮件与 AI', 'zh-TW': '郵件與 AI', en: 'Mail & AI', ja: 'メールと AI', ko: '메일 및 AI', de: 'Mail & KI', fr: 'Mail & IA', es: 'Correo e IA' }), icon: Mail },
                      { id: 'notify', label: tr(lang, { zh: '推送与转发', 'zh-TW': '推送與轉發', en: 'Notifications', ja: '通知と転送', ko: '알림 및 전달', de: 'Benachrichtigungen', fr: 'Notifications', es: 'Notificaciones' }), icon: Bell },
                      { id: 'security', label: tr(lang, { zh: '安全与日志', 'zh-TW': '安全與日誌', en: 'Security & Logs', ja: 'セキュリティとログ', ko: '보안 및 로그', de: 'Sicherheit & Logs', fr: 'Sécurité & journaux', es: 'Seguridad y logs' }), icon: ShieldCheck },
                      { id: 'custom', label: tr(lang, { zh: '站点与更新', 'zh-TW': '站點與更新', en: 'Site & Updates', ja: 'サイトと更新', ko: '사이트 및 업데이트', de: 'Website & Updates', fr: 'Site & mises à jour', es: 'Sitio y actualizaciones' }), icon: Sparkles }
                    ] as const
                  ).map((cat) => {
                    const IconComp = cat.icon;
                    const active = sysCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSysCategory(cat.id)}
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] whitespace-nowrap transition cursor-pointer ${
                          active
                            ? 'bg-[var(--glass-selected)] font-semibold text-[var(--accent)] shadow-sm'
                            : 'font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                        }`}
                      >
                        <IconComp className="h-3.5 w-3.5 shrink-0" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1. 注册与账号 */}
              {sysCategory === 'access' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '注册与账号策略', 'zh-TW': '註冊與帳號策略', en: 'Registration & Account Policy', ja: '登録とアカウントポリシー', ko: '가입 및 계정 정책', de: 'Registrierungs- & Kontorichtlinie', fr: 'Politique d’inscription et de compte', es: 'Política de registro y cuentas' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '控制是否开放注册、是否要求邀请码以及副邮箱创建权限', 'zh-TW': '控制是否開放註冊、是否要求邀請碼以及副信箱建立權限', en: 'Control open sign-ups, invite code requirements, and secondary address permissions', ja: '新規登録の開放、招待コードの必須設定、サブアドレス作成権限を管理', ko: '회원가입 허용, 초대 코드 필수 여부 및 보조 이메일 생성 권한을 제어합니다', de: 'Steuern Sie Registrierung, Einladungscodes und Sekundäradressen', fr: 'Contrôlez les inscriptions, codes d’invitation et adresses secondaires', es: 'Controle el registro abierto, códigos de invitación y correos secundarios' })}
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <SettingSwitchRow
                        title={t('allowRegisterTitle')}
                        desc={t('allowRegisterDesc')}
                        checked={allowRegister}
                        onChange={setAllowRegister}
                      />
                      <SettingSwitchRow
                        title={t('requireInviteTitle')}
                        desc={t('requireInviteDesc')}
                        checked={requireInviteCode}
                        onChange={setRequireInviteCode}
                      />
                      <SettingSwitchRow
                        title={t('multiAliasTitle')}
                        desc={t('multiAliasDesc')}
                        checked={allowMintAlias}
                        onChange={setAllowMintAlias}
                      />
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '邮箱前缀规则', 'zh-TW': '信箱前綴規則', en: 'Email Prefix Rules', ja: 'メールプレフィックス規約', ko: '이메일 접두사 규칙', de: 'Präfixregeln', fr: 'Règles de préfixe', es: 'Reglas de prefijo' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '限制系统保留字和用户注册/创建副邮箱的最短前缀长度', 'zh-TW': '限制系統保留字和使用者註冊/建立副信箱的最短前綴長度', en: 'Restrict reserved local-part names and enforce minimum prefix length', ja: '予約済みワードと最小文字数制限を設定します', ko: '시스템 예약어와 최소 접두사 길이를 제한합니다', de: 'Reservierte Namen und Mindestlänge für Präfixe festlegen', fr: 'Restreindre les noms réservés et la longueur minimale du préfixe', es: 'Restringir nombres reservados y la longitud mínima del prefijo' })}
                      </p>
                    </div>
                    <div className="grid gap-4 border-t border-[var(--hairline-soft)] pt-4 sm:grid-cols-[minmax(0,1fr)_240px] text-[13px]">
                      <div>
                        <label className="mb-1.5 block whitespace-nowrap font-medium text-[var(--ink)]">{t('reservedPrefixesLabel')}</label>
                        <input
                          type="text"
                          value={reservedPrefixesText}
                          onChange={(e) => setReservedPrefixesText(e.target.value)}
                          placeholder="admin, root, postmaster, abuse, support"
                          className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block whitespace-nowrap font-medium text-[var(--ink)]">{t('minEmailPrefixLabel')}</label>
                        <GlassNumberInput
                          min={1}
                          max={32}
                          value={minEmailPrefix}
                          ariaLabel={t('minEmailPrefixLabel')}
                          onChange={(val) => setMinEmailPrefix(Math.max(1, Math.min(32, Number(val) || 1)))}
                          className="w-full"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. 域名与存储 */}
              {sysCategory === 'storage' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '存储引擎状态', 'zh-TW': '儲存引擎狀態', en: 'Storage Engine Status', ja: 'ストレージエンジン状態', ko: '스토리지 엔진 상태', de: 'Speicher-Engine-Status', fr: 'État du moteur de stockage', es: 'Estado del motor de almacenamiento' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: 'D1 始终作为主数据库运行；挂载 R2 后邮件附件自动走高速对象存储', 'zh-TW': 'D1 始終作為主資料庫運行；掛載 R2 後郵件附件自動走高速物件儲存', en: 'D1 runs as the primary database; once R2 is bound, attachments stream via object storage', ja: 'D1 が主データベースとして稼働し、R2 連携時は添付ファイルを高速オブジェクトストレージに保存します', ko: 'D1은 기본 데이터베이스로 작동하며 R2 연결 시 첨부파일이 고속 객체 스토리지로 처리됩니다', de: 'D1 läuft als Hauptdatenbank; mit gebundenem R2 werden Anhänge über Objektspeicher gestreamt', fr: 'D1 sert de base principale ; avec R2 lié, les pièces jointes utilisent le stockage objet', es: 'D1 funciona como base principal; con R2 vinculado, los adjuntos usan almacenamiento de objetos' })}
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <div className="flex min-h-[64px] items-center justify-between gap-4 py-3 text-[13px]">
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--ink)]">
                            {tr(lang, { zh: 'D1 主数据库', 'zh-TW': 'D1 主資料庫', en: 'D1 Primary Database', ja: 'D1 プライマリ DB', ko: 'D1 기본 데이터베이스', de: 'D1-Hauptdatenbank', fr: 'Base principale D1', es: 'Base principal D1' })}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                            {tr(lang, {
                              zh: '承载邮件内容、账号、副邮箱、系统设置、规则、模板与安全日志；未挂 R2 时兼作 ≤700KB 小附件兜底',
                              'zh-TW': '承載郵件內容、帳號、副信箱、系統設定、規則、範本與安全日誌；未掛 R2 時兼作 ≤700KB 小附件兜底',
                              en: 'Stores messages, accounts, aliases, settings, rules, templates, and audit logs (plus ≤700KB attachment fallback when R2 is absent)',
                              ja: 'メール本文・アカウント・サブアドレス・設定・ルール・テンプレート・監査ログを保存（R2 未設定時は 700KB 以下の添付も保持）',
                              ko: '메일, 계정, 보조 이메일, 설정, 규칙, 템플릿 및 보안 로그 저장 (R2 미연결 시 700KB 이하 첨부파일 백업 포함)',
                              de: 'Speichert E-Mails, Konten, Aliase, Regeln, Vorlagen und Logs (sowie ≤700KB Anhänge ohne R2)',
                              fr: 'Stocke e-mails, comptes, alias, règles, modèles et journaux (et pièces jointes ≤700 Ko sans R2)',
                              es: 'Almacena correos, cuentas, alias, reglas, plantillas y registros (y adjuntos ≤700 KB sin R2)'
                            })}
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--emerald-soft)] px-3 py-1 text-xs font-semibold text-[var(--emerald)]">
                          <span className="h-2 w-2 rounded-full bg-[var(--emerald)]" />
                          <span>{tr(lang, { zh: '在线运行', 'zh-TW': '線上運行', en: 'Online', ja: '稼働中', ko: '온라인', de: 'Online', fr: 'En ligne', es: 'En línea' })}</span>
                        </span>
                      </div>

                      <div className="flex min-h-[64px] items-center justify-between gap-4 py-3 text-[13px]">
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--ink)]">
                            {tr(lang, { zh: 'R2 对象存储', 'zh-TW': 'R2 物件儲存', en: 'R2 Object Storage', ja: 'R2 オブジェクトストレージ', ko: 'R2 객체 스토리지', de: 'R2-Objektspeicher', fr: 'Stockage objet R2', es: 'Almacenamiento R2' })}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                            {config.hasR2Storage
                              ? tr(lang, {
                                  zh: '邮件附件二进制高速流式读写与预览（主附件存储）',
                                  'zh-TW': '郵件附件二進位高速串流讀寫與預覽（主附件儲存）',
                                  en: 'High-speed binary attachment streaming & preview (primary attachment store)',
                                  ja: '添付ファイルの高速バイナリストリーミング・プレビュー（メイン保存先）',
                                  ko: '첨부파일 고속 바이너리 스트리밍 및 미리보기 (기본 저장소)',
                                  de: 'Schnelles Streaming und Vorschau für E-Mail-Anhänge (Hauptspeicher)',
                                  fr: 'Lecture/écriture binaire rapide et aperçu des pièces jointes (stockage principal)',
                                  es: 'Lectura/escritura rápida y vista previa de adjuntos (almacenamiento principal)'
                                })
                              : tr(lang, {
                                  zh: '未检测到 R2 绑定，当前已自动回退到 D1 小附件兼容模式（单附件上限 700KB）',
                                  'zh-TW': '未偵測到 R2 綁定，目前已自動退回 D1 小附件相容模式（單附件上限 700KB）',
                                  en: 'No R2 binding detected; using D1 compatibility mode (700KB max per file)',
                                  ja: 'R2 バインディングが未検出のため D1 互換モードで動作中（1ファイル上限 700KB）',
                                  ko: 'R2 바인딩이 감지되지 않아 D1 호환 모드로 작동 중 (파일당 최대 700KB)',
                                  de: 'Keine R2-Bindung erkannt; D1-Kompatibilitätsmodus aktiv (max. 700 KB)',
                                  fr: 'Aucune liaison R2 détectée ; mode D1 actif (700 Ko max par fichier)',
                                  es: 'No se detectó enlace R2; modo compatible D1 activo (máx. 700 KB)'
                                })}
                          </div>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                            config.hasR2Storage
                              ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                              : 'bg-[var(--amber-soft)] text-[var(--amber)]'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              config.hasR2Storage ? 'bg-[var(--emerald)]' : 'bg-[var(--amber)]'
                            }`}
                          />
                          <span>{config.hasR2Storage ? t('r2StorageActive') : t('r2StorageFallback')}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '多域名配置与回收站', 'zh-TW': '多網域設定與回收站', en: 'Domains & Trash Retention', ja: 'ドメイン設定とゴミ箱保持', ko: '다중 도메인 및 휴지통', de: 'Domains & Papierkorb', fr: 'Domaines & corbeille', es: 'Dominios y papelera' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '支持添加多个不同后缀的邮箱域名，并设置回收站自动清理周期', 'zh-TW': '支援新增多個不同後綴的信箱網域，並設定回收站自動清理週期', en: 'Configure multiple mailbox domains and automatic trash cleanup retention', ja: '複数のメールドメイン追加とゴミ箱の自動削除日数を設定します', ko: '여러 이메일 도메인 추가 및 휴지통 자동 삭제 주기를 설정합니다', de: 'Mehrere E-Mail-Domains und automatische Papierkorb-Bereinigung festlegen', fr: 'Configurer plusieurs domaines et le délai de nettoyage de la corbeille', es: 'Configurar múltiples dominios y limpieza automática de papelera' })}
                      </p>
                    </div>
                    <div className="space-y-4 border-t border-[var(--hairline-soft)] pt-4 text-[13px]">
                      <div>
                        <label className="mb-1.5 block font-medium text-[var(--ink)]">{t('domainsLabel')}</label>
                        <input
                          type="text"
                          value={domainsText}
                          onChange={(e) => setDomainsText(e.target.value)}
                          placeholder="example.com, example.xyz, example.top"
                          className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      <div className="flex min-h-[56px] items-center justify-between gap-4 border-t border-[var(--hairline-soft)] pt-3">
                        <div>
                          <div className="font-medium text-[var(--ink)]">{t('autoCleanTitle')}</div>
                          <div className="text-xs text-[var(--ink-muted)]">{t('autoCleanDesc')}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <GlassNumberInput
                            min={1}
                            max={365}
                            value={retentionDays}
                            ariaLabel={t('autoCleanTitle')}
                            onChange={(val) => setRetentionDays(Math.max(1, Math.min(365, Number(val) || 1)))}
                            className="w-32"
                          />
                          <span className="text-[var(--ink-muted)]">{t('daysUnit')}</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--hairline-soft)] bg-[var(--surface-input)] p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="font-medium text-[var(--ink)]">
                            {tr(lang, {
                              zh: '安全审计日志保留天数',
                              'zh-TW': '安全稽核日誌保留天數',
                              en: 'Audit Log Retention (Days)',
                              ja: '監査ログ保持日数',
                              ko: '감사 로그 보관 일수',
                              de: 'Audit-Log-Aufbewahrung (Tage)',
                              fr: 'Rétention des journaux d’audit (jours)',
                              es: 'Retención de registros de auditoría (días)'
                            })}
                          </div>
                          <div className="text-xs text-[var(--ink-muted)]">
                            {tr(lang, {
                              zh: '超过设定天数的安全操作日志将在每日定时任务中自动清理（默认 7 天）',
                              'zh-TW': '超過設定天數的安全操作日誌將在每日排程任務中自動清理（預設 7 天）',
                              en: 'Audit logs older than this will be purged automatically by daily cron (default 7 days)',
                              ja: '設定日数を超えた監査ログは毎日の定期タスクで自動削除されます（既定 7 日）',
                              ko: '설정된 일수를 초과한 감사 로그는 매일 예약 작업에서 자동 정리됩니다(기본 7일)',
                              de: 'Ältere Audit-Logs werden täglich per Cron bereinigt (Standard: 7 Tage)',
                              fr: 'Les journaux plus anciens sont purgés automatiquement chaque jour (par défaut 7 jours)',
                              es: 'Los registros más antiguos se purgan automáticamente cada día (7 días por defecto)'
                            })}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <GlassNumberInput
                            min={1}
                            max={365}
                            value={auditRetentionDays}
                            ariaLabel={tr(lang, {
                              zh: '安全审计日志保留天数',
                              'zh-TW': '安全稽核日誌保留天數',
                              en: 'Audit Log Retention (Days)',
                              ja: '監査ログ保持日数',
                              ko: '감사 로그 보관 일수',
                              de: 'Audit-Log-Aufbewahrung (Tage)',
                              fr: 'Rétention des journaux d’audit (jours)',
                              es: 'Retención de registros de auditoría (días)'
                            })}
                            onChange={(val) => setAuditRetentionDays(Math.max(1, Math.min(365, Number(val) || 1)))}
                            className="w-32"
                          />
                          <span className="text-[var(--ink-muted)]">{t('daysUnit')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. 发信与收信 */}
              {sysCategory === 'mail' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                          {tr(lang, { zh: 'Brevo 发信引擎', 'zh-TW': 'Brevo 寄信引擎', en: 'Brevo Delivery Engine', ja: 'Brevo 送信エンジン', ko: 'Brevo 발송 엔진', de: 'Brevo-Versand-Engine', fr: 'Moteur d’envoi Brevo', es: 'Motor de envío Brevo' })}
                        </h3>
                        <p className="mt-0.5 text-xs font-mono text-[var(--ink-muted)]">
                          {t('brevoKeysConfigured', { count: config.brevoKeyCount })} {config.brevoKeysMasked.join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {showBrevoDiagnostics && (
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
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, t('operationFailed')), true);
                              } finally {
                                setCheckingBrevo(false);
                              }
                            }}
                            className="liquid-pill h-8.5 rounded-full px-3.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] cursor-pointer"
                          >
                            {checkingBrevo
                              ? t('brevoCheckingText')
                              : tr(lang, { zh: '重新检测', 'zh-TW': '重新檢測', en: 'Re-check', ja: '再チェック', ko: '다시 확인', de: 'Erneut prüfen', fr: 'Revérifier', es: 'Reverificar' })}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (showBrevoDiagnostics) {
                              setShowBrevoDiagnostics(false);
                              return;
                            }
                            setShowBrevoDiagnostics(true);
                            const hasCustomInput = brevoKeysText.trim().length > 0;
                            if (!hasCustomInput && brevoDiagnostics.length > 0) {
                              return;
                            }
                            setCheckingBrevo(true);
                            try {
                              const keysInput = brevoKeysText
                                .split(/[\n,;]+/)
                                .map((s) => s.trim())
                                .filter(Boolean);
                              const res = await api.adminCheckBrevoKeys(keysInput);
                              setBrevoDiagnostics(res.diagnostics);
                            } catch (err: unknown) {
                              onNotify(getErrorMessage(err, t('operationFailed')), true);
                            } finally {
                              setCheckingBrevo(false);
                            }
                          }}
                          className={`liquid-pill h-8.5 rounded-full px-4 text-xs font-semibold cursor-pointer ${
                            showBrevoDiagnostics
                              ? 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                              : 'text-[var(--accent)] hover:bg-[var(--glass-hover)]'
                          }`}
                        >
                          {showBrevoDiagnostics
                            ? tr(lang, { zh: '收起检测结果', 'zh-TW': '收起檢測結果', en: 'Hide results', ja: '結果を閉じる', ko: '결과 닫기', de: 'Ergebnisse ausblenden', fr: 'Masquer les résultats', es: 'Ocultar resultados' })
                            : t('checkBrevoKeysBtn')}
                        </button>
                      </div>
                    </div>

                    <GlassTextarea
                      rows={2}
                      value={brevoKeysText}
                      onChange={(e) => {
                        setBrevoKeysText(e.target.value);
                        if (e.target.value.trim()) setClearBrevoKeys(false);
                      }}
                      placeholder={
                        clearBrevoKeys
                          ? tr(lang, { zh: '保存后将清空已配置的 Brevo API Key', 'zh-TW': '儲存後將清空已設定的 Brevo API Key', en: 'Existing Brevo keys will be cleared on save', ja: '保存時に既存 Brevo キーを削除します', ko: '저장 시 기존 Brevo 키가 삭제됩니다', de: 'Bestehende Keys werden beim Speichern gelöscht', fr: 'Les clés existantes seront effacées à l’enregistrement', es: 'Las claves existentes se borrarán al guardar' })
                          : t('brevoKeysPlaceholder')
                      }
                      className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                    {config.hasBrevoApiKey && !brevoKeysText.trim() && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setClearBrevoKeys(!clearBrevoKeys)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                            clearBrevoKeys
                              ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              : 'bg-[var(--surface-chip)] text-[var(--ink-muted)] hover:text-[var(--danger)]'
                          }`}
                        >
                          {clearBrevoKeys
                            ? tr(lang, { zh: '取消清空（保存后将清空 Brevo Key）', 'zh-TW': '取消清空', en: 'Undo clear', ja: '削除を取り消す', ko: '초기화 취소', de: 'Löschen abbrechen', fr: 'Annuler l’effacement', es: 'Cancelar borrado' })
                            : tr(lang, { zh: '清空已配置的 Brevo Key', 'zh-TW': '清空已設定的 Brevo Key', en: 'Clear configured Brevo keys', ja: '設定済み Brevo キーをクリア', ko: '설정된 Brevo 키 지우기', de: 'Brevo-Keys löschen', fr: 'Effacer les clés Brevo', es: 'Borrar claves Brevo' })}
                        </button>
                      </div>
                    )}

                    {/* Resend Fallback Provider */}
                    <div className="mt-3 rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-input)] p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[13px] font-semibold text-[var(--ink)]">
                          {tr(lang, {
                            zh: 'Resend 备用发信通道（可选）',
                            'zh-TW': 'Resend 備用發信通道（可選）',
                            en: 'Resend Fallback Provider (Optional)',
                            ja: 'Resend 予備送信プロバイダー（任意）',
                            ko: 'Resend 예비 발송 채널(선택)',
                            de: 'Resend-Fallback-Anbieter (Optional)',
                            fr: 'Fournisseur de secours Resend (Optionnel)',
                            es: 'Proveedor de respaldo Resend (Opcional)'
                          })}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                              clearResendKey
                                ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                : config.hasResendApiKey
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-[var(--glass-hover)] text-[var(--ink-muted)]'
                            }`}
                          >
                            {clearResendKey
                              ? tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })
                              : config.hasResendApiKey
                              ? tr(lang, { zh: `已配置 (${config.resendKeyMasked || '•••'})`, 'zh-TW': `已設定 (${config.resendKeyMasked || '•••'})`, en: `Configured (${config.resendKeyMasked || '•••'})`, ja: `設定済み (${config.resendKeyMasked || '•••'})`, ko: `설정됨 (${config.resendKeyMasked || '•••'})`, de: `Konfiguriert (${config.resendKeyMasked || '•••'})`, fr: `Configuré (${config.resendKeyMasked || '•••'})`, es: `Configurado (${config.resendKeyMasked || '•••'})` })
                              : tr(lang, { zh: '未配置', 'zh-TW': '未設定', en: 'Not configured', ja: '未設定', ko: '미설정', de: 'Nicht konfiguriert', fr: 'Non configuré', es: 'No configurado' })}
                          </span>
                          {config.hasResendApiKey && !resendApiKeyInput.trim() && (
                            <button
                              type="button"
                              onClick={() => setClearResendKey(!clearResendKey)}
                              className="rounded-full bg-[var(--surface-chip)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)] cursor-pointer"
                            >
                              {clearResendKey
                                ? t('cancel')
                                : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="password"
                        value={resendApiKeyInput}
                        onChange={(e) => {
                          setResendApiKeyInput(e.target.value);
                          if (e.target.value.trim()) setClearResendKey(false);
                        }}
                        placeholder={tr(lang, {
                          zh: '留空保留现有密钥，输入 re_... 可更新（Brevo 失败时自动切换）',
                          'zh-TW': '留空保留現有金鑰，輸入 re_... 可更新（Brevo 失敗時自動切換）',
                          en: 'Leave blank to keep existing key, or paste re_... (auto-failover when Brevo fails)',
                          ja: '空欄で既存キーを維持、re_... 入力で更新（Brevo 障害時に自動切替）',
                          ko: '비워두면 기존 키 유지, re_... 입력 시 업데이트(Brevo 실패 시 자동 전환)',
                          de: 'Leer lassen, um bestehenden Key zu behalten, oder re_... eingeben',
                          fr: 'Laisser vide pour conserver la clé existante ou saisir re_...',
                          es: 'Dejar vacío para conservar la clave actual o pegar re_...'
                        })}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-chip)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    {showBrevoDiagnostics && (
                      <div className="rounded-2xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                            {checkingBrevo && brevoDiagnostics.length === 0
                              ? t('brevoCheckingText')
                              : `${tr(lang, { zh: 'Key 状态与额度检测', 'zh-TW': 'Key 狀態與額度檢測', en: 'Key Status & Quota Check', ja: 'Key ステータスと残高チェック', ko: 'Key 상태 및 할당량 확인', de: 'Key-Status & Kontingent', fr: 'État et quota des clés', es: 'Estado y cuota de claves' })} (${brevoDiagnostics.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowBrevoDiagnostics(false)}
                            aria-label={tr(lang, { zh: '关闭检测结果', 'zh-TW': '關閉檢測結果', en: 'Close diagnostics', ja: '診断結果を閉じる', ko: '진단 결과 닫기', de: 'Diagnose schließen', fr: 'Fermer le diagnostic', es: 'Cerrar diagnóstico' })}
                            className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {checkingBrevo && brevoDiagnostics.length === 0 ? (
                          <div className="py-3 text-center text-xs text-[var(--ink-muted)]">
                            {tr(lang, { zh: '正在并发校验 Brevo API Key...', 'zh-TW': '正在並發校驗 Brevo API Key...', en: 'Validating Brevo API keys concurrently...', ja: 'Brevo API Key を並列検証中...', ko: 'Brevo API Key를 병렬로 확인 중...', de: 'Brevo-API-Schlüssel werden geprüft...', fr: 'Validation des clés API Brevo en cours...', es: 'Validando claves API de Brevo...' })}
                          </div>
                        ) : (
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {brevoDiagnostics.map((d, idx: number) => {
                            const keyId = `${d.maskedKey}-${idx}`;
                            const quotaWord = tr(lang, { zh: '额度', 'zh-TW': '額度', en: 'Quota', ja: '残高', ko: '잔여량', de: 'Kontingent', fr: 'Quota', es: 'Cuota' });
                            return (
                              <div
                                key={keyId}
                                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                                  d.valid
                                    ? 'border-[var(--emerald)]/30 bg-[var(--emerald-soft)] text-[var(--ink)]'
                                    : 'border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[var(--danger)]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 font-mono font-semibold">
                                  <span className="min-w-0 break-all">{d.maskedKey}</span>
                                  <span>{d.valid ? 'OK' : 'ERROR'}</span>
                                </div>
                                <div className="mt-1 text-[11.5px] opacity-85">
                                  {d.valid
                                    ? `${d.accountEmail || ''} · ${d.planType || 'free'}${typeof d.creditsRemaining === 'number' ? ` · ${quotaWord} ${d.creditsRemaining}` : ''}`
                                    : d.error}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--surface-chip)] p-3.5">
                      <span className="text-[13px] font-semibold text-[var(--ink)]">{t('brevoTestSendTitle')}</span>
                      <input
                        type="email"
                        value={testSendTo}
                        onChange={(e) => setTestSendTo(e.target.value)}
                        placeholder={t('brevoTestToPlaceholder')}
                        className="h-9 min-w-[220px] flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        disabled={sendingTest || !testSendTo.trim()}
                        onClick={async () => {
                          setSendingTest(true);
                          try {
                            await api.adminSendBrevoTest(aliases[0]?.address || user.email, testSendTo.trim());
                            onNotify(t('testMailSentNotify'));
                          } catch (err: unknown) {
                            onNotify(getErrorMessage(err, t('operationFailed')), true);
                          } finally {
                            setSendingTest(false);
                          }
                        }}
                        className="inline-flex h-9 items-center rounded-full bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                      >
                        {t('sendTestMailBtn')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-chip)] p-4 text-[13px]">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)]">{t('brevoWebhookTitle')}</div>
                        <div className="mt-1 font-mono text-xs text-[var(--ink-muted)] break-all">{webhookFullUrl}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onCopyText(webhookFullUrl, t('copiedWebhookNotify'));
                          setCopiedHook(true);
                          window.setTimeout(() => setCopiedHook(false), 1200);
                        }}
                        className="inline-flex h-8.5 shrink-0 items-center gap-1.5 rounded-full bg-[var(--glass-strong)] px-3.5 text-xs font-semibold text-[var(--accent)] cursor-pointer"
                      >
                        {copiedHook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{t('copy')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '收发通道与阅读策略', 'zh-TW': '收發通道與閱讀策略', en: 'Mail Channels & Reading Policy', ja: '送受信チャネルと閲覧ポリシー', ko: '송수신 채널 및 읽기 정책', de: 'Versandkanäle & Leseregeln', fr: 'Canaux & politique de lecture', es: 'Canales y política de lectura' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '统一控制全局收发信、通配收信、外链图片与验证码/翻译能力', 'zh-TW': '統一控制全域收發信、萬用收信、外鏈圖片與驗證碼/翻譯能力', en: 'Manage global inbound/outbound mail, catch-all routing, remote images, OTP, and translation', ja: '送受信、キャッチオール、外部画像ブロック、認証コード抽出・翻訳を一括設定', ko: '전체 송수신, 캐치올, 외부 이미지 차단, 인증 코드 추출 및 번역을 통합 제어합니다', de: 'Empfang, Versand, Catch-all, externe Bilder, OTP und Übersetzung global steuern', fr: 'Contrôler réception, envoi, catch-all, images externes, OTP et traduction', es: 'Controlar envío, recepción, catch-all, imágenes externas, códigos y traducción' })}
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--hairline-soft)] border-t border-[var(--hairline-soft)]">
                      <SettingSwitchRow
                        title={tr(lang, { zh: '拦截外链图片', 'zh-TW': '攔截外鏈圖片', en: 'Block external images', ja: '外部画像をブロック', ko: '외부 이미지 차단', de: 'Externe Bilder blockieren', fr: 'Bloquer les images externes', es: 'Bloquear imágenes externas' })}
                        desc={tr(lang, { zh: '关闭后收件会直接显示对方邮件内的图片', 'zh-TW': '關閉後收件會直接顯示對方郵件內的圖片', en: 'When turned off, remote images inside incoming emails render automatically', ja: 'オフにすると受信メール内の外部画像が自動的に表示されます', ko: '끄면 수신 메일의 외부 이미지가 바로 표시됩니다', de: 'Deaktiviert werden externe Bilder in empfangenen E-Mails direkt angezeigt', fr: 'Désactivé, les images distantes s’affichent directement', es: 'Desactivado, las imágenes externas se muestran directamente' })}
                        checked={blockExternalImagesPref}
                        onChange={(next: boolean) => {
                          setBlockExternalImagesPref(next);
                          localStorage.setItem(
                            user?.id ? `starrymail.blockExternalImages.${user.id}` : 'starrymail.blockExternalImages',
                            String(next)
                          );
                          window.dispatchEvent(
                            new CustomEvent('starrymail:block-images-changed', {
                              detail: { userId: user?.id, blocked: next }
                            })
                          );
                          onNotify(t('settingSuccess'));
                        }}
                      />
                      <SettingSwitchRow
                        title={t('receiveEnabledTitle')}
                        desc={t('receiveEnabledDesc')}
                        checked={receiveEnabled}
                        onChange={setReceiveEnabled}
                      />
                      <SettingSwitchRow
                        title={t('sendEnabledTitle')}
                        desc={t('sendEnabledDesc')}
                        checked={sendEnabled}
                        onChange={setSendEnabled}
                      />
                      <SettingSwitchRow
                        title={t('allowCatchAllTitle')}
                        desc={t('allowCatchAllDesc')}
                        checked={allowCatchAll}
                        onChange={setAllowCatchAll}
                      />
                      <SettingSwitchRow
                        title={t('internalDirectSendTitle')}
                        desc={t('internalDirectSendDesc')}
                        checked={internalDirectSend}
                        onChange={setInternalDirectSend}
                      />
                      <SettingSwitchRow
                        title={t('otpExtractTitle')}
                        desc={t('otpExtractDesc')}
                        checked={otpAutoExtract}
                        onChange={setOtpAutoExtract}
                      />
                      <SettingSwitchRow
                        title={tr(lang, {
                          zh: 'Workers AI 验证码识别（兜底）',
                          'zh-TW': 'Workers AI 驗證碼識別（備援）',
                          en: 'Workers AI OTP Fallback',
                          ja: 'Workers AI 認証コード抽出（予備）',
                          ko: 'Workers AI 인증 코드 추출(보조)',
                          de: 'Workers AI OTP-Fallback',
                          fr: 'Extraction OTP Workers AI (secours)',
                          es: 'Extracción OTP con Workers AI (respaldo)'
                        })}
                        desc={tr(lang, {
                          zh: '常规规则未提取到验证码时，调用 Cloudflare Workers AI（需绑定 AI）智能识别',
                          'zh-TW': '常規規則未提取到驗證碼時，呼叫 Cloudflare Workers AI（需綁定 AI）智慧識別',
                          en: 'When regex extraction finds no OTP, fall back to Cloudflare Workers AI (requires AI binding)',
                          ja: '通常ルールで抽出できない場合、Cloudflare Workers AI（AI バインディング必須）を使用します',
                          ko: '일반 규칙으로 찾지 못할 때 Cloudflare Workers AI(AI 바인딩 필요)로 추출합니다',
                          de: 'Nutzt Cloudflare Workers AI als Fallback, wenn Regex keinen Code findet',
                          fr: 'Utilise Cloudflare Workers AI en secours si le regex ne trouve aucun code',
                          es: 'Usa Cloudflare Workers AI como respaldo si regex no encuentra el código'
                        })}
                        checked={workersAiOtpEnabled}
                        onChange={setWorkersAiOtpEnabled}
                      />
                      <SettingSwitchRow
                        title={t('sysAutoTranslateTitle')}
                        desc={t('sysAutoTranslateDesc')}
                        checked={autoTranslate}
                        onChange={setAutoTranslate}
                      />
                    </div>
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4 text-[13px]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                          {tr(lang, {
                            zh: '邮件翻译引擎',
                            'zh-TW': '郵件翻譯引擎',
                            en: 'Email Translation Engine',
                            ja: 'メール翻訳エンジン',
                            ko: '이메일 번역 엔진',
                            de: 'E-Mail-Übersetzungs-Engine',
                            fr: 'Moteur de traduction des e-mails',
                            es: 'Motor de traducción de correo'
                          })}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {tr(lang, {
                            zh: '自动模式按 OpenAI 兼容 LLM → DeepL → Workers AI → 免费接口（Google GTX → Yandex → MyMemory）顺序降级',
                            'zh-TW': '自動模式依 OpenAI 相容 LLM → DeepL → Workers AI → 免費介面（Google GTX → Yandex → MyMemory）順序降級',
                            en: 'Auto mode falls back in order: OpenAI-compatible LLM → DeepL → Workers AI → Free MT (Google GTX → Yandex → MyMemory)',
                            ja: '自動モードは OpenAI 互換 LLM → DeepL → Workers AI → 無料翻訳（Google GTX → Yandex → MyMemory）の順で切り替えます',
                            ko: '자동 모드는 OpenAI 호환 LLM → DeepL → Workers AI → 무료 번역(Google GTX → Yandex → MyMemory) 순으로 대체됩니다',
                            de: 'Auto-Modus nutzt: OpenAI-kompatibles LLM → DeepL → Workers AI → Free MT (Google GTX → Yandex → MyMemory)',
                            fr: 'Le mode auto suit l’ordre : LLM OpenAI → DeepL → Workers AI → MT gratuit (Google GTX → Yandex → MyMemory)',
                            es: 'El modo automático usa en orden: LLM compatible con OpenAI → DeepL → Workers AI → MT gratuito (Google GTX → Yandex → MyMemory)'
                          })}
                        </p>
                      </div>
                      <GlassSelect
                        value={translateProvider}
                        onChange={(val) => setTranslateProvider(val as TranslateProviderMode)}
                        variant="chip"
                        align="right"
                        minMenuWidth={200}
                        ariaLabel={tr(lang, {
                          zh: '邮件翻译引擎',
                          'zh-TW': '郵件翻譯引擎',
                          en: 'Email Translation Engine',
                          ja: 'メール翻訳エンジン',
                          ko: '이메일 번역 엔진',
                          de: 'E-Mail-Übersetzungs-Engine',
                          fr: 'Moteur de traduction des e-mails',
                          es: 'Motor de traducción de correo'
                        })}
                        options={[
                          {
                            value: 'auto',
                            label: tr(lang, {
                              zh: '自动优选（推荐）',
                              'zh-TW': '自動優選（推薦）',
                              en: 'Auto (Recommended)',
                              ja: '自動選択（推奨）',
                              ko: '자동 선택(권장)',
                              de: 'Auto (Empfohlen)',
                              fr: 'Auto (Recommandé)',
                              es: 'Auto (Recomendado)'
                            })
                          },
                          {
                            value: 'openai',
                            label: tr(lang, {
                              zh: 'OpenAI 兼容 LLM',
                              'zh-TW': 'OpenAI 相容 LLM',
                              en: 'OpenAI-compatible LLM',
                              ja: 'OpenAI 互換 LLM',
                              ko: 'OpenAI 호환 LLM',
                              de: 'OpenAI-kompatibles LLM',
                              fr: 'LLM compatible OpenAI',
                              es: 'LLM compatible con OpenAI'
                            })
                          },
                          {
                            value: 'deepl',
                            label: 'DeepL API'
                          },
                          {
                            value: 'workers_ai',
                            label: 'Cloudflare Workers AI'
                          },
                          {
                            value: 'free',
                            label: tr(lang, {
                              zh: '仅免费接口（GTX/Yandex/MM）',
                              'zh-TW': '僅免費介面（GTX/Yandex/MM）',
                              en: 'Free MT only (GTX/Yandex/MM)',
                              ja: '無料翻訳のみ（GTX/Yandex/MM）',
                              ko: '무료 번역만(GTX/Yandex/MM)',
                              de: 'Nur Free MT (GTX/Yandex/MM)',
                              fr: 'MT gratuit uniquement (GTX/Yandex/MM)',
                              es: 'Solo MT gratuito (GTX/Yandex/MM)'
                            })
                          }
                        ]}
                      />
                    </div>

                    <div className="grid gap-3.5 border-t border-[var(--hairline-soft)] pt-4 md:grid-cols-2">
                      <div
                        className={`flex flex-col justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-chip)] p-4 transition-opacity ${
                          translateProvider === 'deepl' || translateProvider === 'workers_ai' || translateProvider === 'free'
                            ? 'opacity-60 hover:opacity-100'
                            : ''
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--ink)]">
                              {tr(lang, {
                                zh: 'OpenAI 兼容 LLM（最自然）',
                                'zh-TW': 'OpenAI 相容 LLM（最自然）',
                                en: 'OpenAI-compatible LLM (Most natural)',
                                ja: 'OpenAI 互換 LLM（最も自然）',
                                ko: 'OpenAI 호환 LLM(가장 자연스러움)',
                                de: 'OpenAI-kompatibles LLM (Am natürlichsten)',
                                fr: 'LLM compatible OpenAI (Le plus naturel)',
                                es: 'LLM compatible con OpenAI (Más natural)'
                              })}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                                  clearTranslateOpenaiKey
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    : config.hasTranslateOpenaiKey
                                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                                    : 'bg-[var(--glass-hover)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {clearTranslateOpenaiKey
                                  ? tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })
                                  : config.hasTranslateOpenaiKey
                                  ? tr(lang, { zh: '已配置（加密）', 'zh-TW': '已設定（加密）', en: 'Configured (encrypted)', ja: '設定済み（暗号化）', ko: '설정됨(암호화)', de: 'Konfiguriert (verschlüsselt)', fr: 'Configuré (chiffré)', es: 'Configurado (cifrado)' })
                                  : tr(lang, { zh: '未配置', 'zh-TW': '未設定', en: 'Not configured', ja: '未設定', ko: '미설정', de: 'Nicht konfiguriert', fr: 'Non configuré', es: 'No configurado' })}
                              </span>
                              {config.hasTranslateOpenaiKey && !translateOpenaiApiKey.trim() && (
                                <button
                                  type="button"
                                  onClick={() => setClearTranslateOpenaiKey(!clearTranslateOpenaiKey)}
                                  className="rounded-full bg-[var(--surface-input)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)] cursor-pointer"
                                >
                                  {clearTranslateOpenaiKey
                                    ? t('cancel')
                                    : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-[11.5px] leading-relaxed text-[var(--ink-muted)]">
                            {tr(lang, {
                              zh: '兼容 OpenAI、DeepSeek、硅基流动、OneAPI 等标准接口，上下文理解最佳',
                              'zh-TW': '相容 OpenAI、DeepSeek、OneAPI 等標準介面，上下文理解最佳',
                              en: 'Works with OpenAI, DeepSeek, OneAPI, and any OpenAI-compatible endpoint',
                              ja: 'OpenAI・DeepSeek・OneAPI などの互換エンドポイントに対応し最も自然です',
                              ko: 'OpenAI, DeepSeek, OneAPI 등 호환 API를 지원하며 가장 자연스럽습니다',
                              de: 'Kompatibel mit OpenAI, DeepSeek, OneAPI und ähnlichen Schnittstellen',
                              fr: 'Compatible OpenAI, DeepSeek, OneAPI et autres points de terminaison',
                              es: 'Compatible con OpenAI, DeepSeek, OneAPI y endpoints equivalentes'
                            })}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <label className="block space-y-1">
                            <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                              {tr(lang, { zh: '接口地址 (Base URL)', 'zh-TW': '介面位址 (Base URL)', en: 'Base URL', ja: 'ベース URL', ko: 'Base URL', de: 'Base-URL', fr: 'URL de base', es: 'URL base' })}
                            </span>
                            <input
                              type="url"
                              value={translateOpenaiBaseUrl}
                              onChange={(e) => setTranslateOpenaiBaseUrl(e.target.value)}
                              placeholder="https://api.openai.com/v1"
                              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                            />
                          </label>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="block space-y-1">
                              <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                                {tr(lang, { zh: '模型名称 (Model)', 'zh-TW': '模型名稱 (Model)', en: 'Model', ja: 'モデル名', ko: '모델명', de: 'Modell', fr: 'Modèle', es: 'Modelo' })}
                              </span>
                              <input
                                type="text"
                                value={translateOpenaiModel}
                                onChange={(e) => setTranslateOpenaiModel(e.target.value)}
                                placeholder="gpt-4o-mini"
                                className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">API Key</span>
                              <input
                                type="password"
                                value={translateOpenaiApiKey}
                                onChange={(e) => {
                                  setTranslateOpenaiApiKey(e.target.value);
                                  if (e.target.value.trim()) setClearTranslateOpenaiKey(false);
                                }}
                                placeholder={tr(lang, {
                                  zh: '留空保留现有密钥',
                                  'zh-TW': '留空保留現有金鑰',
                                  en: 'Blank keeps existing key',
                                  ja: '空欄で既存キーを維持',
                                  ko: '비워두면 기존 키 유지',
                                  de: 'Leer = behalten',
                                  fr: 'Vide = conserver',
                                  es: 'Vacío = conservar'
                                })}
                                className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      <div
                        className={`flex flex-col justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-chip)] p-4 transition-opacity ${
                          translateProvider === 'openai' || translateProvider === 'workers_ai' || translateProvider === 'free'
                            ? 'opacity-60 hover:opacity-100'
                            : ''
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[var(--ink)]">
                              {tr(lang, {
                                zh: 'DeepL API（可选）',
                                'zh-TW': 'DeepL API（可選）',
                                en: 'DeepL API (Optional)',
                                ja: 'DeepL API（任意）',
                                ko: 'DeepL API(선택)',
                                de: 'DeepL API (Optional)',
                                fr: 'API DeepL (Optionnel)',
                                es: 'API de DeepL (Opcional)'
                              })}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                                  clearTranslateDeeplKey
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    : config.hasTranslateDeeplKey
                                    ? 'bg-[var(--emerald-soft)] text-[var(--emerald)]'
                                    : 'bg-[var(--glass-hover)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {clearTranslateDeeplKey
                                  ? tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })
                                  : config.hasTranslateDeeplKey
                                  ? tr(lang, { zh: '已配置（加密）', 'zh-TW': '已設定（加密）', en: 'Configured (encrypted)', ja: '設定済み（暗号化）', ko: '설정됨(암호화)', de: 'Konfiguriert (verschlüsselt)', fr: 'Configuré (chiffré)', es: 'Configurado (cifrado)' })
                                  : tr(lang, { zh: '未配置', 'zh-TW': '未設定', en: 'Not configured', ja: '未設定', ko: '미설정', de: 'Nicht konfiguriert', fr: 'Non configuré', es: 'No configurado' })}
                              </span>
                              {config.hasTranslateDeeplKey && !translateDeeplApiKey.trim() && (
                                <button
                                  type="button"
                                  onClick={() => setClearTranslateDeeplKey(!clearTranslateDeeplKey)}
                                  className="rounded-full bg-[var(--surface-input)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--danger)] cursor-pointer"
                                >
                                  {clearTranslateDeeplKey
                                    ? t('cancel')
                                    : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-[11.5px] leading-relaxed text-[var(--ink-muted)]">
                            {tr(lang, {
                              zh: '德国知名专业翻译服务，译文比普通机翻更自然；Free 版每月 50 万字符额度，:fx 结尾密钥自动走免费端点',
                              'zh-TW': '德國知名專業翻譯服務，譯文比一般機翻更自然；Free 版每月 50 萬字元額度，:fx 結尾金鑰自動走免費端點',
                              en: 'High-quality neural MT from DeepL — much more natural than free MT. Free tier offers 500k chars/month; :fx keys auto-route to api-free.deepl.com',
                              ja: '高品質なニューラル翻訳サービス。無料枠は月 50 万文字で、:fx 末尾のキーは api-free.deepl.com を自動使用します',
                              ko: '자연스러운 품질의 전문 번역 서비스입니다. 무료 플랜은 월 50만 자이며 :fx 키는 무료 엔드포인트로 자동 연결됩니다',
                              de: 'Hochwertiger Übersetzungsdienst von DeepL. Der Free-Tarif umfasst 500.000 Zeichen/Monat; :fx-Keys nutzen automatisch den Free-Endpunkt',
                              fr: 'Service de traduction neuronale de qualité (offre Free : 500 000 caractères/mois ; clés :fx routées automatiquement)',
                              es: 'Servicio profesional de traducción neuronal (plan Free: 500.000 caracteres/mes; claves :fx enrutadas automáticamente)'
                            })}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <div className="space-y-1">
                            <span className="block text-[10.5px] font-medium text-[var(--ink-muted)]">
                              {tr(lang, { zh: '接口端点（自动识别）', 'zh-TW': '介面端點（自動辨識）', en: 'Endpoint (Auto-routed)', ja: 'エンドポイント（自動判別）', ko: '엔드포인트(자동 선택)', de: 'Endpunkt (Automatisch)', fr: 'Point de terminaison (Auto)', es: 'Endpoint (Automático)' })}
                            </span>
                            <div className="flex h-9 items-center justify-between gap-2 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-input)]/60 px-3 text-xs font-mono text-[var(--ink-secondary)]">
                              <span className="truncate">
                                {translateDeeplApiKey.trim() && !translateDeeplApiKey.trim().endsWith(':fx')
                                  ? 'https://api.deepl.com/v2/translate'
                                  : 'https://api-free.deepl.com/v2/translate'}
                              </span>
                              <span className="shrink-0 rounded-full bg-[var(--surface-chip)] px-2 py-0.5 font-sans text-[10px] font-medium text-[var(--ink-muted)]">
                                {translateDeeplApiKey.trim() && !translateDeeplApiKey.trim().endsWith(':fx')
                                  ? 'Pro'
                                  : 'Free (:fx)'}
                              </span>
                            </div>
                          </div>
                          <label className="block space-y-1">
                            <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">
                              {tr(lang, { zh: 'DeepL Auth Key', 'zh-TW': 'DeepL Auth Key', en: 'DeepL Auth Key', ja: 'DeepL Auth Key', ko: 'DeepL Auth Key', de: 'DeepL Auth Key', fr: 'Clé DeepL', es: 'Clave DeepL' })}
                            </span>
                            <input
                              type="password"
                              value={translateDeeplApiKey}
                              onChange={(e) => {
                                setTranslateDeeplApiKey(e.target.value);
                                if (e.target.value.trim()) setClearTranslateDeeplKey(false);
                              }}
                              placeholder={tr(lang, {
                                zh: '留空保留现有密钥（以 :fx 结尾为免费版）',
                                'zh-TW': '留空保留現有金鑰（以 :fx 結尾為免費版）',
                                en: 'Blank keeps existing key (:fx for Free tier)',
                                ja: '空欄で既存キーを維持（:fx は無料版）',
                                ko: '비워두면 기존 키 유지(:fx는 무료 플랜)',
                                de: 'Leer = behalten (:fx für Free-Tarif)',
                                fr: 'Vide = conserver (:fx pour Free)',
                                es: 'Vacío = conservar (:fx para Free)'
                              })}
                              className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-xs font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                            />
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-[var(--hairline-soft)] pt-3">
                      <button
                        type="button"
                        disabled={testingTranslate}
                        onClick={async () => {
                          setTestingTranslate(true);
                          setTranslateTestResult(null);
                          try {
                            const res = await api.adminTestTranslate({ targetLang: lang === 'zh' ? 'zh-CN' : lang });
                            setTranslateTestResult({
                              ok: true,
                              provider: res.provider,
                              latencyMs: res.latencyMs,
                              sample: res.sample,
                              translated: res.translated,
                              fallbackNote: res.fallbackNote
                            });
                          } catch (err: unknown) {
                            setTranslateTestResult({
                              ok: false,
                              error: getErrorMessage(err, 'Test failed')
                            });
                          } finally {
                            setTestingTranslate(false);
                          }
                        }}
                        className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                      >
                        <Sparkles className={`h-3.5 w-3.5 ${testingTranslate ? 'animate-pulse' : ''}`} />
                        <span>
                          {testingTranslate
                            ? tr(lang, { zh: '测试中...', 'zh-TW': '測試中...', en: 'Testing...', ja: 'テスト中...', ko: '테스트 중...', de: 'Wird getestet...', fr: 'Test en cours...', es: 'Probando...' })
                            : tr(lang, { zh: '测试当前翻译引擎', 'zh-TW': '測試目前翻譯引擎', en: 'Test Translation Engine', ja: '翻訳エンジンをテスト', ko: '번역 엔진 테스트', de: 'Übersetzung testen', fr: 'Tester le moteur', es: 'Probar traducción' })}
                        </span>
                      </button>
                      <span className="text-[11px] text-[var(--ink-muted)]">
                        {tr(lang, {
                          zh: '请先点底部「保存设置」，再测试最新配置',
                          'zh-TW': '請先點選底部「儲存設定」，再測試最新設定',
                          en: 'Save settings first to test your latest changes',
                          ja: '最新設定をテストする前に「設定を保存」してください',
                          ko: '변경 사항을 먼저 저장한 뒤 테스트하세요',
                          de: 'Bitte zuerst speichern, um die neuen Einstellungen zu testen',
                          fr: 'Enregistrez d’abord avant de tester',
                          es: 'Guarda los cambios antes de probar'
                        })}
                      </span>
                    </div>

                    {translateTestResult && (
                      <div
                        className={`rounded-2xl border bg-[var(--surface-chip)] px-4 py-3 text-xs ${
                          translateTestResult.ok
                            ? 'border-[var(--emerald)]/35'
                            : 'border-[var(--danger)]/35'
                        }`}
                      >
                        {translateTestResult.ok ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-[var(--emerald)]" />
                                <span className="font-semibold text-[var(--emerald)]">
                                  {tr(lang, { zh: '测试通过', 'zh-TW': '測試通過', en: 'Test passed', ja: 'テスト成功', ko: '테스트 성공', de: 'Test erfolgreich', fr: 'Test réussi', es: 'Prueba correcta' })}
                                </span>
                                <span className="rounded-full bg-[var(--surface-input)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                                  {translateTestResult.provider === 'google-gtx'
                                    ? tr(lang, { zh: 'Google 免费翻译', 'zh-TW': 'Google 免費翻譯', en: 'Google Free MT', ja: 'Google 無料翻訳', ko: 'Google 무료 번역', de: 'Google Free MT', fr: 'Google MT gratuit', es: 'Google MT gratuito' })
                                    : translateTestResult.provider === 'workers-ai'
                                    ? 'Cloudflare Workers AI'
                                    : translateTestResult.provider === 'deepl'
                                    ? 'DeepL API'
                                    : translateTestResult.provider}
                                </span>
                                <span className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                                  {translateTestResult.latencyMs} ms
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setTranslateTestResult(null)}
                                aria-label={t('close')}
                                className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="grid gap-1.5 border-t border-[var(--hairline-soft)] pt-2 text-[12px]">
                              {translateTestResult.sample && (
                                <div className="flex items-baseline gap-2 text-[var(--ink-muted)]">
                                  <span className="shrink-0 text-[10.5px] font-medium">
                                    {tr(lang, { zh: '原文', 'zh-TW': '原文', en: 'Source', ja: '原文', ko: '원문', de: 'Quelle', fr: 'Source', es: 'Original' })}
                                  </span>
                                  <span>{translateTestResult.sample}</span>
                                </div>
                              )}
                              <div className="flex items-baseline gap-2 text-[var(--ink)]">
                                <span className="shrink-0 text-[10.5px] font-medium text-[var(--accent)]">
                                  {tr(lang, { zh: '译文', 'zh-TW': '譯文', en: 'Result', ja: '訳文', ko: '번역', de: 'Ergebnis', fr: 'Résultat', es: 'Resultado' })}
                                </span>
                                <span className="font-medium">{translateTestResult.translated}</span>
                              </div>
                              {translateTestResult.fallbackNote && (
                                <div className="text-[11px] text-amber-500">
                                  {translateTestResult.fallbackNote}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 text-[var(--danger)]">
                            <span>{translateTestResult.error}</span>
                            <button
                              type="button"
                              onClick={() => setTranslateTestResult(null)}
                              aria-label={t('close')}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3 text-[13px]">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('globalBanSendersLabel')}</h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '多个发件人或域名用逗号分隔，命中后将在收信入口直接拒收', 'zh-TW': '多個寄件人或網域用逗號分隔，命中後將在收信入口直接拒收', en: 'Separate multiple senders or domains with commas; matches are rejected at ingestion', ja: '複数の送信元やドメインをカンマ区切りで指定すると受信時に拒否します', ko: '여러 발신자나 도메인을 쉼표로 구분하면 수신 단계에서 차단됩니다', de: 'Mehrere Absender oder Domains durch Kommas trennen; Treffer werden direkt abgelehnt', fr: 'Séparez expéditeurs ou domaines par des virgules ; les correspondances sont rejetées', es: 'Separe remitentes o dominios con comas; se rechazan al recibir' })}
                      </p>
                    </div>
                    <input
                      type="text"
                      value={globalBanSendersText}
                      onChange={(e) => setGlobalBanSendersText(e.target.value)}
                      placeholder="spam.example.com, bad@domain.com"
                      className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              {/* 4. 安全与验证 */}
              {sysCategory === 'security' && (
                <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('turnstileTitle')}</h3>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('turnstileDesc')}</p>
                  </div>

                  <div className="grid gap-3.5 border-t border-[var(--hairline-soft)] pt-4 md:grid-cols-3">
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
                        className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-chip)] p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[var(--ink)]">{item.label}</span>
                          <GlassSelect
                            value={item.mode}
                            onChange={(val) => item.setMode(val as VerifyPolicyMode)}
                            variant="chip"
                            align="right"
                            minMenuWidth={116}
                            ariaLabel={item.label}
                            options={[
                              { value: 'open', label: t('verifyModeOpen') },
                              { value: 'close', label: t('verifyModeClose') },
                              { value: 'rule', label: t('verifyModeRule') }
                            ]}
                          />
                        </div>
                        {item.mode === 'rule' && (
                          <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline-soft)] pt-2.5">
                            <span className="text-xs text-[var(--ink-muted)]">{t('verifyRuleCountLabel')}</span>
                            <GlassNumberInput
                              size="xs"
                              min={1}
                              max={100}
                              value={item.count}
                              ariaLabel={item.label}
                              onChange={(val) => item.setCount(Math.max(1, Math.min(100, Number(val) || 1)))}
                              className="w-28"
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
                    <div className="grid gap-3.5 pt-1 sm:grid-cols-2">
                      <input
                        type="text"
                        value={turnstileSiteKey}
                        onChange={(e) => setTurnstileSiteKey(e.target.value)}
                        placeholder={t('turnstileSiteKeyLabel')}
                        className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          value={turnstileSecretKey}
                          onChange={(e) => {
                            setTurnstileSecretKey(e.target.value);
                            if (e.target.value.trim()) setClearTurnstileSecret(false);
                          }}
                          placeholder={
                            clearTurnstileSecret
                              ? `${t('turnstileSecretKeyLabel')} (${tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })})`
                              : config.hasTurnstileSecret
                              ? `${t('turnstileSecretKeyLabel')} (${tr(lang, { zh: '已配置', 'zh-TW': '已設定', en: 'Configured', ja: '設定済み', ko: '설정됨', de: 'Konfiguriert', fr: 'Configuré', es: 'Configurado' })})`
                              : t('turnstileSecretKeyLabel')
                          }
                          className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                        {config.hasTurnstileSecret && !turnstileSecretKey.trim() && (
                          <button
                            type="button"
                            onClick={() => setClearTurnstileSecret(!clearTurnstileSecret)}
                            className="h-10 shrink-0 rounded-xl bg-[var(--surface-chip)] px-3 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                          >
                            {clearTurnstileSecret
                              ? t('cancel')
                              : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end border-t border-[var(--hairline-soft)] pt-4">
                    <button
                      type="submit"
                      disabled={saving || adminConfigLoading}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(0,122,255,0.45)] hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{t('saveSettings')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 5. 推送与转发 */}
              {sysCategory === 'notify' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('tgBotTitle')}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('tgBotDesc')}</p>
                      </div>
                      <GlassToggle checked={tgBotEnabled} onChange={setTgBotEnabled} ariaLabel={t('tgBotTitle')} />
                    </div>
                    {tgBotEnabled && (
                      <div className="grid gap-3.5 border-t border-[var(--hairline-soft)] pt-4 sm:grid-cols-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="password"
                            value={tgBotToken}
                            onChange={(e) => {
                              setTgBotToken(e.target.value);
                              if (e.target.value.trim()) setClearTgBotToken(false);
                            }}
                            placeholder={
                              clearTgBotToken
                                ? `${t('tgBotTokenLabel')} (${tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })})`
                                : config.hasTgBotToken
                                ? `${t('tgBotTokenLabel')} (${tr(lang, { zh: '已配置', 'zh-TW': '已設定', en: 'Configured', ja: '設定済み', ko: '설정됨', de: 'Konfiguriert', fr: 'Configuré', es: 'Configurado' })})`
                                : t('tgBotTokenLabel')
                            }
                            className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                          {config.hasTgBotToken && !tgBotToken.trim() && (
                            <button
                              type="button"
                              onClick={() => setClearTgBotToken(!clearTgBotToken)}
                              className="h-10 shrink-0 rounded-xl bg-[var(--surface-chip)] px-3 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                            >
                              {clearTgBotToken
                                ? t('cancel')
                                : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={tgChatId}
                          onChange={(e) => setTgChatId(e.target.value)}
                          placeholder={t('tgChatIdLabel')}
                          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                        <div className="sm:col-span-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={testingNotify === 'telegram'}
                            onClick={async () => {
                              setTestingNotify('telegram');
                              try {
                                await api.adminTestNotify('telegram');
                                onNotify(tr(lang, { zh: 'Telegram 测试推送已发送', 'zh-TW': 'Telegram 測試推播已寄出', en: 'Telegram test sent', ja: 'Telegram テスト送信完了', ko: 'Telegram 테스트 발송됨', de: 'Telegram-Test gesendet', fr: 'Test Telegram envoyé', es: 'Prueba de Telegram enviada' }));
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, 'Telegram test failed'), true);
                              } finally {
                                setTestingNotify(null);
                              }
                            }}
                            className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                          >
                            <span>
                              {testingNotify === 'telegram'
                                ? tr(lang, { zh: '测试中...', 'zh-TW': '測試中...', en: 'Sending...', ja: '送信中...', ko: '전송 중...', de: 'Senden...', fr: 'Envoi...', es: 'Enviando...' })
                                : tr(lang, { zh: '发送测试消息', 'zh-TW': '寄送測試訊息', en: 'Send Test', ja: 'テスト送信', ko: '테스트 발송', de: 'Test senden', fr: 'Envoyer un test', es: 'Enviar prueba' })}
                            </span>
                          </button>
                          <span className="text-[11px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '保存后测试已存储的配置', 'zh-TW': '儲存後測試已存設定', en: 'Tests saved configuration', ja: '保存済みの設定でテストします', ko: '저장된 설정으로 테스트합니다', de: 'Testet die gespeicherte Konfiguration', fr: 'Teste la configuration enregistrée', es: 'Prueba la configuración guardada' })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('customWebhookTitle')}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('customWebhookDesc')}</p>
                      </div>
                      <GlassToggle
                        checked={customWebhookEnabled}
                        onChange={setCustomWebhookEnabled}
                        ariaLabel={t('customWebhookTitle')}
                      />
                    </div>
                    {customWebhookEnabled && (
                      <div className="grid gap-3.5 border-t border-[var(--hairline-soft)] pt-4 sm:grid-cols-2">
                        <input
                          type="url"
                          value={customWebhookUrl}
                          onChange={(e) => setCustomWebhookUrl(e.target.value)}
                          placeholder={t('customWebhookUrlLabel')}
                          className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="password"
                            value={customWebhookSecret}
                            onChange={(e) => {
                              setCustomWebhookSecret(e.target.value);
                              if (e.target.value.trim()) setClearCustomWebhookSecret(false);
                            }}
                            placeholder={
                              clearCustomWebhookSecret
                                ? `${t('customWebhookSecretLabel')} (${tr(lang, { zh: '保存后清空', 'zh-TW': '儲存後清空', en: 'Will clear on save', ja: '保存時に削除', ko: '저장 시 삭제', de: 'Wird gelöscht', fr: 'Sera effacé', es: 'Se borrará' })})`
                                : config.hasCustomWebhookSecret
                                ? `${t('customWebhookSecretLabel')} (${tr(lang, { zh: '已配置', 'zh-TW': '已設定', en: 'Configured', ja: '設定済み', ko: '설정됨', de: 'Konfiguriert', fr: 'Configuré', es: 'Configurado' })})`
                                : t('customWebhookSecretLabel')
                            }
                            className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                          {config.hasCustomWebhookSecret && !customWebhookSecret.trim() && (
                            <button
                              type="button"
                              onClick={() => setClearCustomWebhookSecret(!clearCustomWebhookSecret)}
                              className="h-10 shrink-0 rounded-xl bg-[var(--surface-chip)] px-3 text-xs font-semibold text-[var(--danger)] cursor-pointer"
                            >
                              {clearCustomWebhookSecret
                                ? t('cancel')
                                : tr(lang, { zh: '清空', 'zh-TW': '清空', en: 'Clear', ja: 'クリア', ko: '지우기', de: 'Löschen', fr: 'Effacer', es: 'Borrar' })}
                            </button>
                          )}
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={testingNotify === 'webhook'}
                            onClick={async () => {
                              setTestingNotify('webhook');
                              try {
                                await api.adminTestNotify('webhook');
                                onNotify(tr(lang, { zh: 'Webhook 测试推送成功', 'zh-TW': 'Webhook 測試推播成功', en: 'Webhook test succeeded', ja: 'Webhook テスト送信成功', ko: 'Webhook 테스트 성공', de: 'Webhook-Test erfolgreich', fr: 'Test Webhook réussi', es: 'Prueba de Webhook correcta' }));
                              } catch (err: unknown) {
                                onNotify(getErrorMessage(err, 'Webhook test failed'), true);
                              } finally {
                                setTestingNotify(null);
                              }
                            }}
                            className="liquid-pill inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50 cursor-pointer"
                          >
                            <span>
                              {testingNotify === 'webhook'
                                ? tr(lang, { zh: '测试中...', 'zh-TW': '測試中...', en: 'Sending...', ja: '送信中...', ko: '전송 중...', de: 'Senden...', fr: 'Envoi...', es: 'Enviando...' })
                                : tr(lang, { zh: '测试 Webhook', 'zh-TW': '測試 Webhook', en: 'Test Webhook', ja: 'Webhook をテスト', ko: 'Webhook 테스트', de: 'Webhook testen', fr: 'Tester le Webhook', es: 'Probar Webhook' })}
                            </span>
                          </button>
                          <span className="text-[11px] text-[var(--ink-muted)]">
                            {tr(lang, { zh: '保存后测试已存储的配置', 'zh-TW': '儲存後測試已存設定', en: 'Tests saved configuration', ja: '保存済みの設定でテストします', ko: '저장된 설정으로 테스트합니다', de: 'Testet die gespeicherte Konfiguration', fr: 'Teste la configuration enregistrée', es: 'Prueba la configuración guardada' })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-3.5">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('emailForwardTitle')}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{t('emailForwardDesc')}</p>
                      </div>
                      <GlassToggle checked={forwardEnabled} onChange={setForwardEnabled} ariaLabel={t('emailForwardTitle')} />
                    </div>
                    {forwardEnabled && (
                      <div className="space-y-3 border-t border-[var(--hairline-soft)] pt-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={forwardEmailsText}
                            onChange={(e) => setForwardEmailsText(e.target.value)}
                            placeholder={t('forwardEmailsPlaceholder')}
                            className="h-10 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                          <GlassSelect
                            value={forwardRuleMode}
                            onChange={(val) => setForwardRuleMode(val as 'all' | 'rule')}
                            variant="default"
                            align="right"
                            minMenuWidth={156}
                            ariaLabel={t('forwardRuleModeLabel')}
                            className="sm:w-48 shrink-0"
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
                            className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] font-mono text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. 站点与公告 */}
              {sysCategory === 'custom' && (
                <div className="space-y-5">
                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--ink)]">
                        {tr(lang, { zh: '站点与默认外观', 'zh-TW': '站點與預設外觀', en: 'Site & Default Appearance', ja: 'サイトと初期外観', ko: '사이트 및 기본 테마', de: 'Website & Standarddesign', fr: 'Site & apparence par défaut', es: 'Sitio y apariencia' })}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {tr(lang, { zh: '定制站点标题、界面语言以及新访客默认深浅色主题', 'zh-TW': '自訂站點標題、介面語言以及新訪客預設深淺色主題', en: 'Customize site title, interface language, and default light/dark theme for visitors', ja: 'サイトタイトル、表示言語、初回訪問時のデフォルトテーマを設定', ko: '사이트 제목, 인터페이스 언어 및 신규 방문자의 기본 테마를 설정합니다', de: 'Seitentitel, Sprache und Standarddesign für neue Besucher anpassen', fr: 'Personnaliser le titre, la langue et le thème par défaut', es: 'Personalizar título del sitio, idioma y tema predeterminado' })}
                      </p>
                    </div>
                    <div className="grid gap-4 border-t border-[var(--hairline-soft)] pt-4 sm:grid-cols-3 text-[13px]">
                      <div>
                        <label className="mb-1.5 block font-medium text-[var(--ink-secondary)]">{t('siteTitleLabel')}</label>
                        <input
                          type="text"
                          value={siteName}
                          onChange={(e) => setSiteName(e.target.value)}
                          className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                      <div onPointerEnter={() => preloadAllLocales()} onFocus={() => preloadAllLocales()}>
                        <label className="mb-1.5 block font-medium text-[var(--ink-secondary)]">{t('preferredLanguage')}</label>
                        <GlassSelect
                          value={lang}
                          onChange={handleChangeLanguage}
                          className="w-full"
                          minMenuWidth={184}
                          ariaLabel={t('preferredLanguage')}
                          options={APP_LANGUAGE_OPTIONS.map((opt) => ({
                            value: opt.value,
                            label: opt.label,
                            badge: opt.nativeBadge
                          }))}
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block font-medium text-[var(--ink-secondary)]">{t('defaultThemeLabel')}</label>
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
                  </div>

                  <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--ink)]">{t('systemNoticeLabel')}</h3>
                        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          {tr(lang, { zh: '开启后在顶部持续滚动展示，并同步显示在个人设置页', 'zh-TW': '開啟後在頂部持續滾動展示，並同步顯示在個人設定頁', en: 'When enabled, scrolls continuously at the top bar and appears in Personal Settings', ja: '有効にすると上部バーに常時スクロール表示され、個人設定にも表示されます', ko: '켜면 상단에 계속 스크롤되며 개인 설정 페이지에도 표시됩니다', de: 'Aktiviert läuft der Hinweis oben durch und erscheint in den persönlichen Einstellungen', fr: 'Activée, l’annonce défile en haut et s’affiche dans les réglages personnels', es: 'Activado, se desplaza arriba y aparece en Ajustes personales' })}
                        </p>
                      </div>
                      <GlassToggle checked={noticeEnabled} onChange={setNoticeEnabled} ariaLabel={t('systemNoticeLabel')} />
                    </div>
                    <div className="space-y-3 border-t border-[var(--hairline-soft)] pt-4 text-[13px]">
                      <input
                        type="text"
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        placeholder={t('noticeTitlePlaceholder')}
                        className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                      <GlassTextarea
                        rows={3}
                        value={noticeContent}
                        onChange={(e) => setNoticeContent(e.target.value)}
                        placeholder={t('noticeContentPlaceholder')}
                        className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] p-3.5 text-[13px] text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-4 py-3">
                        <span className="text-[13px] font-medium text-[var(--ink-secondary)]">
                          {tr(lang, { zh: '滚动周期（越小越快）', 'zh-TW': '滾動週期（越小越快）', en: 'Scroll duration (smaller = faster)', ja: 'スクロール周期（小さいほど高速）', ko: '스크롤 주기 (작을수록 빠름)', de: 'Laufzeit (kleiner = schneller)', fr: 'Durée de défilement (plus petit = plus rapide)', es: 'Duración de desplazamiento (menor = más rápido)' })}
                        </span>
                        <div className="flex items-center gap-3">
                          <GlassRangeSlider
                            min={4}
                            max={40}
                            step={1}
                            value={noticeSpeed}
                            onChange={setNoticeSpeed}
                            ariaLabel={tr(lang, { zh: '滚动周期（越小越快）', 'zh-TW': '滾動週期（越小越快）', en: 'Scroll duration (smaller = faster)', ja: 'スクロール周期（小さいほど高速）', ko: '스크롤 주기 (작을수록 빠름)', de: 'Laufzeit (kleiner = schneller)', fr: 'Durée de défilement (plus petit = plus rapide)', es: 'Duración de desplazamiento (menor = más rápido)' })}
                            className="w-36"
                          />
                          <span className="w-10 text-right font-mono text-xs font-semibold text-[var(--accent)]">
                            {noticeSpeed}s
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {sysCategory !== 'security' && (
                <div className="flex justify-end pt-2 pb-4">
                  <button
                    type="submit"
                    disabled={saving || adminConfigLoading}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-xs font-semibold text-white shadow-[0_10px_28px_-6px_rgba(0,122,255,0.45)] hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{t('saveSettings')}</span>
                  </button>
                </div>
              )}
            </form>

              {/* Panels rendered outside <form> so Enter/search never accidentally saves system settings */}
              {sysCategory === 'security' && (
                <div className="space-y-4">
                  <SetupCheckPanel />
                  <AuditLogsPanel
                    logs={auditLogs}
                    loading={auditLoading}
                    retentionDays={auditRetentionDays}
                    onRefresh={() => void handleRefreshAuditLogs()}
                    onLogsChange={setAuditLogs}
                    onMutatingChange={onAuditMutatingChange}
                    onNotify={onNotify}
                    fallbackErrorText={t('operationFailed')}
                  />
                </div>
              )}

              {sysCategory === 'custom' && (
                <UpdateCheckTab />
              )}
    </>
  );
}
