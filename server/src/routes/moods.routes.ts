import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, notFound, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idParam, paginationQuery, validate } from '../middleware/validate';
import { body, params, query } from '../types/http';

export const moodsRouter = Router();
moodsRouter.use(requireAuth);

/**
 * Mood vocabulary. Each entry carries its own label and icon so the UI never
 * relies on colour alone, and nothing here is scored, ranked or "good"/"bad".
 */
export const MOOD_CATALOGUE = [
  { id: 'happy', label: 'Happy', icon: 'sun', description: 'Light, positive, in a good place' },
  { id: 'calm', label: 'Calm', icon: 'leaf', description: 'Settled and unhurried' },
  { id: 'focused', label: 'Focused', icon: 'target', description: 'Clear-headed and ready' },
  { id: 'neutral', label: 'Okay', icon: 'cloud', description: 'Neither up nor down - just okay' },
  { id: 'tired', label: 'Tired', icon: 'moon', description: 'Low on energy' },
  { id: 'stressed', label: 'Stressed', icon: 'wind', description: 'A lot of pressure right now' },
  { id: 'overwhelmed', label: 'Overwhelmed', icon: 'clouds', description: 'Too much at once' },
  { id: 'sad', label: 'Sad', icon: 'droplet', description: 'Heavy, low or discouraged' },
] as const;

export type MoodId = (typeof MOOD_CATALOGUE)[number]['id'];
const MOOD_IDS = MOOD_CATALOGUE.map((entry) => entry.id) as [MoodId, ...MoodId[]];

export interface Suggestion {
  id: string;
  label: string;
  description: string;
  /** Where the action takes the student. Never a medical recommendation. */
  action: 'short-session' | 'review-easy' | 'break' | 'calm-audio' | 'organise' | 'ai' | 'none';
  suggestedMinutes?: number;
  presetId?: string;
}

/**
 * General wellbeing suggestions - not a clinical assessment, not a diagnosis,
 * and never framed as "you must". The student can always skip.
 */
const SUGGESTIONS: Record<MoodId, Suggestion[]> = {
  happy: [
    { id: 'ride-it', label: 'Start a study session', description: 'Good moment to work on something that matters.', action: 'short-session', suggestedMinutes: 25 },
    { id: 'share-win', label: 'Note what is going well', description: 'Writing it down makes it easier to find again.', action: 'none' },
  ],
  calm: [
    { id: 'realistic-goal', label: 'Continue with a realistic goal', description: 'One task, one timer, no rush.', action: 'short-session', suggestedMinutes: 25 },
    { id: 'revision', label: 'Review something easy', description: 'Gentle revision keeps things warm.', action: 'review-easy' },
  ],
  focused: [
    { id: 'planned-session', label: 'Start your planned session', description: 'You are ready - pick up where you left off.', action: 'short-session', suggestedMinutes: 45 },
    { id: 'deep-work', label: 'Try Deep Focus audio', description: 'Instrumental sound with minimal distraction.', action: 'calm-audio', presetId: 'deep-focus' },
  ],
  neutral: [
    { id: 'small-start', label: 'Try a short session', description: 'Fifteen minutes is a real amount of work.', action: 'short-session', suggestedMinutes: 15 },
    { id: 'organise', label: 'Organise one task', description: 'Laying things out often makes starting easier.', action: 'organise' },
  ],
  tired: [
    { id: 'tiny-task', label: 'Pick a small, manageable task', description: 'Small steps still move you forward.', action: 'review-easy' },
    { id: 'rest', label: 'Take a real break', description: 'Rest is part of a sustainable rhythm.', action: 'break', suggestedMinutes: 15 },
  ],
  stressed: [
    { id: 'breathe', label: 'Try a short breathing exercise', description: 'Slow, even breaths for one minute. Nothing to achieve.', action: 'break' },
    { id: 'quieter', label: 'Put on quiet sound', description: 'Rain or soft noise can take the edge off a noisy room.', action: 'calm-audio', presetId: 'rainy-study-day' },
    { id: 'smaller', label: 'Make today smaller', description: 'One short session instead of the whole list.', action: 'short-session', suggestedMinutes: 15 },
  ],
  overwhelmed: [
    { id: 'split', label: 'Split one task into smaller steps', description: 'A task you can see the end of is easier to start.', action: 'organise' },
    { id: 'one-thing', label: 'Choose a single 10-minute step', description: 'You do not have to do everything today.', action: 'short-session', suggestedMinutes: 10 },
  ],
  sad: [
    { id: 'company', label: 'Talk it through with the assistant', description: 'No pressure to be productive - just somewhere to think.', action: 'ai' },
    { id: 'gentle', label: 'Something low-pressure', description: 'Review a page you already know, or listen to something soft.', action: 'calm-audio', presetId: 'soft-morning' },
  ],
};

