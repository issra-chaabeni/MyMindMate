import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, notFound, sendData } from '../lib/errors';
import { requireAuth } from '../middleware/auth';
import { idParam, paginationQuery, validate } from '../middleware/validate';
import {
  favouriteQuote,
  getAnotherQuote,
  getDailyQuote,
  listCategories,
  listQuotes,
  unfavouriteQuote,
} from '../services/quote.service';
import { body, params, query } from '../types/http';

export const quotesRouter = Router();
quotesRouter.use(requireAuth);

const listSchema = z.object({
  ...paginationQuery.shape,
  category: z.string().trim().max(40).optional(),
  search: z.string().trim().max(120).optional(),
  favouritesOnly: z.coerce.boolean().optional(),
});

quotesRouter.get(
  '/daily',
  validate({ query: z.object({ excludeId: z.string().max(64).optional() }) }),
  asyncHandler(async (req, res) => {
    const { excludeId } = query<{ excludeId?: string }>(req);
    const quote = excludeId
      ? await getAnotherQuote(req.auth!.user.id, excludeId)
      : await getDailyQuote(req.auth!.user.id);
    if (!quote) throw notFound('No quotes are available yet.');
    return sendData(res, { quote });
  }),
);

quotesRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => sendData(res, { categories: await listCategories() })),
);

quotesRouter.get(
  '/',
  validate({ query: listSchema }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof listSchema>>(req);
    const page = await listQuotes({ userId: req.auth!.user.id, ...input });
    return res.json({
      data: page.items,
      meta: { total: page.total, limit: page.limit, offset: page.offset },
    });
  }),
);

quotesRouter.get(
  '/favourites',
  validate({ query: paginationQuery }),
  asyncHandler(async (req, res) => {
    const input = query<z.infer<typeof paginationQuery>>(req);
    const page = await listQuotes({
      userId: req.auth!.user.id,
      favouritesOnly: true,
      limit: input.limit,
      offset: input.offset,
    });
    return res.json({ data: page.items, meta: { total: page.total, limit: page.limit, offset: page.offset } });
  }),
);

const favouriteSchema = z.object({ quoteId: z.string().min(1).max(64) });

quotesRouter.post(
  '/favourites',
  validate({ body: favouriteSchema }),
  asyncHandler(async (req, res) => {
    const { quoteId } = body<z.infer<typeof favouriteSchema>>(req);
    return sendData(res, await favouriteQuote(req.auth!.user.id, quoteId), 201);
  }),
);

/** `:id` is the quote id - the (user, quote) pair is unique, so it is unambiguous. */
quotesRouter.delete(
  '/favourites/:id',
  validate({ params: idParam }),
  asyncHandler(async (req, res) => {
    const quoteId = params<{ id: string }>(req).id;
    return sendData(res, await unfavouriteQuote(req.auth!.user.id, quoteId));
  }),
);
