import { useEffect, useRef, type RefObject } from 'react';
import { TURNSTILE_LANG_MAP, type AppLang } from '../lib/i18n.tsx';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme: 'light' | 'dark';
      language: string;
      callback: (token: string) => void;
      'expired-callback'?: () => void;
    }
  ) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
}

function getTurnstile(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

interface UseTurnstileOptions {
  enabled: boolean;
  siteKey: string;
  isDark: boolean;
  lang: AppLang;
  containerRef: RefObject<HTMLDivElement | null>;
  onToken: (token: string) => void;
  onExpired?: () => void;
  resetKey?: string | number | boolean;
}

export function useTurnstile({
  enabled,
  siteKey,
  isDark,
  lang,
  containerRef,
  onToken,
  onExpired,
  resetKey
}: UseTurnstileOptions): { reset: () => void } {
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onExpiredRef = useRef(onExpired);
  onTokenRef.current = onToken;
  onExpiredRef.current = onExpired;

  useEffect(() => {
    if (!enabled || !siteKey) {
      return;
    }

    let cancelled = false;
    let attachedScript: HTMLScriptElement | null = null;

    const renderWidget = () => {
      const ts = getTurnstile();
      if (cancelled || !ts || !containerRef.current) return;
      if (widgetIdRef.current) {
        try {
          ts.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
      widgetIdRef.current = ts.render(containerRef.current, {
        sitekey: siteKey,
        theme: isDark ? 'dark' : 'light',
        language: TURNSTILE_LANG_MAP[lang] || 'auto',
        callback: (token: string) => onTokenRef.current(token),
        'expired-callback': () => onExpiredRef.current?.()
      });
    };

    if (getTurnstile()) {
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
        attachedScript = existingScript;
        attachedScript.addEventListener('load', renderWidget);
      }
    }

    return () => {
      cancelled = true;
      if (attachedScript) {
        attachedScript.removeEventListener('load', renderWidget);
      }
      const ts = getTurnstile();
      if (ts && widgetIdRef.current) {
        try {
          ts.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [enabled, siteKey, isDark, lang, containerRef, resetKey]);

  return {
    reset: () => {
      const ts = getTurnstile();
      if (ts && widgetIdRef.current) {
        try {
          ts.reset(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
    }
  };
}
