import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Globe, Loader2, Lock, Mail, Moon, Sun, Ticket } from 'lucide-react';
import type { SystemConfigPublic, UserSummary } from '@starry-mail/shared';
import { api } from '../lib/api.ts';
import { copyText } from '../lib/format.ts';
import { GlassSelect } from './GlassSelect.tsx';
import { BrandLogo } from './BrandLogo.tsx';
import { OpticalBackdrop } from './OpticalBackdrop.tsx';
import { APP_LANGUAGE_OPTIONS, tr, useI18n, type AppLang } from '../lib/i18n.tsx';

interface AuthViewProps {
  config: SystemConfigPublic;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefreshConfig?: () => Promise<void>;
  onAuthenticated: (user: UserSummary) => void;
}

const TURNSTILE_LANG_MAP: Record<AppLang, string> = {
  zh: 'zh-cn',
  'zh-TW': 'zh-tw',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
  de: 'de',
  fr: 'fr',
  es: 'es'
};

export function AuthView({ config, isDark, onToggleTheme, onRefreshConfig, onAuthenticated }: AuthViewProps) {
  const { lang, setLang, t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [registeredRecovery, setRegisteredRecovery] = useState<{
    code: string;
    user: UserSummary;
  } | null>(null);
  const [localPart, setLocalPart] = useState('');
  const [domain, setDomain] = useState(config.domains[0] || '');

  useEffect(() => {
    if (config.domains.length > 0 && !config.domains.includes(domain)) {
      setDomain(config.domains[0]);
    }
  }, [config.domains, domain]);

  useEffect(() => {
    setError('');
  }, [lang]);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forcedVerifyMode, setForcedVerifyMode] = useState<'login' | 'register' | null>(null);

  const needsTurnstile = Boolean(
    config.turnstileSiteKey &&
      (mode === 'register'
        ? config.registerVerify === 'open' ||
          (config.registerVerify === 'rule' && (config.regVerifyOpen || forcedVerifyMode === 'register'))
        : config.loginVerify === 'open' ||
          (config.loginVerify === 'rule' && (config.loginVerifyOpen || forcedVerifyMode === 'login')))
  );

  useEffect(() => {
    if (!needsTurnstile || !config.turnstileSiteKey) {
      setTurnstileToken('');
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      const ts = (window as any).turnstile;
      if (cancelled || !ts || !turnstileRef.current) return;
      if (turnstileWidgetIdRef.current) {
        try {
          ts.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
      }
      turnstileWidgetIdRef.current = ts.render(turnstileRef.current, {
        sitekey: config.turnstileSiteKey,
        theme: isDark ? 'dark' : 'light',
        language: TURNSTILE_LANG_MAP[lang] || 'auto',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken('')
      });
    };

    let existingScriptRef: HTMLScriptElement | null = null;
    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existingScript = document.getElementById('cf-turnstile-script') as HTMLScriptElement | null;
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      } else {
        existingScriptRef = existingScript;
        existingScript.addEventListener('load', renderWidget);
      }
    }

    return () => {
      cancelled = true;
      if (existingScriptRef) {
        existingScriptRef.removeEventListener('load', renderWidget);
      }
      const ts = (window as any).turnstile;
      if (ts && turnstileWidgetIdRef.current) {
        try {
          ts.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [needsTurnstile, config.turnstileSiteKey, isDark, mode, forgotMode, lang]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanLocal = localPart.trim().toLowerCase();
    if (!cleanLocal) {
      setError(t('emailAddress'));
      return;
    }
    if (!password) {
      setError(t('enterPassword'));
      return;
    }
    if (mode === 'register' && !confirmPassword) {
      setError(t('confirmPasswordPlaceholder'));
      return;
    }
    if (mode === 'register' && config.requireInviteCode && !inviteCode.trim()) {
      setError(t('enterInviteCode'));
      return;
    }
    setError('');
    setLoading(true);
    try {
      const fullEmail = cleanLocal.includes('@') ? cleanLocal : `${cleanLocal}@${domain}`;

      if (mode === 'login') {
        const res = await api.login(
          fullEmail,
          password,
          turnstileToken || undefined,
          totpCode.trim() || undefined
        );
        onAuthenticated(res.user);
      } else {
        if (password !== confirmPassword) {
          setError(t('passwordMismatch'));
          setLoading(false);
          return;
        }
        const prefix = cleanLocal.includes('@') ? cleanLocal.split('@')[0] : cleanLocal;
        const chosenDomain = cleanLocal.includes('@') ? cleanLocal.split('@')[1] : domain;
        const res = await api.register({
          localPart: prefix,
          domain: chosenDomain,
          password,
          inviteCode: inviteCode.trim() || undefined,
          turnstileToken: turnstileToken || undefined
        });
        if (res.recoveryCode) {
          setRegisteredRecovery({ code: res.recoveryCode, user: res.user });
        } else {
          onAuthenticated(res.user);
        }
      }
    } catch (err: any) {
      if (err?.code === 'TOTP_REQUIRED') {
        setTotpRequired(true);
      }
      setError(err?.message || t('operationFailed'));
      if (err?.code === 'TURNSTILE_REQUIRED' || String(err?.message || '').includes('Turnstile')) {
        setForcedVerifyMode(mode);
      }
      void onRefreshConfig?.();
      const ts = (window as any).turnstile;
      if (ts && turnstileWidgetIdRef.current) {
        try {
          ts.reset(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        setTurnstileToken('');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center p-5 overflow-auto">
      <OpticalBackdrop isDark={isDark} />

      <div className="fixed right-5 top-5 z-20 flex items-center gap-2">
        <GlassSelect
          value={lang}
          onChange={(nextLang) => setLang(nextLang as AppLang)}
          variant="pill"
          size="sm"
          align="right"
          minMenuWidth={172}
          ariaLabel={t('preferredLanguage')}
          leadingIcon={<Globe className="h-3.5 w-3.5 text-[var(--accent)]" />}
          options={APP_LANGUAGE_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
            badge: opt.nativeBadge
          }))}
        />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? t('switchThemeLight') : t('switchThemeDark')}
          className="liquid-pill flex h-10 w-10 items-center justify-center rounded-full text-[var(--ink)] transition hover:bg-[var(--glass-hover)] cursor-pointer"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="liquid-sheet relative z-10 w-full max-w-[470px] rounded-[28px] p-5 sm:p-9">
        <div className="mb-6 flex items-center gap-3.5">
          <BrandLogo size={46} className="shrink-0 drop-shadow-[0_8px_20px_rgba(10,132,255,0.35)]" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--ink)]">
              {config.siteName}
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              {registeredRecovery
                ? tr(lang, {
                    zh: '保存账号恢复码',
                    'zh-TW': '儲存帳號恢復碼',
                    en: 'Save your recovery code',
                    ja: 'リカバリーコードを保存',
                    ko: '계정 복구 코드 저장',
                    de: 'Wiederherstellungscode sichern',
                    fr: 'Enregistrer le code de récupération',
                    es: 'Guarda tu código de recuperación'
                  })
                : forgotMode
                ? tr(lang, {
                    zh: '验证恢复码或备用邮箱以重设密码',
                    'zh-TW': '驗證恢復碼或備用信箱以重設密碼',
                    en: 'Verify recovery code or backup email to reset password',
                    ja: 'リカバリーコードまたは予備メールでパスワードを再設定',
                    ko: '복구 코드 또는 예비 이메일로 비밀번호 재설정',
                    de: 'Mit Wiederherstellungscode oder E-Mail zurücksetzen',
                    fr: 'Réinitialiser via code de récupération ou e-mail',
                    es: 'Restablece con código de recuperación o correo alternativo'
                  })
                : mode === 'login'
                ? t('authSubtitleLogin')
                : t('authSubtitleRegister')}
            </p>
          </div>
        </div>

        {config.allowRegister && (
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-chip)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setForgotMode(false);
                setTotpRequired(false);
                setTotpCode('');
                setTurnstileToken('');
                setError('');
                setResetSuccess(false);
              }}
              className={`h-8 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'login'
                  ? 'bg-[var(--glass-selected)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t('loginTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setForgotMode(false);
                setTotpRequired(false);
                setTotpCode('');
                setTurnstileToken('');
                setError('');
                setResetSuccess(false);
              }}
              className={`h-8 rounded-lg text-xs font-semibold transition cursor-pointer ${
                mode === 'register'
                  ? 'bg-[var(--glass-selected)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t('registerTab')}
            </button>
          </div>
        )}

        {registeredRecovery ? (
          <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-input)] p-4">
            <div className="text-sm font-semibold text-[var(--ink)]">
              {tr(lang, {
                zh: '注册成功！请保存您的账号恢复码',
                'zh-TW': '註冊成功！請妥善保存您的帳號恢復碼',
                en: 'Account Created — Save Your Recovery Code',
                ja: '登録完了！リカバリーコードを保存してください',
                ko: '가입 완료! 계정 복구 코드를 저장해 두세요',
                de: 'Konto erstellt – Wiederherstellungscode sichern',
                fr: 'Compte créé — Enregistrez votre code de récupération',
                es: 'Cuenta creada: guarda tu código de recuperación'
              })}
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {tr(lang, {
                zh: '如忘记密码，可使用此一次性恢复码直接重置密码（仅显示一次，请妥善保存）：',
                'zh-TW': '若忘記密碼，可使用此一次性恢復碼直接重設密碼（僅顯示一次，請妥善保存）：',
                en: 'If you forget your password, use this one-time recovery code to reset it (shown once only):',
                ja: 'パスワードを忘れた場合、この使い捨てコードで再設定できます（一度のみ表示されます）：',
                ko: '비밀번호를 잊어버린 경우 이 일회용 복구 코드로 재설정할 수 있습니다(한 번만 표시됨):',
                de: 'Falls Sie Ihr Passwort vergessen, können Sie es mit diesem Einmalcode zurücksetzen (wird nur einmal angezeigt):',
                fr: 'Si vous oubliez votre mot de passe, ce code à usage unique permet de le réinitialiser (affiché une seule fois) :',
                es: 'Si olvidas tu contraseña, usa este código de un solo uso para restablecerla (solo se muestra una vez):'
              })}
            </p>
            <div className="flex items-center justify-between rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5">
              <code className="font-mono text-base font-bold tracking-wider text-[var(--accent)]">
                {registeredRecovery.code}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(registeredRecovery.code);
                  setError(
                    ok
                      ? ''
                      : tr(lang, {
                          zh: '复制失败，请手动选中复制',
                          'zh-TW': '複製失敗，請手動選取複製',
                          en: 'Copy failed — please copy manually',
                          ja: 'コピーに失敗しました。手動でコピーしてください',
                          ko: '복사에 실패했습니다. 직접 복사해 주세요',
                          de: 'Kopieren fehlgeschlagen – bitte manuell kopieren',
                          fr: 'Échec de la copie — veuillez copier manuellement',
                          es: 'Error al copiar; cópialo manualmente'
                        })
                  );
                }}
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
              >
                {t('copy')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onAuthenticated(registeredRecovery.user);
              }}
              className="h-10 w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
            >
              {tr(lang, {
                zh: '我已保存，进入工作台',
                'zh-TW': '我已儲存，進入工作台',
                en: 'I Saved It, Continue',
                ja: '保存しました・次へ',
                ko: '저장했습니다, 계속하기',
                de: 'Gesichert, weiter zum Postfach',
                fr: 'C’est noté, continuer',
                es: 'Lo guardé, continuar'
              })}
            </button>
          </div>
        ) : forgotMode ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              if (resetNewPwd !== resetConfirmPwd) {
                setError(t('passwordMismatch'));
                return;
              }
              setLoading(true);
              try {
                await api.resetPassword({
                  email: resetEmail.trim(),
                  code: resetCode.trim(),
                  newPassword: resetNewPwd
                });
                setForgotMode(false);
                setResetCode('');
                setResetConfirmPwd('');
                setResetNewPwd('');
                setResetSent(false);
                setResetSuccess(true);
              } catch (err: any) {
                setError(
                  err?.message ||
                    tr(lang, {
                      zh: '重置失败，请检查验证码',
                      'zh-TW': '重設失敗，請檢查驗證碼',
                      en: 'Password reset failed',
                      ja: '再設定に失敗しました',
                      ko: '비밀번호 재설정 실패',
                      de: 'Zurücksetzen fehlgeschlagen',
                      fr: 'Échec de la réinitialisation',
                      es: 'Error al restablecer la contraseña'
                    })
                );
              } finally {
                setLoading(false);
              }
            }}
            className="space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--ink)]">
                {tr(lang, {
                  zh: '找回密码',
                  'zh-TW': '找回密碼',
                  en: 'Reset Password',
                  ja: 'パスワード再設定',
                  ko: '비밀번호 재설정',
                  de: 'Passwort zurücksetzen',
                  fr: 'Réinitialiser le mot de passe',
                  es: 'Restablecer contraseña'
                })}
              </span>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setForgotMode(false);
                }}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                {tr(lang, {
                  zh: '返回登录',
                  'zh-TW': '返回登入',
                  en: 'Back to Sign In',
                  ja: 'ログインに戻る',
                  ko: '로그인으로 돌아가기',
                  de: 'Zurück zur Anmeldung',
                  fr: 'Retour à la connexion',
                  es: 'Volver a iniciar sesión'
                })}
              </button>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {tr(lang, {
                  zh: '完整邮箱地址',
                  'zh-TW': '完整信箱地址',
                  en: 'Full Email Address',
                  ja: 'メールアドレス全体',
                  ko: '전체 이메일 주소',
                  de: 'Vollständige E-Mail-Adresse',
                  fr: 'Adresse e-mail complète',
                  es: 'Correo electrónico completo'
                })}
              </label>
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  if (resetSent) setResetSent(false);
                }}
                placeholder={tr(lang, {
                  zh: '输入完整邮箱地址...',
                  'zh-TW': '輸入完整信箱地址...',
                  en: 'Enter full email address...',
                  ja: 'メールアドレスを入力...',
                  ko: '전체 이메일 주소 입력...',
                  de: 'Vollständige E-Mail-Adresse eingeben...',
                  fr: 'Saisir l’adresse e-mail complète...',
                  es: 'Ingresa tu correo completo...'
                })}
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {tr(lang, {
                  zh: '恢复码 / 验证码',
                  'zh-TW': '恢復碼 / 驗證碼',
                  en: 'Recovery / Reset Code',
                  ja: 'リカバリー / 確認コード',
                  ko: '복구 / 인증 코드',
                  de: 'Wiederherstellungs- / Bestätigungscode',
                  fr: 'Code de récupération / réinitialisation',
                  es: 'Código de recuperación / verificación'
                })}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder={tr(lang, {
                    zh: '输入恢复码或邮箱验证码...',
                    'zh-TW': '輸入恢復碼或信箱驗證碼...',
                    en: 'Recovery or email reset code...',
                    ja: 'リカバリーまたは確認コード...',
                    ko: '복구 또는 이메일 인증 코드...',
                    de: 'Wiederherstellungs- oder E-Mail-Code...',
                    fr: 'Code de récupération ou reçu par e-mail...',
                    es: 'Código de recuperación o del correo...'
                  })}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  disabled={loading || !resetEmail.trim()}
                  onClick={async () => {
                    setError('');
                    setLoading(true);
                    try {
                      await api.forgotPassword({
                        email: resetEmail.trim(),
                        ...(turnstileToken ? { turnstileToken } : {})
                      });
                      setResetSent(true);
                      const ts = (window as any).turnstile;
                      if (ts && turnstileWidgetIdRef.current) {
                        try {
                          ts.reset(turnstileWidgetIdRef.current);
                        } catch {
                          // ignore
                        }
                        setTurnstileToken('');
                      }
                    } catch (err: any) {
                      setError(
                        err?.message ||
                          tr(lang, {
                            zh: '发送失败',
                            'zh-TW': '傳送失敗',
                            en: 'Failed to send code',
                            ja: '送信に失敗しました',
                            ko: '전송 실패',
                            de: 'Code konnte nicht gesendet werden',
                            fr: 'Échec de l’envoi du code',
                            es: 'Error al enviar el código'
                          })
                      );
                      if (err?.code === 'TURNSTILE_REQUIRED' || String(err?.message || '').includes('Turnstile')) {
                        setForcedVerifyMode('login');
                      }
                      const ts = (window as any).turnstile;
                      if (ts && turnstileWidgetIdRef.current) {
                        try {
                          ts.reset(turnstileWidgetIdRef.current);
                        } catch {
                          // ignore
                        }
                        setTurnstileToken('');
                      }
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="h-10 shrink-0 rounded-xl border border-[var(--hairline)] bg-[var(--surface-chip)] px-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--glass-hover)] disabled:opacity-50 cursor-pointer"
                >
                  {resetSent
                    ? tr(lang, {
                        zh: '已发送',
                        'zh-TW': '已傳送',
                        en: 'Sent',
                        ja: '送信済み',
                        ko: '전송됨',
                        de: 'Gesendet',
                        fr: 'Envoyé',
                        es: 'Enviado'
                      })
                    : tr(lang, {
                        zh: '发送验证码',
                        'zh-TW': '傳送驗證碼',
                        en: 'Send Code',
                        ja: 'コードを送信',
                        ko: '코드 전송',
                        de: 'Code senden',
                        fr: 'Envoyer le code',
                        es: 'Enviar código'
                      })}
                </button>
              </div>
              {resetSent && (
                <p className="mt-1 text-[11px] text-emerald-500">
                  {tr(lang, {
                    zh: '如该账号已绑定备用邮箱，重置验证码已发出（15 分钟有效）；未绑定请使用注册恢复码重置。',
                    'zh-TW': '若該帳號已綁定備用信箱，重設驗證碼已寄出（15 分鐘有效）；未綁定請使用註冊恢復碼重設。',
                    en: 'If a recovery email is linked, a reset code has been sent (valid for 15 min). Otherwise, use your registration recovery code.',
                    ja: '予備メールアドレスが設定されている場合は再設定コードを送信しました（15分間有効）。未設定の場合は登録時のリカバリーコードをご使用ください。',
                    ko: '복구 이메일이 연결된 경우 재설정 코드가 발송되었습니다(15분 유효). 미연결 시 가입 복구 코드를 사용하세요.',
                    de: 'Falls eine Wiederherstellungs-E-Mail hinterlegt ist, wurde ein Code gesendet (15 Min. gültig). Andernfalls nutzen Sie Ihren Wiederherstellungscode.',
                    fr: 'Si un e-mail de secours est associé, un code a été envoyé (valable 15 min). Sinon, utilisez votre code de récupération.',
                    es: 'Si hay un correo alternativo vinculado, se envió un código (válido 15 min). Si no, usa tu código de recuperación.'
                  })}
                </p>
              )}
            </div>
            {needsTurnstile && <div ref={turnstileRef} className="flex justify-center pt-1" />}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {tr(lang, {
                  zh: '新密码',
                  'zh-TW': '新密碼',
                  en: 'New Password',
                  ja: '新しいパスワード',
                  ko: '새 비밀번호',
                  de: 'Neues Passwort',
                  fr: 'Nouveau mot de passe',
                  es: 'Nueva contraseña'
                })}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={resetNewPwd}
                  onChange={(e) => setResetNewPwd(e.target.value)}
                  placeholder={t('newPasswordPlaceholder')}
                  className="h-10 w-full bg-transparent px-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {t('confirmPassword')}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={resetConfirmPwd}
                  onChange={(e) => setResetConfirmPwd(e.target.value)}
                  placeholder={t('confirmPasswordPlaceholder')}
                  className="h-10 w-full bg-transparent px-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading || !resetEmail.trim() || !resetCode.trim() || resetNewPwd.length < 6 || resetNewPwd !== resetConfirmPwd}
              className="h-10 w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {tr(lang, {
                zh: '确认重置密码',
                'zh-TW': '確認重設密碼',
                en: 'Confirm Reset',
                ja: 'パスワードを変更',
                ko: '비밀번호 재설정 확인',
                de: 'Zurücksetzen bestätigen',
                fr: 'Confirmer la réinitialisation',
                es: 'Confirmar restablecimiento'
              })}
            </button>
          </form>
        ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">{t('emailAddress')}</label>
            <div className="relative flex items-stretch rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
              <div className="flex items-center pl-3 text-[var(--ink-muted)]">
                <Mail className="h-4 w-4" />
              </div>
              <input
                type="text"
                value={localPart}
                onChange={(e) => setLocalPart(e.target.value)}
                placeholder={t('emailAddress')}
                required
                className="h-10 min-w-0 flex-1 bg-transparent px-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
              />
              {!localPart.includes('@') && (
                <div className="flex items-center border-l border-[var(--hairline)] bg-[var(--glass-subtle)]">
                  <GlassSelect
                    value={domain}
                    onChange={(val) => setDomain(val)}
                    variant="embedded"
                    align="right"
                    minMenuWidth={156}
                    ariaLabel={t('selectLoginDomain')}
                    options={config.domains.map((d) => ({ value: d, label: `@${d}` }))}
                  />
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--ink-secondary)]">{t('password')}</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setResetSuccess(false);
                    setResetEmail(localPart.includes('@') ? localPart : localPart ? `${localPart}@${domain}` : '');
                    setResetSent(false);
                    setForgotMode(true);
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {tr(lang, {
                    zh: '忘记密码？',
                    'zh-TW': '忘記密碼？',
                    en: 'Forgot password?',
                    ja: 'パスワードをお忘れですか？',
                    ko: '비밀번호를 잊으셨나요?',
                    de: 'Passwort vergessen?',
                    fr: 'Mot de passe oublié ?',
                    es: '¿Olvidaste tu contraseña?'
                  })}
                </button>
              )}
            </div>
            <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
              <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('enterPassword')}
                required
                className="h-10 w-full bg-transparent px-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'login' && totpRequired && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {tr(lang, {
                  zh: '两步验证动态码 (TOTP)',
                  'zh-TW': '兩步驟驗證動態碼 (TOTP)',
                  en: 'Two-Factor Code (TOTP)',
                  ja: '2段階認証コード (TOTP)',
                  ko: '2단계 인증 코드 (TOTP)',
                  de: 'Zwei-Faktor-Code (TOTP)',
                  fr: 'Code à deux facteurs (TOTP)',
                  es: 'Código 2FA (TOTP)'
                })}
              </label>
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder={tr(lang, {
                  zh: '输入 6 位动态码...',
                  'zh-TW': '輸入 6 位動態碼...',
                  en: '6-digit verification code...',
                  ja: '6桁の確認コードを入力...',
                  ko: '6자리 인증 코드 입력...',
                  de: '6-stelligen Code eingeben...',
                  fr: 'Code à 6 chiffres...',
                  es: 'Código de 6 dígitos...'
                })}
                required
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {t('confirmPassword')}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('confirmPasswordPlaceholder')}
                  required
                  className="h-10 w-full bg-transparent px-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? t('hidePassword') : t('showPassword')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && config.requireInviteCode && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">{t('inviteCode')}</label>
              <div className="flex items-center rounded-lg border border-[var(--hairline)] bg-[var(--surface-input)] px-3 focus-within:border-[var(--accent)]">
                <Ticket className="h-4 w-4 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder={t('enterInviteCode')}
                  required
                  className="h-10 w-full bg-transparent pl-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </div>
          )}

          {needsTurnstile && config.turnstileSiteKey && (
            <div className="flex justify-center pt-1">
              <div ref={turnstileRef} />
            </div>
          )}

          {resetSuccess && !error && (
            <div className="rounded-lg bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-500">
              {tr(lang, {
                zh: '密码已重置，请使用新密码登录。',
                'zh-TW': '密碼已重設，請使用新密碼登入。',
                en: 'Password reset. Please sign in with your new password.',
                ja: 'パスワードを再設定しました。新しいパスワードでログインしてください。',
                ko: '비밀번호가 재설정되었습니다. 새 비밀번호로 로그인하세요.',
                de: 'Passwort zurückgesetzt. Bitte mit dem neuen Passwort anmelden.',
                fr: 'Mot de passe réinitialisé. Veuillez vous connecter avec le nouveau mot de passe.',
                es: 'Contraseña restablecida. Inicia sesión con tu nueva contraseña.'
              })}
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-75 cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === 'login' ? t('enterWorkspace') : t('createAccountAndEnter')}</span>
          </button>
        </form>
        )}
      </div>
    </div>
  );
}
