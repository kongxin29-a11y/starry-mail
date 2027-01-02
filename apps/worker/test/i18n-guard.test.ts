import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const workerDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repoRoot = path.resolve(workerDir, '../..');

const REQUIRED_LANGS = ['zh', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es'] as const;

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function extractPlaceholders(value: string): string {
  return (value.match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
}

describe('i18n completeness guard', () => {
  it('keeps all 8 locale files aligned with zero missing keys in non-zh locales and matching placeholders', async () => {
    const { zh } = await import('../../web/src/lib/locales/zh.ts');
    const zhKeys = Object.keys(zh) as Array<keyof typeof zh>;
    const CJK = /[\u4e00-\u9fff]/;

    for (const lang of ['en', 'ja', 'ko', 'de', 'fr', 'es'] as const) {
      const mod = await import(`../../web/src/lib/locales/${lang}.ts`);
      const dict = mod.default as Record<string, string>;
      const missing = zhKeys.filter((k) => !(k in dict));
      expect(missing, `${lang}.ts missing keys`).toEqual([]);

      for (const key of zhKeys) {
        expect(extractPlaceholders(String(dict[key])), `${lang}.ts placeholder mismatch for ${key}`).toBe(
          extractPlaceholders(String(zh[key]))
        );
        if (lang !== 'ja') {
          expect(CJK.test(String(dict[key])), `${lang}.ts contains untranslated CJK in ${key}`).toBe(false);
        }
      }
    }

    const zhTwMod = await import('../../web/src/lib/locales/zh-TW.ts');
    const zhTw = zhTwMod.default as Record<string, string>;
    for (const [key, val] of Object.entries(zhTw)) {
      expect(extractPlaceholders(String(val)), `zh-TW.ts placeholder mismatch for ${key}`).toBe(
        extractPlaceholders(String(zh[key as keyof typeof zh]))
      );
    }
  });

  it('maps every Worker HttpError code in i18n-errors.ts across all 8 languages', async () => {
    const errModPath = '../../web/src/lib/i18n-errors.ts';
    const { API_ERROR_MAP } = await import(/* @vite-ignore */ errModPath);
    const errMap = API_ERROR_MAP as Record<string, Record<string, string>>;
    const missingCodes: string[] = [];
    for (const file of walk(path.join(repoRoot, 'apps/worker/src'))) {
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/new HttpError\(\s*\d+\s*,\s*['"`][^'"`]*['"`]\s*,\s*'([A-Z0-9_]+)'/g)) {
        if (!(m[1] in errMap)) missingCodes.push(m[1]);
      }
    }
    expect(missingCodes).toEqual([]);

    for (const [code, entry] of Object.entries(errMap)) {
      for (const lang of REQUIRED_LANGS) {
        expect(Boolean(entry?.[lang]?.trim()), `i18n-errors.ts ${code} missing ${lang}`).toBe(true);
      }
    }
  });

  it('ensures every inline tr(lang, {...}) call includes all 8 languages', () => {
    const incomplete: string[] = [];
    for (const file of walk(path.join(repoRoot, 'apps/web/src'))) {
      const src = fs.readFileSync(file, 'utf8');
      const re = /tr\(\s*lang\s*,\s*\{/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        let depth = 0;
        const start = m.index + m[0].length - 1;
        let end = start;
        for (let i = start; i < src.length; i++) {
          if (src[i] === '{') depth++;
          else if (src[i] === '}') {
            depth--;
            if (depth === 0) {
              end = i;
              break;
            }
          }
        }
        const obj = src.slice(start, end + 1);
        const missing = REQUIRED_LANGS.filter(
          (l) => !new RegExp(`(?:^|[,{\\s])['"]?${l}['"]?\\s*:`).test(obj)
        );
        if (missing.length > 0) {
          const line = src.slice(0, m.index).split('\n').length;
          incomplete.push(`${path.relative(repoRoot, file)}:${line} missing [${missing.join(',')}]`);
        }
      }
    }
    expect(incomplete).toEqual([]);
  });
});
