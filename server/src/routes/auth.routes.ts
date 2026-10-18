import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { addMinutes, hashToken, randomToken } from '../lib/crypto';
import { AppError, asyncHandler, conflict, sendData, unauthorized } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/security';
import { validate } from '../middleware/validate';
import { checkPasswordStrength, hashPassword, verifyPassword } from '../services/password.service';
import {
  SESSION_COOKIE,
  clearedCookieOptions,
  createSession,
  destroySession,
  sessionCookieOptions,
} from '../services/session.service';
import { passwordResetEmail, sendEmail } from '../services/email.service';
import { toPublicUser } from '../services/user.service';
import { body, type SessionUser } from '../types/http';

export const authRouter = Router();

const normEmail = (value: string) => value.trim().toLowerCase();

/** Deliberately identical for "wrong password" and "no such account". */
const GENERIC_LOGIN_ERROR = 'Email or password is not correct.';

/**
 * A real Argon2id hash computed once, used when no account matches so that both
 * branches do the same amount of work (a timing-based account-enumeration guard).
 */
let dummyHash: Promise<string> | undefined;
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomToken(18));
  return dummyHash;
}

const passwordField = z
  .string()
  .min(1, 'A password is required.')
  .max(200, 'That password is too long.');

// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Please tell us what to call you.').max(80, 'That name is too long.'),
    email: z.email('Please enter a valid email address.').max(254).transform(normEmail),
    password: passwordField,
    confirmPassword: z.string(),
    acceptedTerms: z.literal(true, { error: 'Please accept the privacy policy and terms to continue.' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  })
  .refine((data) => checkPasswordStrength(data.password).length === 0, {
    path: ['password'],
    message: 'Choose a longer password with at least one letter and one number.',
  });

authRouter.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof registerSchema>>(req);

    const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) {
      throw conflict('An account already exists for that email address. Try signing in instead.', {
        issues: [{ field: 'email', message: 'That email is already registered.' }],
      });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        preferences: { create: {} },
      },
      select: {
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
        preferences: true,
      },
    });

    const session = await createSession({
      userId: user.id,
      rememberMe: true,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    res.cookie(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt, session.rememberMe));

    logger.info('account created', { userId: user.id });
    return sendData(res, { user: toPublicUser(user as unknown as SessionUser) }, 201);
  }),
);

// ---------------------------------------------------------------------------
// POST /api/auth/login
// ---------------------------------------------------------------------------

const loginSchema = z.object({
  email: z.email('Please enter a valid email address.').max(254).transform(normEmail),
  password: passwordField,
  rememberMe: z.boolean().optional().default(false),
});

authRouter.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof loginSchema>>(req);
    const user = await prisma.user.findUnique({ where: { email: input.email } });

    // Always run a real hash comparison so a missing account and a wrong
    // password take a similar amount of time.
    const hashToCheck = user?.passwordHash ?? (await getDummyHash());
    const matches = await verifyPassword(hashToCheck, input.password);

    if (!user || !matches) {
      logger.warn('failed login attempt', { email: input.email.slice(0, 3) + '…' });
      throw unauthorized(GENERIC_LOGIN_ERROR);
    }

    if (user.status === 'disabled') {
      throw new AppError(403, 'FORBIDDEN', 'This account has been disabled. Please contact support.');
    }

    if (!user.passwordHash) {
      throw unauthorized('This account signs in with Google. Use the Google button to continue.');
    }

    const session = await createSession({
      userId: user.id,
      rememberMe: input.rememberMe,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    res.cookie(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt, session.rememberMe));
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await prisma.userPreferences.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} });

    const full = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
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
        preferences: true,
      },
    });

    return sendData(res, { user: toPublicUser(full as unknown as SessionUser) });
  }),
);

// ---------------------------------------------------------------------------
// POST /api/auth/logout
// ---------------------------------------------------------------------------

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await destroySession(req.cookies?.[SESSION_COOKIE] as string | undefined);
    res.clearCookie(SESSION_COOKIE, clearedCookieOptions());
    return sendData(res, { signedOut: true });
  }),
);

// ---------------------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------------------

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.userPreferences.upsert({ where: { userId: req.auth!.user.id }, create: { userId: req.auth!.user.id }, update: {} });
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.auth!.user.id },
      select: {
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
        preferences: true,
      },
    });
    return sendData(res, { user: toPublicUser(user as unknown as SessionUser) });
  }),
);

// ---------------------------------------------------------------------------
// POST /api/auth/forgot-password
// ---------------------------------------------------------------------------

const forgotSchema = z.object({
  email: z.email('Please enter a valid email address.').max(254).transform(normEmail),
});

