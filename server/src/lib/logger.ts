import { env } from '../config/env';

type Level = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/**
 * Keys that must never reach the logs. Sessions tokens, password hashes and
 * private mood notes are all deliberately redacted.
 */
const REDACTED_KEYS =
  /^(password|passwordhash|password_hash|newpassword|currentpassword|token|tokenhash|accesstoken|refreshtoken|sessionsecret|sessiontoken|apikey|api_key|authorization|cookie|setcookie|note|moodnote)$/i;

const MAX_STRING = 400;

function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) return serializeError(value);
  if (Array.isArray(value)) return depth > 3 ? '[array]' : value.slice(0, 20).map((item) => redact(item, depth + 1));
  if (typeof value === 'object') {
    if (depth > 3) return '[object]';
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      output[key] = REDACTED_KEYS.test(key) ? '[redacted]' : redact(entry, depth + 1);
    }
    return output;
  }
  return String(value);
}

function serializeError(error: Error & { status?: number; code?: string }) {
  return {
    name: error.name,
    message: error.message,
    status: error.status,
    code: error.code,
    stack: env.isProduction ? undefined : error.stack?.split('\n').slice(0, 6).join('\n'),
  };
}

function emit(level: Level, message: string, meta?: Record<string, unknown>) {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[env.isTest ? 'warn' : 'debug']) return;
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
  };
  const line = env.isProduction ? JSON.stringify(entry) : `${level.toUpperCase().padEnd(5)} ${message}${
    meta ? ` ${JSON.stringify(redact(meta))}` : ''
  }`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => emit('debug', message, meta),
  info: (message: string, meta?: Record<string, unknown>) => emit('info', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => emit('warn', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => emit('error', message, meta),
  /** Logs a request without ever touching bodies (which can contain private data). */
  request: (meta: { method: string; path: string; status: number; durationMs: number; userId?: string }) =>
    emit('info', 'request', meta),
};
