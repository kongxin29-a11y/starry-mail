import type { SQLInputValue } from 'node:sqlite';
import { DatabaseSync } from 'node:sqlite';

function normalizeParam(value: unknown): string | number | bigint | Uint8Array | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value as string | number | bigint | Uint8Array;
}

export function createSqliteD1(): D1Database {
  const db = new DatabaseSync(':memory:');

  const makePrepared = (sql: string, params: unknown[] = []): D1PreparedStatement => ({
    bind(...bound: unknown[]) {
      return makePrepared(sql, bound.map(normalizeParam));
    },
    async first<T = unknown>(colName?: string): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...(params as SQLInputValue[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async run<T = unknown>(): Promise<D1Result<T>> {
      const stmt = db.prepare(sql);
      const info = stmt.run(...(params as SQLInputValue[]));
      return {
        success: true,
        results: [] as T[],
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: 0,
          rows_written: Number(info.changes || 0),
          last_row_id: Number(info.lastInsertRowid || 0),
          changed_db: Number(info.changes || 0) > 0,
          changes: Number(info.changes || 0)
        }
      };
    },
    async all<T = unknown>(): Promise<D1Result<T>> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(params as SQLInputValue[])) as T[];
      return {
        success: true,
        results: rows,
        meta: {
          duration: 0,
          size_after: 0,
          rows_read: rows.length,
          rows_written: 0,
          last_row_id: 0,
          changed_db: false,
          changes: 0
        }
      };
    },
    raw: (async <T = unknown[]>(options?: { columnNames?: boolean }) => {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(params as SQLInputValue[]));
      if (options?.columnNames && rows.length > 0) {
        return [Object.keys(rows[0] as object), ...rows.map((r) => Object.values(r as object) as T)];
      }
      return rows.map((r) => Object.values(r as object) as T);
    }) as D1PreparedStatement['raw']
  });

  return {
    prepare(sql: string) {
      return makePrepared(sql);
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const s of statements) {
        results.push(await s.run<T>());
      }
      return results;
    },
    async exec(sql: string): Promise<D1ExecResult> {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
    withSession() {
      return this as unknown as D1DatabaseSession;
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    }
  };
}
