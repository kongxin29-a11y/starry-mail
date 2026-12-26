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

/**
 * Probe whether emails_fts exists and accepts the given MATCH query.
 */
export async function canUseFts5(db: D1Database, ftsQuery: string): Promise<boolean> {
  if (!ftsQuery) return false;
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
