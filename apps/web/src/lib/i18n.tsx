import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { zh, type I18nKey } from './locales/zh.ts';

export type { I18nKey };

export type AppLang = 'zh' | 'zh-TW' | 'en' | 'ja' | 'ko' | 'de' | 'fr' | 'es';

export const APP_LANGUAGE_OPTIONS: Array<{ value: AppLang; label: string; nativeBadge?: string }> = [
  { value: 'zh', label: '简体中文', nativeBadge: 'ZH' },
  { value: 'zh-TW', label: '繁體中文', nativeBadge: 'TW' },
  { value: 'en', label: 'English', nativeBadge: 'EN' },
  { value: 'ja', label: '日本語', nativeBadge: 'JA' },
  { value: 'ko', label: '한국어', nativeBadge: 'KO' },
  { value: 'de', label: 'Deutsch', nativeBadge: 'DE' },
  { value: 'fr', label: 'Français', nativeBadge: 'FR' },
  { value: 'es', label: 'Español', nativeBadge: 'ES' }
];

export const INTL_LOCALES: Record<AppLang, string> = {
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  en: 'en-US',
  ja: 'ja-JP',
  ko: 'ko-KR',
  de: 'de-DE',
  fr: 'fr-FR',
  es: 'es-ES'
};

export const TURNSTILE_LANG_MAP: Record<AppLang, string> = {
  zh: 'zh-cn',
  'zh-TW': 'zh-tw',
  en: 'en',
  ja: 'ja',
  ko: 'ko',
  de: 'de',
  fr: 'fr',
  es: 'es'
};

