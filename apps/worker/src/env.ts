export interface Env {
  DB: D1Database;
  R2?: R2Bucket;
  REALTIME_HUB?: DurableObjectNamespace;
  ASSETS?: Fetcher;
  SITE_NAME?: string;
  DOMAINS?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  JWT_SECRET?: string;
  BREVO_API_KEY?: string;
  BREVO_WEBHOOK_SECRET?: string;
  SKIP_DEMO_SEED?: string;
}

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getJwtSecret(env: Env): string {
  return env.JWT_SECRET || 'relay-mail-dev-jwt-secret-change-in-prod';
}

export function parseDomainEnv(env: Env): string[] {
  const raw = env.DOMAINS || 'example.com,relay.dev,mail.local';
  const domains = raw
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean);
  return domains.length > 0 ? Array.from(new Set(domains)) : ['example.com'];
}
