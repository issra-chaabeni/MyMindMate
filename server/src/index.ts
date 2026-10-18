import { createApp } from './app';
import { ConfigurationError, env } from './config/env';
import { logger } from './lib/logger';
import { disconnectPrisma, prisma } from './lib/prisma';
import { aiReadiness } from './services/ai';
import { purgeExpiredSessions } from './services/session.service';

async function main() {
  // Fail fast with a readable message when configuration is incomplete.
  const app = createApp();

  // Verify the database before accepting traffic.
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    logger.error('cannot reach the database - check DATABASE_URL', {
      error: error instanceof Error ? new Error(error.message) : new Error(String(error)),
    });
    process.exitCode = 1;
    throw error;
  }

  const ai = aiReadiness();
  if (!ai.live) {
    if (ai.isDemo) {
      logger.warn(
        'AI assistant is in demo mode: answers come from local study helpers, not a language model. ' +
          'Set AI_PROVIDER and AI_API_KEY to connect a real provider.',
      );
    } else {
      logger.error('AI provider is selected but not configured', { provider: ai.provider, hint: ai.setupHint });
    }
  }
  if (!env.email.configured) {
    logger.warn('Email is in console mode: password reset links are printed to this log instead of being sent.');
  }

  const server = app.listen(env.port, '0.0.0.0', () => {
    logger.info(`MindMate AI API listening on http://localhost:${env.port}`, {
      environment: env.nodeEnv,
      allowedOrigins: env.corsOrigins,
    });
  });

  // Housekeeping: remove expired sessions once an hour.
  const cleanup = setInterval(() => {
    purgeExpiredSessions()
      .then((count) => (count > 0 ? logger.info('purged expired sessions', { count }) : undefined))
      .catch((error) => logger.warn('session cleanup failed', { error: String(error) }));
  }, 60 * 60 * 1000);
  cleanup.unref();

  const shutdown = (signal: string) => {
    logger.info(`received ${signal}, shutting down`);
    clearInterval(cleanup);
    server.close(() => {
      void disconnectPrisma().finally(() => process.exit(0));
    });
    // Do not hang forever on stuck connections.
    setTimeout(() => process.exit(0), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  if (error instanceof ConfigurationError) {
    console.error(error.message);
  } else {
    console.error('\nMindMate AI failed to start:\n', error);
  }
  process.exit(1);
});
