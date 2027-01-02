import { INTL_LOCALES, tr, type AppLang } from './i18n.tsx';

export function formatRelativeTime(iso: string, lang: AppLang = 'zh'): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return '';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  const locale = INTL_LOCALES[lang] || 'zh-CN';
  if (diffSec < 60) {
    return tr(lang, {
      zh: '刚刚',
      'zh-TW': '剛剛',
      en: 'Just now',
      ja: 'たった今',
      ko: '방금 전',
      de: 'Gerade eben',
      fr: 'À l’instant',
      es: 'Ahora mismo'
    });
  }
  if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    return tr(lang, {
      zh: `${mins} 分钟前`,
      'zh-TW': `${mins} 分鐘前`,
      en: `${mins}m ago`,
      ja: `${mins}分前`,
      ko: `${mins}분 전`,
      de: `vor ${mins} Min.`,
      fr: `il y a ${mins} min`,
      es: `hace ${mins} min`
    });
  }
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    const hhmm = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    const yLabel = tr(lang, {
      zh: '昨天',
      'zh-TW': '昨天',
      en: 'Yesterday',
      ja: '昨日',
      ko: '어제',
      de: 'Gestern',
      fr: 'Hier',
      es: 'Ayer'
    });
    return `${yLabel} ${hhmm}`;
  }
  return date.toLocaleDateString(locale, { month: 'numeric', day: 'numeric' });
}

export function formatFullDateTime(iso: string, lang: AppLang = 'zh'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(INTL_LOCALES[lang] || 'zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

export function formatDateShort(iso: string | null | undefined, permanentLabel: string): string {
  if (!iso) return permanentLabel;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export function getInitial(text: string): string {
  const clean = (text || '?').trim();
  return (clean[0] || '?').toUpperCase();
}
