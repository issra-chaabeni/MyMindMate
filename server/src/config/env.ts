import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

/**
 * Environment loading order (first value wins, dotenv never overrides the
 * real process environment):
 *   1. real environment variables
 *   2. <repo>/.env.test  and <server>/.env.test   (only when NODE_ENV=test)
 *   3. <repo>/.env       and <server>/.env
 */

const serverRoot = path.resolve(__dirname, '..', '..');
const repoRoot = path.resolve(serverRoot, '..');

export const NODE_ENV = process.env.NODE_ENV ?? 'development';
const isTest = NODE_ENV === 'test';
const isProduction = NODE_ENV === 'production';

const envFiles = isTest
  ? [
      path.join(repoRoot, '.env.test'),
      path.join(serverRoot, '.env.test'),
      path.join(repoRoot, '.env'),
      path.join(serverRoot, '.env'),
    ]
  : [path.join(repoRoot, '.env'), path.join(serverRoot, '.env')];

for (const file of envFiles) {
  if (fs.existsSync(file)) dotenv.config({ path: file });
}

// ---------------------------------------------------------------------------
// Small, predictable readers
// ---------------------------------------------------------------------------

function str(key: string, fallback = ''): string {
  const value = process.env[key];
  return value === undefined || value === '' ? fallback : value;
}

function num(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function bool(key: string, fallback = false): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  return ['true', '1', 'yes', 'on'].includes(raw.toLowerCase());
}

function list(key: string): string[] {
  return str(key)
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

const problems: string[] = [];

const DATABASE_URL = str('DATABASE_URL');
if (!DATABASE_URL) {
  problems.push(
    'DATABASE_URL is missing. Point it at a PostgreSQL database, or run `npm run dev:db` ' +
      'for a local one and copy the printed URL into your .env file.',
  );
}

const SESSION_SECRET = str('SESSION_SECRET');
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  problems.push(
    'SESSION_SECRET must be set to at least 32 characters. Generate one with:\n' +
      "    node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\"",
  );
}
if (isProduction && /change-me/i.test(SESSION_SECRET)) {
  problems.push('SESSION_SECRET is still the example placeholder. Set a real secret before running in production.');
}

if (problems.length > 0) {
  throw new ConfigurationError(
    `\n\nMindMate AI cannot start because the configuration is incomplete:\n\n` +
      problems.map((problem) => `  ✖ ${problem}`).join('\n\n') +
      '\n\nSee .env.example for a documented template.\n',
  );
}

// ---------------------------------------------------------------------------
// Derived configuration
// ---------------------------------------------------------------------------

const FRONTEND_URL = str('FRONTEND_URL', 'http://localhost:5173');
const BACKEND_URL = str('BACKEND_URL', `http://localhost:${num('PORT', 4000)}`);

const corsOrigins = Array.from(new Set([FRONTEND_URL, BACKEND_URL, ...list('EXTRA_CORS_ORIGINS')].filter(Boolean)));

/** Sensible default model per provider so a key alone is enough to get going. */
const DEFAULT_MODELS: Record<string, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  'openai-compatible': 'llama3.1:8b',
  demo: 'mindmate-local',
};

const aiProvider = str('AI_PROVIDER', 'demo').toLowerCase();
const aiApiKey = str('AI_API_KEY');
const AI_NEEDS_KEY = ['openai', 'anthropic', 'openai-compatible'].includes(aiProvider);
const aiConfigured = !AI_NEEDS_KEY || aiApiKey.length > 0;

const googleClientId = str('GOOGLE_CLIENT_ID');
const googleClientSecret = str('GOOGLE_CLIENT_SECRET');
const googleEnabled = Boolean(googleClientId && googleClientSecret);

const emailProvider = str('EMAIL_PROVIDER', 'console').toLowerCase();
const emailConfigured = emailProvider === 'smtp' && Boolean(str('SMTP_HOST'));

/**
 * AI_FAIL_LOUDLY: when a real provider is selected but the key is missing we
 * refuse to silently pretend. The API surfaces this as a 503 with setup
 * instructions instead of returning fake answers.
 */
export const env = Object.freeze({
  nodeEnv: NODE_ENV,
  isProduction,
  isTest,
  isDevelopment: !isProduction && !isTest,
  port: num('PORT', 4000),

  frontendUrl: FRONTEND_URL,
  backendUrl: BACKEND_URL,
  corsOrigins,

  databaseUrl: DATABASE_URL,

  sessionSecret: SESSION_SECRET,
  sessionTtlDays: num('SESSION_TTL_DAYS', 30),
  cookieDomain: str('COOKIE_DOMAIN') || undefined,
  cookieSecure: bool('COOKIE_SECURE', isProduction),
  cookieCrossSite: bool('COOKIE_CROSS_SITE', false),

  ai: Object.freeze({
    provider: aiProvider,
    /** A real provider was requested (not demo mode). */
    requestedLive: AI_NEEDS_KEY,
    /** Everything needed to talk to the provider is present. */
    configured: aiConfigured,
    apiKey: aiApiKey,
    model: str('AI_MODEL', DEFAULT_MODELS[aiProvider] ?? ''),
    baseUrl: str('AI_BASE_URL'),
    maxOutputTokens: num('AI_MAX_OUTPUT_TOKENS', 1200),
    maxHistoryMessages: num('AI_MAX_HISTORY_MESSAGES', 12),
    requestsPerHour: num('AI_REQUESTS_PER_HOUR', 60),
  }),

  google: Object.freeze({
    enabled: googleEnabled,
    clientId: googleClientId,
    clientSecret: googleClientSecret,
    redirectUri: str('GOOGLE_REDIRECT_URI', `${BACKEND_URL}/api/auth/google/callback`),
  }),

  email: Object.freeze({
    provider: emailProvider,
    configured: emailConfigured,
    host: str('SMTP_HOST'),
    port: num('SMTP_PORT', 587),
    user: str('SMTP_USER'),
    pass: str('SMTP_PASS'),
    from: str('EMAIL_FROM', 'MindMate AI <no-reply@mindmate.local>'),
    resetTokenTtlMinutes: num('RESET_TOKEN_TTL_MINUTES', 60),
  }),

  uploads: Object.freeze({
    maxBytes: num('UPLOAD_MAX_MB', 8) * 1024 * 1024,
    maxMb: num('UPLOAD_MAX_MB', 8),
    directory: path.resolve(serverRoot, str('UPLOAD_DIR', 'uploads')),
  }),

  rateLimits: Object.freeze({
    auth: num('AUTH_RATE_LIMIT_MAX', 20),
    api: num('API_RATE_LIMIT_MAX', 600),
  }),

  serverRoot,
  repoRoot,
});

/** Public, non-secret configuration that is safe to send to the browser. */
export const publicConfig = Object.freeze({
  ai: {
    provider: env.ai.provider,
    live: env.ai.requestedLive && env.ai.configured,
    configured: env.ai.configured,
    model: env.ai.model || null,
  },
  googleAuthEnabled: env.google.enabled,
  emailEnabled: env.email.configured,
  uploadMaxMb: env.uploads.maxMb,
  passwordMinLength: 10,
});