const createSchema = z.object({
  mood: z.enum(MOOD_IDS),
  note: z.string().trim().max(1000, 'Keep your note under 1000 characters.').optional(),
  helpfulActivity: z.string().trim().max(40).optional(),
});

const listSchema = z.object({
  ...paginationQuery.shape,
  from: z.string().optional(),
});

moodsRouter.get(
  '/catalogue',
  asyncHandler(async (_req, res) => sendData(res, { moods: MOOD_CATALOGUE, suggestions: SUGGESTIONS })),
);

moodsRouter.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const userId = req.auth!.user.id;
    const where = {
      userId,
      ...(input.from ? { createdAt: { gte: new Date(input.from) } } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.moodEntry.count({ where }),
      prisma.moodEntry.findMany({ where, orderBy: { createdAt: 'desc' }, take: input.limit, skip: input.offset }),
    ]);

    return res.json({
      data: items,
      meta: { total, limit: input.limit, offset: input.offset, catalogue: MOOD_CATALOGUE },
    });
  }),
);

moodsRouter.post(
  '/',
  validate({ body: createSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof createSchema>>(req);
    const entry = await prisma.moodEntry.create({
      data: {
        userId: req.auth!.user.id,
        mood: input.mood,
        note: input.note ?? null,
        helpfulActivity: input.helpfulActivity ?? null,
      },
    });

    return sendData(
      res,
      {
        entry,
        suggestions: SUGGESTIONS[input.mood],
        /** Repeated in the API so no client can present this as medical advice. */
        disclaimer:
          'These are general wellbeing suggestions, not medical advice, and MindMate cannot assess how you are feeling.',
      },
      201,
    );
  }),
);

/** A gentle weekly overview - counts only, no scores and no judgement. */
moodsRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const userId = req.auth!.user.id;
    const since = new Date(Date.now() - 6 * 86_400_000);
    since.setHours(0, 0, 0, 0);

    const entries = await prisma.moodEntry.findMany({
      where: { userId, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, mood: true, createdAt: true },
    });

    const byDay = new Map<string, { date: string; entries: { id: string; mood: string; at: string }[] }>();
    for (let index = 0; index < 7; index += 1) {
      const date = new Date(since.getTime() + index * 86_400_000);
      byDay.set(isoDay(date), { date: isoDay(date), entries: [] });
    }
    for (const entry of entries) {
      const point = byDay.get(isoDay(entry.createdAt));
      point?.entries.push({ id: entry.id, mood: entry.mood, at: entry.createdAt.toISOString() });
    }

    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(entry.mood, (counts.get(entry.mood) ?? 0) + 1);

    return sendData(res, {
      days: [...byDay.values()],
      counts: [...counts.entries()].map(([mood, count]) => ({ mood, count })),
      total: entries.length,
      note: 'This is a personal record of what you noticed, not a measurement of how you are doing.',
    });
  }),
);

moodsRouter.get(
  '/latest',
  asyncHandler(async (req, res) => {
    const entry = await prisma.moodEntry.findFirst({
      where: { userId: req.auth!.user.id },
      orderBy: { createdAt: 'desc' },
    });
    const checkedInToday = Boolean(entry && isoDay(entry.createdAt) === isoDay(new Date()));
    return sendData(res, { entry, checkedInToday });
  }),
);

moodsRouter.delete(
  '/',
  asyncHandler(async (req, res) => {
    const result = await prisma.moodEntry.deleteMany({ where: { userId: req.auth!.user.id } });
    return sendData(res, { deleted: result.count });
  }),
);

moodsRouter.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const result = await prisma.moodEntry.deleteMany({ where: { id, userId: req.auth!.user.id } });
    if (result.count === 0) throw notFound('That check-in does not exist.');
    return sendData(res, { deleted: true, id });
  }),
);

function isoDay(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