const STORAGE_KEY = 'relaymail.lang';
const VALID_LANGS = new Set<AppLang>(['zh', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es']);

const LOADED_DICTS: Partial<Record<AppLang, Partial<Record<I18nKey, string>>>> = { zh };
const LOADING_DICTS = new Map<AppLang, Promise<Partial<Record<I18nKey, string>>>>();

export function loadLocale(lang: AppLang): Promise<Partial<Record<I18nKey, string>>> {
  const cached = LOADED_DICTS[lang];
  if (cached) return Promise.resolve(cached);
  const inflight = LOADING_DICTS.get(lang);
  if (inflight) return inflight;

  let importer: Promise<{ default: Partial<Record<I18nKey, string>> }>;
  switch (lang) {
    case 'zh-TW':
      importer = import('./locales/zh-TW.ts');
      break;
    case 'en':
      importer = import('./locales/en.ts');
      break;
    case 'ja':
      importer = import('./locales/ja.ts');
      break;
    case 'ko':
      importer = import('./locales/ko.ts');
      break;
    case 'de':
      importer = import('./locales/de.ts');
      break;
    case 'fr':
      importer = import('./locales/fr.ts');
      break;
    case 'es':
      importer = import('./locales/es.ts');
      break;
    default:
      return Promise.resolve(zh);
  }

  const task = importer
    .then((mod) => {
      const dict = mod.default || {};
      LOADED_DICTS[lang] = dict;
      return dict;
    })
    .catch((err) => {
      console.error(`Failed to load locale "${lang}":`, err);
      return {};
    })
    .finally(() => {
      LOADING_DICTS.delete(lang);
    });

  LOADING_DICTS.set(lang, task);
  return task;
}

export function preloadAllLocales(): void {
  const all: AppLang[] = ['zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es'];
  for (const code of all) {
    if (!LOADED_DICTS[code] && !LOADING_DICTS.has(code)) {
      void loadLocale(code);
    }
  }
}

export async function preloadSavedLang(): Promise<AppLang> {
  const saved = getSavedLang();
  if (saved !== 'zh') {
    await loadLocale(saved);
  }
  return saved;
}

export function getSavedLang(): AppLang {
  if (typeof window === 'undefined') return 'zh';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as AppLang | null;
    if (saved && VALID_LANGS.has(saved)) return saved;
    const cfgRaw = window.localStorage.getItem('starrymail.configCache');
    if (cfgRaw) {
      const parsed = JSON.parse(cfgRaw) as { defaultLang?: AppLang };
      if (parsed?.defaultLang && VALID_LANGS.has(parsed.defaultLang)) {
        return parsed.defaultLang;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return 'zh';
}

export function translate(
  lang: AppLang,
  key: I18nKey,
  params?: Record<string, string | number>
): string {
  const template = LOADED_DICTS[lang]?.[key] ?? zh[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, token) =>
    params[token] !== undefined ? String(params[token]) : `{${token}}`
  );
}

interface I18nContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  applyDefaultLang: (next: AppLang | undefined) => void;
  t: (key: I18nKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'zh',
  setLang: () => {},
  applyDefaultLang: () => {},
  t: (key, params) => translate('zh', key, params)
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => getSavedLang());
  const [dictVersion, setDictVersion] = useState(0);
  const langReqSeqRef = useRef(0);

  useEffect(() => {
    document.documentElement.lang = INTL_LOCALES[lang] || 'zh-CN';
    if (lang !== 'zh' && !LOADED_DICTS[lang]) {
      let active = true;
      void loadLocale(lang).then(() => {
        if (active) setDictVersion((v) => v + 1);
      });
      return () => {
        active = false;
      };
    }
  }, [lang]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        const next = e.newValue as AppLang | null;
        if (next && VALID_LANGS.has(next)) {
          const seq = ++langReqSeqRef.current;
          if (next === 'zh' || LOADED_DICTS[next]) {
            setLangState(next);
          } else {
            void loadLocale(next).then(() => {
              if (seq !== langReqSeqRef.current) return;
              setLangState(next);
              setDictVersion((v) => v + 1);
            });
          }
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setLang = useCallback((next: AppLang) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage access errors
    }
    const seq = ++langReqSeqRef.current;
    if (next === 'zh' || LOADED_DICTS[next]) {
      setLangState(next);
    } else {
      void loadLocale(next).then(() => {
        if (seq !== langReqSeqRef.current) return;
        setLangState(next);
        setDictVersion((v) => v + 1);
      });
    }
  }, []);

  const applyDefaultLang = useCallback((next: AppLang | undefined) => {
    if (!next || !VALID_LANGS.has(next)) return;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && VALID_LANGS.has(saved as AppLang)) return;
    } catch {
      // ignore storage access errors
    }
    const seq = ++langReqSeqRef.current;
    if (next === 'zh' || LOADED_DICTS[next]) {
      setLangState(next);
    } else {
      void loadLocale(next).then(() => {
        if (seq !== langReqSeqRef.current) return;
        setLangState(next);
        setDictVersion((v) => v + 1);
      });
    }
  }, []);

  const t = useCallback(
    (key: I18nKey, params?: Record<string, string | number>) => {
      void dictVersion;
      return translate(lang, key, params);
    },
    [lang, dictVersion]
  );

  const contextValue = useMemo(
    () => ({ lang, setLang, applyDefaultLang, t }),
    [lang, setLang, applyDefaultLang, t]
  );

  return (
    <I18nContext.Provider value={contextValue}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export type MultiLangMap = {
  zh: string;
  'zh-TW'?: string;
  en: string;
  ja?: string;
  ko?: string;
  de?: string;
  fr?: string;
  es?: string;
};

/**
 * Lightweight inline translator for component-level UI labels across all 8 supported languages.
 */
export function tr(lang: AppLang, map: MultiLangMap): string {
  return map[lang] ?? (lang === 'zh-TW' ? map.zh : map.en);
}

const GEO_TOKEN_I18N: Array<[RegExp, MultiLangMap]> = [
  [/中国香港/g, { zh: '中国香港', 'zh-TW': '中國香港', en: 'Hong Kong', ja: '香港', ko: '홍콩', de: 'Hongkong', fr: 'Hong Kong', es: 'Hong Kong' }],
  [/中国台湾/g, { zh: '中国台湾', 'zh-TW': '中國台灣', en: 'Taiwan', ja: '台湾', ko: '대만', de: 'Taiwan', fr: 'Taïwan', es: 'Taiwán' }],
  [/中国澳门/g, { zh: '中国澳门', 'zh-TW': '中國澳門', en: 'Macao', ja: 'マカオ', ko: '마카오', de: 'Macau', fr: 'Macao', es: 'Macao' }],
  [/中国(?!电信|联通|移动|電信|聯通|移動)/g, { zh: '中国', 'zh-TW': '中國', en: 'China', ja: '中国', ko: '중국', de: 'China', fr: 'Chine', es: 'China' }],
  [/日本/g, { zh: '日本', 'zh-TW': '日本', en: 'Japan', ja: '日本', ko: '일본', de: 'Japan', fr: 'Japon', es: 'Japón' }],
  [/韩国/g, { zh: '韩国', 'zh-TW': '韓國', en: 'South Korea', ja: '韓国', ko: '대한민국', de: 'Südkorea', fr: 'Corée du Sud', es: 'Corea del Sur' }],
  [/新加坡/g, { zh: '新加坡', 'zh-TW': '新加坡', en: 'Singapore', ja: 'シンガポール', ko: '싱가포르', de: 'Singapur', fr: 'Singapour', es: 'Singapur' }],
  [/美国/g, { zh: '美国', 'zh-TW': '美國', en: 'United States', ja: 'アメリカ', ko: '미국', de: 'USA', fr: 'États-Unis', es: 'Estados Unidos' }],
  [/加拿大/g, { zh: '加拿大', 'zh-TW': '加拿大', en: 'Canada', ja: 'カナダ', ko: '캐나다', de: 'Kanada', fr: 'Canada', es: 'Canadá' }],
  [/英国/g, { zh: '英国', 'zh-TW': '英國', en: 'United Kingdom', ja: 'イギリス', ko: '영국', de: 'Großbritannien', fr: 'Royaume-Uni', es: 'Reino Unido' }],
  [/德国/g, { zh: '德国', 'zh-TW': '德國', en: 'Germany', ja: 'ドイツ', ko: '독일', de: 'Deutschland', fr: 'Allemagne', es: 'Alemania' }],
  [/法国/g, { zh: '法国', 'zh-TW': '法國', en: 'France', ja: 'フランス', ko: '프랑스', de: 'Frankreich', fr: 'France', es: 'Francia' }],
  [/荷兰/g, { zh: '荷兰', 'zh-TW': '荷蘭', en: 'Netherlands', ja: 'オランダ', ko: '네덜란드', de: 'Niederlande', fr: 'Pays-Bas', es: 'Países Bajos' }],
  [/本地回环/g, { zh: '本地回环', 'zh-TW': '本機迴環', en: 'Localhost', ja: 'ローカルホスト', ko: '로컬호스트', de: 'Lokal', fr: 'Local', es: 'Local' }],
  [/\bOsaka\b|大阪/gi, { zh: '大阪', 'zh-TW': '大阪', en: 'Osaka', ja: '大阪', ko: '오사카', de: 'Osaka', fr: 'Osaka', es: 'Osaka' }],
  [/\bTokyo\b|东京|東京/gi, { zh: '东京', 'zh-TW': '東京', en: 'Tokyo', ja: '東京', ko: '도쿄', de: 'Tokio', fr: 'Tokyo', es: 'Tokio' }],
  [/\bChiba\b|千叶|千葉/gi, { zh: '千叶', 'zh-TW': '千葉', en: 'Chiba', ja: '千葉', ko: '지바', de: 'Chiba', fr: 'Chiba', es: 'Chiba' }],
  [/\bYokohama\b|横滨|横浜/gi, { zh: '横滨', 'zh-TW': '橫濱', en: 'Yokohama', ja: '横浜', ko: '요코하마', de: 'Yokohama', fr: 'Yokohama', es: 'Yokohama' }],
  [/\bNagoya\b|名古屋/gi, { zh: '名古屋', 'zh-TW': '名古屋', en: 'Nagoya', ja: '名古屋', ko: '나고야', de: 'Nagoya', fr: 'Nagoya', es: 'Nagoya' }],
  [/\bFukuoka\b|福冈|福岡/gi, { zh: '福冈', 'zh-TW': '福岡', en: 'Fukuoka', ja: '福岡', ko: '후쿠오카', de: 'Fukuoka', fr: 'Fukuoka', es: 'Fukuoka' }],
  [/\bSapporo\b|札幌/gi, { zh: '札幌', 'zh-TW': '札幌', en: 'Sapporo', ja: '札幌', ko: '삿포로', de: 'Sapporo', fr: 'Sapporo', es: 'Sapporo' }],
  [/\bKyoto\b|京都/gi, { zh: '京都', 'zh-TW': '京都', en: 'Kyoto', ja: '京都', ko: '교토', de: 'Kyoto', fr: 'Kyoto', es: 'Kioto' }],
  [/\bChengdu\b|成都/gi, { zh: '成都', 'zh-TW': '成都', en: 'Chengdu', ja: '成都', ko: '청두', de: 'Chengdu', fr: 'Chengdu', es: 'Chengdu' }],
  [/\bSichuan\b|四川/gi, { zh: '四川', 'zh-TW': '四川', en: 'Sichuan', ja: '四川', ko: '쓰촨', de: 'Sichuan', fr: 'Sichuan', es: 'Sichuan' }],
  [/\bBeijing\b|北京/gi, { zh: '北京', 'zh-TW': '北京', en: 'Beijing', ja: '北京', ko: '베이징', de: 'Peking', fr: 'Pékin', es: 'Pekín' }],
  [/\bShanghai\b|上海/gi, { zh: '上海', 'zh-TW': '上海', en: 'Shanghai', ja: '上海', ko: '상하이', de: 'Shanghai', fr: 'Shanghai', es: 'Shanghái' }],
  [/\bGuangzhou\b|广州|廣州/gi, { zh: '广州', 'zh-TW': '廣州', en: 'Guangzhou', ja: '広州', ko: '광저우', de: 'Guangzhou', fr: 'Guangzhou', es: 'Guangzhou' }],
  [/\bShenzhen\b|深圳/gi, { zh: '深圳', 'zh-TW': '深圳', en: 'Shenzhen', ja: '深セン', ko: '선전', de: 'Shenzhen', fr: 'Shenzhen', es: 'Shenzhen' }],
  [/\bGuangdong\b|广东|廣東/gi, { zh: '广东', 'zh-TW': '廣東', en: 'Guangdong', ja: '広東', ko: '광둥', de: 'Guangdong', fr: 'Guangdong', es: 'Guangdong' }],
  [/\bHangzhou\b|杭州/gi, { zh: '杭州', 'zh-TW': '杭州', en: 'Hangzhou', ja: '杭州', ko: '항저우', de: 'Hangzhou', fr: 'Hangzhou', es: 'Hangzhou' }],
  [/\bSeoul\b|首尔|首爾/gi, { zh: '首尔', 'zh-TW': '首爾', en: 'Seoul', ja: 'ソウル', ko: '서울', de: 'Seoul', fr: 'Séoul', es: 'Seúl' }],
  [/\bTaipei\b|台北|臺北/gi, { zh: '台北', 'zh-TW': '臺北', en: 'Taipei', ja: '台北', ko: '타이베이', de: 'Taipei', fr: 'Taipei', es: 'Taipéi' }],
  [/\bSingapore\b/gi, { zh: '新加坡', 'zh-TW': '新加坡', en: 'Singapore', ja: 'シンガポール', ko: '싱가포르', de: 'Singapur', fr: 'Singapour', es: 'Singapur' }],
  [/\bHong Kong\b/gi, { zh: '香港', 'zh-TW': '香港', en: 'Hong Kong', ja: '香港', ko: '홍콩', de: 'Hongkong', fr: 'Hong Kong', es: 'Hong Kong' }],
  [/\bLos Angeles\b|洛杉矶/gi, { zh: '洛杉矶', 'zh-TW': '洛杉磯', en: 'Los Angeles', ja: 'ロサンゼルス', ko: '로스앤젤레스', de: 'Los Angeles', fr: 'Los Angeles', es: 'Los Ángeles' }],
  [/\bSan Jose\b|圣何塞/gi, { zh: '圣何塞', 'zh-TW': '聖荷西', en: 'San Jose', ja: 'サンノゼ', ko: '산호세', de: 'San Jose', fr: 'San José', es: 'San José' }],
  [/\bSeattle\b|西雅图/gi, { zh: '西雅图', 'zh-TW': '西雅圖', en: 'Seattle', ja: 'シアトル', ko: '시애틀', de: 'Seattle', fr: 'Seattle', es: 'Seattle' }],
  [/\bNew York\b|纽约/gi, { zh: '纽约', 'zh-TW': '紐約', en: 'New York', ja: 'ニューヨーク', ko: '뉴욕', de: 'New York', fr: 'New York', es: 'Nueva York' }],
  [/\bLondon\b|伦敦/gi, { zh: '伦敦', 'zh-TW': '倫敦', en: 'London', ja: 'ロンドン', ko: '런던', de: 'London', fr: 'Londres', es: 'Londres' }],
  [/\bFrankfurt\b|法兰克福/gi, { zh: '法兰克福', 'zh-TW': '法蘭克福', en: 'Frankfurt', ja: 'フランクフルト', ko: '프랑크푸르트', de: 'Frankfurt', fr: 'Francfort', es: 'Fráncfort' }],
  [/\bAmsterdam\b|阿姆斯特丹/gi, { zh: '阿姆斯特丹', 'zh-TW': '阿姆斯特丹', en: 'Amsterdam', ja: 'アムステルダム', ko: '암스테르담', de: 'Amsterdam', fr: 'Amsterdam', es: 'Ámsterdam' }],
  [/\bParis\b|巴黎/gi, { zh: '巴黎', 'zh-TW': '巴黎', en: 'Paris', ja: 'パリ', ko: '파리', de: 'Paris', fr: 'Paris', es: 'París' }],
  [/Amazon Data Services[^)]*|AWS 云节点|AWS 節點/gi, { zh: 'AWS 云节点', 'zh-TW': 'AWS 雲節點', en: 'AWS', ja: 'AWS ノード', ko: 'AWS 노드', de: 'AWS', fr: 'AWS', es: 'AWS' }],
  [/Chinatelecom[^)]*|中国电信|中國電信/gi, { zh: '中国电信', 'zh-TW': '中國電信', en: 'China Telecom', ja: 'チャイナテレコム', ko: '차이나텔레콤', de: 'China Telecom', fr: 'China Telecom', es: 'China Telecom' }],
  [/China Unicom[^)]*|中国联通|中國聯通/gi, { zh: '中国联通', 'zh-TW': '中國聯通', en: 'China Unicom', ja: 'チャイナユニコム', ko: '차이나유니콤', de: 'China Unicom', fr: 'China Unicom', es: 'China Unicom' }],
  [/China Mobile[^)]*|中国移动|中國移動/gi, { zh: '中国移动', 'zh-TW': '中國移動', en: 'China Mobile', ja: 'チャイナモバイル', ko: '차이나모바일', de: 'China Mobile', fr: 'China Mobile', es: 'China Mobile' }]
];

