import crypto from 'node:crypto';
import { prisma } from '../lib/prisma';
import { notFound } from '../lib/errors';

export interface QuoteView {
  id: string;
  text: string;
  author: string | null;
  category: string;
  isOriginal: boolean;
  source: string | null;
  favourite: boolean;
}

/**
 * Deterministic daily quote: the same student sees the same quote all day, and
 * a different one tomorrow. The choice is derived from (user, date) so it needs
 * no extra table and survives page reloads.
 */
function dayNumber(date: Date): number {
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
}

function seededIndex(seed: string, day: number, length: number): number {
  const digest = crypto.createHash('sha256').update(`${seed}:${day}`).digest();
  return digest.readUInt32BE(0) % length;
}

async function toView(quote: {
  id: string;
  text: string;
  author: string | null;
  category: string;
  isOriginal: boolean;
  source: string | null;
}, favouriteIds: Set<string>): Promise<QuoteView> {
  return {
    id: quote.id,
    text: quote.text,
    author: quote.author,
    category: quote.category,
    isOriginal: quote.isOriginal,
    source: quote.source,
    favourite: favouriteIds.has(quote.id),
  };
}

export async function favouriteIdsFor(userId: string): Promise<Set<string>> {
  const rows = await prisma.favouriteQuote.findMany({ where: { userId }, select: { quoteId: true } });
  return new Set(rows.map((row) => row.quoteId));
}

export async function getDailyQuote(userId: string, excludeId?: string): Promise<QuoteView | null> {
  const pool = await prisma.quote.findMany({
    where: { active: true, ...(excludeId ? { id: { not: excludeId } } : {}) },
    orderBy: { id: 'asc' },
  });
  if (pool.length === 0) return null;
  const index = seededIndex(userId, dayNumber(new Date()), pool.length);
  const favourites = await favouriteIdsFor(userId);
  return toView(pool[index]!, favourites);
}

/** The refresh action: a different quote from the pool, never the same one twice in a row. */
export async function getAnotherQuote(userId: string, currentId?: string): Promise<QuoteView | null> {
  const pool = await prisma.quote.findMany({
    where: { active: true, ...(currentId ? { id: { not: currentId } } : {}) },
  });
  if (pool.length === 0) return null;
  const favourites = await favouriteIdsFor(userId);
  const choice = pool[crypto.randomInt(0, pool.length)]!;
  return toView(choice, favourites);
}

export async function listQuotes(input: {
  userId: string;
  category?: string;
  favouritesOnly?: boolean;
  search?: string;
  limit: number;
  offset: number;
}) {
  const where = {
    active: true,
    ...(input.category ? { category: input.category } : {}),
    ...(input.search ? { text: { contains: input.search, mode: 'insensitive' as const } } : {}),
    ...(input.favouritesOnly ? { favourites: { some: { userId: input.userId } } } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.quote.count({ where }),
    prisma.quote.findMany({ where, orderBy: { id: 'asc' }, take: input.limit, skip: input.offset }),
  ]);

  const favourites = await favouriteIdsFor(input.userId);
  return {
    items: await Promise.all(rows.map((row) => toView(row, favourites))),
    total,
    limit: input.limit,
    offset: input.offset,
  };
}

export async function favouriteQuote(userId: string, quoteId: string): Promise<QuoteView> {
  const quote = await prisma.quote.findUnique({ where: { id: quoteId } });
  if (!quote) throw notFound('That quote does not exist.');

  await prisma.favouriteQuote.upsert({
    where: { userId_quoteId: { userId, quoteId } },
    create: { userId, quoteId },
    update: {},
  });
  return { ...(await toView(quote, new Set([quoteId]))), favourite: true };
}

export async function unfavouriteQuote(userId: string, quoteId: string): Promise<QuoteView> {
  const quote = await prisma.quote.findUnique({ where: { id: quoteId } });
  if (!quote) throw notFound('That quote does not exist.');
  // deleteMany keeps this idempotent and user-scoped.
  await prisma.favouriteQuote.deleteMany({ where: { userId, quoteId } });
  return { ...(await toView(quote, new Set())), favourite: false };
}

export async function listCategories(): Promise<string[]> {
  const rows = await prisma.quote.findMany({
    where: { active: true },
    select: { category: true },
    distinct: ['category'],
    orderBy: { category: 'asc' },
  });
  return rows.map((row) => row.category);
}
