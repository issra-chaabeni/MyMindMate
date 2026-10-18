import cookieParser from 'cookie-parser';
import compression from 'compression';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { attachUser } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { requestContext } from './middleware/requestLogger';
import { apiLimiter, originGuard } from './middleware/security';
import { apiRouter } from './routes';

/**
 * Builds the Express application. Kept separate from index.ts so the test suite
 * can import an app without opening a port.
 */
export function createApp(): Express {
  const app = express();

  // Behind a reverse proxy (Render, Fly, Railway, Nginx) this makes req.ip and
  // secure cookies behave correctly. Only one hop is trusted.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // The API only returns JSON; the client is responsible for its own CSP.
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  app.use(
    cors({
      // Credentials are required because auth uses httpOnly cookies.
      origin: env.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['content-type', 'x-request-id'],
      exposedHeaders: ['x-request-id'],
      maxAge: 600,
    }),
  );

  app.use(compression());
  app.use(requestContext);
  // 1 MB is plenty for JSON bodies; uploads use multipart with their own limit.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use(originGuard);
  app.use(attachUser);

  app.get('/', (_req, res) => {
    res.json({
      data: {
        name: 'MindMate AI',
        tagline: 'Your pace. Your space. Your progress.',
        api: '/api',
        health: '/api/health',
      },
    });
  });

  app.use('/api', apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