export function localizeGeoLocation(raw: string | undefined, lang: AppLang): string {
  if (!raw) return tr(lang, { zh: '未知地区', 'zh-TW': '未知地區', en: 'Unknown', ja: '不明な地域', ko: '알 수 없음', de: 'Unbekannt', fr: 'Inconnu', es: 'Desconocido' });
  let text = raw;
  for (const [pattern, map] of GEO_TOKEN_I18N) {
    text = text.replace(pattern, tr(lang, map));
  }
  return text;
}

export function localizeRoleName(name: string | undefined, lang: AppLang): string {
  const raw = (name || '').trim();
  if (!raw) return '';
  if (raw === '超级管理员') {
    return tr(lang, { zh: '超级管理员', 'zh-TW': '超級管理員', en: 'Super Admin', ja: 'スーパー管理者', ko: '최고 관리자', de: 'Super-Admin', fr: 'Super Admin', es: 'Superadmin' });
  }
  if (raw === '标准成员') {
    return tr(lang, { zh: '标准成员', 'zh-TW': '標準成員', en: 'Member', ja: 'メンバー', ko: '일반 회원', de: 'Mitglied', fr: 'Membre', es: 'Miembro' });
  }
  if (raw === '受限访客') {
    return tr(lang, { zh: '受限访客', 'zh-TW': '受限訪客', en: 'Restricted Guest', ja: '制限ゲスト', ko: '제한된 게스트', de: 'Eingeschränkter Gast', fr: 'Invité restreint', es: 'Invitado restringido' });
  }
  return raw;
}