authRouter.post(
  '/forgot-password',
  authLimiter,
  validate({ body: forgotSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof forgotSchema>>(req);
    const user = await prisma.user.findUnique({ where: { email: input.email } });

    // The response never reveals whether the address exists.
    const response: {
      message: string;
      emailDelivered: boolean;
      developmentResetUrl?: string;
      notice?: string;
    } = {
      message: 'If an account exists for that email address, a reset link is on its way.',
      emailDelivered: false,
    };

    if (user && user.status !== 'disabled') {
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
      const raw = randomToken(32);
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(raw),
          expiresAt: addMinutes(new Date(), env.email.resetTokenTtlMinutes),
        },
      });

      const resetUrl = `${env.frontendUrl.replace(/\/$/, '')}/reset-password?token=${raw}`;
      const result = await sendEmail({ to: user.email, ...passwordResetEmail(user.name, resetUrl) });
      response.emailDelivered = result.delivered;

      if (!result.delivered && !env.isProduction) {
        // Local development helper: the link is surfaced so the flow can be verified
        // without a mailbox. This never happens in production.
        response.developmentResetUrl = resetUrl;
        response.notice =
          'Email delivery is not configured, so the reset link is returned here for local testing only. ' +
          'Set EMAIL_PROVIDER=smtp and the SMTP_* variables to send real emails.';
      } else if (!result.delivered) {
        response.notice = 'The reset email could not be sent. Please contact support.';
      }
    }

    return sendData(res, response);
  }),
);

// ---------------------------------------------------------------------------
// POST /api/auth/reset-password
// ---------------------------------------------------------------------------

const resetSchema = z
  .object({
    token: z.string().min(10, 'That reset link is not valid.').max(200),
    password: passwordField,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  })
  .refine((data) => checkPasswordStrength(data.password).length === 0, {
    path: ['password'],
    message: 'Choose a longer password with at least one letter and one number.',
  });

authRouter.post(
  '/reset-password',
  authLimiter,
  validate({ body: resetSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof resetSchema>>(req);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(input.token) },
      include: { user: { select: { id: true, status: true } } },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new AppError(
        400,
        'BAD_REQUEST',
        'That reset link has expired or has already been used. Please request a new one.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      // Every existing session is invalidated after a reset.
      prisma.session.deleteMany({ where: { userId: record.userId } }),
    ]);

    logger.info('password reset completed', { userId: record.userId });
    return sendData(res, { reset: true, message: 'Your password has been changed. You can sign in now.' });
  }),
);

// ---------------------------------------------------------------------------
// POST /api/auth/onboarding
// ---------------------------------------------------------------------------

const onboardingSchema = z.object({
  displayName: z.string().trim().min(2, 'Please tell us what to call you.').max(80).optional(),
  educationLevel: z.enum(['high_school', 'university', 'other']).optional(),
  subjects: z.array(z.string().trim().min(1).max(60)).max(12, 'Choose up to 12 subjects.').optional(),
  preferredStudyMinutes: z.coerce.number().int().min(5).max(180).optional(),
  preferredBreakMinutes: z.coerce.number().int().min(1).max(60).optional(),
  preferredAudioCategory: z.string().trim().max(40).optional(),
  theme: z.enum(['light', 'dark', 'warm', 'system']).optional(),
  textSize: z.enum(['sm', 'md', 'lg', 'xl']).optional(),
  language: z.enum(['en', 'fr', 'ar']).optional(),
  dailyStudyGoalMinutes: z.coerce.number().int().min(0).max(600).nullable().optional(),
  notifyStudyReminders: z.boolean().optional(),
  notifyDailyQuote: z.boolean().optional(),
  notifyMoodReminder: z.boolean().optional(),
  showProgressReminders: z.boolean().optional(),
});

authRouter.post(
  '/onboarding',
  requireAuth,
  validate({ body: onboardingSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof onboardingSchema>>(req);
    const userId = req.auth!.user.id;

    const [user] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          ...(input.displayName ? { name: input.displayName } : {}),
          ...(input.educationLevel ? { educationLevel: input.educationLevel } : {}),
          ...(input.subjects ? { subjects: input.subjects } : {}),
          onboardingCompleted: true,
        },
        select: {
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
          preferences: true,
        },
      }),
      prisma.userPreferences.upsert({
        where: { userId },
        create: {
          userId,
          ...pickPreferenceInput(input),
        },
        update: pickPreferenceInput(input),
      }),
    ]);

    return sendData(res, { user: toPublicUser(user as unknown as SessionUser) });
  }),
);

