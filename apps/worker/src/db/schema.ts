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
    max_uses INTEGER NOT NULL DEFAULT 0,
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
  `CREATE TABLE IF NOT EXISTS mail_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    match_field TEXT NOT NULL,
    match_value TEXT NOT NULL,
    action TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reply_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    ip_location TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mail_rules_user ON mail_rules (user_id, enabled)`,
  `CREATE INDEX IF NOT EXISTS idx_reply_templates_user ON reply_templates (user_id, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_aliases_user ON aliases (user_id, pinned_order DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_aliases_address ON aliases (address)`,
  `CREATE INDEX IF NOT EXISTS idx_aliases_address_lower ON aliases (LOWER(address))`,
  `CREATE INDEX IF NOT EXISTS idx_emails_user_feed ON emails (user_id, deleted_at, is_draft, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_alias_feed ON emails (alias_id, deleted_at, is_draft, created_at DESC, id DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_thread ON emails (user_id, thread_key, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_user_msgid ON emails (user_id, message_id)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_deleted_at ON emails (deleted_at) WHERE deleted_at IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_emails_quota ON emails (user_id, created_at) WHERE direction = 'outbound' AND is_draft = 0 AND status != 'failed'`,
  `CREATE INDEX IF NOT EXISTS idx_emails_direction_created ON emails (direction, is_draft, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_emails_brevo ON emails (brevo_message_id)`,
  `CREATE INDEX IF NOT EXISTS idx_events_email ON email_events (email_id, id ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_attachments_email ON email_attachments (email_id)`,
  `CREATE INDEX IF NOT EXISTS idx_invite_usages_invite ON invite_usages (invite_id, id DESC)`,
];

const initPromises = new WeakMap<object, Promise<void>>();

export async function ensureSchema(db: D1Database): Promise<void> {
  const existing = initPromises.get(db);
  if (existing) return existing;

  const task = runEnsureSchema(db).catch((err) => {
    initPromises.delete(db);
    throw err;
  });
  initPromises.set(db, task);
  return task;
}

