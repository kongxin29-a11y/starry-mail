import { ExternalLink } from 'lucide-react';
import { tr, useI18n } from '../../lib/i18n.tsx';

declare const __APP_VERSION__: string;

const CURRENT_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'v1.4.0';

export function UpdateCheckTab() {
  const { lang } = useI18n();

  return (
    <div className="space-y-4">
      <div className="rounded-[24px] border border-[var(--hairline-soft)] bg-[var(--glass-subtle)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-[var(--ink)]">
              {tr(lang, {
                zh: '关于',
                'zh-TW': '關於',
                en: 'About',
                ja: '概要',
                ko: '정보',
                de: 'Über',
                fr: 'À propos',
                es: 'Acerca de'
              })}
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              StarryMail · {CURRENT_VERSION}
            </p>
          </div>
          <a
            href="https://github.com/kongxin29-a11y/starry-mail"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--surface-input)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--glass-hover)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>
        </div>
      </div>
    </div>
  );
}
