import { Router } from 'express';
import { env, publicConfig } from '../config/env';
import { asyncHandler, sendData } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { aiReadiness } from '../services/ai';

export const metaRouter = Router();

const startedAt = Date.now();

/**
 * Liveness and readiness in one endpoint.
 * Returns 503 when the database cannot be reached, so a platform health check
 * can act on it rather than showing a green light over a broken app.
 */
metaRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const checks: Record<string, { ok: boolean; detail?: string }> = {};

    const dbStart = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = { ok: true, detail: `${Date.now() - dbStart}ms` };
    } catch (error) {
      checks.database = { ok: false, detail: error instanceof Error ? error.message : 'unreachable' };
    }

    const ai = aiReadiness();
    checks.ai = {
      ok: ai.usable,
      detail: ai.live ? `live (${ai.provider} · ${ai.model})` : ai.isDemo ? 'demo mode (local study helpers)' : 'not configured',
    };
    checks.email = {
      ok: true,
      detail: env.email.configured ? `smtp (${env.email.host})` : 'console mode (no emails are sent)',
    };

    const healthy = Object.values(checks).every((check) => check.ok);
    return res.status(healthy ? 200 : 503).json({
      data: {
        status: healthy ? 'ok' : 'degraded',
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        environment: env.nodeEnv,
        version: process.env.npm_package_version ?? '1.0.0',
        checks,
      },
    });
  }),
);

/** Non-secret configuration so the UI can show honest feature availability. */
metaRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const readiness = aiReadiness();
    return sendData(res, {
      ...publicConfig,
      ai: { ...publicConfig.ai, setupHint: readiness.setupHint },
      features: {
        googleAuth: env.google.enabled,
        emailDelivery: env.email.configured,
        documentUpload: true,
        streaming: true,
      },
      uploads: { maxMb: env.uploads.maxMb, accepted: ['pdf', 'txt', 'md', 'csv'] },
    });
  }),
);