export function localizeAuditDetail(detail: string | undefined, lang: AppLang): string {
  const raw = (detail || '').trim();
  if (!raw || lang === 'zh') return raw;

  let m: RegExpMatchArray | null;
  if ((m = raw.match(/^彻底删除\s+(\d+)\s+封邮件$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `徹底刪除 ${n} 封郵件`, en: `Permanently deleted ${n} email(s)`, ja: `${n} 件のメールを完全削除`, ko: `메일 ${n}개 영구 삭제`, de: `${n} E-Mail(s) endgültig gelöscht`, fr: `${n} e-mail(s) supprimé(s) définitivement`, es: `${n} correo(s) eliminado(s) definitivamente` });
  }
  if ((m = raw.match(/^(?:将\s*(\d+)\s*封邮件移入回收站|移入回收站\s+(\d+)\s+封邮件)$/))) {
    const n = m[1] || m[2];
    return tr(lang, { zh: raw, 'zh-TW': `移入資源回收筒 ${n} 封郵件`, en: `Moved ${n} email(s) to Trash`, ja: `${n} 件をゴミ箱へ移動`, ko: `메일 ${n}개 휴지통으로 이동`, de: `${n} E-Mail(s) in Papierkorb verschoben`, fr: `${n} e-mail(s) mis à la corbeille`, es: `${n} correo(s) movido(s) a papelera` });
  }
  if ((m = raw.match(/^从回收站恢复\s+(\d+)\s+封邮件$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `從資源回收筒還原 ${n} 封郵件`, en: `Restored ${n} email(s) from Trash`, ja: `${n} 件のメールを復元`, ko: `메일 ${n}개 복원`, de: `${n} E-Mail(s) wiederhergestellt`, fr: `${n} e-mail(s) restauré(s)`, es: `${n} correo(s) restaurado(s)` });
  }
  if ((m = raw.match(/^清空回收站（共\s*(\d+)\s*封）$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `清空資源回收筒（共 ${n} 封）`, en: `Emptied Trash (${n} emails)`, ja: `ゴミ箱を空にしました（${n} 件）`, ko: `휴지통 비움 (${n}통)`, de: `Papierkorb geleert (${n} Mails)`, fr: `Corbeille vidée (${n} messages)`, es: `Papelera vaciada (${n} correos)` });
  }
  if ((m = raw.match(/^管理员按条件清理了\s+(\d+)\s+封邮件$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `管理員依條件清理了 ${n} 封郵件`, en: `Admin cleaned ${n} matching email(s)`, ja: `管理者が条件に一致するメール ${n} 件を削除`, ko: `관리자가 조건 일치 메일 ${n}통 정리`, de: `Admin bereinigte ${n} E-Mail(s)`, fr: `Admin a nettoyé ${n} e-mail(s)`, es: `Admin limpió ${n} correo(s)` });
  }
  if ((m = raw.match(/^创建副邮箱\s+(.+)$/))) {
    const addr = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `建立副信箱 ${addr}`, en: `Created alias ${addr}`, ja: `エイリアス ${addr} を作成`, ko: `별칭 ${addr} 생성`, de: `Alias ${addr} erstellt`, fr: `Alias ${addr} créé`, es: `Alias ${addr} creado` });
  }
  if ((m = raw.match(/^删除了副邮箱\s+(.+)$/))) {
    const addr = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `刪除了副信箱 ${addr}`, en: `Deleted alias ${addr}`, ja: `エイリアス ${addr} を削除`, ko: `별칭 ${addr} 삭제됨`, de: `Alias ${addr} gelöscht`, fr: `Alias ${addr} supprimé`, es: `Alias ${addr} eliminado` });
  }
  if ((m = raw.match(/^管理员删除用户\s+(\S+)\s+的副邮箱\s+(.+)$/))) {
    const [, u, addr] = m;
    return tr(lang, { zh: raw, 'zh-TW': `管理員刪除使用者 ${u} 的副信箱 ${addr}`, en: `Admin deleted alias ${addr} of ${u}`, ja: `管理者が ${u} のエイリアス ${addr} を削除`, ko: `관리자가 ${u}의 별칭 ${addr} 삭제`, de: `Admin löschte Alias ${addr} von ${u}`, fr: `Admin a supprimé l’alias ${addr} de ${u}`, es: `Admin eliminó el alias ${addr} de ${u}` });
  }
  if (raw === '更新副邮箱设置') {
    return tr(lang, { zh: raw, 'zh-TW': '更新副信箱設定', en: 'Updated alias settings', ja: 'エイリアス設定を更新', ko: '별칭 설정 업데이트', de: 'Alias-Einstellungen aktualisiert', fr: 'Paramètres d’alias mis à jour', es: 'Ajustes de alias actualizados' });
  }
  if (raw === '管理员登录工作台') {
    return tr(lang, { zh: raw, 'zh-TW': '管理員登入工作台', en: 'Admin signed in to workspace', ja: '管理者がログインしました', ko: '관리자 로그인', de: 'Admin angemeldet', fr: 'Connexion administrateur', es: 'Inicio de sesión de administrador' });
  }
  if (raw === '用户登录工作台') {
    return tr(lang, { zh: raw, 'zh-TW': '使用者登入工作台', en: 'User signed in to workspace', ja: 'ユーザーがログインしました', ko: '사용자 로그인', de: 'Benutzer angemeldet', fr: 'Connexion utilisateur', es: 'Inicio de sesión de usuario' });
  }
  if ((m = raw.match(/^尝试登录\s+(\S+)\s+失败：(.+)$/))) {
    const [, email, reason] = m;
    return tr(lang, { zh: raw, 'zh-TW': `嘗試登入 ${email} 失敗：${reason}`, en: `Failed sign-in for ${email}: ${reason}`, ja: `${email} のログイン失敗: ${reason}`, ko: `${email} 로그인 실패: ${reason}`, de: `Fehlgeschlagener Login für ${email}: ${reason}`, fr: `Échec de connexion pour ${email} : ${reason}`, es: `Error de inicio de sesión para ${email}: ${reason}` });
  }
  if (raw === '自主注册新账号') {
    return tr(lang, { zh: raw, 'zh-TW': '自助註冊新帳號', en: 'Self-registered new account', ja: '新規アカウント登録', ko: '새 계정 가입', de: 'Neues Konto registriert', fr: 'Nouveau compte créé', es: 'Nueva cuenta registrada' });
  }
  if (raw === '用户自主注销账号') {
    return tr(lang, { zh: raw, 'zh-TW': '使用者自助註銷帳號', en: 'User deleted own account', ja: 'ユーザーがアカウントを削除しました', ko: '사용자 본인 계정 삭제', de: 'Benutzer hat Konto gelöscht', fr: 'Compte supprimé par l’utilisateur', es: 'Usuario eliminó su cuenta' });
  }
  if (raw === '强制下线所有设备会话') {
    return tr(lang, { zh: raw, 'zh-TW': '強制登出所有裝置工作階段', en: 'Signed out all devices', ja: 'すべての端末からログアウト', ko: '모든 기기 세션 종료', de: 'Alle Geräte abgemeldet', fr: 'Tous les appareils déconnectés', es: 'Sesiones cerradas en todos los dispositivos' });
  }
  if (raw === '重新生成账户恢复码') {
    return tr(lang, { zh: raw, 'zh-TW': '重新產生帳號復原碼', en: 'Regenerated account recovery code', ja: 'リカバリーコードを再生成', ko: '복구 코드 재발급', de: 'Wiederherstellungscode neu erstellt', fr: 'Code de récupération régénéré', es: 'Código de recuperación regenerado' });
  }
  if (raw === '更新备用找回邮箱') {
    return tr(lang, { zh: raw, 'zh-TW': '更新備用找回信箱', en: 'Updated recovery email', ja: '予備メールアドレスを更新', ko: '복구 이메일 업데이트', de: 'Wiederherstellungs-E-Mail aktualisiert', fr: 'E-mail de secours mis à jour', es: 'Correo de recuperación actualizado' });
  }
  if (raw === '解绑备用找回邮箱') {
    return tr(lang, { zh: raw, 'zh-TW': '解除綁定備用找回信箱', en: 'Removed recovery email', ja: '予備メールアドレスを解除', ko: '복구 이메일 해제', de: 'Wiederherstellungs-E-Mail entfernt', fr: 'E-mail de secours retiré', es: 'Correo de recuperación desvinculado' });
  }
  if (raw === '开启两步验证 (TOTP)') {
    return tr(lang, { zh: raw, 'zh-TW': '開啟兩步驟驗證 (TOTP)', en: 'Enabled two-factor authentication (TOTP)', ja: '2段階認証 (TOTP) を有効化', ko: '2단계 인증(TOTP) 활성화', de: '2FA (TOTP) aktiviert', fr: '2FA (TOTP) activée', es: '2FA (TOTP) activado' });
  }
  if (raw === '关闭两步验证 (TOTP)') {
    return tr(lang, { zh: raw, 'zh-TW': '關閉兩步驟驗證 (TOTP)', en: 'Disabled two-factor authentication (TOTP)', ja: '2段階認証 (TOTP) を無効化', ko: '2단계 인증(TOTP) 비활성화', de: '2FA (TOTP) deaktiviert', fr: '2FA (TOTP) désactivée', es: '2FA (TOTP) desactivado' });
  }
  if (raw === '生成开放 API Token') {
    return tr(lang, { zh: raw, 'zh-TW': '產生開放 API Token', en: 'Generated Open API token', ja: 'Open API トークンを発行', ko: 'Open API 토큰 생성', de: 'Open-API-Token erstellt', fr: 'Jeton Open API généré', es: 'Token Open API generado' });
  }
  if ((m = raw.match(/^创建 API Key「(.+)」$/))) {
    const name = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `建立 API Key「${name}」`, en: `Created API key "${name}"`, ja: `API キー「${name}」を作成`, ko: `API 키 "${name}" 생성`, de: `API-Schlüssel „${name}“ erstellt`, fr: `Clé API « ${name} » créée`, es: `Clave API "${name}" creada` });
  }
  if ((m = raw.match(/^吊销 API Key\s+(.+)$/))) {
    const id = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `撤銷 API Key ${id}`, en: `Revoked API key ${id}`, ja: `API キー ${id} を失効`, ko: `API 키 ${id} 폐기`, de: `API-Schlüssel ${id} widerrufen`, fr: `Clé API ${id} révoquée`, es: `Clave API ${id} revocada` });
  }
  if ((m = raw.match(/^彻底删除 API Key\s+(.+)$/))) {
    const id = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `徹底刪除 API Key ${id}`, en: `Permanently deleted API key ${id}`, ja: `API キー ${id} を完全削除`, ko: `API 키 ${id} 영구 삭제`, de: `API-Schlüssel ${id} endgültig gelöscht`, fr: `Clé API ${id} supprimée définitivement`, es: `Clave API ${id} eliminada definitivamente` });
  }
  if ((m = raw.match(/^管理员创建账号\s+(.+)$/))) {
    const email = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `管理員建立帳號 ${email}`, en: `Admin created user ${email}`, ja: `管理者がユーザー ${email} を作成`, ko: `관리자가 사용자 ${email} 생성`, de: `Admin erstellte Benutzer ${email}`, fr: `Admin a créé le compte ${email}`, es: `Admin creó el usuario ${email}` });
  }
  if ((m = raw.match(/^管理员删除账号\s+(.+)$/))) {
    const email = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `管理員刪除帳號 ${email}`, en: `Admin deleted user ${email}`, ja: `管理者がユーザー ${email} を削除`, ko: `관리자가 사용자 ${email} 삭제`, de: `Admin löschte Benutzer ${email}`, fr: `Admin a supprimé le compte ${email}`, es: `Admin eliminó el usuario ${email}` });
  }
  if ((m = raw.match(/^修改用户\s+(\S+)[：:]\s*(.+)$/))) {
    const [, email, rawChanges] = m;
    const changeMap: Array<[RegExp, MultiLangMap]> = [
      [/启用账号/g, { zh: '启用账号', 'zh-TW': '啟用帳號', en: 'enabled account', ja: '有効化', ko: '계정 활성화', de: 'Konto aktiviert', fr: 'compte activé', es: 'cuenta activada' }],
      [/封禁账号/g, { zh: '封禁账号', 'zh-TW': '停用帳號', en: 'disabled account', ja: '停止', ko: '계정 정지', de: 'Konto gesperrt', fr: 'compte suspendu', es: 'cuenta bloqueada' }],
      [/重置密码/g, { zh: '重置密码', 'zh-TW': '重設密碼', en: 'reset password', ja: 'パスワード再設定', ko: '비밀번호 재설정', de: 'Passwort zurückgesetzt', fr: 'mot de passe réinitialisé', es: 'contraseña restablecida' }],
      [/调整身份组/g, { zh: '调整身份组', 'zh-TW': '調整角色群組', en: 'changed role', ja: 'ロール変更', ko: '역할 변경', de: 'Rolle geändert', fr: 'rôle modifié', es: 'rol cambiado' }],
      [/资料/g, { zh: '资料', 'zh-TW': '資料', en: 'profile', ja: 'プロフィール', ko: '프로필', de: 'Profil', fr: 'profil', es: 'perfil' }],
      [/、/g, { zh: '、', 'zh-TW': '、', en: ', ', ja: '、', ko: ', ', de: ', ', fr: ', ', es: ', ' }]
    ];
    let changes = rawChanges;
    for (const [re, map] of changeMap) {
      changes = changes.replace(re, tr(lang, map));
    }
    return tr(lang, { zh: raw, 'zh-TW': `修改使用者 ${email}：${changes}`, en: `Updated user ${email}: ${changes}`, ja: `ユーザー ${email} を更新: ${changes}`, ko: `사용자 ${email} 수정: ${changes}`, de: `Benutzer ${email} aktualisiert: ${changes}`, fr: `Utilisateur ${email} mis à jour : ${changes}`, es: `Usuario ${email} actualizado: ${changes}` });
  }
  if ((m = raw.match(/^重置用户\s+(\S+)\s+的发信额度计数$/))) {
    const email = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `重設使用者 ${email} 的寄信配額計數`, en: `Reset send quota for ${email}`, ja: `${email} の送信上限をリセット`, ko: `${email} 발신 한도 초기화`, de: `Sendelimit für ${email} zurückgesetzt`, fr: `Quota d’envoi réinitialisé pour ${email}`, es: `Cuota de envío restablecida para ${email}` });
  }
  if ((m = raw.match(/^新建身份组「(.+)」$/))) {
    const name = localizeRoleName(m[1], lang);
    return tr(lang, { zh: raw, 'zh-TW': `新增角色群組「${name}」`, en: `Created role "${name}"`, ja: `ロール「${name}」を作成`, ko: `역할 "${name}" 생성`, de: `Rolle „${name}“ erstellt`, fr: `Rôle « ${name} » créé`, es: `Rol "${name}" creado` });
  }
  if ((m = raw.match(/^调整身份组「(.+)」权限或配额$/))) {
    const name = localizeRoleName(m[1], lang);
    return tr(lang, { zh: raw, 'zh-TW': `調整角色群組「${name}」權限或配額`, en: `Updated role "${name}" permissions/quota`, ja: `ロール「${name}」の権限・上限を更新`, ko: `역할 "${name}" 권한/한도 수정`, de: `Rolle „${name}“ aktualisiert`, fr: `Rôle « ${name} » mis à jour`, es: `Rol "${name}" actualizado` });
  }
  if ((m = raw.match(/^将身份组「(.+)」设为新用户默认组$/))) {
    const name = localizeRoleName(m[1], lang);
    return tr(lang, { zh: raw, 'zh-TW': `將角色群組「${name}」設為新使用者預設群組`, en: `Set "${name}" as default role`, ja: `「${name}」を既定ロールに設定`, ko: `"${name}"을 기본 역할로 설정`, de: `„${name}“ als Standardrolle festgelegt`, fr: `« ${name} » défini comme rôle par défaut`, es: `"${name}" establecido como rol predeterminado` });
  }
  if ((m = raw.match(/^删除身份组「(.+)」$/))) {
    const name = localizeRoleName(m[1], lang);
    return tr(lang, { zh: raw, 'zh-TW': `刪除角色群組「${name}」`, en: `Deleted role "${name}"`, ja: `ロール「${name}」を削除`, ko: `역할 "${name}" 삭제`, de: `Rolle „${name}“ gelöscht`, fr: `Rôle « ${name} » supprimé`, es: `Rol "${name}" eliminado` });
  }
  if ((m = raw.match(/^使用注册密钥\s+(\S+)\s+注册账号$/))) {
    const code = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `使用註冊金鑰 ${code} 註冊帳號`, en: `Registered with invite key ${code}`, ja: `招待キー ${code} で登録`, ko: `초대 키 ${code}로 가입`, de: `Registriert mit Schlüssel ${code}`, fr: `Inscrit avec la clé ${code}`, es: `Registrado con clave ${code}` });
  }
  if ((m = raw.match(/^修改了(.+)$/))) {
    const fieldMap: Array<[RegExp, MultiLangMap]> = [
      [/昵称/g, { zh: '昵称', 'zh-TW': '暱稱', en: 'display name', ja: '表示名', ko: '닉네임', de: 'Anzeigename', fr: 'nom', es: 'nombre' }],
      [/头像/g, { zh: '头像', 'zh-TW': '頭像', en: 'avatar', ja: 'アバター', ko: '아바타', de: 'Avatar', fr: 'avatar', es: 'avatar' }],
      [/邮件签名/g, { zh: '邮件签名', 'zh-TW': '郵件簽名', en: 'signature', ja: '署名', ko: '서명', de: 'Signatur', fr: 'signature', es: 'firma' }],
      [/登录密码/g, { zh: '登录密码', 'zh-TW': '登入密碼', en: 'password', ja: 'パスワード', ko: '비밀번호', de: 'Passwort', fr: 'mot de passe', es: 'contraseña' }],
      [/、/g, { zh: '、', 'zh-TW': '、', en: ', ', ja: '、', ko: ', ', de: ', ', fr: ', ', es: ', ' }]
    ];
    let fields = m[1];
    for (const [re, map] of fieldMap) fields = fields.replace(re, tr(lang, map));
    return tr(lang, { zh: raw, 'zh-TW': `修改了${fields}`, en: `Updated profile (${fields})`, ja: `プロフィールを更新 (${fields})`, ko: `프로필 수정됨 (${fields})`, de: `Profil aktualisiert (${fields})`, fr: `Profil mis à jour (${fields})`, es: `Perfil actualizado (${fields})` });
  }
  if (raw === '通过邮箱验证码重置密码') {
    return tr(lang, { zh: raw, 'zh-TW': '透過信箱驗證碼重設密碼', en: 'Reset password via email verification code', ja: 'メール確認コードでパスワードを再設定', ko: '이메일 인증 코드로 비밀번호 재설정', de: 'Passwort per E-Mail-Code zurückgesetzt', fr: 'Mot de passe réinitialisé par code e-mail', es: 'Contraseña restablecida con código de correo' });
  }
  if (raw === '通过恢复码重置密码') {
    return tr(lang, { zh: raw, 'zh-TW': '透過復原碼重設密碼', en: 'Reset password via recovery code', ja: 'リカバリーコードでパスワードを再設定', ko: '복구 코드로 비밀번호 재설정', de: 'Passwort per Wiederherstellungscode zurückgesetzt', fr: 'Mot de passe réinitialisé par code de récupération', es: 'Contraseña restablecida con código de recuperación' });
  }
  if ((m = raw.match(/^从\s+(\S+)\s+发给\s+([^，]+?)(?:\s*等(\d+)人)?，主题「([^」]*)」(?:（(\d+)\s*个附件）)?$/))) {
    const [, fromAddr, recipients, totalCount, subj, attCount] = m;
    const subjLabel = subj === '无主题' ? tr(lang, { zh: '无主题', 'zh-TW': '無主旨', en: 'No Subject', ja: '件名なし', ko: '제목 없음', de: 'Kein Betreff', fr: 'Sans objet', es: 'Sin asunto' }) : subj;
    const more = totalCount ? ` (+${totalCount})` : '';
    const att = attCount ? tr(lang, { zh: `（${attCount} 个附件）`, 'zh-TW': `（${attCount} 個附件）`, en: ` (${attCount} attachment(s))`, ja: `（添付 ${attCount} 件）`, ko: `(첨부 ${attCount}개)`, de: ` (${attCount} Anhang/Anhänge)`, fr: ` (${attCount} pièce(s) jointe(s))`, es: ` (${attCount} adjunto(s))` }) : '';
    return tr(lang, {
      zh: raw,
      'zh-TW': `從 ${fromAddr} 寄給 ${recipients}${more}，主旨「${subjLabel}」${att}`,
      en: `Sent from ${fromAddr} to ${recipients}${more} — "${subjLabel}"${att}`,
      ja: `${fromAddr} から ${recipients}${more} へ送信「${subjLabel}」${att}`,
      ko: `${fromAddr}에서 ${recipients}${more}(으)로 발송 「${subjLabel}」${att}`,
      de: `Gesendet von ${fromAddr} an ${recipients}${more} — „${subjLabel}“${att}`,
      fr: `Envoyé de ${fromAddr} à ${recipients}${more} — « ${subjLabel} »${att}`,
      es: `Enviado de ${fromAddr} a ${recipients}${more} — "${subjLabel}"${att}`
    });
  }
  if (/^(?:备注→|分组→|颜色|暂停收信|恢复收信|置顶|取消置顶)/.test(raw)) {
    const aliasChangeMap: Array<[RegExp, MultiLangMap]> = [
      [/备注→/g, { zh: '备注→', 'zh-TW': '備註→', en: 'label→', ja: 'メモ→', ko: '메모→', de: 'Notiz→', fr: 'libellé→', es: 'etiqueta→' }],
      [/分组→/g, { zh: '分组→', 'zh-TW': '群組→', en: 'tag→', ja: 'タグ→', ko: '태그→', de: 'Tag→', fr: 'tag→', es: 'grupo→' }],
      [/取消置顶/g, { zh: '取消置顶', 'zh-TW': '取消置頂', en: 'unpinned', ja: '固定解除', ko: '고정 해제', de: 'gelöst', fr: 'désépinglé', es: 'desfijado' }],
      [/置顶/g, { zh: '置顶', 'zh-TW': '置頂', en: 'pinned', ja: '固定', ko: '고정', de: 'angeheftet', fr: 'épinglé', es: 'fijado' }],
      [/暂停收信/g, { zh: '暂停收信', 'zh-TW': '暫停收信', en: 'paused receiving', ja: '受信一時停止', ko: '수신 일시중지', de: 'Empfang pausiert', fr: 'réception en pause', es: 'recepción pausada' }],
      [/恢复收信/g, { zh: '恢复收信', 'zh-TW': '恢復收信', en: 'resumed receiving', ja: '受信再開', ko: '수신 재개', de: 'Empfang fortgesetzt', fr: 'réception reprise', es: 'recepción reanudada' }],
      [/颜色/g, { zh: '颜色', 'zh-TW': '顏色', en: 'color', ja: 'カラー', ko: '색상', de: 'Farbe', fr: 'couleur', es: 'color' }],
      [/、/g, { zh: '、', 'zh-TW': '、', en: ', ', ja: '、', ko: ', ', de: ', ', fr: ', ', es: ', ' }]
    ];
    let out = raw;
    for (const [re, map] of aliasChangeMap) out = out.replace(re, tr(lang, map));
    return out;
  }
  if ((m = raw.match(/^更新了系统设置：(.+)$/))) {
    const settingMap: Array<[RegExp, MultiLangMap]> = [
      [/站点名称/g, { zh: '站点名称', 'zh-TW': '網站名稱', en: 'Site Name', ja: 'サイト名', ko: '사이트 이름', de: 'Seitenname', fr: 'Nom du site', es: 'Nombre del sitio' }],
      [/可用域名/g, { zh: '可用域名', 'zh-TW': '可用網域', en: 'Domains', ja: 'ドメイン', ko: '도메인', de: 'Domains', fr: 'Domaines', es: 'Dominios' }],
      [/开放注册/g, { zh: '开放注册', 'zh-TW': '開放註冊', en: 'Registration', ja: '新規登録', ko: '회원가입', de: 'Registrierung', fr: 'Inscription', es: 'Registro' }],
      [/注册密钥开关/g, { zh: '注册密钥开关', 'zh-TW': '註冊金鑰開關', en: 'Invite Key Required', ja: '招待キー必須', ko: '초대 키 필수', de: 'Einladungscode-Pflicht', fr: 'Clé d’invitation requise', es: 'Clave requerida' }],
      [/允许创建副邮箱/g, { zh: '允许创建副邮箱', 'zh-TW': '允許建立副信箱', en: 'Multi-Alias', ja: 'エイリアス作成', ko: '별칭 생성', de: 'Alias-Erstellung', fr: 'Création d’alias', es: 'Creación de alias' }],
      [/保留前缀/g, { zh: '保留前缀', 'zh-TW': '保留前綴', en: 'Reserved Prefixes', ja: '予約プレフィックス', ko: '예약 접두사', de: 'Reservierte Präfixe', fr: 'Préfixes réservés', es: 'Prefijos reservados' }],
      [/验证码识别/g, { zh: '验证码识别', 'zh-TW': '驗證碼辨識', en: 'OTP Extraction', ja: '認証コード抽出', ko: '인증번호 추출', de: 'OTP-Erkennung', fr: 'Extraction OTP', es: 'Extracción OTP' }],
      [/自动翻译/g, { zh: '自动翻译', 'zh-TW': '自動翻譯', en: 'Auto-Translate', ja: '自動翻訳', ko: '자동 번역', de: 'Auto-Übersetzung', fr: 'Traduction auto', es: 'Traducción automática' }],
      [/翻译引擎/g, { zh: '翻译引擎', 'zh-TW': '翻譯引擎', en: 'Translation Engine', ja: '翻訳エンジン', ko: '번역 엔진', de: 'Übersetzungs-Engine', fr: 'Moteur de traduction', es: 'Motor de traducción' }],
      [/默认主题/g, { zh: '默认主题', 'zh-TW': '預設主題', en: 'Default Theme', ja: '既定テーマ', ko: '기본 테마', de: 'Standarddesign', fr: 'Thème par défaut', es: 'Tema predeterminado' }],
      [/默认语言/g, { zh: '默认语言', 'zh-TW': '預設語言', en: 'Default Language', ja: '既定言語', ko: '기본 언어', de: 'Standardsprache', fr: 'Langue par défaut', es: 'Idioma predeterminado' }],
      [/回收站保留天数/g, { zh: '回收站保留天数', 'zh-TW': '最近刪除保留天數', en: 'Trash Retention', ja: 'ゴミ箱保持日数', ko: '휴지통 보관일', de: 'Papierkorb-Dauer', fr: 'Rétention corbeille', es: 'Retención papelera' }],
      [/审计日志保留天数/g, { zh: '审计日志保留天数', 'zh-TW': '稽核日誌保留天數', en: 'Audit Retention', ja: '監査ログ保持日数', ko: '감사 로그 보관일', de: 'Protokoll-Dauer', fr: 'Rétention journaux', es: 'Retención registros' }],
      [/公告开关/g, { zh: '公告开关', 'zh-TW': '公告開關', en: 'Notice Toggle', ja: 'お知らせ切替', ko: '공지 스위치', de: 'Hinweis-Schalter', fr: 'Annonce', es: 'Aviso' }],
      [/公告标题/g, { zh: '公告标题', 'zh-TW': '公告標題', en: 'Notice Title', ja: 'お知らせ見出し', ko: '공지 제목', de: 'Hinweis-Titel', fr: 'Titre d’annonce', es: 'Título de aviso' }],
      [/公告内容/g, { zh: '公告内容', 'zh-TW': '公告內容', en: 'Notice Content', ja: 'お知らせ本文', ko: '공지 내용', de: 'Hinweis-Text', fr: 'Contenu d’annonce', es: 'Contenido de aviso' }],
      [/公告速度/g, { zh: '公告速度', 'zh-TW': '公告速度', en: 'Notice Speed', ja: 'お知らせ速度', ko: '공지 속도', de: 'Hinweis-Tempo', fr: 'Vitesse d’annonce', es: 'Velocidad de aviso' }],
      [/全局收信/g, { zh: '全局收信', 'zh-TW': '全域收信', en: 'Catch-All', ja: 'Catch-All', ko: 'Catch-All', de: 'Catch-All', fr: 'Catch-All', es: 'Catch-All' }],
      [/站内直发/g, { zh: '站内直发', 'zh-TW': '站內直寄', en: 'Internal Delivery', ja: '内部配送', ko: '내부 직발송', de: 'Interne Zustellung', fr: 'Livraison interne', es: 'Entrega interna' }],
      [/最短前缀长度/g, { zh: '最短前缀长度', 'zh-TW': '最短前綴長度', en: 'Min Prefix', ja: '最小プレフィックス', ko: '최소 접두사', de: 'Min. Präfix', fr: 'Préfixe min.', es: 'Prefijo mín.' }],
      [/全局屏蔽发件人/g, { zh: '全局屏蔽发件人', 'zh-TW': '全域封鎖寄件人', en: 'Blocked Senders', ja: 'ブロック送信元', ko: '차단 발신자', de: 'Blockierte Absender', fr: 'Expéditeurs bloqués', es: 'Remitentes bloqueados' }],
      [/收信总开关/g, { zh: '收信总开关', 'zh-TW': '收信總開關', en: 'Receiving', ja: '受信切替', ko: '수신 스위치', de: 'Empfang', fr: 'Réception', es: 'Recepción' }],
      [/发信总开关/g, { zh: '发信总开关', 'zh-TW': '寄信總開關', en: 'Sending', ja: '送信切替', ko: '발신 스위치', de: 'Versand', fr: 'Envoi', es: 'Envío' }],
      [/、/g, { zh: '、', 'zh-TW': '、', en: ', ', ja: '、', ko: ', ', de: ', ', fr: ', ', es: ', ' }]
    ];
    let fields = m[1];
    for (const [re, map] of settingMap) fields = fields.replace(re, tr(lang, map));
    return tr(lang, { zh: raw, 'zh-TW': `更新了系統設定：${fields}`, en: `Updated system settings: ${fields}`, ja: `システム設定を更新: ${fields}`, ko: `시스템 설정 업데이트: ${fields}`, de: `Systemeinstellungen aktualisiert: ${fields}`, fr: `Paramètres système mis à jour : ${fields}`, es: `Ajustes del sistema actualizados: ${fields}` });
  }
  if ((m = raw.match(/^创建注册密钥\s+(\S+)（无限次）$/))) {
    const code = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `建立註冊金鑰 ${code}（無限次）`, en: `Created invite key ${code} (unlimited)`, ja: `招待キー ${code} を作成（無制限）`, ko: `초대 키 ${code} 생성(무제한)`, de: `Einladungsschlüssel ${code} erstellt (unbegrenzt)`, fr: `Clé d’invitation ${code} créée (illimitée)`, es: `Clave de invitación ${code} creada (ilimitada)` });
  }
  if ((m = raw.match(/^创建注册密钥\s+(\S+)（上限\s*(\d+)\s*次）$/))) {
    const [, code, n] = m;
    return tr(lang, { zh: raw, 'zh-TW': `建立註冊金鑰 ${code}（上限 ${n} 次）`, en: `Created invite key ${code} (max ${n})`, ja: `招待キー ${code} を作成（上限 ${n} 回）`, ko: `초대 키 ${code} 생성(최대 ${n}회)`, de: `Einladungsschlüssel ${code} erstellt (max. ${n})`, fr: `Clé d’invitation ${code} créée (max ${n})`, es: `Clave de invitación ${code} creada (máx. ${n})` });
  }
  if ((m = raw.match(/^删除注册密钥\s+(\S+)$/))) {
    const code = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `刪除註冊金鑰 ${code}`, en: `Deleted invite key ${code}`, ja: `招待キー ${code} を削除`, ko: `초대 키 ${code} 삭제`, de: `Einladungsschlüssel ${code} gelöscht`, fr: `Clé d’invitation ${code} supprimée`, es: `Clave de invitación ${code} eliminada` });
  }
  if ((m = raw.match(/^清理未使用的过期\/空余注册密钥（共\s*(\d+)\s*个）$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `清理未使用的過期/空餘註冊金鑰（共 ${n} 個）`, en: `Cleaned up ${n} expired/unused invite key(s)`, ja: `未使用・期限切れの招待キー ${n} 件を削除`, ko: `만료/미사용 초대 키 ${n}개 정리`, de: `${n} abgelaufene/unbenutzte Schlüssel bereinigt`, fr: `${n} clé(s) d’invitation inutilisée(s)/expirée(s) nettoyée(s)`, es: `${n} clave(s) de invitación expirada(s)/sin usar eliminada(s)` });
  }
  if ((m = raw.match(/^批量删除用户[：:]\s*(.+)$/))) {
    const label = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `批次刪除使用者：${label}`, en: `Batch deleted users: ${label}`, ja: `ユーザーを一括削除: ${label}`, ko: `사용자 일괄 삭제: ${label}`, de: `Benutzer gelöscht: ${label}`, fr: `Utilisateurs supprimés : ${label}`, es: `Usuarios eliminados: ${label}` });
  }
  if ((m = raw.match(/^批量删除\s+(\d+)\s+个用户$/))) {
    const n = m[1];
    return tr(lang, { zh: raw, 'zh-TW': `批次刪除 ${n} 位使用者`, en: `Batch deleted ${n} user(s)`, ja: `${n} 名のユーザーを一括削除`, ko: `사용자 ${n}명 일괄 삭제`, de: `${n} Benutzer gelöscht`, fr: `${n} utilisateur(s) supprimé(s)`, es: `${n} usuario(s) eliminado(s)` });
  }
  return raw;
}

