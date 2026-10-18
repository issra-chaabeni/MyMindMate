import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, notFound, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idParam, optionalDateInput, paginationQuery, trimmed, validate } from '../middleware/validate';
import { body, params, query } from '../types/http';

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

const taskFields = {
  title: trimmed(1, 140, 'A title'),
  description: z.string().trim().max(4000, 'Keep the description under 4000 characters.').optional(),
  subject: z.string().trim().max(80).optional(),
  dueDate: optionalDateInput,
  estimatedMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  priority: z.enum(['low', 'normal', 'high']).optional(),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
  parentTaskId: z.string().min(1).max(64).nullable().optional(),
};

const createSchema = z.object({ ...taskFields, title: taskFields.title });
const updateSchema = z.object(taskFields).partial();

const listSchema = z.object({
  ...paginationQuery.shape,
  status: z.enum(['todo', 'in_progress', 'done', 'open']).optional(),
  subject: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(['dueDate', 'createdAt', 'priority']).default('dueDate'),
  dueBefore: z.string().optional(),
});

/** Tasks are always scoped to the authenticated user, never to a client-supplied id. */
function userScope(userId: string) {
  return { userId };
}

tasksRouter.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const userId = req.auth!.user.id;

    const statusFilter =
      input.status === 'open' ? { not: 'done' as const } : input.status ? { equals: input.status } : undefined;

    const where = {
      ...userScope(userId),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(input.subject ? { subject: input.subject } : {}),
      ...(input.search
        ? {
            OR: [
              { title: { contains: input.search, mode: 'insensitive' as const } },
              { description: { contains: input.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(input.dueBefore ? { dueDate: { lte: new Date(input.dueBefore) } } : {}),
    };

    const orderBy =
      input.sort === 'createdAt'
        ? [{ createdAt: 'desc' as const }]
        : input.sort === 'priority'
          ? [{ priority: 'desc' as const }, { dueDate: 'asc' as const }]
          : [{ dueDate: { sort: 'asc' as const, nulls: 'last' as const } }, { createdAt: 'desc' as const }];

    const [total, items, subjects] = await Promise.all([
      prisma.studyTask.count({ where }),
      prisma.studyTask.findMany({
        where,
        orderBy,
        take: input.limit,
        skip: input.offset,
        include: { subtasks: { orderBy: { createdAt: 'asc' } } },
      }),
      prisma.studyTask.findMany({
        where: userScope(userId),
        select: { subject: true },
        distinct: ['subject'],
        orderBy: { subject: 'asc' },
      }),
    ]);

    return res.json({
      data: items,
      meta: {
        total,
        limit: input.limit,
        offset: input.offset,
        subjects: subjects.map((row) => row.subject).filter((value): value is string => Boolean(value)),
      },
    });
  }),
);

tasksRouter.post(
  '/',
  validate({ body: createSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof createSchema>>(req);
    const userId = req.auth!.user.id;

    if (input.parentTaskId) {
      const parent = await prisma.studyTask.findFirst({
        where: { id: input.parentTaskId, userId },
        select: { id: true },
      });
      if (!parent) throw notFound('The task you are breaking down does not exist.');
    }

    const task = await prisma.studyTask.create({
      data: {
        userId,
        title: input.title,
        description: input.description ?? null,
        subject: input.subject ?? null,
        dueDate: input.dueDate ?? null,
        estimatedMinutes: input.estimatedMinutes ?? null,
        priority: input.priority ?? 'normal',
        status: input.status ?? 'todo',
        parentTaskId: input.parentTaskId ?? null,
      },
    });

    return sendData(res, task, 201);
  }),
);

tasksRouter.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const task = await prisma.studyTask.findFirst({
      where: { id: params<{ id: string }>(req).id, userId: req.auth!.user.id },
      include: {
        subtasks: { orderBy: { createdAt: 'asc' } },
        sessions: { orderBy: { startedAt: 'desc' }, take: 10 },
      },
    });
    if (!task) throw notFound('That task does not exist.');
    return sendData(res, task);
  }),
);

tasksRouter.patch(
  '/:id',
  validate({ params: idParam, body: updateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof updateSchema>>(req);
    const userId = req.auth!.user.id;

    const existing = await prisma.studyTask.findFirst({ where: { id, userId }, select: { id: true, status: true } });
    if (!existing) throw notFound('That task does not exist.');

    if (input.parentTaskId) {
      if (input.parentTaskId === id) {
        throw notFound('A task cannot be its own parent.');
      }
      const parent = await prisma.studyTask.findFirst({
        where: { id: input.parentTaskId, userId },
        select: { id: true },
      });
      if (!parent) throw notFound('The parent task does not exist.');
    }

    const becomingDone = input.status === 'done' && existing.status !== 'done';
    const leavingDone = input.status !== undefined && input.status !== 'done' && existing.status === 'done';

    const task = await prisma.studyTask.update({
      where: { id },
      data: {
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.description === undefined ? {} : { description: input.description ?? null }),
        ...(input.subject === undefined ? {} : { subject: input.subject ?? null }),
        ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
        ...(input.estimatedMinutes === undefined ? {} : { estimatedMinutes: input.estimatedMinutes }),
        ...(input.priority === undefined ? {} : { priority: input.priority }),
        ...(input.status === undefined ? {} : { status: input.status }),
        ...(input.parentTaskId === undefined ? {} : { parentTaskId: input.parentTaskId }),
        ...(becomingDone ? { completedAt: new Date() } : {}),
        ...(leavingDone ? { completedAt: null } : {}),
      },
      include: { subtasks: { orderBy: { createdAt: 'asc' } } },
    });

    return sendData(res, task);
  }),
);

tasksRouter.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    // deleteMany keeps this idempotent and impossible to aim at another user's row.
    const result = await prisma.studyTask.deleteMany({ where: { id, userId: req.auth!.user.id } });
    if (result.count === 0) throw notFound('That task does not exist.');
    return sendData(res, { deleted: true, id });
  }),
);

/** Compact list for the dashboard: what is due next, without pagination noise. */
tasksRouter.get(
  '/views/upcoming',
  asyncHandler(async (req, res) => {
    const userId = req.auth!.user.id;
    const now = new Date();
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    const [today, overdue, upcoming] = await Promise.all([
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { gte: startOfToday(now), lte: endOfToday } },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { lt: startOfToday(now) } },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),
      prisma.studyTask.findMany({
        where: { userId, status: { not: 'done' }, dueDate: { gt: endOfToday } },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),
    ]);

    return sendData(res, { today, overdue, upcoming });
  }),
);

function startOfToday(now: Date): Date {
  const copy = new Date(now);
  copy.setHours(0, 0, 0, 0);
  return copy;
}
