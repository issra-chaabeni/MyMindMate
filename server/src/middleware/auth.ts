import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { forbidden, unauthorized } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { SESSION_COOKIE, resolveSession } from '../services/session.service';
import type { AuthContext, SessionUser } from '../types/http';

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  emailVerified: true,
  onboardingCompleted: true,
  educationLevel: true,
  subjects: true,
  status: true,
  createdAt: true,
  preferences: {
    select: {
      theme: true,
      textSize: true,
      lineSpacing: true,
      reducedMotion: true,
      comfortableReadingWidth: true,
      highContrast: true,
      language: true,
      preferredStudyMinutes: true,
      preferredBreakMinutes: true,
      preferredAudioCategory: true,
      preferredAudioTrackId: true,
      preferredVolume: true,
      audioFadeOut: true,
      notifyStudyReminders: true,
      notifyDailyQuote: true,
      notifyMoodReminder: true,
      showProgressReminders: true,
      dailyStudyGoalMinutes: true,
    },
  },
} as const;

/**
 * Resolves the session cookie into a full AuthContext. Runs on every request so
 * that a disabled or deleted account loses access immediately rather than at
 * the next login. It never rejects - `requireAuth` decides that.
 */
export async function attachUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
  try {
    const session = await resolveSession(token);
    if (!session) return next();

    const user = await prisma.user.findUnique({ where: { id: session.userId }, select: USER_SELECT });
    if (!user || user.status === 'disabled') return next();

    req.auth = {
      user: user as unknown as SessionUser,
      sessionId: session.sessionId,
      rawToken: token!,
    } satisfies AuthContext;
    next();
  } catch (error) {
    next(error);
  }
}

/** Blocks the request unless a valid, active session is present. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(unauthorized('Please sign in to continue.'));
    return;
  }
  if (req.auth.user.status === 'pending_deletion') {
    next(forbidden('This account is scheduled for deletion. Contact support to restore it.'));
    return;
  }
  next();
};

/**
 * Ownership guard helper. Every private record must be fetched *and* filtered
 * by the authenticated user id - a user id from the client is never trusted.
 */
export function scopedToUser(req: Request): { userId: string } {
  if (!req.auth) throw unauthorized();
  return { userId: req.auth.user.id };
}

export function currentUser(req: Request): SessionUser {
  if (!req.auth) throw unauthorized();
  return req.auth.user;
}
