import { prisma } from '../lib/prisma';
import { conflict, forbidden, notFound } from '../lib/errors';
import { hashPassword, verifyPassword } from './password.service';
import { destroyOtherSessions } from './session.service';
import type { SessionUser } from '../types/http';

/** The shape of a user as it is returned to the browser. Never includes a hash. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  educationLevel: string | null;
  subjects: string[];
  createdAt: string;
  preferences: PublicPreferences;
}

export interface PublicPreferences {
  theme: string;
  textSize: string;
  lineSpacing: string;
  reducedMotion: boolean;
  comfortableReadingWidth: boolean;
  highContrast: boolean;
  language: string;
  preferredStudyMinutes: number;
  preferredBreakMinutes: number;
  preferredAudioCategory: string | null;
  preferredAudioTrackId: string | null;
  preferredVolume: number;
  audioFadeOut: boolean;
  notifyStudyReminders: boolean;
  notifyDailyQuote: boolean;
  notifyMoodReminder: boolean;
  showProgressReminders: boolean;
  dailyStudyGoalMinutes: number | null;
}

export const DEFAULT_PREFERENCES: PublicPreferences = {
  theme: 'system',
  textSize: 'md',
  lineSpacing: 'normal',
  reducedMotion: false,
  comfortableReadingWidth: true,
  highContrast: false,
  language: 'en',
  preferredStudyMinutes: 25,
  preferredBreakMinutes: 5,
  preferredAudioCategory: 'lofi',
  preferredAudioTrackId: null,
  preferredVolume: 55,
  audioFadeOut: true,
  notifyStudyReminders: false,
  notifyDailyQuote: true,
  notifyMoodReminder: false,
  showProgressReminders: true,
  dailyStudyGoalMinutes: null,
};

export function toPublicUser(user: SessionUser | Record<string, unknown>): PublicUser {
  const record = user as SessionUser;
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    avatarUrl: record.avatarUrl ?? null,
    emailVerified: Boolean(record.emailVerified),
    onboardingCompleted: Boolean(record.onboardingCompleted),
    educationLevel: record.educationLevel ?? null,
    subjects: record.subjects ?? [],
    createdAt: new Date(record.createdAt).toISOString(),
    preferences: { ...DEFAULT_PREFERENCES, ...(record.preferences ?? {}) },
  };
}

/** Creates preferences on first read so the API never returns a partial object. */
export async function ensurePreferences(userId: string) {
  return prisma.userPreferences.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string, keepSessionId?: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) throw notFound('That account no longer exists.');
  if (!user.passwordHash) {
    throw conflict('This account signs in with Google, so there is no password to change.');
  }

  const matches = await verifyPassword(user.passwordHash, currentPassword);
  if (!matches) {
    throw forbidden('Your current password is not correct.');
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  // Sign out every other device: a password change must invalidate old sessions.
  const revoked = await destroyOtherSessions(userId, keepSessionId);
  return { revokedSessions: revoked };
}

/**
 * Full data export. Mood notes and AI conversations are included because they
 * belong to the user, and this is the only way to exercise the right to portability.
 */
export async function exportUserData(userId: string) {
  const [user, tasks, sessions, moods, conversations, savedMaterials, favouriteQuotes, favouriteTracks, goals, documents] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          educationLevel: true,
          subjects: true,
          onboardingCompleted: true,
          createdAt: true,
          preferences: true,
        },
      }),
      prisma.studyTask.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      prisma.studySession.findMany({ where: { userId }, orderBy: { startedAt: 'asc' } }),
      prisma.moodEntry.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      prisma.aIConversation.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      }),
      prisma.savedMaterial.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } }),
      prisma.favouriteQuote.findMany({ where: { userId }, include: { quote: true } }),
      prisma.favouriteTrack.findMany({ where: { userId }, include: { track: true } }),
      prisma.studyGoal.findMany({ where: { userId } }),
      prisma.uploadedDocument.findMany({ where: { userId }, select: { filename: true, sizeBytes: true, createdAt: true } }),
    ]);

  if (!user) throw notFound('That account no longer exists.');

  return {
    exportedAt: new Date().toISOString(),
    account: user,
    studyTasks: tasks,
    studySessions: sessions,
    moodEntries: moods,
    aiConversations: conversations,
    savedMaterials,
    favouriteQuotes: favouriteQuotes.map((row) => row.quote),
    favouriteTracks: favouriteTracks.map((row) => row.track),
    studyGoals: goals,
    uploadedDocuments: documents,
  };
}

/**
 * Account deletion. Every related row is removed by cascade, so nothing is left
 * behind that could identify the student. The retention policy is documented in
 * the README: deletion is immediate and irreversible.
 */
export async function deleteAccount(userId: string): Promise<{ deleted: true }> {
  const existing = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!existing) throw notFound('That account no longer exists.');
  await prisma.user.delete({ where: { id: userId } });
  return { deleted: true };
}
