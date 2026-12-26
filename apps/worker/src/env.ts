export interface Env {
  DB: D1Database;
  R2?: R2Bucket;
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };
  REALTIME_HUB?: DurableObjectNamespace;
  ASSETS?: Fetcher;
  SITE_NAME?: string;
  DOMAINS?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  JWT_SECRET?: string;
  BREVO_API_KEY?: string;
  RESEND_API_KEY?: string;
  BREVO_WEBHOOK_SECRET?: string;
  GITHUB_FORK_REPO?: string;
  GITHUB_TOKEN?: string;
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
  const secret = env.JWT_SECRET?.trim();
  if (!secret) {
    throw new HttpError(500, '服务端未配置 JWT_SECRET 环境变量', 'CONFIG_MISSING');
  }
  return secret;
}

export function parseDomainEnv(env: Env): string[] {
  const raw = env.DOMAINS?.trim();
  if (!raw) {
    throw new HttpError(500, '服务端未配置 DOMAINS 环境变量', 'CONFIG_MISSING');
  }
  const domains = raw
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean);
  if (domains.length === 0) {
    throw new HttpError(500, 'DOMAINS 环境变量无有效域名', 'CONFIG_MISSING');
  }
  return Array.from(new Set(domains));
}
