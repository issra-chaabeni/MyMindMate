import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, notFound, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { idParam, paginationQuery, trimmed, validate } from '../middleware/validate';
import { body, params, query } from '../types/http';

export const savedMaterialsRouter = Router();
savedMaterialsRouter.use(requireAuth);

const MATERIAL_TYPES = ['summary', 'flashcards', 'quiz', 'response', 'study_plan', 'note'] as const;

const createSchema = z.object({
  type: z.enum(MATERIAL_TYPES),
  title: trimmed(1, 160, 'A title'),
  content: z.string().min(1, 'There is no content to save.').max(60_000, 'That is too long to save.'),
  subject: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  /**
   * Optional structured payload. For flashcards this is
   * `{ cards: [{ front, back }] }`, for quizzes `{ questions: [...] }`,
   * so saved content can be reopened and used, not just read.
   */
  data: z.record(z.string(), z.unknown()).optional(),
});

const updateSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  content: z.string().min(1).max(60_000).optional(),
  subject: z.string().trim().max(80).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  data: z.record(z.string(), z.unknown()).nullable().optional(),
});

const listSchema = z.object({
  ...paginationQuery.shape,
  type: z.enum(MATERIAL_TYPES).optional(),
  subject: z.string().trim().max(80).optional(),
  search: z.string().trim().max(120).optional(),
  sort: z.enum(['recent', 'title', 'type']).default('recent'),
});

savedMaterialsRouter.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const where = {
      userId: req.auth!.user.id,
      ...(input.type ? { type: input.type } : {}),
      ...(input.subject ? { subject: input.subject } : {}),
      ...(input.search
        ? {
            OR: [
              { title: { contains: input.search, mode: 'insensitive' as const } },
              { content: { contains: input.search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const orderBy =
      input.sort === 'title'
        ? [{ title: 'asc' as const }]
        : input.sort === 'type'
          ? [{ type: 'asc' as const }, { updatedAt: 'desc' as const }]
          : [{ updatedAt: 'desc' as const }];

    const [total, items, subjects, counts] = await Promise.all([
      prisma.savedMaterial.count({ where }),
      prisma.savedMaterial.findMany({ where, orderBy, take: input.limit, skip: input.offset }),
      prisma.savedMaterial.findMany({
        where: { userId: req.auth!.user.id },
        select: { subject: true },
        distinct: ['subject'],
        orderBy: { subject: 'asc' },
      }),
      prisma.savedMaterial.groupBy({ by: ['type'], where: { userId: req.auth!.user.id }, _count: { _all: true } }),
    ]);

    return res.json({
      data: items,
      meta: {
        total,
        limit: input.limit,
        offset: input.offset,
        subjects: subjects.map((row) => row.subject).filter((value): value is string => Boolean(value)),
        counts: counts.map((row) => ({ type: row.type, count: row._count._all })),
      },
    });
  }),
);

savedMaterialsRouter.post(
  '/',
  validate({ body: createSchema }),
  asyncHandler(async (req, res) => {
    const input = body<z.infer<typeof createSchema>>(req);
    const material = await prisma.savedMaterial.create({
      data: {
        userId: req.auth!.user.id,
        type: input.type,
        title: input.title,
        content: input.content,
        subject: input.subject ?? null,
        tags: input.tags ?? [],
        data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    return sendData(res, material, 201);
  }),
);

savedMaterialsRouter.get(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const material = await prisma.savedMaterial.findFirst({
      where: { id: params<{ id: string }>(req).id, userId: req.auth!.user.id },
    });
    if (!material) throw notFound('That saved item does not exist.');
    return sendData(res, material);
  }),
);

savedMaterialsRouter.patch(
  '/:id',
  validate({ params: idParam, body: updateSchema }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const input = body<z.infer<typeof updateSchema>>(req);

    const existing = await prisma.savedMaterial.findFirst({
      where: { id, userId: req.auth!.user.id },
      select: { id: true },
    });
    if (!existing) throw notFound('That saved item does not exist.');

    const material = await prisma.savedMaterial.update({
      where: { id },
      data: {
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.content === undefined ? {} : { content: input.content }),
        ...(input.subject === undefined ? {} : { subject: input.subject }),
        ...(input.tags === undefined ? {} : { tags: input.tags }),
        ...(input.data === undefined
          ? {}
          : { data: input.data === null ? Prisma.JsonNull : (input.data as Prisma.InputJsonValue) }),
      },
    });
    return sendData(res, material);
  }),
);

savedMaterialsRouter.delete(
  '/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const { id } = params<{ id: string }>(req);
    const result = await prisma.savedMaterial.deleteMany({ where: { id, userId: req.auth!.user.id } });
    if (result.count === 0) throw notFound('That saved item does not exist.');
    return sendData(res, { deleted: true, id });
  }),
);