export function localizeAuditTarget(target: string | undefined, lang: AppLang): string {
  const raw = (target || '').trim();
  if (!raw || lang === 'zh') return raw;
  if (raw === '回收站') {
    return tr(lang, { zh: '回收站', 'zh-TW': '最近刪除', en: 'Trash', ja: 'ゴミ箱', ko: '휴지통', de: 'Papierkorb', fr: 'Corbeille', es: 'Papelera' });
  }
  if (raw === '批量清理') {
    return tr(lang, { zh: '批量清理', 'zh-TW': '批次清理', en: 'Bulk Cleanup', ja: '一括削除', ko: '일괄 정리', de: 'Massenbereinigung', fr: 'Nettoyage', es: 'Limpieza' });
  }
  if (raw === '注册密钥') {
    return tr(lang, { zh: '注册密钥', 'zh-TW': '註冊金鑰', en: 'Invite Keys', ja: '招待キー', ko: '초대 키', de: 'Einladungscodes', fr: 'Clés d’invitation', es: 'Claves de invitación' });
  }
  const mailMatch = raw.match(/^(\d+)\s*封邮件$/);
  if (mailMatch) {
    const n = mailMatch[1];
    return tr(lang, { zh: raw, 'zh-TW': `${n} 封郵件`, en: `${n} email(s)`, ja: `${n} 件`, ko: `메일 ${n}통`, de: `${n} E-Mail(s)`, fr: `${n} e-mail(s)`, es: `${n} correo(s)` });
  }
  const acctMatch = raw.match(/^(\d+)\s*个账号$/);
  if (acctMatch) {
    const n = acctMatch[1];
    return tr(lang, { zh: raw, 'zh-TW': `${n} 個帳號`, en: `${n} user(s)`, ja: `${n} 名`, ko: `${n}명`, de: `${n} Konto/Konten`, fr: `${n} compte(s)`, es: `${n} cuenta(s)` });
  }
  return localizeRoleName(raw, lang);
}

