import type { Express } from 'express';
import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

/** A request-scoped database client for one test file. */
export interface TestCtx {
  prisma: PrismaClient;
  app: Express;
  /** Create a session cookie + auth context for `userId` without going through email/password. */
  signIn: (userId: string, options?: { rememberMe?: boolean }) => Promise<{ token: string; cookieValue: string }>;
}

/** Shared across all test files in this suite: one Prisma client + one Express app. */
let sharedPrisma: PrismaClient | null = null;
let sharedAppPromise: Promise<Express> | null = null;
let sharedCleanup: (() => Promise<void>) | null = null;

const LONG_PASSWORD = 'TestPassword123';

function prismaForTest(): PrismaClient {
  if (!sharedPrisma) {
    const { PrismaClient } = require('@prisma/client');
    sharedPrisma = new PrismaClient({
      log: process.env.NODE_ENV === 'test' ? ['error'] : ['error'],
    });
  }
  return sharedPrisma;
}

function appForTest(): Express {
  if (!sharedAppPromise) {
    sharedAppPromise = import('../app').then((mod) => mod.createApp());
  }
  return sharedAppPromise as unknown as Express;
}

function buildCleanup(): () => Promise<void> {
  if (sharedCleanup) return sharedCleanup;

  const tables = [
    { table: 'Session', columns: ['id'] },
    { table: 'PasswordResetToken', columns: ['id'] },
    { table: 'MoodEntry', columns: ['id'] },
    { table: 'AIConversation', columns: ['id'] },
    { table: 'SavedMaterial', columns: ['id'] },
    { table: 'StudyTask', columns: ['id'] },
    { table: 'StudyGoal', columns: ['id'] },
    { table: 'User', columns: ['id'] },
  ];

  sharedCleanup = async () => {
    const prisma = prismaForTest();
    const rows = await Promise.all(
      tables.map((t) =>
        prisma[t.table]
          .findMany({ select: { [t.columns[0]]: true } })
          .then((rows) => rows.map((r) => r[t.columns[0]] as string)),
      ),
    );
    const byTable = Object.fromEntries(tables.map((t, index) => [t.table, rows[index].filter(Boolean)]));

    await prisma.$transaction(async (tx) => {
      for (const table of tables) {
        const ids = byTable[table.table].length > 0 ? byTable[table.table] : null;
        if (!ids) continue;
        await tx[table.table].deleteMany({ where: { id: { in: ids } } });
      }
    });
  };

  return sharedCleanup;
}

export async function createTestCtx(): Promise<TestCtx> {
  const prisma = prismaForTest();
  const app = await appForTest();

  const { createSession, SESSION_COOKIE, sessionCookieOptions } = await import('../services/session.service');
  const { randomBytes } = await import('node:crypto');

  const signIn = async (
    userId: string,
    options: { rememberMe?: boolean } = {},
  ): Promise<{ token: string; cookieValue: string }> => {
    const token = randomBytes(32).toString('base64url');
    const session = await createSession({
      userId,
      rememberMe: options.rememberMe ?? true,
      userAgent: 'test-agent',
      ipAddress: '127.0.0.1',
    });

    const cookieOpts = sessionCookieOptions(session.expiresAt, session.rememberMe);
    const cookieValue = cookieOpts.maxAge != null
      ? `${SESSION_COOKIE}=${session.token}; Path=${cookieOpts.path}; Max-Age=${cookieOpts.maxAge}; HttpOnly; SameSite=${cookieOpts.sameSite}${cookieOpts.secure ? '; Secure' : ''}${cookieOpts.domain ? `; Domain=${cookieOpts.domain}` : ''}`
      : `${SESSION_COOKIE}=${session.token}; Path=${cookieOpts.path}; HttpOnly; SameSite=${cookieOpts.sameSite}${cookieOpts.secure ? '; Secure' : ''}${cookieOpts.domain ? `; Domain=${cookieOpts.domain}` : ''}`;

    return { token, cookieValue };
  };

  return {
    prisma,
    app,
    signIn,
  };
}

/** A user that every test can create. Cleanup is registered globally at first use. */
export interface TestUser {
  id: string;
  email: string;
}

const pendingUsers: string[] = [];

export async function createTestUser(ctx: TestCtx, input?: { email?: string; name?: string }): Promise<TestUser> {
  const { prisma } = ctx;
  const { hashPassword } = await import('../services/password.service');
  const email = input?.email ?? `user-${randomUUID().slice(0, 8)}@test.local`;
  const name = input?.name ?? 'Test User';

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash: await hashPassword(LONG_PASSWORD),
      preferences: { create: {} },
    },
    select: { id: true, email: true },
  });

  pendingUsers.push(user.id);
  if (!sharedCleanup) buildCleanup();

  return { id: user.id, email };
}

export async function resetTestData(): Promise<void> {
  await buildCleanup()();
  pendingUsers.length = 0;
}
