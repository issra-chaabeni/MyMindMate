import type {
  AIConversation,
  AIMessage,
  AIStatus,
  AudioTrack,
  DashboardData,
  FocusPreset,
  HealthData,
  MaterialType,
  MoodEntry,
  MoodOption,
  MoodSuggestion,
  ProgressData,
  PublicConfig,
  Quote,
  SavedMaterial,
  StudyGoal,
  StudyMode,
  StudySession,
  StudyTask,
  TrackCollection,
  UploadResult,
  User,
} from '../types/api';

const VITE_API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

/** Resolve the API base URL the same way the dev server does.
 *
 * Priority:
 *   1. VITE_API_URL, if explicitly set (for split frontend/backend deploys).
 *   2. Same-origin when the client and API share a scheme/host/port (the
 *      common case behind Vite's dev proxy or a single static host that also
 *      serves the API).
 *   3. The documented BACKEND_URL (the fallback used until a reverse proxy is
 *      wired up).
 *
 * Vite's dev proxy rewrites the request URL but not the page origin, so the
 * browser still sees the client's own origin. In that case the fetch below must
 * go to the same origin so the httpOnly session cookie stays first-party.
 */
function sameOriginBase(): string {
  const url = window.location.origin;
  if (!url) return '';
  return url.replace(/\/$/, '');
}

function documentedBackendBase(): string {
  // Environment-documentation fallback. Vite injects env vars as strings; empty
  // strings are treated as unset here.
  const raw = VITE_API_URL || import.meta.env.VITE_BACKEND_URL || '';
  return raw.replace(/\/$/, '');
}