export function localizeSpamReason(reason: string | null | undefined, lang: AppLang): string {
  const raw = (reason || '').trim();
  if (!raw || lang === 'zh') return raw;
  if (raw.includes('X-Spam')) {
    return tr(lang, { zh: raw, 'zh-TW': '上游閘道反垃圾標記 (X-Spam)', en: 'Flagged by upstream spam filter (X-Spam)', ja: '上流ゲートウェイのスパム判定 (X-Spam)', ko: '상위 게이트웨이 스팸 표시 (X-Spam)', de: 'Vom Spamfilter markiert (X-Spam)', fr: 'Marqué par le filtre anti-spam (X-Spam)', es: 'Marcado por filtro de spam (X-Spam)' });
  }
  if (raw.includes('SPF') && raw.includes('DMARC')) {
    return tr(lang, { zh: raw, 'zh-TW': '寄件人 SPF 與 DMARC 驗證失敗', en: 'Sender failed SPF and DMARC authentication', ja: '送信元の SPF / DMARC 認証に失敗', ko: '발신자 SPF 및 DMARC 인증 실패', de: 'SPF- und DMARC-Prüfung fehlgeschlagen', fr: 'Échec d’authentification SPF et DMARC', es: 'Falló la autenticación SPF y DMARC' });
  }
  if (raw.includes('钓鱼') || raw.includes('垃圾营销')) {
    return tr(lang, { zh: raw, 'zh-TW': '疑似釣魚或垃圾行銷關鍵字命中', en: 'Matched phishing or spam keywords', ja: 'フィッシング／スパム関連語句を検出', ko: '피싱 또는 스팸 키워드 감지', de: 'Phishing- oder Spam-Schlüsselwörter erkannt', fr: 'Mots-clés de hameçonnage ou spam détectés', es: 'Coincidencia con palabras de phishing o spam' });
  }
  return raw;
}

