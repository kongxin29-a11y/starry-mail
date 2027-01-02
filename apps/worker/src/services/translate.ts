import type { EmailTranslation, EmailTranslationPair, TranslateProviderMode, UserRole } from '@starry-mail/shared';
import { decodeBasicEntities, stripHtml } from '@starry-mail/shared';
import { HttpError, type Env } from '../env.ts';
import { resolveEffectiveRoleByUserId, userHasPermission } from './rbac.ts';
import { getSettingsMap } from './settings-repo.ts';
import {
  isTermOnlyText,
  restoreMistranslatedBrands,
  translateViaDeepL,
  translateViaOpenAiCompatible,
  translateViaWorkersAi,
  type SupportedTargetLang
} from './translate-providers.ts';

export type { SupportedTargetLang };

export function normalizeTargetLang(raw?: string | null): SupportedTargetLang {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'zh-tw' || val === 'zh-hk' || val === 'zh-hant') return 'zh-TW';
  if (val === 'en' || val.startsWith('en-')) return 'en';
  if (val === 'ja' || val.startsWith('ja-')) return 'ja';
  if (val === 'ko' || val.startsWith('ko-')) return 'ko';
  if (val === 'de' || val.startsWith('de-')) return 'de';
  if (val === 'fr' || val.startsWith('fr-')) return 'fr';
  if (val === 'es' || val.startsWith('es-')) return 'es';
  return 'zh-CN';
}

const utf8Encoder = new TextEncoder();

