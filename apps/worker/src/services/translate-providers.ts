import { isSafeExternalHttpsUrl } from '../lib/net.ts';

export type SupportedTargetLang = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko' | 'de' | 'fr' | 'es';

const TARGET_LANG_NAMES: Record<SupportedTargetLang, string> = {
  'zh-CN': 'Simplified Chinese (简体中文)',
  'zh-TW': 'Traditional Chinese (繁體中文)',
  en: 'English',
  ja: 'Japanese (日本語)',
  ko: 'Korean (한국어)',
  de: 'German (Deutsch)',
  fr: 'French (Français)',
  es: 'Spanish (Español)'
};

const DEEPL_TARGET_MAP: Record<SupportedTargetLang, string> = {
  'zh-CN': 'ZH-HANS',
  'zh-TW': 'ZH-HANT',
  en: 'EN-US',
  ja: 'JA',
  ko: 'KO',
  de: 'DE',
  fr: 'FR',
  es: 'ES'
};

const TERM_ONLY_RE =
  /\b(Anthropic|Claude|OpenAI|ChatGPT|GitHub|GitLab|Google|Gmail|Microsoft|Apple|Oracle|Cloudflare|Stripe|PayPal|Linear|Notion|Vercel|AWS|Brevo|Resend|Discord|Telegram|YouTube|LinkedIn|Instagram|Twitter|StarryMail|PBC|LLC|Inc\.?|Ltd\.?|Corp\.?|GmbH|API|OTP|2FA|URL|HTTP|HTTPS|SSH|DNS|SPF|DMARC|DKIM)\b/gi;

/**
 * Returns true when a segment consists solely of known brand/acronym tokens and punctuation,
 * so free MT should skip it and keep the original string verbatim.
 */
export function isTermOnlyText(text: string): boolean {
  const stripped = text.replace(TERM_ONLY_RE, '').replace(/[\s,.\-:/()&·•|]+/g, '');
  return stripped.length === 0;
}

const BRAND_RESTORATIONS: Array<{
  sourceRe: RegExp;
  canonical: string;
  mistranslated: Partial<Record<SupportedTargetLang, RegExp[]>>;
}> = [
  {
    sourceRe: /\bClaude\b/i,
    canonical: 'Claude',
    mistranslated: {
      'zh-CN': [/克劳德/g, /克勞德/g],
      'zh-TW': [/克勞德/g, /克劳德/g],
      ja: [/クロード/g],
      ko: [/클로드/g]
    }
  },
  {
    sourceRe: /\bAnthropic\b/i,
    canonical: 'Anthropic',
    mistranslated: {
      'zh-CN': [/人类学/g, /人类(?=[\s,，.。!！?？:：支持支援团队團隊]|$)/g, /人類(?=[\s,，.。!！?？:：支持支援团队團隊]|$)/g],
      'zh-TW': [/人類學/g, /人類(?=[\s,，.。!！?？:：支持支援團隊]|$)/g, /人类(?=[\s,，.。!！?？:：支持支援团队團隊]|$)/g],
      ja: [/人間(?=\s*(?:サポート|チーム|社|[,、.。]|$))/g, /人類(?=\s*(?:サポート|チーム|社|[,、.。]|$))/g],
      ko: [/인간(?=\s*(?:지원|팀|[,、.。]|$))/g, /인류(?=\s*(?:지원|팀|[,、.。]|$))/g]
    }
  },
  {
    sourceRe: /\bOracle\b/i,
    canonical: 'Oracle',
    mistranslated: {
      'zh-CN': [/甲骨文(?=\s*(?:云|雲|支持|支援|账户|帳號|[,，.。]|$))/g, /神谕/g],
      'zh-TW': [/甲骨文(?=\s*(?:雲|支持|支援|帳號|[,，.。]|$))/g, /神諭/g]
    }
  },
  {
    sourceRe: /\bLinear\b/i,
    canonical: 'Linear',
    mistranslated: {
      'zh-CN': [/线性(?=[\s,，.。支持支援账户账号]|$)/g],
      'zh-TW': [/線性(?=[\s,，.。支持支援帳號]|$)/g]
    }
  },
  {
    sourceRe: /\bStripe\b/i,
    canonical: 'Stripe',
    mistranslated: {
      'zh-CN': [/条纹/g],
      'zh-TW': [/條紋/g]
    }
  },
  {
    sourceRe: /\bNotion\b/i,
    canonical: 'Notion',
    mistranslated: {
      'zh-CN': [/概念(?=\s*(?:工作区|团队|支持|账户|[,，.。]|$))/g],
      'zh-TW': [/概念(?=\s*(?:工作區|團隊|支持|帳號|[,，.。]|$))/g]
    }
  },
  {
    sourceRe: /\bDiscord\b/i,
    canonical: 'Discord',
    mistranslated: {
      'zh-CN': [/不和谐/g],
      'zh-TW': [/不和諧/g]
    }
  },
  {
    sourceRe: /\bBrevo\b/i,
    canonical: 'Brevo',
    mistranslated: {
      'zh-CN': [/布雷沃/g],
      'zh-TW': [/布雷沃/g]
    }
  },
  {
    sourceRe: /\bResend\b/i,
    canonical: 'Resend',
    mistranslated: {
      'zh-CN': [/重新发送(?=\s*(?:支持|团队|API|账户|[,，.。]|$))/g],
      'zh-TW': [/重新傳送(?=\s*(?:支持|團隊|API|帳號|[,，.。]|$))/g]
    }
  },
  {
    sourceRe: /\bCloudflare\b/i,
    canonical: 'Cloudflare',
    mistranslated: {
      'zh-CN': [/云耀斑/g, /云闪/g],
      'zh-TW': [/雲耀斑/g]
    }
  },
  {
    sourceRe: /\bStarryMail\b/i,
    canonical: 'StarryMail',
    mistranslated: {
      'zh-CN': [/星空邮件/g, /星光邮件/g],
      'zh-TW': [/星空郵件/g, /星光郵件/g]
    }
  }
];

