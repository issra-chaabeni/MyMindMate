import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { AppError, forbidden, sendError } from '../lib/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Every origin we currently consider our own, including plain-HTTP dev agents. */
function ourOrigins(): string[] {
  const set = new Set<string>(env.corsOrigins);
  // SameSite=Lax still allows first-party GET top-level navigations, but not
  // POSTs from another site. Plain-HTTP origins are only acceptable for local
  // QA agents / the docs, never in production.
  if (!env.isProduction) set.add('http://localhost:3000');
  return Array.from(set);
}

/** The first documented origin is the canonical one for Set-Cookie attributes. */
function primaryOrigin(): string {
  return env.corsOrigins[0] ?? '';
}

/**
 * CSRF protection for a cookie-based session.
 *
 * Two independent checks:
 *  1. `Sec-Fetch-Site` must not be `cross-site` (sent by all modern browsers).
 *  2. If an `Origin` header is present it must be one of our own origins.
 *
 * Combined with `SameSite=Lax` cookies this blocks cross-site form posts and
 * fetch() calls. Requests without either header (curl, server-to-server, tests)
 * are allowed because they cannot carry a victim's cookie automatically.
 */
export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) return next();

  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite === 'cross-site') {
    next(forbidden('This request was blocked because it came from another site.'));
    return;
  }

  const origin = req.get('origin');
  if (origin) {
    let normalised: string;
    try {
      normalised = new URL(origin).origin;
    } catch {
      next(forbidden('Unrecognised request origin.'));
      return;
    }

    if (!ourOrigins().includes(normalised)) {
      next(forbidden('This request was blocked because it came from an unrecognised origin.'));
      return;
    }
  }

  next();
}

function limiter(options: { windowMs: number; limit: number; message: string }): RequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Rate limiting is disabled in the automated test suite only.
    skip: () => env.isTest,
    handler: (_req, res) => sendError(res, new AppError(429, 'RATE_LIMITED', options.message)),
  });
}

/** Tight limit for credential endpoints, to slow down guessing. */
export const authLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: env.rateLimits.auth,
  message: 'Too many attempts. Please wait a few minutes and try again.',
});

/** Generous general limit for the authenticated API. */
export const apiLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: env.rateLimits.api,
  message: 'You have made a lot of requests. Please slow down for a moment.',
});

/** Token budget guard for the AI assistant. */
export const aiLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: env.ai.requestsPerHour,
  message: 'You have reached the hourly limit for AI messages. It resets within the hour.',
});
