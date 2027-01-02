export interface ApiErrorShape {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

export function asApiError(err: unknown): ApiErrorShape {
  if (err && typeof err === 'object') {
    return err as ApiErrorShape;
  }
  if (typeof err === 'string') {
    return { message: err };
  }
  return {};
}

export function getErrorMessage(err: unknown, fallback: string): string {
  const msg = asApiError(err).message;
  return typeof msg === 'string' && msg.trim().length > 0 ? msg : fallback;
}
