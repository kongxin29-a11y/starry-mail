/**
 * Build a safe FTS5 MATCH query string by quoting each whitespace-delimited token
 * and escaping embedded double quotes. Returns an empty string if no tokens remain.
 */
export function buildSafeFtsQuery(rawQuery: string): string {
  return rawQuery
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `"${w.replace(/"/g, '""')}"`)
    .join(' AND ');
}

const CJK_RE = /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

/**
 * Probe whether emails_fts exists and accepts the given MATCH query.
 * CJK queries fall back to LIKE because SQLite unicode61 FTS5 does not tokenize CJK substrings.
 */
export async function canUseFts5(db: D1Database, ftsQuery: string, rawQuery = ''): Promise<boolean> {
  const trimmed = rawQuery.trim();
  if (!ftsQuery || CJK_RE.test(ftsQuery)) return false;
  // Partial email substring searches or tiny ASCII tokens match more reliably via LIKE
  if (trimmed && (trimmed.includes('@') || trimmed.length < 3)) return false;
  try {
    await db
      .prepare('SELECT rowid FROM emails_fts WHERE emails_fts MATCH ? LIMIT 1')
      .bind(ftsQuery)
      .first();
    return true;
  } catch {
    return false;
  }
}
