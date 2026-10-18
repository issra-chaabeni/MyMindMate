import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, notFound, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idParam, validate } from '../middleware/validate';
import { buildProgress } from '../services/progress.service';
import { body, params, query } from '../types/http';

export const progressRouter = Router();
progressRouter.use(requireAuth);

const rangeSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
});

progressRouter.get(
  '/',
  validate({ query: rangeSchema }),
  asyncHandler(async (req, res) => {
    const { days } = query<z.infer<typeof rangeSchema>>(req);
    return sendData(res, await buildProgress(req.auth!.user.id, days));
  }),
);

progressRouter.get(
  '/goals',
  asyncHandler(async (req, res) => {
    const goals = await prisma.studyGoal.findMany({
      where: { userId: req.auth!.user.id },
      orderBy: { createdAt: 'desc' },
    });
    return sendData(res, { goals });
  }),
);

const goalSchema = z.object({
  kind: z.enum(['weekly_minutes', 'weekly_sessions', 'subject_minutes']),
  targetValue: z.coerce.number().int().min(1).max(10_000),
  subject: z.string().trim().max(80).optional(),
  active: z.boolean().optional(),
});

progressRouter.post(
  '/goals',
  validate({ body: goalSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof goalSchema>>(req);
    const goal = await prisma.studyGoal.create({
      data: {
        userId: req.auth!.user.id,
        kind: input.kind,
        targetValue: input.targetValue,
        subject: input.subject ?? null,
        active: input.active ?? true,
      },
    });
    return sendData(res, goal, 201);
  }),
);

const updateGoalSchema = goalSchema.partial();

progressRouter.patch(
  '/goals/:id',
  validate({ params: idParam, body: updateGoalSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof updateGoalSchema>>(req);

    const existing = await prisma.studyGoal.findFirst({ where: { id, userId: req.auth!.user.id }, select: { id: true } });
    if (!existing) throw notFound('That goal does not exist.');

    const goal = await prisma.studyGoal.update({
      where: { id },
      data: {
        ...(input.kind === undefined ? {} : { kind: input.kind }),
        ...(input.targetValue === undefined ? {} : { targetValue: input.targetValue }),
        ...(input.subject === undefined ? {} : { subject: input.subject }),
        ...(input.active === undefined ? {} : { active: input.active }),
      },
    });
    return sendData(res, goal);
  }),
);

progressRouter.delete(
  '/goals/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const result = await prisma.studyGoal.deleteMany({ where: { id, userId: req.auth!.user.id } });
    if (result.count === 0) throw notFound('That goal does not exist.');
    return sendData(res, { deleted: true, id });
  }),
);
