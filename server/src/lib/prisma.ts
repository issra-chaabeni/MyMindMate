import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { logger } from './logger';

/**
 * A single Prisma client for the process. In development the client is cached
 * on `globalThis` so that `tsx watch` reloads do not exhaust the connection pool.
 */
const globalForPrisma = globalThis as unknown as { __mindmatePrisma?: PrismaClient };

export const prisma =
  globalForPrisma.__mindmatePrisma ??
  new PrismaClient({
    log: env.isDevelopment ? [{ emit: 'event', level: 'warn' }, { emit: 'event', level: 'error' }] : ['error'],
  });

if (env.isDevelopment) {
  globalForPrisma.__mindmatePrisma = prisma;
}

// Route Prisma's own warnings through the application logger.
// `$on` is typed differently between Prisma versions, so we keep this defensive.
const subscribable = prisma as unknown as {
  $on?: (event: 'warn' | 'error', callback: (event: unknown) => void) => void;
};
subscribable.$on?.('warn', (event) => logger.warn('prisma warning', { event: event as Record<string, unknown> }));
subscribable.$on?.('error', (event) => logger.error('prisma error', { event: event as Record<string, unknown> }));

export async function disconnectPrisma() {
  await prisma.$disconnect();
}
