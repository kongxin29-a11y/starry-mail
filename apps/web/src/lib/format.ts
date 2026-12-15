import { INTL_LOCALES, type AppLang } from './i18n.tsx';

export function formatRelativeTime(iso: string, lang: AppLang = 'zh'): string {
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return '';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  const locale = INTL_LOCALES[lang] || 'zh-CN';
  const isCjkZh = lang === 'zh' || lang === 'zh-TW';
  if (diffSec < 60) {
    if (isCjkZh) return lang === 'zh-TW' ? '剛剛' : '刚刚';
    if (lang === 'ja') return 'たった今';
    if (lang === 'ko') return '방금 전';
    return 'Just now';
  }
  if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    if (isCjkZh) return lang === 'zh-TW' ? `${mins} 分鐘前` : `${mins} 分钟前`;
    if (lang === 'ja') return `${mins}分前`;
    if (lang === 'ko') return `${mins}분 전`;
    return `${mins}m ago`;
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
    return isCjkZh ? `昨天 ${hhmm}` : `Yesterday ${hhmm}`;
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
