import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Globe, Loader2, Lock, Mail, Moon, Sun, Ticket } from 'lucide-react';
import type { SystemConfigPublic, UserSummary } from '@starry-mail/shared';
import { api, setSavedToken } from '../lib/api.ts';
import { GlassSelect } from './GlassSelect.tsx';
import { BrandLogo } from './BrandLogo.tsx';
import { OpticalBackdrop } from './OpticalBackdrop.tsx';
import { APP_LANGUAGE_OPTIONS, useI18n, type AppLang } from '../lib/i18n.tsx';

interface AuthViewProps {
  config: SystemConfigPublic;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefreshConfig?: () => Promise<void>;
  onAuthenticated: (user: UserSummary, token: string) => void;
}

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
  const [registeredRecovery, setRegisteredRecovery] = useState<{
    code: string;
    user: UserSummary;
    token: string;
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
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken('')
      });
    };

    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existingScript = document.getElementById('cf-turnstile-script');
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = renderWidget;
        document.head.appendChild(script);
      } else {
        existingScript.addEventListener('load', renderWidget);
      }
    }

    return () => {
      cancelled = true;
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
  }, [needsTurnstile, config.turnstileSiteKey, isDark, mode]);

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
        const res = await api.login(fullEmail, password, turnstileToken || undefined);
        setSavedToken(res.token);
        onAuthenticated(res.user, res.token);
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
        setSavedToken(res.token);
        if (res.recoveryCode) {
          setRegisteredRecovery({ code: res.recoveryCode, user: res.user, token: res.token });
        } else {
          onAuthenticated(res.user, res.token);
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

      <div className="liquid-sheet relative z-10 w-full max-w-[470px] rounded-[28px] p-9">
        <div className="mb-6 flex items-center gap-3.5">
          <BrandLogo size={46} className="shrink-0 drop-shadow-[0_8px_20px_rgba(10,132,255,0.35)]" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--ink)]">
              {config.siteName}
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              {mode === 'login' ? t('authSubtitleLogin') : t('authSubtitleRegister')}
            </p>
          </div>
        </div>

        {config.allowRegister && (
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-[var(--surface-chip)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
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
                setError('');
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
              {lang.startsWith('zh') ? '注册成功！请保存您的账号恢复码' : 'Save Your Recovery Code'}
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              {lang.startsWith('zh')
                ? '如忘记密码，可使用此一次性恢复码直接重置密码（仅显示一次，请妥善保存）：'
                : 'Use this one-time recovery code to reset your password if you forget it:'}
            </p>
            <div className="flex items-center justify-between rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5">
              <code className="font-mono text-base font-bold tracking-wider text-[var(--accent)]">
                {registeredRecovery.code}
              </code>
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(registeredRecovery.code)}
                className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
              >
                {lang.startsWith('zh') ? '复制' : 'Copy'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onAuthenticated(registeredRecovery.user, registeredRecovery.token)}
              className="h-10 w-full rounded-xl bg-[var(--accent)] text-sm font-semibold text-white transition hover:opacity-90 cursor-pointer"
            >
              {lang.startsWith('zh') ? '我已保存，进入工作台' : 'I Saved It, Continue'}
            </button>
          </div>
        ) : forgotMode ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError('');
              if (resetNewPwd !== resetConfirmPwd) {
                setError(lang.startsWith('zh') ? '两次输入的新密码不一致' : 'Passwords do not match');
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
              } catch (err: any) {
                setError(err?.message || '重置失败');
              } finally {
                setLoading(false);
              }
            }}
            className="space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--ink)]">
                {lang.startsWith('zh') ? '自主找回密码' : 'Reset Password'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setForgotMode(false);
                }}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                {lang.startsWith('zh') ? '返回登录' : 'Back to Login'}
              </button>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {lang.startsWith('zh') ? '完整邮箱地址' : 'Full Email'}
              </label>
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder={lang.startsWith('zh') ? '输入完整邮箱地址...' : 'Enter full email address...'}
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {lang.startsWith('zh') ? '恢复码 / 验证码' : 'Recovery / Reset Code'}
              </label>
              <input
                type="text"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder={lang.startsWith('zh') ? '输入注册时保存的恢复码（如 SR-XXXX-XXXX）...' : 'Recovery code (e.g. SR-XXXX-XXXX)...'}
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--ink-secondary)]">
                {lang.startsWith('zh') ? '新密码' : 'New Password'}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={resetNewPwd}
                  onChange={(e) => setResetNewPwd(e.target.value)}
                  placeholder={lang.startsWith('zh') ? '输入新密码（至少 6 位）...' : 'New password (min 6 chars)...'}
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
                {lang.startsWith('zh') ? '确认新密码' : 'Confirm New Password'}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--surface-input)] px-3 transition focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={resetConfirmPwd}
                  onChange={(e) => setResetConfirmPwd(e.target.value)}
                  placeholder={lang.startsWith('zh') ? '再次输入新密码...' : 'Re-enter new password...'}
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
              {lang.startsWith('zh') ? '确认重置密码' : 'Confirm Reset'}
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
                    setResetEmail(localPart.includes('@') ? localPart : localPart ? `${localPart}@${domain}` : '');
                    setResetSent(false);
                    setForgotMode(true);
                  }}
                  className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {lang.startsWith('zh') ? '忘记密码？' : 'Forgot password?'}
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
                {lang.startsWith('zh') ? '两步验证动态码 (TOTP)' : '2FA Code (TOTP)'}
              </label>
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder={lang.startsWith('zh') ? '输入 6 位动态码...' : '6-digit code...'}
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