export const DEFAULT_NOTICE_TITLE_MAP: Record<AppLang, string> = {
  zh: '欢迎使用 StarryMail',
  'zh-TW': '歡迎使用 StarryMail',
  en: 'Welcome to StarryMail',
  ja: 'StarryMail へようこそ',
  ko: 'StarryMail에 오신 것을 환영합니다',
  de: 'Willkommen bei StarryMail',
  fr: 'Bienvenue sur StarryMail',
  es: 'Bienvenido a StarryMail'
};

export const DEFAULT_NOTICE_CONTENT_MAP: Record<AppLang, string> = {
  zh: '本项目仅供学习交流，禁止用于违法业务\n请遵守当地法规，作者不承担任何法律责任',
  'zh-TW': '本專案僅供學習交流，禁止用於違法業務\n請遵守當地法規，作者不承擔任何法律責任',
  en: 'For learning and personal communication only. Illegal use is strictly prohibited.\nPlease comply with local laws; the author assumes no legal liability.',
  ja: '本プロジェクトは学習・検証目的のみに提供されており、違法行為への利用は禁止されています。\n現地の法令を遵守してご利用ください。作者は法的責任を負いません。',
  ko: '본 프로젝트는 학습 및 연구 목적 전용이며 불법적인 용도로 사용할 수 없습니다.\n현지 법규를 준수해 주시기 바라며, 작성자는 법적 책임을 지지 않습니다.',
  de: 'Nur zu Lern- und Testzwecken bestimmt; jede illegale Nutzung ist untersagt.\nBitte beachten Sie die örtlichen Gesetze; der Autor übernimmt keine Haftung.',
  fr: 'Destiné uniquement à l’apprentissage et aux tests ; toute utilisation illégale est interdite.\nVeuillez respecter les lois locales ; l’auteur décline toute responsabilité juridique.',
  es: 'Solo para aprendizaje y pruebas; se prohíbe cualquier uso ilegal.\nCumple con las leyes locales; el autor no asume ninguna responsabilidad legal.'
};

const DEFAULT_NOTICE_TITLE_SET = new Set(Object.values(DEFAULT_NOTICE_TITLE_MAP).map((s) => s.trim()));
const DEFAULT_NOTICE_CONTENT_SET = new Set(
  Object.values(DEFAULT_NOTICE_CONTENT_MAP).map((s) => s.replace(/\r\n/g, '\n').trim())
);

export function isDefaultNoticeTitle(raw: string | undefined): boolean {
  const normalized = (raw || '').trim();
  return DEFAULT_NOTICE_TITLE_SET.has(normalized);
}

export function isDefaultNoticeContent(raw: string | undefined): boolean {
  const normalized = (raw || '').replace(/\r\n/g, '\n').trim();
  return DEFAULT_NOTICE_CONTENT_SET.has(normalized);
}

export function localizeNoticeTitle(raw: string | undefined, lang: AppLang): string {
  if (isDefaultNoticeTitle(raw)) return DEFAULT_NOTICE_TITLE_MAP[lang];
  return raw || '';
}

export function localizeNoticeContent(raw: string | undefined, lang: AppLang): string {
  if (isDefaultNoticeContent(raw)) return DEFAULT_NOTICE_CONTENT_MAP[lang];
  return raw || '';
}
