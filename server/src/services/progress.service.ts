import { prisma } from '../lib/prisma';

export interface DailyStudyPoint {
  date: string;
  minutes: number;
  sessions: number;
}

export interface SubjectSummary {
  subject: string;
  minutes: number;
  sessions: number;
}

/**
 * All figures come from rows the student actually created. Nothing here is
 * hardcoded, sampled or estimated, and no "streak" is broken or shamed.
 */
export async function buildProgress(userId: string, days = 7) {
  const since = startOfDay(new Date(Date.now() - (days - 1) * 86_400_000));

  const [sessions, tasksCompleted, tasksOpen, goals, recentSessions] = await Promise.all([
    prisma.studySession.findMany({
      where: { userId, startedAt: { gte: since }, status: { in: ['completed', 'abandoned'] } },
      select: {
        id: true,
        subject: true,
        startedAt: true,
        endedAt: true,
        actualMinutes: true,
        plannedMinutes: true,
        status: true,
        taskId: true,
        task: { select: { title: true } },
      },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.studyTask.count({ where: { userId, status: 'done', completedAt: { gte: since } } }),
    prisma.studyTask.count({ where: { userId, status: { not: 'done' } } }),
    prisma.studyGoal.findMany({ where: { userId, active: true } }),
    prisma.studySession.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: 8,
      select: {
        id: true,
        subject: true,
        startedAt: true,
        actualMinutes: true,
        plannedMinutes: true,
        status: true,
        task: { select: { title: true } },
      },
    }),
  ]);

  const completed = sessions.filter((session) => session.status === 'completed');
  const byDay = new Map<string, DailyStudyPoint>();
  for (let index = 0; index < days; index += 1) {
    const date = new Date(since.getTime() + index * 86_400_000);
    byDay.set(isoDate(date), { date: isoDate(date), minutes: 0, sessions: 0 });
  }
  for (const session of sessions) {
    const key = isoDate(session.startedAt);
    const point = byDay.get(key);
    if (!point) continue;
    point.minutes += minutesOf(session);
    point.sessions += 1;
  }

  const subjectTotals = new Map<string, SubjectSummary>();
  for (const session of completed) {
    const subject = session.subject?.trim() || 'Unassigned';
    const entry = subjectTotals.get(subject) ?? { subject, minutes: 0, sessions: 0 };
    entry.minutes += minutesOf(session);
    entry.sessions += 1;
    subjectTotals.set(subject, entry);
  }

  const totalMinutes = completed.reduce((sum, session) => sum + minutesOf(session), 0);
  const activeDays = [...byDay.values()].filter((point) => point.minutes > 0).length;

  const weeklyGoal = goals.find((goal) => goal.kind === 'weekly_minutes');
  const weeklySessionsGoal = goals.find((goal) => goal.kind === 'weekly_sessions');

  return {
    rangeDays: days,
    totals: {
      minutes: totalMinutes,
      sessions: completed.length,
      tasksCompleted,
      tasksOpen,
      activeDays,
      averageSessionMinutes: completed.length === 0 ? 0 : Math.round(totalMinutes / completed.length),
    },
    goals: {
      weeklyMinutes: weeklyGoal
        ? { target: weeklyGoal.targetValue, progress: totalMinutes, met: totalMinutes >= weeklyGoal.targetValue }
        : null,
      weeklySessions: weeklySessionsGoal
        ? {
            target: weeklySessionsGoal.targetValue,
            progress: completed.length,
            met: completed.length >= weeklySessionsGoal.targetValue,
          }
        : null,
    },
    daily: [...byDay.values()],
    subjects: [...subjectTotals.values()].sort((a, b) => b.minutes - a.minutes),
    recent: recentSessions.map((session) => ({
      id: session.id,
      subject: session.subject,
      taskTitle: session.task?.title ?? null,
      startedAt: session.startedAt,
      minutes: minutesOf(session),
      plannedMinutes: session.plannedMinutes,
      status: session.status,
    })),
  };
}

function minutesOf(session: {
  actualMinutes: number | null;
  plannedMinutes: number;
  startedAt: Date;
  endedAt?: Date | null;
}): number {
  if (typeof session.actualMinutes === 'number') return session.actualMinutes;
  if (session.endedAt) return Math.max(1, Math.round((session.endedAt.getTime() - session.startedAt.getTime()) / 60_000));
  return 0;
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function isoDate(date: Date): string {
  const copy = new Date(date);
  const month = `${copy.getMonth() + 1}`.padStart(2, '0');
  const day = `${copy.getDate()}`.padStart(2, '0');
  return `${copy.getFullYear()}-${month}-${day}`;
}
