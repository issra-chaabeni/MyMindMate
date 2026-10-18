import type { Request } from 'express';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  educationLevel: string | null;
  subjects: string[];
  status: string;
  createdAt: Date;
  preferences: {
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
  } | null;
}

export interface AuthContext {
  user: SessionUser;
  sessionId: string;
  /** Raw opaque token, only used to clear the cookie / revoke the session. */
  rawToken: string;
}

export interface ValidatedInput {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      validated?: ValidatedInput;
      requestId?: string;
      startTime?: number;
    }
  }
}

/** Reads a body that the validate() middleware already parsed. */
export function body<T>(req: Request): T {
  return (req.validated?.body ?? {}) as T;
}

/** Reads a query string that the validate() middleware already parsed. */
export function query<T>(req: Request): T {
  return (req.validated?.query ?? {}) as T;
}

/** Reads route params that the validate() middleware already parsed. */
export function params<T>(req: Request): T {
  return (req.validated?.params ?? {}) as T;
}