function splitByUtf8Bytes(text: string, maxBytes = 420): string[] {
  if (utf8Encoder.encode(text).byteLength <= maxBytes) return [text];
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of text) {
    const chBytes = utf8Encoder.encode(ch).byteLength;
    if (current && currentBytes + chBytes > maxBytes) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function cleanBlockSpacing(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:)\]}])/g, '$1')
    .replace(/([(\[{])\s+/g, '$1')
    .trim();
}

/**
 * Extract clean readable paragraphs from HTML or plain text while preserving structure.
 */
export function extractEmailParagraphs(textBody: string, htmlBody: string): string[] {
  let raw = (textBody || '').trim();
  if (htmlBody && htmlBody.includes('<')) {
    const withBreaks = htmlBody
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<(br|hr)\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|td|th|h[1-6]|blockquote|section|article|caption|figcaption)>/gi, '\n');
    const htmlExtracted = withBreaks
      .split(/\n+/)
      .map((line) => cleanBlockSpacing(decodeBasicEntities(stripHtml(line))))
      .filter((line) => line.length > 0)
      .join('\n');
    if (htmlExtracted.length > 0) {
      raw = htmlExtracted;
    }
  }

  const normalized = raw.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n');
  const rawLines = normalized
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  // Split very long blocks cleanly by UTF-8 byte length (<=420B) so CJK stays under MyMemory's 500B limit
  const chunks: string[] = [];
  for (const line of rawLines) {
    if (utf8Encoder.encode(line).byteLength <= 420) {
      chunks.push(line);
      continue;
    }
    const sentences = line.match(/[^.!?。！？]+[.!?。！？]*/g) || [line];
    let current = '';
    for (const s of sentences) {
      const part = s.trim();
      if (!part) continue;
      if (utf8Encoder.encode(part).byteLength > 420) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        chunks.push(...splitByUtf8Bytes(part, 420));
        continue;
      }
      if (current && utf8Encoder.encode(`${current} ${part}`).byteLength > 420) {
        chunks.push(current);
        current = part;
      } else {
        current = current ? `${current} ${part}` : part;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks.slice(0, 48);
}

const TRADITIONAL_ONLY_RE = /[體為與這來對說國經學時開會進發問點過實業樣機電線網車長門關見觀書買賣區廣東華灣雲應當驗證碼帳號郵傳請輸確認冊錄連結擊統設擇刪總數]/g;
const SIMPLIFIED_ONLY_RE = /[体为与这来对说国经学时开会进发问点过实业样机电线网车长门关见观书买卖区广东华湾云应当验证码帐号邮传请输确认册录连结击统设择删总数]/g;

/**
 * Identify the dominant language of an email for a requested target language.
 */
export function detectEmailLanguageForTarget(
  subject: string,
  paragraphs: string[],
  targetLang: SupportedTargetLang
): {
  needed: boolean;
  guessedSourceLang: string;
} {
  const sample = `${subject} ${paragraphs.slice(0, 8).join(' ')}`.trim();
  if (!sample) return { needed: false, guessedSourceLang: targetLang };

  const cjkCount = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const kanaCount = (sample.match(/[\u3040-\u30ff]/g) || []).length;
  const hangulCount = (sample.match(/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/g) || []).length;
  const cyrillicCount = (sample.match(/[\u0400-\u04ff]/g) || []).length;
  const arabicCount = (sample.match(/[\u0600-\u06ff]/g) || []).length;
  const thaiCount = (sample.match(/[\u0e00-\u0e7f]/g) || []).length;
  const latinCount = (sample.match(/[A-Za-z\u00c0-\u024f]/g) || []).length;

  let detectedLang = 'auto';

  if (kanaCount >= 1) {
    detectedLang = 'ja';
  } else if (hangulCount >= 1) {
    detectedLang = 'ko';
  } else if (cyrillicCount >= 3) {
    detectedLang = 'ru';
  } else if (arabicCount >= 3) {
    detectedLang = 'ar';
  } else if (thaiCount >= 3) {
    detectedLang = 'th';
  } else if (cjkCount >= 2 && (latinCount === 0 || cjkCount / (cjkCount + latinCount) >= 0.25)) {
    const tradHits = (sample.match(TRADITIONAL_ONLY_RE) || []).length;
    const simpHits = (sample.match(SIMPLIFIED_ONLY_RE) || []).length;
    detectedLang = tradHits > simpHits ? 'zh-TW' : 'zh-CN';
  } else if (latinCount >= 4) {
    const deChars = (sample.match(/[äöüßÄÖÜ]/g) || []).length * 3;
    const deWords = (
      sample.match(/\b(der|die|das|und|ist|ihr|ihre|ihren|bitte|hallo|guten|bestätigung|bestätigungscode|lautet|minuten|gültig|eingeben|nicht)\b/gi) ||
      []
    ).length;
    const frChars = (sample.match(/[çàâêîôûéèëïùÇÀÂÊÎÔÛÉÈËÏÙœ]/g) || []).length * 2;
    const frWords = (
      sample.match(/\b(bonjour|merci|votre|vous|veuillez|pour|avec|est|adresse|vérification|confirmation|compte|connexion)\b/gi) ||
      []
    ).length;
    const esChars = (sample.match(/[ñ¿¡áíóúÑÁÍÓÚ]/g) || []).length * 2;
    const esWords = (
      sample.match(/\b(hola|gracias|código|verificación|su|sus|para|con|este|esta|minutos|correo|electrónico|caduca|cuenta)\b/gi) ||
      []
    ).length;
    const enWords = (
      sample.match(/\b(the|and|is|are|you|your|please|verify|verification|welcome|hello|hi|login|account|expires|minutes|enter|with|this|that|confirm|session)\b/gi) ||
      []
    ).length;

    const scores: Array<{ lang: string; score: number }> = [
      { lang: 'de', score: deChars + deWords * 2 },
      { lang: 'fr', score: frChars + frWords * 2 },
      { lang: 'es', score: esChars + esWords * 2 },
      { lang: 'en', score: enWords * 2 }
    ].sort((a, b) => b.score - a.score);

    if (scores[0].score >= 2) {
      detectedLang = scores[0].lang;
    } else if (/^[A-Za-z0-9\s.,!?;:'"()\-_/@#&+=\[\]{}]+$/.test(sample) && latinCount >= 10) {
      detectedLang = 'en';
    } else {
      detectedLang = 'auto';
    }
  } else {
    return { needed: false, guessedSourceLang: targetLang };
  }

  const sameLanguage = detectedLang === targetLang;

  if (sameLanguage) {
    return { needed: false, guessedSourceLang: detectedLang };
  }

  return { needed: true, guessedSourceLang: detectedLang };
}

async function translateSingleViaMyMemory(
  text: string,
  sourceLang: string,
  targetLang: SupportedTargetLang,
  fetcher: typeof fetch
): Promise<string | null> {
  const candidates: string[] = [];
  if (sourceLang !== 'auto' && sourceLang !== targetLang) {
    candidates.push(`${sourceLang}|${targetLang}`);
  }
  candidates.push(`autodetect|${targetLang}`);
  if (targetLang !== 'en' && sourceLang === 'auto') {
    candidates.push(`en|${targetLang}`);
  }
  if (targetLang !== 'zh-CN' && sourceLang === 'zh-CN') {
    candidates.push(`zh-CN|${targetLang}`);
  }

  for (const langpair of Array.from(new Set(candidates))) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langpair)}`;
      const res = await fetcher(url, { signal: AbortSignal.timeout(8_000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      const translated = json?.responseData?.translatedText?.trim();
      if (
        json?.responseStatus === 200 &&
        translated &&
        !translated.startsWith('INVALID') &&
        !translated.startsWith('QUERY LENGTH') &&
        !translated.startsWith('PLEASE SELECT TWO DISTINCT') &&
        !translated.toUpperCase().includes('MYMEMORY WARNING')
      ) {
        return decodeBasicEntities(translated);
      }
    } catch {
      // try next pair
    }
  }
  return null;
}

async function translateSingleViaYandex(
  text: string,
  sourceLang: string,
  targetLang: SupportedTargetLang,
  fetcher: typeof fetch
): Promise<string | null> {
  // Yandex merges zh-CN and zh-TW into 'zh'; skip when target is Traditional Chinese
  if (targetLang === 'zh-TW') return null;
  const yandexTarget = targetLang === 'zh-CN' ? 'zh' : targetLang;
  const yandexSource =
    sourceLang && sourceLang !== 'auto'
      ? sourceLang === 'zh-CN' || sourceLang === 'zh-TW'
        ? 'zh'
        : sourceLang
      : '';

  const langCandidates =
    yandexSource && yandexSource !== yandexTarget ? [`${yandexSource}-${yandexTarget}`, yandexTarget] : [yandexTarget];

  for (const langDir of Array.from(new Set(langCandidates))) {
    try {
      const uid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '')
          : `${Date.now()}${Math.floor(Math.random() * 1e6)}`;
      const url = `https://translate.yandex.net/api/v1/tr.json/translate?srv=android&id=${uid}-0-0&lang=${encodeURIComponent(
        langDir
      )}&text=${encodeURIComponent(text)}`;
      const res = await fetcher(url, {
        method: 'POST',
        headers: { 'User-Agent': 'ru.yandex.translate/21.15.4.21402814' },
        signal: AbortSignal.timeout(8_000)
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { code?: number; text?: string[] };
      const joined = Array.isArray(json?.text) ? json.text.join(' ').trim() : '';
      if (json?.code === 200 && joined) {
        return decodeBasicEntities(joined);
      }
    } catch {
      // try next direction or fallback provider
    }
  }
  return null;
}

async function translateSingleViaGoogleGtx(
  text: string,
  sourceLang: string,
  targetLang: SupportedTargetLang,
  fetcher: typeof fetch
): Promise<string | null> {
  try {
    const sl = sourceLang && sourceLang !== targetLang ? sourceLang : 'auto';
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetcher(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown[];
    const segments = Array.isArray(data?.[0]) ? (data[0] as unknown[][]) : [];
    const joined = segments
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return joined ? decodeBasicEntities(joined) : null;
  } catch {
    return null;
  }
}

function isEchoedUntranslated(source: string, candidate: string, targetLang: SupportedTargetLang): boolean {
  const s = source.trim().toLowerCase().replace(/\s+/g, ' ');
  const t = candidate.trim().toLowerCase().replace(/\s+/g, ' ');
  if (s !== t) return false;
  // Ignore short proper nouns/single tokens (e.g. "Claude", "GitHub", "PDF")
  const hasMultipleWords = /\s/.test(s) && s.length >= 6;
  if (!hasMultipleWords) return false;
  // If targeting CJK and result is still pure ASCII multi-word phrase, treat as untranslated echo
  if (targetLang === 'zh-CN' || targetLang === 'zh-TW' || targetLang === 'ja' || targetLang === 'ko') {
    return /^[a-z0-9\s.,!?;:'"()\-_/@#&+=\[\]{}]+$/i.test(t);
  }
  return false;
}

async function translateTextArray(
  uniqueTexts: string[],
  guessedSourceLang: string,
  targetLang: SupportedTargetLang,
  fetcher: typeof fetch
): Promise<{ provider: string; map: Map<string, string>; partialFailure: boolean }> {
  const map = new Map<string, string>();
  if (uniqueTexts.length === 0) return { provider: 'none', map, partialFailure: false };

  let usedProvider = 'mymemory';
  let successCount = 0;
  let skippedOnlyCount = 0;
  let failureCount = 0;
  let fetchBudget = 80;
  let mmFailures = 0;
  let yandexFailures = 0;
  let gtxBlocked = false;

  const budgetedFetch: typeof fetch = (input, init) => {
    if (fetchBudget <= 0) {
      return Promise.reject(new Error('TRANSLATE_BUDGET_EXCEEDED'));
    }
    fetchBudget -= 1;
    return fetcher(input, init);
  };

  // Translate concurrently in gentle batches of 4 (Google GTX -> Yandex -> MyMemory)
  for (let i = 0; i < uniqueTexts.length; i += 4) {
    const batch = uniqueTexts.slice(i, i + 4);
    const results = await Promise.all(
      batch.map(async (text) => {
        if (/^(https?:\/\/\S+|[\d\s\-:+/.]{2,20})$/i.test(text.trim())) {
          skippedOnlyCount++;
          return text;
        }
        if (fetchBudget <= 0) {
          failureCount++;
          return text;
        }
        if (isTermOnlyText(text)) {
          skippedOnlyCount++;
          return text;
        }
        let bestEcho: string | null = null;
        if (!gtxBlocked && fetchBudget > 0) {
          const gtx = await translateSingleViaGoogleGtx(text, guessedSourceLang, targetLang, budgetedFetch);
          const restored = gtx ? restoreMistranslatedBrands(text, gtx, targetLang) : null;
          if (restored && !isEchoedUntranslated(text, restored, targetLang)) {
            usedProvider = 'google-gtx';
            successCount++;
            return restored;
          }
          if (restored) bestEcho = restored;
          else gtxBlocked = true;
        }
        if (yandexFailures < 2 && fetchBudget > 0) {
          const yandex = await translateSingleViaYandex(text, guessedSourceLang, targetLang, budgetedFetch);
          const restored = yandex ? restoreMistranslatedBrands(text, yandex, targetLang) : null;
          if (restored && !isEchoedUntranslated(text, restored, targetLang)) {
            usedProvider = 'yandex-nmt';
            successCount++;
            return restored;
          }
          if (restored && !bestEcho) bestEcho = restored;
          else yandexFailures += 1;
        }
        if (mmFailures < 2 && fetchBudget > 0) {
          const mm = await translateSingleViaMyMemory(text, guessedSourceLang, targetLang, budgetedFetch);
          const restored = mm ? restoreMistranslatedBrands(text, mm, targetLang) : null;
          if (restored && !isEchoedUntranslated(text, restored, targetLang)) {
            usedProvider = 'mymemory';
            successCount++;
            return restored;
          }
          if (restored && !bestEcho) bestEcho = restored;
          else mmFailures += 1;
        }
        if (bestEcho) {
          successCount++;
          return bestEcho;
        }
        failureCount++;
        return text;
      })
    );
    batch.forEach((src, idx) => map.set(src, results[idx]));
  }

  if (successCount === 0 && skippedOnlyCount < uniqueTexts.length) {
    throw new HttpError(502, '翻译服务暂时不可用，请稍后重试', 'TRANSLATE_UNAVAILABLE');
  }

  return { provider: usedProvider, map, partialFailure: failureCount > 0 };
}

export async function translateEmailById(
  db: D1Database,
  userId: number,
  role: UserRole,
  emailId: number,
  options?: { force?: boolean; targetLang?: string; segments?: string[]; env?: Env; fetcher?: typeof fetch }
): Promise<{ skipped: boolean; translation: EmailTranslation | null }> {
  const targetLang = normalizeTargetLang(options?.targetLang);

  if (role !== 'admin') {
    const { roleGroup } = await resolveEffectiveRoleByUserId(db, userId);
    if (!userHasPermission(role, roleGroup, 'email:translate')) {
      throw new HttpError(403, '当前身份组未开启双语翻译权限', 'TRANSLATE_FORBIDDEN');
    }
  }

  const row = await db
    .prepare('SELECT id, user_id, subject, text_body, html_body, translation_json FROM emails WHERE id = ?')
    .bind(emailId)
    .first<{
      id: number;
      user_id: number;
      subject: string;
      text_body: string;
      html_body: string;
      translation_json: string | null;
    }>();

  if (!row) {
    throw new HttpError(404, '邮件不存在', 'EMAIL_NOT_FOUND');
  }
  if (row.user_id !== userId && role !== 'admin') {
    throw new HttpError(403, '无权翻译该邮件', 'FORBIDDEN');
  }

  // Always extract translatable segments server-side from stored email content
  // to prevent arbitrary client-supplied text from being billed to paid providers or cached.
  if (row.translation_json && !options?.force) {
    try {
      const cached = JSON.parse(row.translation_json) as EmailTranslation;
      const hasLeakedPlaceholder = (text: string) =>
        /⟦\s*SM\s*\d|SM\s*\d+\s*⟧|<\s*SM\s*\d+\s*>|\bSM\s+SM\d+/i.test(text);
      const cacheClean =
        !hasLeakedPlaceholder(cached?.subjectTranslated || '') &&
        (cached?.pairs || []).every((p) => !hasLeakedPlaceholder(p.target || ''));
      if (
        cached &&
        Array.isArray(cached.pairs) &&
        normalizeTargetLang(cached.targetLang) === targetLang &&
        cacheClean
      ) {
        return { skipped: false, translation: cached };
      }
    } catch {
      // re-translate corrupted cache
    }
  }

  const paragraphs = extractEmailParagraphs(row.text_body, row.html_body);
  const { needed, guessedSourceLang } = detectEmailLanguageForTarget(row.subject, paragraphs, targetLang);
  if (!needed && !options?.force) {
    return { skipped: true, translation: null };
  }

  const fetcher = options?.fetcher || fetch;
  const subjectChunks = splitByUtf8Bytes((row.subject || '').trim(), 420);
  const uniqueSources = Array.from(new Set([...subjectChunks, ...paragraphs].map((s) => s.trim()).filter(Boolean)));

  let provider = '';
  let map: Map<string, string> | null = null;
  let partialFailure = false;
  let mode: TranslateProviderMode = 'auto';

  const isNonTranslatable = (s: string) =>
    /^(https?:\/\/\S+|[\d\s\-:+/.]{2,20})$/i.test(s.trim()) || isTermOnlyText(s);
  const translatableSources = uniqueSources.filter((s) => !isNonTranslatable(s));
  const mergeSkipped = (translatedMap: Map<string, string>) => {
    const out = new Map<string, string>();
    for (const src of uniqueSources) {
      out.set(src, translatedMap.get(src) ?? src);
    }
    return out;
  };

  if (translatableSources.length === 0) {
    map = mergeSkipped(new Map());
    provider = 'skipped';
  } else if (options?.env) {
    const settings = await getSettingsMap(options.env, {
      keys: [
        'translate_provider',
        'translate_openai_api_key',
        'translate_deepl_api_key',
        'translate_openai_base_url',
        'translate_openai_model'
      ]
    }).catch(() => ({} as Record<string, string>));
    mode = (settings.translate_provider || 'auto') as TranslateProviderMode;
    const openaiKey = (settings.translate_openai_api_key || '').trim();
    const deeplKey = (settings.translate_deepl_api_key || '').trim();
    const openaiBaseUrl = (settings.translate_openai_base_url || '').trim();
    const openaiModel = (settings.translate_openai_model || '').trim();
    const aiBinding = options.env.AI;

    if (!map && openaiKey && (mode === 'auto' || mode === 'openai')) {
      const llmMap = await translateViaOpenAiCompatible(
        translatableSources,
        targetLang,
        { baseUrl: openaiBaseUrl, model: openaiModel, apiKey: openaiKey },
        fetcher
      );
      if (llmMap) {
        map = mergeSkipped(llmMap);
        provider = `openai:${openaiModel || 'gpt-4o-mini'}`;
      }
    }
    if (!map && deeplKey && (mode === 'auto' || mode === 'deepl')) {
      const dlMap = await translateViaDeepL(translatableSources, targetLang, deeplKey, fetcher);
      if (dlMap) {
        map = mergeSkipped(dlMap);
        provider = 'deepl';
      }
    }
    if (!map && aiBinding && (mode === 'auto' || mode === 'workers_ai')) {
      const aiMap = await translateViaWorkersAi(translatableSources, targetLang, aiBinding);
      if (aiMap) {
        map = mergeSkipped(aiMap);
        provider = 'workers-ai';
      }
    }
  }

  if (!map) {
    if (mode !== 'auto' && mode !== 'free') {
      throw new HttpError(502, `指定的翻译引擎（${mode}）当前不可用，请检查配置后重试`, 'TRANSLATE_UNAVAILABLE');
    }
    const freeRes = await translateTextArray(uniqueSources, guessedSourceLang, targetLang, fetcher);
    provider = freeRes.provider;
    map = freeRes.map;
    partialFailure = freeRes.partialFailure;
  }

  const pairs: EmailTranslationPair[] = paragraphs.map((src) => ({
    source: src,
    target: map.get(src) || src
  }));

  const subjectTranslated = subjectChunks.map((part) => map.get(part.trim()) || part).join('');

  const translation: EmailTranslation = {
    sourceLang: guessedSourceLang,
    targetLang,
    subjectTranslated: subjectTranslated || row.subject,
    pairs,
    provider,
    translatedAt: new Date().toISOString()
  };

  if (!partialFailure) {
    await db
      .prepare('UPDATE emails SET translation_json = ? WHERE id = ?')
      .bind(JSON.stringify(translation), row.id)
      .run();
  }

  return { skipped: false, translation };
}