function pickPreferenceInput(input: z.infer<typeof onboardingSchema>) {
  return {
    ...(input.preferredStudyMinutes === undefined ? {} : { preferredStudyMinutes: input.preferredStudyMinutes }),
    ...(input.preferredBreakMinutes === undefined ? {} : { preferredBreakMinutes: input.preferredBreakMinutes }),
    ...(input.preferredAudioCategory === undefined ? {} : { preferredAudioCategory: input.preferredAudioCategory }),
    ...(input.theme === undefined ? {} : { theme: input.theme }),
    ...(input.textSize === undefined ? {} : { textSize: input.textSize }),
    ...(input.language === undefined ? {} : { language: input.language }),
    ...(input.dailyStudyGoalMinutes === undefined ? {} : { dailyStudyGoalMinutes: input.dailyStudyGoalMinutes }),
    ...(input.notifyStudyReminders === undefined ? {} : { notifyStudyReminders: input.notifyStudyReminders }),
    ...(input.notifyDailyQuote === undefined ? {} : { notifyDailyQuote: input.notifyDailyQuote }),
    ...(input.notifyMoodReminder === undefined ? {} : { notifyMoodReminder: input.notifyMoodReminder }),
    ...(input.showProgressReminders === undefined ? {} : { showProgressReminders: input.showProgressReminders }),
  };
}

// ---------------------------------------------------------------------------
// Google sign-in (optional integration)
// ---------------------------------------------------------------------------

const GOOGLE_STATE_COOKIE = 'mm_oauth_state';

authRouter.get(
  '/google',
  asyncHandler(async (_req, res) => {
    if (!env.google.enabled) {
      throw new AppError(503, 'INTERNAL_ERROR', 'Google sign-in is not configured on this server.', {
        setup: [
          'Create an OAuth 2.0 Client ID in the Google Cloud console.',
          `Add this authorised redirect URI: ${env.backendUrl}/api/auth/google/callback`,
          'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file, then restart the server.',
        ],
      });
    }

    const state = randomToken(24);
    res.cookie(GOOGLE_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.cookieSecure,
      maxAge: 10 * 60 * 1000,
      path: '/',
      domain: env.cookieDomain,
    });

    const params = new URLSearchParams({
      client_id: env.google.clientId,
      redirect_uri: env.google.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  }),
);

authRouter.get(
  '/google/callback',
  asyncHandler(async (req, res) => {
    if (!env.google.enabled) {
      throw new AppError(503, 'INTERNAL_ERROR', 'Google sign-in is not configured on this server.');
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const expectedState = req.cookies?.[GOOGLE_STATE_COOKIE] as string | undefined;
    res.clearCookie(GOOGLE_STATE_COOKIE, { path: '/', domain: env.cookieDomain });

    if (!code) {
      return res.redirect(`${env.frontendUrl}/sign-in?error=google_cancelled`);
    }
    // The state cookie is compared with a timing-safe equality check to block CSRF.
    if (!expectedState || !state || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expectedState))) {
      logger.warn('google oauth state mismatch');
      return res.redirect(`${env.frontendUrl}/sign-in?error=google_state`);
    }

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.google.clientId,
        client_secret: env.google.clientSecret,
        redirect_uri: env.google.redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!tokenResponse.ok) {
      logger.warn('google token exchange failed', { status: tokenResponse.status });
      return res.redirect(`${env.frontendUrl}/sign-in?error=google_exchange`);
    }
    const tokens = (await tokenResponse.json()) as { access_token?: string };
    if (!tokens.access_token) return res.redirect(`${env.frontendUrl}/sign-in?error=google_exchange`);

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (!profileResponse.ok) return res.redirect(`${env.frontendUrl}/sign-in?error=google_profile`);

    const profile = (await profileResponse.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!profile.sub || !profile.email) return res.redirect(`${env.frontendUrl}/sign-in?error=google_profile`);

    const email = normEmail(profile.email);
    let user = await prisma.user.findFirst({
      where: { OR: [{ googleId: profile.sub }, { email }] },
      select: { id: true, onboardingCompleted: true, status: true },
    });

    if (user?.status === 'disabled') {
      return res.redirect(`${env.frontendUrl}/sign-in?error=account_disabled`);
    }

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name: profile.name ?? email.split('@')[0]!,
          googleId: profile.sub,
          avatarUrl: profile.picture ?? null,
          emailVerified: Boolean(profile.email_verified),
          // Prisma applies the schema defaults, which match DEFAULT_PREFERENCES.
          preferences: { create: {} },
        },
        select: { id: true, onboardingCompleted: true, status: true },
      });
    } else {
      await prisma.user.update({
        where: { id: user.id },
        data: { googleId: profile.sub, lastLoginAt: new Date(), emailVerified: Boolean(profile.email_verified) },
      });
    }

    const session = await createSession({
      userId: user.id,
      rememberMe: true,
      userAgent: req.get('user-agent'),
      ipAddress: req.ip,
    });
    res.cookie(SESSION_COOKIE, session.token, sessionCookieOptions(session.expiresAt, session.rememberMe));

    const destination = user.onboardingCompleted ? '/dashboard' : '/onboarding';
    return res.redirect(`${env.frontendUrl.replace(/\/$/, '')}${destination}`);
  }),
);
