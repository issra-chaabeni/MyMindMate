import type { CookieOptions } from 'express';
import { env } from '../config/env';
import { addDays, addMinutes, hashToken, randomToken } from '../lib/crypto';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';

export const SESSION_COOKIE = 'mm_session';

/**
 * Session strategy
 * -----------------
 * - The browser receives a random 256-bit opaque token in a httpOnly cookie.
 * - Only the SHA-256 hash of that token is stored in PostgreSQL, so a database
 *   leak does not hand over usable sessions.
 * - "Remember me" extends the server-side expiry and makes the cookie
 *   persistent. Without it the cookie dies with the browser and the server
 *   session expires after 12 hours.
 * - Expiry slides forward on use (at most once per hour, to avoid a database
 *   write on every single request).
 */
const SESSION_ONLY_MINUTES = 12 * 60;
const SLIDE_AFTER_MS = 60 * 60 * 1000;

export function sessionLifetime(rememberMe: boolean): Date {
  const now = new Date();
  return rememberMe ? addDays(now, env.sessionTtlDays) : addMinutes(now, SESSION_ONLY_MINUTES);
}

export function sessionCookieOptions(expiresAt: Date, rememberMe: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: env.cookieCrossSite ? 'none' : 'lax',
    secure: env.cookieSecure,
    path: '/',
    domain: env.cookieDomain,
    ...(rememberMe ? { maxAge: Math.max(0, expiresAt.getTime() - Date.now()) } : {}),
  };
}

export function clearedCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: env.cookieCrossSite ? 'none' : 'lax',
    secure: env.cookieSecure,
    path: '/',
    domain: env.cookieDomain,
    maxAge: 0,
  };
}

export interface IssuedSession {
  token: string;
  expiresAt: Date;
  rememberMe: boolean;
}

export async function createSession(input: {
  userId: string;
  rememberMe: boolean;
  userAgent?: string | null;
  ipAddress?: string | null;
}): Promise<IssuedSession> {
  const token = randomToken(32);
  const expiresAt = sessionLifetime(input.rememberMe);

  await prisma.session.create({
    data: {
      userId: input.userId,
      tokenHash: hashToken(token),
      expiresAt,
      rememberMe: input.rememberMe,
      userAgent: input.userAgent?.slice(0, 300) ?? null,
      ipAddress: input.ipAddress?.slice(0, 60) ?? null,
    },
  });

  return { token, expiresAt, rememberMe: input.rememberMe };
}

export interface ResolvedSession {
  sessionId: string;
  userId: string;
  expiresAt: Date;
  rememberMe: boolean;
}

/**
 * Returns the live session for a raw cookie token, deleting it when expired.
 * No user data is returned here - the auth middleware loads the user so that
 * disabled accounts are rejected on every request.
 */
export async function resolveSession(token: string | undefined): Promise<ResolvedSession | null> {
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  // Slide the expiry forward at most once an hour.
  if (Date.now() - session.lastUsedAt.getTime() > SLIDE_AFTER_MS) {
    const expiresAt = sessionLifetime(session.rememberMe);
    await prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date(), expiresAt } })
      .catch((error) => logger.warn('could not refresh session', { error: String(error) }));
    return { sessionId: session.id, userId: session.userId, expiresAt, rememberMe: session.rememberMe };
  }

  return {
    sessionId: session.id,
    userId: session.userId,
    expiresAt: session.expiresAt,
    rememberMe: session.rememberMe,
  };
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Used after a password change or account deletion. */
export async function destroyOtherSessions(userId: string, keepSessionId?: string): Promise<number> {
  const result = await prisma.session.deleteMany({
    where: { userId, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) },
  });
  return result.count;
}

export async function purgeExpiredSessions(): Promise<number> {
  const result = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return result.count;
}
