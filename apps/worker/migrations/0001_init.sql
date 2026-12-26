-- StarryMail D1 Baseline Migration (v1.2.0)
-- All statements are idempotent (IF NOT EXISTS) so it is safe on both new and existing databases.

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '[]',
  expires_at TEXT,
  last_used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS emails_fts USING fts5(
  subject,
  text_body,
  from_address,
  from_name,
  content='emails',
  content_rowid='id'
);

CREATE TRIGGER IF NOT EXISTS emails_fts_ai AFTER INSERT ON emails BEGIN
  INSERT INTO emails_fts(rowid, subject, text_body, from_address, from_name)
  VALUES (new.id, new.subject, new.text_body, new.from_address, new.from_name);
END;

CREATE TRIGGER IF NOT EXISTS emails_fts_ad AFTER DELETE ON emails BEGIN
  INSERT INTO emails_fts(emails_fts, rowid, subject, text_body, from_address, from_name)
  VALUES ('delete', old.id, old.subject, old.text_body, old.from_address, old.from_name);
END;

CREATE TRIGGER IF NOT EXISTS emails_fts_au AFTER UPDATE OF subject, text_body, from_address, from_name ON emails BEGIN
  INSERT INTO emails_fts(emails_fts, rowid, subject, text_body, from_address, from_name)
  VALUES ('delete', old.id, old.subject, old.text_body, old.from_address, old.from_name);
  INSERT INTO emails_fts(rowid, subject, text_body, from_address, from_name)
  VALUES (new.id, new.subject, new.text_body, new.from_address, new.from_name);
END;