const BASE =
  VITE_API_URL.length > 0
    ? VITE_API_URL.replace(/\/$/, '')
    : sameOriginBase().length > 0
      ? sameOriginBase()
      : documentedBackendBase().length > 0
        ? documentedBackendBase()
        : '';

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: { issues?: { field: string; message: string }[]; [key: string]: unknown };
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: { field: string; message: string }[];
  readonly details: ApiErrorPayload['details'];

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || 'Something went wrong.');
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code ?? 'UNKNOWN';
    this.issues = payload.details?.issues ?? [];
    this.details = payload.details;
  }

  /** True when the session has expired and the user must sign in again. */
  get isUnauthenticated(): boolean {
    return this.status === 401;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Set for FormData uploads so the browser sets the multipart boundary. */
  raw?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${BASE}/api${path}`, {
    method: options.method ?? 'GET',
    // httpOnly session cookies must travel with every API call.
    credentials: 'include',
    headers: options.raw ? undefined : { 'content-type': 'application/json' },
    body: options.raw ? (options.body as FormData) : options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const error = (payload?.error as ApiErrorPayload | undefined) ?? {
      code: 'HTTP_ERROR',
      message: `Request failed (${response.status}).`,
    };
    throw new ApiError(response.status, error);
  }

  return payload as T;
}

/** Unwraps the `{ data }` envelope used by every endpoint. */
async function data<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const payload = await request<{ data: T }>(path, options);
  return payload.data;
}

export interface ListMeta {
  total: number;
  limit: number;
  offset: number;
  [key: string]: unknown;
}

async function page<T>(path: string, options: RequestOptions = {}): Promise<{ items: T[]; meta: ListMeta }> {
  const payload = await request<{ data: T[]; meta: ListMeta }>(path, options);
  return { items: payload.data, meta: payload.meta };
}

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

export const api = {
  health: () => data<HealthData>('/health'),
  config: () => data<PublicConfig>('/config'),

  auth: {
    register: (input: {
      name: string;
      email: string;
      password: string;
      confirmPassword: string;
      acceptedTerms: boolean;
    }) => data<{ user: User }>('/auth/register', { method: 'POST', body: input }),
    login: (input: { email: string; password: string; rememberMe?: boolean }) =>
      data<{ user: User }>('/auth/login', { method: 'POST', body: input }),
    logout: () => data<{ signedOut: boolean }>('/auth/logout', { method: 'POST' }),
    me: () => data<{ user: User }>('/auth/me'),
    forgotPassword: (email: string) =>
      data<{ message: string; emailDelivered: boolean; developmentResetUrl?: string; notice?: string }>(
        '/auth/forgot-password',
        { method: 'POST', body: { email } },
      ),
    resetPassword: (input: { token: string; password: string; confirmPassword: string }) =>
      data<{ reset: boolean; message: string }>('/auth/reset-password', { method: 'POST', body: input }),
    onboarding: (input: Record<string, unknown>) => data<{ user: User }>('/auth/onboarding', { method: 'POST', body: input }),
  },

  profile: {
    get: () => data<{ user: User }>('/profile'),
    update: (input: Record<string, unknown>) => data<{ user: User }>('/profile', { method: 'PATCH', body: input }),
    preferences: (input: Partial<Record<string, unknown>>) =>
      data<{ user: User }>('/profile/preferences', { method: 'PATCH', body: input }),
    changePassword: (input: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
      data<{ changed: boolean; revokedSessions: number; message: string }>('/profile/password', {
        method: 'POST',
        body: input,
      }),
    deleteAccount: (confirmation: string) =>
      data<{ deleted: boolean; message: string }>('/profile', { method: 'DELETE', body: { confirmation } }),
    exportUrl: () => `${BASE}/api/profile/export`,
  },

  dashboard: () => data<DashboardData>('/dashboard'),

  tasks: {
    list: (params: Record<string, string | number | undefined> = {}) =>
      page<StudyTask>(`/tasks${qs(params)}`),
    get: (id: string) => data<StudyTask>(`/tasks/${id}`),
    create: (input: Record<string, unknown>) => data<StudyTask>('/tasks', { method: 'POST', body: input }),
    update: (id: string, input: Record<string, unknown>) =>
      data<StudyTask>(`/tasks/${id}`, { method: 'PATCH', body: input }),
    remove: (id: string) => data<{ deleted: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),
    upcoming: () =>
      data<{ today: StudyTask[]; overdue: StudyTask[]; upcoming: StudyTask[] }>('/tasks/views/upcoming'),
  },

  sessions: {
    list: (params: Record<string, string | number | undefined> = {}) => page<StudySession>(`/study-sessions${qs(params)}`),
    active: () => data<{ session: StudySession | null }>('/study-sessions/active'),
    start: (input: { taskId?: string | null; subject?: string; plannedMinutes: number }) =>
      data<StudySession>('/study-sessions', { method: 'POST', body: input }),
    finish: (
      id: string,
      input: {
        status: 'completed' | 'abandoned';
        actualMinutes?: number;
        completionConfirmed?: boolean;
        focusRating?: number | null;
        notes?: string;
        markTaskDone?: boolean;
      },
    ) => data<StudySession>(`/study-sessions/${id}`, { method: 'PATCH', body: input }),
  },

  moods: {
    catalogue: () =>
      data<{ moods: MoodOption[]; suggestions: Record<string, MoodSuggestion[]> }>('/moods/catalogue'),
    list: (params: Record<string, string | number | undefined> = {}) => page<MoodEntry>(`/moods${qs(params)}`),
    create: (input: { mood: string; note?: string; helpfulActivity?: string }) =>
      data<{ entry: MoodEntry; suggestions: MoodSuggestion[]; disclaimer: string }>('/moods', {
        method: 'POST',
        body: input,
      }),
    summary: () =>
      data<{
        days: { date: string; entries: { id: string; mood: string; at: string }[] }[];
        counts: { mood: string; count: number }[];
        total: number;
        note: string;
      }>('/moods/summary'),
    latest: () => data<{ entry: MoodEntry | null; checkedInToday: boolean }>('/moods/latest'),
    remove: (id: string) => data<{ deleted: boolean }>(`/moods/${id}`, { method: 'DELETE' }),
    clear: () => data<{ deleted: number }>('/moods', { method: 'DELETE' }),
  },

  ai: {
    modes: () => data<{ modes: StudyMode[]; status: AIStatus }>('/ai/modes'),
    status: () => data<AIStatus>('/ai/status'),
    conversations: (params: Record<string, string | number | undefined> = {}) =>
      page<AIConversation>(`/ai/conversations${qs(params)}`),
    conversation: (id: string) => data<{ conversation: AIConversation; messages: AIMessage[] }>(`/ai/conversations/${id}`),
    createConversation: (input: { title?: string; mode?: string; subject?: string } = {}) =>
      data<AIConversation>('/ai/conversations', { method: 'POST', body: input }),
    updateConversation: (id: string, input: { title?: string; archived?: boolean }) =>
      data<AIConversation>(`/ai/conversations/${id}`, { method: 'PATCH', body: input }),
    deleteConversation: (id: string) => data<{ deleted: boolean }>(`/ai/conversations/${id}`, { method: 'DELETE' }),
    deleteMessage: (id: string) => data<{ deleted: boolean }>(`/ai/messages/${id}`, { method: 'DELETE' }),
    sendMessage: (
      conversationId: string,
      input: { content: string; material?: string; mode?: string; subject?: string; regenerate?: boolean },
    ) =>
      data<{ userMessage: AIMessage; assistantMessage: AIMessage; status: AIStatus }>(
        `/ai/conversations/${conversationId}/messages`,
        { method: 'POST', body: { ...input, stream: false } },
      ),
    upload: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return data<UploadResult>('/ai/upload', { method: 'POST', body: form, raw: true });
    },
  },

  saved: {
    list: (params: Record<string, string | number | undefined> = {}) =>
      page<SavedMaterial>(`/saved-materials${qs(params)}`),
    get: (id: string) => data<SavedMaterial>(`/saved-materials/${id}`),
    create: (input: {
      type: MaterialType;
      title: string;
      content: string;
      subject?: string;
      tags?: string[];
      data?: unknown;
    }) => data<SavedMaterial>('/saved-materials', { method: 'POST', body: input }),
    update: (id: string, input: Record<string, unknown>) =>
      data<SavedMaterial>(`/saved-materials/${id}`, { method: 'PATCH', body: input }),
    remove: (id: string) => data<{ deleted: boolean }>(`/saved-materials/${id}`, { method: 'DELETE' }),
  },

  music: {
    tracks: (params: Record<string, string | boolean | undefined> = {}) =>
      data<TrackCollection>(`/music/tracks${qs(params)}`),
    presets: () => data<{ presets: FocusPreset[] }>('/music/presets'),
    preset: (id: string) =>
      data<{ preset: FocusPreset; track: AudioTrack | null; warning: string | null }>(`/music/presets/${id}`),
    favourites: () => data<{ items: AudioTrack[] }>('/music/favourites'),
    favourite: (trackId: string) => data<AudioTrack>('/music/favourites', { method: 'POST', body: { trackId } }),
    unfavourite: (trackId: string) => data<AudioTrack>(`/music/favourites/${trackId}`, { method: 'DELETE' }),
    recent: () => data<{ items: AudioTrack[] }>('/music/recent'),
    recordPlay: (trackId: string) => data<{ recorded: boolean }>('/music/plays', { method: 'POST', body: { trackId } }),
  },

  quotes: {
    daily: (excludeId?: string) => data<{ quote: Quote }>(`/quotes/daily${qs({ excludeId })}`),
    list: (params: Record<string, string | number | boolean | undefined> = {}) => page<Quote>(`/quotes${qs(params)}`),
    categories: () => data<{ categories: string[] }>('/quotes/categories'),
    favourites: (params: Record<string, string | number | undefined> = {}) =>
      page<Quote>(`/quotes/favourites${qs(params)}`),
    favourite: (quoteId: string) => data<Quote>('/quotes/favourites', { method: 'POST', body: { quoteId } }),
    unfavourite: (quoteId: string) => data<Quote>(`/quotes/favourites/${quoteId}`, { method: 'DELETE' }),
  },

  progress: {
    get: (days = 7) => data<ProgressData>(`/progress${qs({ days })}`),
    goals: () => data<{ goals: StudyGoal[] }>('/progress/goals'),
    createGoal: (input: { kind: string; targetValue: number; subject?: string }) =>
      data<StudyGoal>('/progress/goals', { method: 'POST', body: input }),
    updateGoal: (id: string, input: Record<string, unknown>) =>
      data<StudyGoal>(`/progress/goals/${id}`, { method: 'PATCH', body: input }),
    removeGoal: (id: string) => data<{ deleted: boolean }>(`/progress/goals/${id}`, { method: 'DELETE' }),
  },
};

export { BASE as API_BASE, request as rawRequest, data as requestData };
export const API_URL = BASE;
