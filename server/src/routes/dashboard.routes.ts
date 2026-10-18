import { Router } from 'express';
import { asyncHandler, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { aiReadiness } from '../services/ai';
import { buildProgress, startOfDay } from '../services/progress.service';
import { getDailyQuote } from '../services/quote.service';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

/**
 * The dashboard is one request, assembled from real rows only. Every list can
 * legitimately be empty for a new student, and the client renders a proper
 * empty state for each one rather than a zero-filled chart.
 */
dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = req.auth!.user;
    const userId = user.id;
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = new Date(todayStart.getTime() + 86_400_000 - 1);

    const [
      todayTasks,
      overdueTasks,
      upcomingTasks,
      openTaskCount,
      doneTodayCount,
      quote,
      latestMood,
      progress,
      recentSessions,
      recentMaterials,
      recentConversations,
      activeSession,
      lastActivity,
    ] = await Promise.all([
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { gte: todayStart, lte: todayEnd } },
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }],
      }),
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { lt: todayStart } },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { gt: todayEnd } },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
      prisma.studyTask.count({ where: { userId, status: { not: 'done' } } }),
      prisma.studyTask.count({ where: { userId, status: 'done', completedAt: { gte: todayStart } } }),
      getDailyQuote(userId),
      prisma.moodEntry.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } }),
      buildProgress(userId, 7),
      prisma.studySession.findMany({
        where: { userId, status: { in: ['completed', 'abandoned'] } },
        orderBy: { startedAt: 'desc' },
        take: 4,
        include: { task: { select: { title: true } } },
      }),
      prisma.savedMaterial.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 4,
        select: { id: true, title: true, type: true, updatedAt: true, subject: true },
      }),
      prisma.aIConversation.findMany({
        where: { userId, archived: false },
        orderBy: { updatedAt: 'desc' },
        take: 3,
        select: { id: true, title: true, updatedAt: true, _count: { select: { messages: true } } },
      }),
      prisma.studySession.findFirst({
        where: { userId, status: 'active' },
        orderBy: { startedAt: 'desc' },
      }),
      prisma.studySession.findFirst({
        where: { userId, endedAt: { not: null } },
        orderBy: { endedAt: 'desc' },
        select: { endedAt: true },
      }),
    ]);

    const checkedInToday = Boolean(latestMood && latestMood.createdAt >= todayStart);
    const minutesToday = progress.daily.at(-1)?.minutes ?? 0;

    // A short, factual welcome line. No pressure, no streak warnings.
    const suggestions: { id: string; label: string; description: string; href: string }[] = [];
    if (openTaskCount === 0) {
      suggestions.push({
        id: 'first-plan',
        label: 'Create your first study task',
        description: 'A small, clearly-defined task is the easiest place to start.',
        href: '/planner',
      });
    }
    if (overdueTasks.length > 0) {
      suggestions.push({
        id: 'reschedule',
        label: 'Reschedule something that slipped',
        description: 'Dates can move. That is not a failure.',
        href: '/planner',
      });
    }
    if (!checkedInToday) {
      suggestions.push({
        id: 'check-in',
        label: 'Optional mood check-in',
        description: 'Only if you feel like it - it takes a few seconds.',
        href: '/mood',
      });
    }
    suggestions.push({
      id: 'quiet-start',
      label: 'Need a gentle start?',
      description: 'Ten quiet minutes with a soundscape is a real session.',
      href: '/music',
    });

    return sendData(res, {
      greeting: {
        name: user.name,
        date: now.toISOString(),
        timeOfDay: timeOfDay(now),
        // Kept short and factual; the client shows its own localised version too.
        message:
          minutesToday > 0
            ? `You have already studied ${minutesToday} minutes today. Anything more is a bonus.`
            : 'Nothing has to be perfect today. One small step is enough.',
      },
      today: {
        tasks: todayTasks,
        doneCount: doneTodayCount,
        minutes: minutesToday,
        goalMinutes: user.preferences?.dailyStudyGoalMinutes ?? null,
      },
      overdueTasks,
      upcomingTasks,
      openTaskCount,
      quote,
      mood: { latest: latestMood, checkedInToday },
      weekly: {
        minutes: progress.totals.minutes,
        sessions: progress.totals.sessions,
        tasksCompleted: progress.totals.tasksCompleted,
        activeDays: progress.totals.activeDays,
        daily: progress.daily,
        goals: progress.goals,
      },
      recent: {
        sessions: recentSessions,
        materials: recentMaterials,
        conversations: recentConversations.map((conversation) => ({
          ...conversation,
          messageCount: conversation._count.messages,
        })),
        lastStudiedAt: lastActivity?.endedAt ?? null,
      },
      activeSession,
      suggestions: user.preferences?.showProgressReminders === false ? [] : suggestions,
      ai: aiReadiness(),
      preferences: user.preferences,
    });
  }),
);

function timeOfDay(date: Date): 'morning' | 'afternoon' | 'evening' | 'night' {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 22) return 'evening';
  return 'night';
}
