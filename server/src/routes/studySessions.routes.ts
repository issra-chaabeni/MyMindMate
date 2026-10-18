import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, badRequest, notFound, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idParam, paginationQuery, validate } from '../middleware/validate';
import { body, params, query } from '../types/http';

export const studySessionsRouter = Router();
studySessionsRouter.use(requireAuth);

const startSchema = z.object({
  taskId: z.string().min(1).max(64).nullable().optional(),
  subject: z.string().trim().max(80).optional(),
  plannedMinutes: z.coerce.number().int().min(1).max(240),
  notes: z.string().trim().max(2000).optional(),
});

const finishSchema = z.object({
  status: z.enum(['completed', 'abandoned']),
  actualMinutes: z.coerce.number().int().min(0).max(1440).optional(),
  /**
   * The timer ending does NOT complete a task by itself. The student confirms
   * whether they actually did the work they intended.
   */
  completionConfirmed: z.boolean().optional(),
  focusRating: z.coerce.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
  /** Optionally mark the linked task as done - only ever on explicit request. */
  markTaskDone: z.boolean().optional(),
});

const listSchema = z.object({
  ...paginationQuery.shape,
  status: z.enum(['active', 'completed', 'abandoned']).optional(),
  taskId: z.string().max(64).optional(),
});

/** A single active session at a time, so a refresh can always find it again. */
studySessionsRouter.get(
  '/active',
  asyncHandler(async (req, res) => {
    const session = await prisma.studySession.findFirst({
      where: { userId: req.auth!.user.id, status: 'active' },
      orderBy: { startedAt: 'desc' },
      include: { task: { select: { id: true, title: true, subject: true } } },
    });
    return sendData(res, { session });
  }),
);

studySessionsRouter.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const userId = req.auth!.user.id;
    const where = {
      userId,
      ...(input.status ? { status: input.status } : {}),
      ...(input.taskId ? { taskId: input.taskId } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.studySession.count({ where }),
      prisma.studySession.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        take: input.limit,
        skip: input.offset,
        include: { task: { select: { id: true, title: true } } },
      }),
    ]);

    return res.json({ data: items, meta: { total, limit: input.limit, offset: input.offset } });
  }),
);

studySessionsRouter.post(
  '/',
  validate({ body: startSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof startSchema>>(req);
    const userId = req.auth!.user.id;

    if (input.taskId) {
      const task = await prisma.studyTask.findFirst({ where: { id: input.taskId, userId }, select: { id: true } });
      if (!task) throw notFound('That task does not exist.');
    }

    // Abandon any leftover timers so history stays truthful.
    await prisma.studySession.updateMany({
      where: { userId, status: 'active' },
      data: { status: 'abandoned', endedAt: new Date(), completionConfirmed: false },
    });

    const session = await prisma.studySession.create({
      data: {
        userId,
        taskId: input.taskId ?? null,
        subject: input.subject ?? null,
        plannedMinutes: input.plannedMinutes,
        notes: input.notes ?? null,
        status: 'active',
        startedAt: new Date(),
      },
    });

    return sendData(res, session, 201);
  }),
);

studySessionsRouter.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const session = await prisma.studySession.findFirst({
      where: { id: params<{ id: string }>(req).id, userId: req.auth!.user.id },
      include: { task: { select: { id: true, title: true, status: true } } },
    });
    if (!session) throw notFound('That study session does not exist.');
    return sendData(res, session);
  }),
);

studySessionsRouter.patch(
  '/:id',
  validate({ params: idParam, body: finishSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof finishSchema>>(req);
    const userId = req.auth!.user.id;

    const existing = await prisma.studySession.findFirst({ where: { id, userId } });
    if (!existing) throw notFound('That study session does not exist.');
    if (existing.status !== 'active') throw badRequest('That study session has already been finished.');

    const endedAt = new Date();
    const elapsedMinutes = Math.max(0, Math.round((endedAt.getTime() - existing.startedAt.getTime()) / 60_000));
    const actualMinutes = input.actualMinutes ?? elapsedMinutes;
    if (input.status === 'completed' && actualMinutes === 0) {
      throw badRequest('A completed session needs at least one minute of study time.');
    }

    const [session] = await prisma.$transaction([
      prisma.studySession.update({
        where: { id },
        data: {
          status: input.status,
          endedAt,
          actualMinutes,
          completionConfirmed: input.completionConfirmed ?? false,
          focusRating: input.focusRating ?? null,
          ...(input.notes === undefined ? {} : { notes: input.notes }),
        },
      }),
      ...(input.markTaskDone && existing.taskId && input.status === 'completed'
        ? [
            prisma.studyTask.update({
              where: { id: existing.taskId },
              data: { status: 'done' as const, completedAt: endedAt },
            }),
          ]
        : []),
    ]);

    return sendData(res, session);
  }),
);