async function runEnsureSchema(db: D1Database): Promise<void> {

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
  if (!cols.results.some((col) => col.name === 'avatar_url')) {
    await db.prepare("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''").run();
  }
  if (!cols.results.some((col) => col.name === 'signature')) {
    await db.prepare("ALTER TABLE users ADD COLUMN signature TEXT NOT NULL DEFAULT ''").run();
  }
  if (!cols.results.some((col) => col.name === 'totp_secret')) {
    await db.prepare("ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT ''").run();
  }
  if (!cols.results.some((col) => col.name === 'totp_enabled')) {
    await db.prepare('ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0').run();
  }
  if (!cols.results.some((col) => col.name === 'totp_last_step')) {
    await db.prepare('ALTER TABLE users ADD COLUMN totp_last_step INTEGER NOT NULL DEFAULT 0').run();
  }
  if (!cols.results.some((col) => col.name === 'recovery_email')) {
    await db.prepare("ALTER TABLE users ADD COLUMN recovery_email TEXT NOT NULL DEFAULT ''").run();
  }
  if (!cols.results.some((col) => col.name === 'recovery_code_hash')) {
    await db.prepare("ALTER TABLE users ADD COLUMN recovery_code_hash TEXT NOT NULL DEFAULT ''").run();
  }
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token_hash TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      )`
    )
    .run();
  const prtCols = await db.prepare('PRAGMA table_info(password_reset_tokens)').all<{ name: string }>();
  if (!prtCols.results.some((col) => col.name === 'attempts')) {
    await db.prepare('ALTER TABLE password_reset_tokens ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0').run();
  }
  const eventCols = await db.prepare('PRAGMA table_info(email_events)').all<{ name: string }>();
  if (!eventCols.results.some((col) => col.name === 'event_key')) {
    await db.prepare('ALTER TABLE email_events ADD COLUMN event_key TEXT').run();
  }
  await db
    .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_events_unique_key ON email_events (email_id, event_key) WHERE event_key IS NOT NULL')
    .run();
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS email_provider_messages (
        provider TEXT NOT NULL,
        message_id TEXT NOT NULL,
        email_id INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (provider, message_id)
      )`
    )
    .run();
  await db
    .prepare('CREATE INDEX IF NOT EXISTS idx_provider_messages_email ON email_provider_messages (email_id)')
    .run();
  const aliasCols = await db.prepare('PRAGMA table_info(aliases)').all<{ name: string }>();
  if (!aliasCols.results.some((col) => col.name === 'tag')) {
    await db.prepare("ALTER TABLE aliases ADD COLUMN tag TEXT NOT NULL DEFAULT ''").run();
  }
  if (!aliasCols.results.some((col) => col.name === 'color')) {
    await db.prepare("ALTER TABLE aliases ADD COLUMN color TEXT NOT NULL DEFAULT ''").run();
  }
  if (!aliasCols.results.some((col) => col.name === 'expires_at')) {
    await db.prepare('ALTER TABLE aliases ADD COLUMN expires_at TEXT').run();
  }
  if (!aliasCols.results.some((col) => col.name === 'max_receives')) {
    await db.prepare('ALTER TABLE aliases ADD COLUMN max_receives INTEGER').run();
  }
  if (!aliasCols.results.some((col) => col.name === 'receive_count')) {
    await db.prepare('ALTER TABLE aliases ADD COLUMN receive_count INTEGER NOT NULL DEFAULT 0').run();
  }
  if (!aliasCols.results.some((col) => col.name === 'forward_to')) {
    await db.prepare("ALTER TABLE aliases ADD COLUMN forward_to TEXT NOT NULL DEFAULT ''").run();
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
  const auditCols = await db.prepare('PRAGMA table_info(audit_logs)').all<{ name: string }>();
  if (!auditCols.results.some((col) => col.name === 'detail')) {
    await db.prepare("ALTER TABLE audit_logs ADD COLUMN detail TEXT NOT NULL DEFAULT ''").run();
  }
  if (!auditCols.results.some((col) => col.name === 'ip_location')) {
    await db.prepare("ALTER TABLE audit_logs ADD COLUMN ip_location TEXT NOT NULL DEFAULT ''").run();
  }
  if (!auditCols.results.some((col) => col.name === 'user_agent')) {
    await db.prepare("ALTER TABLE audit_logs ADD COLUMN user_agent TEXT NOT NULL DEFAULT ''").run();
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL,
        scopes TEXT NOT NULL DEFAULT '[]',
        token_version INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT,
        last_used_at TEXT,
        revoked_at TEXT,
        created_at TEXT NOT NULL
      )`
    )
    .run();
  const apiKeyCols = await db.prepare('PRAGMA table_info(api_keys)').all<{ name: string }>();
  if (!apiKeyCols.results.some((col) => col.name === 'token_version')) {
    await db.prepare('ALTER TABLE api_keys ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0').run();
  }

  await db.prepare('CREATE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys (key_hash)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys (user_id)').run();
  await db
    .prepare('CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_hash ON password_reset_tokens (user_id, token_hash)')
    .run();

  try {
    const existingFts = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'emails_fts'")
      .first<{ name: string }>();
    await db
      .prepare(
        "CREATE VIRTUAL TABLE IF NOT EXISTS emails_fts USING fts5(subject, text_body, from_address, from_name, content='emails', content_rowid='id')"
      )
      .run();
    if (!existingFts) {
      await db.prepare("INSERT INTO emails_fts(emails_fts) VALUES('rebuild')").run();
    }
    await db
      .prepare(
        `CREATE TRIGGER IF NOT EXISTS emails_fts_ai AFTER INSERT ON emails BEGIN
           INSERT INTO emails_fts(rowid, subject, text_body, from_address, from_name)
           VALUES (new.id, new.subject, new.text_body, new.from_address, new.from_name);
         END`
      )
      .run();
    await db
      .prepare(
        `CREATE TRIGGER IF NOT EXISTS emails_fts_ad AFTER DELETE ON emails BEGIN
           INSERT INTO emails_fts(emails_fts, rowid, subject, text_body, from_address, from_name)
           VALUES ('delete', old.id, old.subject, old.text_body, old.from_address, old.from_name);
         END`
      )
      .run();
    await db
      .prepare(
        `CREATE TRIGGER IF NOT EXISTS emails_fts_au AFTER UPDATE OF subject, text_body, from_address, from_name ON emails BEGIN
           INSERT INTO emails_fts(emails_fts, rowid, subject, text_body, from_address, from_name)
           VALUES ('delete', old.id, old.subject, old.text_body, old.from_address, old.from_name);
           INSERT INTO emails_fts(rowid, subject, text_body, from_address, from_name)
           VALUES (new.id, new.subject, new.text_body, new.from_address, new.from_name);
         END`
      )
      .run();
  } catch {
    // Graceful fallback if the SQLite runtime does not support FTS5
  }

}
