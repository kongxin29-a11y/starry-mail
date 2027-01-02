import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const wranglerPath = resolve(scriptDir, '../wrangler.toml');

const dbId = process.env.D1_DATABASE_ID?.trim();
const dbName = process.env.D1_DATABASE_NAME?.trim();
const workerName = process.env.WORKER_NAME?.trim();
const r2BucketName = process.env.R2_BUCKET_NAME?.trim();

if (!dbId && !dbName && !workerName && !r2BucketName) {
  console.log('[prepare-wrangler] No D1_DATABASE_ID / D1_DATABASE_NAME / WORKER_NAME / R2_BUCKET_NAME set; keeping wrangler.toml as-is.');
  process.exit(0);
}

let content = readFileSync(wranglerPath, 'utf8');
let changed = false;

const safeTomlString = (val) => {
  if (/[\r\n]/.test(val)) {
    throw new Error('[prepare-wrangler] Config override values must not contain newlines.');
  }
  return JSON.stringify(val);
};

if (workerName) {
  const next = content.replace(/^name\s*=\s*"[^"]*"/m, `name = ${safeTomlString(workerName)}`);
  if (next !== content) {
    content = next;
    changed = true;
  }
}

if (dbName) {
  const next = content.replace(/^database_name\s*=\s*"[^"]*"/m, `database_name = ${safeTomlString(dbName)}`);
  if (next !== content) {
    content = next;
    changed = true;
  }
}

if (dbId) {
  const next = content.replace(/^database_id\s*=\s*"[^"]*"/m, `database_id = ${safeTomlString(dbId)}`);
  if (next !== content) {
    content = next;
    changed = true;
  }
}

if (r2BucketName) {
  if (/^#\s*\[\[r2_buckets\]\]/m.test(content) && !/^\[\[r2_buckets\]\]/m.test(content)) {
    console.warn('[prepare-wrangler] Warning: R2_BUCKET_NAME is set, but [[r2_buckets]] is commented out in wrangler.toml; skipping bucket_name override.');
  } else {
    const next = content.replace(/^bucket_name\s*=\s*"[^"]*"/m, `bucket_name = ${safeTomlString(r2BucketName)}`);
    if (next !== content) {
      content = next;
      changed = true;
    }
  }
}

if (changed) {
  writeFileSync(wranglerPath, content, 'utf8');
  console.log('[prepare-wrangler] Applied build-time Cloudflare config overrides to wrangler.toml.');
} else {
  console.log('[prepare-wrangler] wrangler.toml already matches build variables.');
}