/**
 * Post-processes MT output without injecting placeholder tokens (which free MT engines corrupt).
 * Restores mistranslated brand names when they appeared in the original source text and polishes
 * common stiff CJK phrasing around Latin brand tokens.
 */
export function restoreMistranslatedBrands(
  source: string,
  translated: string,
  targetLang: SupportedTargetLang
): string {
  let out = translated
    .replace(/⟦\s*SM\s*\d+\s*⟧/gi, '')
    .replace(/<\s*SM\s*\d+\s*>/gi, '')
    .replace(/\bSM\s+SM\d+⟧?/gi, '');

  for (const rule of BRAND_RESTORATIONS) {
    if (!rule.sourceRe.test(source)) continue;
    const patterns = rule.mistranslated[targetLang];
    if (!patterns) continue;
    for (const re of patterns) {
      out = out.replace(re, rule.canonical);
    }
  }

  if (targetLang === 'zh-CN' || targetLang === 'zh-TW') {
    out = out
      .replace(/([a-zA-Z])([,，])\s*(PBC|LLC|Inc\.?|Ltd\.?|Corp\.?)\b/g, '$1, $3')
      .replace(/登录到\s*([A-Za-z][A-Za-z0-9._-]*)/g, '登录 $1')
      .replace(/登入到\s*([A-Za-z][A-Za-z0-9._-]*)/g, '登入 $1')
      .replace(/联系\s*([A-Za-z][A-Za-z0-9._-]*)\s*支援/g, '联系 $1 支持')
      .replace(/聯繫\s*([A-Za-z][A-Za-z0-9._-]*)\s*支持/g, '聯繫 $1 支援')
      .replace(/([。！？])\s*\./g, '$1')
      .replace(/([\u4e00-\u9fff])\s*\.\s*$/g, '$1。')
      .replace(/([\u4e00-\u9fff])([A-Za-z])/g, '$1 $2')
      .replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1 $2')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // Keep original intact when source is e.g. "Anthropic, PBC" and MT partially mangled punctuation
  if (isTermOnlyText(source)) return source;
  return out.trim();
}

function buildLlmSystemPrompt(targetLang: SupportedTargetLang): string {
  return [
    `You are a professional email translator. Translate every string in the input JSON array into natural, idiomatic ${TARGET_LANG_NAMES[targetLang]}.`,
    'Rules:',
    '1. Use the full array as shared email context so short UI labels (e.g. "Sign in", "Help", "Privacy") read naturally.',
    '2. Keep brand names, product names, company names, legal suffixes (PBC, Inc., LLC), personal names, postal street addresses, URLs, emails, OTP codes, and numbers verbatim.',
    '3. Avoid literal/robotic phrasing; match native business email tone.',
    '4. Return ONLY a valid JSON array of strings with the EXACT same length and order as the input. No markdown fences, no commentary.'
  ].join('\n');
}

function parseJsonStringArrayResponse(raw: string, expectedLen: number): string[] | null {
  const trimmed = raw.trim();
  const unwrapped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = unwrapped.indexOf('[');
  const end = unwrapped.lastIndexOf(']');
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(unwrapped.slice(start, end + 1));
    if (!Array.isArray(parsed) || parsed.length !== expectedLen) return null;
    if (!parsed.every((item) => typeof item === 'string')) return null;
    return parsed.map((s) => s.trim());
  } catch {
    return null;
  }
}

