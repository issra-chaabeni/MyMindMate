import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { authLimiter } from '../middleware/security';
import { validate } from '../middleware/validate';
import { checkPasswordStrength } from '../services/password.service';
import { SESSION_COOKIE, clearedCookieOptions } from '../services/session.service';
import { changePassword, deleteAccount, ensurePreferences, exportUserData, toPublicUser } from '../services/user.service';
import { body, type SessionUser } from '../types/http';

export const profileRouter = Router();
profileRouter.use(requireAuth);

async function loadUser(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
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
  return toPublicUser(user as unknown as SessionUser);
}

profileRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    await ensurePreferences(req.auth!.user.id);
    return sendData(res, { user: await loadUser(req.auth!.user.id) });
  }),
);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Please tell us what to call you.').max(80).optional(),
  educationLevel: z.enum(['high_school', 'university', 'other']).nullable().optional(),
  subjects: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  avatarUrl: z.union([z.url('Enter a valid image URL.'), z.literal(''), z.null()]).optional(),
});

profileRouter.patch(
  '/',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof updateProfileSchema>>(req);
    await prisma.user.update({
      where: { id: req.auth!.user.id },
      data: {
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.educationLevel === undefined ? {} : { educationLevel: input.educationLevel }),
        ...(input.subjects === undefined ? {} : { subjects: input.subjects }),
        ...(input.avatarUrl === undefined ? {} : { avatarUrl: input.avatarUrl || null }),
      },
    });
    return sendData(res, { user: await loadUser(req.auth!.user.id) });
  }),
);

const prefsSchema = z.object({
  theme: z.enum(['light', 'dark', 'warm', 'system']).optional(),
  textSize: z.enum(['sm', 'md', 'lg', 'xl']).optional(),
  lineSpacing: z.enum(['normal', 'relaxed', 'loose']).optional(),
  reducedMotion: z.boolean().optional(),
  comfortableReadingWidth: z.boolean().optional(),
  highContrast: z.boolean().optional(),
  language: z.enum(['en', 'fr', 'ar']).optional(),
  preferredStudyMinutes: z.coerce.number().int().min(5).max(180).optional(),
  preferredBreakMinutes: z.coerce.number().int().min(1).max(60).optional(),
  preferredAudioCategory: z.string().trim().max(40).nullable().optional(),
  preferredAudioTrackId: z.string().max(64).nullable().optional(),
  preferredVolume: z.coerce.number().int().min(0).max(100).optional(),
  audioFadeOut: z.boolean().optional(),
  notifyStudyReminders: z.boolean().optional(),
  notifyDailyQuote: z.boolean().optional(),
  notifyMoodReminder: z.boolean().optional(),
  showProgressReminders: z.boolean().optional(),
  dailyStudyGoalMinutes: z.coerce.number().int().min(0).max(600).nullable().optional(),
});

profileRouter.patch(
  '/preferences',
  validate({ body: prefsSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof prefsSchema>>(req);
    const userId = req.auth!.user.id;

    if (input.preferredAudioTrackId) {
      const track = await prisma.audioTrack.findUnique({
        where: { id: input.preferredAudioTrackId },
        select: { id: true },
      });
      if (!track) {
        // Ignore a track id that no longer exists instead of failing the whole save.
        delete input.preferredAudioTrackId;
      }
    }

    await prisma.userPreferences.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return sendData(res, { user: await loadUser(userId) });
  }),
);

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Please enter your current password.'),
    newPassword: z.string().min(10, 'Use at least 10 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords do not match.',
  })
  .refine((data) => checkPasswordStrength(data.newPassword).length === 0, {
    path: ['newPassword'],
    message: 'Choose a longer password with at least one letter and one number.',
  });

profileRouter.post(
  '/password',
  authLimiter,
  validate({ body: passwordSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof passwordSchema>>(req);
    const result = await changePassword(
      req.auth!.user.id,
      input.currentPassword,
      input.newPassword,
      req.auth!.sessionId,
    );
    return sendData(res, {
      changed: true,
      revokedSessions: result.revokedSessions,
      message: 'Your password has been changed. Other devices have been signed out.',
    });
  }),
);

profileRouter.get(
  '/export',
  asyncHandler(async (req, res) => {
    const data = await exportUserData(req.auth!.user.id);
    res.setHeader('content-type', 'application/json');
    res.setHeader('content-disposition', `attachment; filename="mindmate-export-${Date.now()}.json"`);
    return res.status(200).send(JSON.stringify(data, null, 2));
  }),
);

const deleteSchema = z.object({
  /** Typed confirmation, so deletion can never happen from a stray click. */
  confirmation: z.literal('DELETE', { error: 'Type DELETE to confirm.' }),
  password: z.string().optional(),
});

profileRouter.delete(
  '/',
  authLimiter,
  validate({ body: deleteSchema }),
  asyncHandler(async (req, res) => {
    // Authentication is proven by the session cookie; the typed confirmation
    // prevents accidental deletion.
    await deleteAccount(req.auth!.user.id);
    res.clearCookie(SESSION_COOKIE, clearedCookieOptions());
    return sendData(res, {
      deleted: true,
      message: 'Your account and all associated data have been permanently deleted.',
    });
  }),
);
