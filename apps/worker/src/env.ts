export interface Env {
  DB: D1Database;
  R2?: R2Bucket;
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };
  REALTIME_HUB?: DurableObjectNamespace;
  RATE_LIMIT_AUTH?: RateLimit;
  RATE_LIMIT_API?: RateLimit;
  RATE_LIMIT_INGRESS?: RateLimit;
  ASSETS?: Fetcher;
  SITE_NAME?: string;
  DOMAINS?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
  JWT_SECRET?: string;
  SETTINGS_KEK?: string;
  SETTINGS_KEK_PREVIOUS?: string;
  BREVO_API_KEY?: string;
  RESEND_API_KEY?: string;
  BREVO_WEBHOOK_SECRET?: string;
  RESEND_WEBHOOK_SECRET?: string;
}

export function getSettingsKekCandidates(env: Env): string[] {
  const candidates = [
    env.SETTINGS_KEK?.trim(),
    env.SETTINGS_KEK_PREVIOUS?.trim(),
    env.JWT_SECRET?.trim()
  ].filter((v): v is string => Boolean(v));
  return Array.from(new Set(candidates));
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