export async function translateViaOpenAiCompatible(
  texts: string[],
  targetLang: SupportedTargetLang,
  config: { baseUrl?: string; model?: string; apiKey: string },
  fetcher: typeof fetch
): Promise<Map<string, string> | null> {
  if (!config.apiKey.trim() || texts.length === 0) return null;
  const rawBase = (config.baseUrl?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
  if (!isSafeExternalHttpsUrl(rawBase)) return null;
  const endpoint = rawBase.endsWith('/chat/completions') ? rawBase : `${rawBase}/chat/completions`;
  const model = config.model?.trim() || 'gpt-4o-mini';

  try {
    const res = await fetcher(endpoint, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        authorization: `Bearer ${config.apiKey.trim()}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: buildLlmSystemPrompt(targetLang) },
          { role: 'user', content: JSON.stringify(texts) }
        ]
      }),
      signal: AbortSignal.timeout(20_000)
    });
    if (!res.ok) {
      console.warn(`[translate:openai] HTTP ${res.status} from ${endpoint}`);
      return null;
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json?.choices?.[0]?.message?.content;
    if (!content) return null;
    const translated = parseJsonStringArrayResponse(content, texts.length);
    if (!translated) {
      console.warn('[translate:openai] invalid JSON array response');
      return null;
    }
    const map = new Map<string, string>();
    texts.forEach((src, i) => map.set(src, translated[i] || src));
    return map;
  } catch (err) {
    console.warn('[translate:openai] request failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function translateViaDeepL(
  texts: string[],
  targetLang: SupportedTargetLang,
  apiKey: string,
  fetcher: typeof fetch
): Promise<Map<string, string> | null> {
  const key = apiKey.trim();
  if (!key || texts.length === 0) return null;
  const endpoint = key.endsWith(':fx')
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';

  const map = new Map<string, string>();
  // DeepL enforces a 50-text / 128 KiB limit per request; chunk conservatively at 40 items
  for (let i = 0; i < texts.length; i += 40) {
    const chunk = texts.slice(i, i + 40);
    try {
      const res = await fetcher(endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          authorization: `DeepL-Auth-Key ${key}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          text: chunk,
          target_lang: DEEPL_TARGET_MAP[targetLang]
        }),
        signal: AbortSignal.timeout(12_000)
      });
      if (!res.ok) {
        console.warn(`[translate:deepl] HTTP ${res.status} from ${endpoint}`);
        return null;
      }
      const json = (await res.json()) as {
        translations?: Array<{ text?: string }>;
      };
      if (!Array.isArray(json?.translations) || json.translations.length !== chunk.length) return null;
      chunk.forEach((src, idx) => map.set(src, (json.translations![idx]?.text || src).trim()));
    } catch (err) {
      console.warn('[translate:deepl] request failed:', err instanceof Error ? err.message : String(err));
      return null;
    }
  }
  return map;
}

export const WORKERS_AI_DEFAULT_MODEL = '@cf/meta/llama-3.1-8b-instruct-fast';

export async function translateViaWorkersAi(
  texts: string[],
  targetLang: SupportedTargetLang,
  ai: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> },
  onError?: (reason: string) => void
): Promise<Map<string, string> | null> {
  if (!ai || texts.length === 0) return null;
  const map = new Map<string, string>();
  // Chunk at 12 items so JSON arrays never truncate inside the 2048-token output budget
  for (let i = 0; i < texts.length; i += 12) {
    const chunk = texts.slice(i, i + 12);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Workers AI timeout (18s)')), 18_000);
      });
      const res = (await Promise.race([
        ai.run(WORKERS_AI_DEFAULT_MODEL, {
          temperature: 0.2,
          max_tokens: 2048,
          messages: [
            { role: 'system', content: buildLlmSystemPrompt(targetLang) },
            { role: 'user', content: JSON.stringify(chunk) }
          ]
        }),
        timeoutPromise
      ])) as { response?: unknown };
      let translated: string[] | null = null;
      if (Array.isArray(res?.response) && res.response.length === chunk.length) {
        translated = res.response.every((item) => typeof item === 'string')
          ? (res.response as string[]).map((s) => s.trim())
          : null;
      } else if (typeof res?.response === 'string' && res.response.trim()) {
        translated = parseJsonStringArrayResponse(res.response, chunk.length);
      }
      if (!translated) {
        const msg = 'Workers AI returned an invalid JSON array response';
        console.warn(`[translate:workers-ai] ${msg}`);
        onError?.(msg);
        return null;
      }
      chunk.forEach((src, idx) => map.set(src, translated[idx] || src));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[translate:workers-ai] request failed:', msg);
      onError?.(`Workers AI: ${msg}`);
      return null;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
  return map;
}
