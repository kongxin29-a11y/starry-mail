const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    role_id INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    sent_reset_at TEXT,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS role_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    is_default INTEGER NOT NULL DEFAULT 0,
    is_system INTEGER NOT NULL DEFAULT 0,
    permissions_json TEXT NOT NULL DEFAULT '[]',
    max_aliases INTEGER NOT NULL DEFAULT 0,
    send_mode TEXT NOT NULL DEFAULT 'unlimited',
    send_limit INTEGER NOT NULL DEFAULT 0,
    avail_domains_json TEXT NOT NULL DEFAULT '[]',
    ban_patterns_json TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 10,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS aliases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    address TEXT NOT NULL UNIQUE,
    local_part TEXT NOT NULL,
    domain TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    is_primary INTEGER NOT NULL DEFAULT 0,
    pinned_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    alias_id INTEGER NOT NULL,
    alias_address TEXT NOT NULL,
    thread_key TEXT NOT NULL,
    direction TEXT NOT NULL,
    from_name TEXT NOT NULL DEFAULT '',
    from_address TEXT NOT NULL,
    to_json TEXT NOT NULL DEFAULT '[]',
    cc_json TEXT NOT NULL DEFAULT '[]',
    bcc_json TEXT NOT NULL DEFAULT '[]',
    subject TEXT NOT NULL DEFAULT '',
    snippet TEXT NOT NULL DEFAULT '',
    text_body TEXT NOT NULL DEFAULT '',
    html_body TEXT NOT NULL DEFAULT '',
    otp_code TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    is_starred INTEGER NOT NULL DEFAULT 0,
    is_draft INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'received',
    brevo_message_id TEXT,
    provider_detail TEXT,
    attachments_json TEXT NOT NULL DEFAULT '[]',
    translation_json TEXT,
    message_id TEXT,
    in_reply_to TEXT,
    references_header TEXT,
    deleted_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_attachments (
    id TEXT PRIMARY KEY,
    email_id INTEGER NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    storage_key TEXT,
    inline_base64 TEXT,
    content_id TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS email_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    occurred_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invite_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    role_id INTEGER,
    max_uses INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS invite_usages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invite_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    user_email TEXT NOT NULL,
    used_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS verify_records (
    ip TEXT NOT NULL,
    type TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (ip, type)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_aliases_user ON aliases (user_id, pinned_order DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_aliases_address ON aliases (address)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_user_feed ON emails (user_id, deleted_at, is_draft, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_alias_feed ON emails (alias_id, deleted_at, is_draft, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_thread ON emails (user_id, thread_key, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_brevo ON emails (brevo_message_id)`,
  `CREATE INDEX IF NOT EXISTS idx_events_email ON email_events (email_id, id ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_attachments_email ON email_attachments (email_id)`,
  `CREATE INDEX IF NOT EXISTS idx_invite_usages_invite ON invite_usages (invite_id, id DESC)`
];

const initializedDbs = new WeakMap<object, Promise<void>>();

export function ensureSchema(db: D1Database): Promise<void> {
  const existing = initializedDbs.get(db);
  if (existing) return existing;

  const initPromise = (async () => {
    if (typeof db.batch === 'function') {
      await db.batch(SCHEMA_STATEMENTS.map((statement) => db.prepare(statement)));
    } else {
      for (const statement of SCHEMA_STATEMENTS) {
        await db.prepare(statement).run();
      }
    }
    const cols = await db.prepare('PRAGMA table_info(users)').all<{ name: string }>();
    if (!cols.results.some((col) => col.name === 'role_id')) {
      await db.prepare('ALTER TABLE users ADD COLUMN role_id INTEGER').run();
    }
    if (!cols.results.some((col) => col.name === 'sent_reset_at')) {
      await db.prepare('ALTER TABLE users ADD COLUMN sent_reset_at TEXT').run();
    }
    const inviteCols = await db.prepare('PRAGMA table_info(invite_codes)').all<{ name: string }>();
    if (!inviteCols.results.some((col) => col.name === 'role_id')) {
      await db.prepare('ALTER TABLE invite_codes ADD COLUMN role_id INTEGER').run();
    }
    const emailCols = await db.prepare('PRAGMA table_info(emails)').all<{ name: string }>();
    if (!emailCols.results.some((col) => col.name === 'translation_json')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN translation_json TEXT').run();
    }
    if (!emailCols.results.some((col) => col.name === 'message_id')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN message_id TEXT').run();
    }
    if (!emailCols.results.some((col) => col.name === 'in_reply_to')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN in_reply_to TEXT').run();
    }
    if (!emailCols.results.some((col) => col.name === 'references_header')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN references_header TEXT').run();
    }
    if (!emailCols.results.some((col) => col.name === 'is_spam')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN is_spam INTEGER NOT NULL DEFAULT 0').run();
    }
    if (!emailCols.results.some((col) => col.name === 'spam_reason')) {
      await db.prepare('ALTER TABLE emails ADD COLUMN spam_reason TEXT').run();
    }
  })().catch((error) => {
    initializedDbs.delete(db);
    throw error;
  });

  initializedDbs.set(db, initPromise);
  return initPromise;
}

export function resetSchemaCacheForTests(db: D1Database): void {
  initializedDbs.delete(db);
}
