/** Typed contracts mirroring the server's REST responses. */

export type ThemeMode = 'light' | 'dark' | 'warm' | 'system';
export type TextSize = 'sm' | 'md' | 'lg' | 'xl';
export type LineSpacing = 'normal' | 'relaxed' | 'loose';
export type Language = 'en' | 'fr' | 'ar';
export type EducationLevel = 'high_school' | 'university' | 'other';
export type MoodId = 'happy' | 'calm' | 'focused' | 'neutral' | 'tired' | 'stressed' | 'overwhelmed' | 'sad';
export type TaskPriority = 'low' | 'normal' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type MaterialType = 'summary' | 'flashcards' | 'quiz' | 'response' | 'study_plan' | 'note';

export interface UserPreferences {
  theme: ThemeMode;
  textSize: TextSize;
  lineSpacing: LineSpacing;
  reducedMotion: boolean;
  comfortableReadingWidth: boolean;
  highContrast: boolean;
  language: Language;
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

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  educationLevel: EducationLevel | null;
  subjects: string[];
  createdAt: string;
  preferences: UserPreferences;
}

export interface StudyTask {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  subject: string | null;
  dueDate: string | null;
  estimatedMinutes: number | null;
  priority: TaskPriority;
  status: TaskStatus;
  parentTaskId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks?: StudyTask[];
}

export interface StudySession {
  id: string;
  userId: string;
  taskId: string | null;
  subject: string | null;
  startedAt: string;
  endedAt: string | null;
  plannedMinutes: number;
  actualMinutes: number | null;
  status: 'active' | 'completed' | 'abandoned';
  completionConfirmed: boolean | null;
  focusRating: number | null;
  notes: string | null;
  task?: { id: string; title: string; subject?: string | null; status?: TaskStatus } | null;
}

export interface MoodEntry {
  id: string;
  userId: string;
  mood: MoodId;
  note: string | null;
  helpfulActivity: string | null;
  createdAt: string;
}

export interface MoodOption {
  id: MoodId;
  label: string;
  icon: string;
  description: string;
}

export interface MoodSuggestion {
  id: string;
  label: string;
  description: string;
  action: 'short-session' | 'review-easy' | 'break' | 'calm-audio' | 'organise' | 'ai' | 'none';
  suggestedMinutes?: number;
  presetId?: string;
}

export interface Quote {
  id: string;
  text: string;
  author: string | null;
  category: string;
  isOriginal: boolean;
  source: string | null;
  favourite: boolean;
}

export interface AudioTrack {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string | null;
  sourceType: 'local' | 'remote' | 'pending';
  streamUrl: string | null;
  durationSeconds: number | null;
  available: boolean;
  unavailableReason: string | null;
  requiresInternet: boolean;
  license: string | null;
  attribution: string | null;
  favourite: boolean;
}

export interface TrackCollection {
  items: AudioTrack[];
  categories: string[];
  counts: { total: number; available: number; unavailable: number };
}

export interface FocusPreset {
  id: string;
  label: string;
  description: string;
  stopAudio?: boolean;
}

export interface AIMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  provider: string | null;
  model: string | null;
  tokenCount: number | null;
  isDemo: boolean;
  error: string | null;
  createdAt: string;
}

export interface AIConversation {
  id: string;
  userId?: string;
  title: string;
  mode: string | null;
  subject: string | null;
  level: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount?: number;
}

export interface StudyMode {
  id: string;
  label: string;
  description: string;
  usesMaterial: boolean;
  inputPlaceholder: string;
}

export interface AIStatus {
  provider: string;
  label: string;
  model: string;
  live: boolean;
  usable: boolean;
  isDemo: boolean;
  setupHint: string;
}

export interface SavedMaterial {
  id: string;
  userId: string;
  type: MaterialType;
  title: string;
  content: string;
  subject: string | null;
  tags: string[];
  data: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardData {
  cards: { front: string; back: string }[];
}

export interface QuizData {
  questions: { question: string; answer: string; explanation?: string }[];
}

export interface StudyGoal {
  id: string;
  kind: 'weekly_minutes' | 'weekly_sessions' | 'subject_minutes';
  subject: string | null;
  targetValue: number;
  active: boolean;
}

export interface ProgressData {
  rangeDays: number;
  totals: {
    minutes: number;
    sessions: number;
    tasksCompleted: number;
    tasksOpen: number;
    activeDays: number;
    averageSessionMinutes: number;
  };
  goals: {
    weeklyMinutes: { target: number; progress: number; met: boolean } | null;
    weeklySessions: { target: number; progress: number; met: boolean } | null;
  };
  daily: { date: string; minutes: number; sessions: number }[];
  subjects: { subject: string; minutes: number; sessions: number }[];
  recent: {
    id: string;
    subject: string | null;
    taskTitle: string | null;
    startedAt: string;
    minutes: number;
    plannedMinutes: number;
    status: string;
  }[];
}

export interface DashboardData {
  greeting: { name: string; date: string; timeOfDay: 'morning' | 'afternoon' | 'evening' | 'night'; message: string };
  today: { tasks: StudyTask[]; doneCount: number; minutes: number; goalMinutes: number | null };
  overdueTasks: StudyTask[];
  upcomingTasks: StudyTask[];
  openTaskCount: number;
  quote: Quote | null;
  mood: { latest: MoodEntry | null; checkedInToday: boolean };
  weekly: {
    minutes: number;
    sessions: number;
    tasksCompleted: number;
    activeDays: number;
    daily: { date: string; minutes: number; sessions: number }[];
    goals: ProgressData['goals'];
  };
  recent: {
    sessions: (StudySession & { task?: { title: string } | null })[];
    materials: { id: string; title: string; type: MaterialType; updatedAt: string; subject: string | null }[];
    conversations: { id: string; title: string; updatedAt: string; messageCount: number }[];
    lastStudiedAt: string | null;
  };
  activeSession: StudySession | null;
  suggestions: { id: string; label: string; description: string; href: string }[];
  ai: AIStatus;
  preferences: UserPreferences | null;
}

export interface PublicConfig {
  ai: { provider: string; live: boolean; configured: boolean; model: string | null; setupHint?: string };
  googleAuthEnabled: boolean;
  emailEnabled: boolean;
  uploadMaxMb: number;
  passwordMinLength: number;
  features: { googleAuth: boolean; emailDelivery: boolean; documentUpload: boolean; streaming: boolean };
  uploads: { maxMb: number; accepted: string[] };
}

export interface HealthData {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  environment: string;
  version: string;
  checks: Record<string, { ok: boolean; detail?: string }>;
}

export interface UploadResult {
  ok: boolean;
  reason?: string;
  filename: string;
  kind?: 'pdf' | 'text';
  characters?: number;
  truncated?: boolean;
  notice?: string;
  text?: string;
  privacy?: string;
}
