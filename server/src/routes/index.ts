import { Router } from 'express';
import { aiRouter } from './ai.routes';
import { authRouter } from './auth.routes';
import { dashboardRouter } from './dashboard.routes';
import { metaRouter } from './meta.routes';
import { moodsRouter } from './moods.routes';
import { musicRouter } from './music.routes';
import { profileRouter } from './profile.routes';
import { progressRouter } from './progress.routes';
import { quotesRouter } from './quotes.routes';
import { savedMaterialsRouter } from './savedMaterials.routes';
import { studySessionsRouter } from './studySessions.routes';
import { tasksRouter } from './tasks.routes';

/**
 * Final route structure (all JSON, all under /api):
 *
 *   GET    /api/health                          liveness + database check
 *   GET    /api/config                          public, non-secret feature flags
 *
 *   POST   /api/auth/register
 *   POST   /api/auth/login                      rate limited
 *   POST   /api/auth/logout
 *   GET    /api/auth/me
 *   POST   /api/auth/forgot-password            rate limited
 *   POST   /api/auth/reset-password             rate limited
 *   POST   /api/auth/onboarding
 *   GET    /api/auth/google                     (503 with setup steps when unconfigured)
 *   GET    /api/auth/google/callback
 *
 *   GET    /api/profile
 *   PATCH  /api/profile
 *   PATCH  /api/profile/preferences
 *   POST   /api/profile/password                rate limited
 *   GET    /api/profile/export
 *   DELETE /api/profile
 *
 *   GET    /api/dashboard
 *
 *   GET    /api/tasks            POST /api/tasks
 *   GET    /api/tasks/views/upcoming
 *   GET    /api/tasks/:id        PATCH /api/tasks/:id      DELETE /api/tasks/:id
 *
 *   GET    /api/study-sessions   POST /api/study-sessions
 *   GET    /api/study-sessions/active
 *   GET    /api/study-sessions/:id   PATCH /api/study-sessions/:id
 *
 *   GET    /api/moods            POST /api/moods           DELETE /api/moods
 *   GET    /api/moods/catalogue  GET /api/moods/summary    GET /api/moods/latest
 *   DELETE /api/moods/:id
 *
 *   GET    /api/ai/modes         GET /api/ai/status
 *   GET    /api/ai/conversations POST /api/ai/conversations
 *   GET    /api/ai/conversations/:id
 *   PATCH  /api/ai/conversations/:id    DELETE /api/ai/conversations/:id
 *   POST   /api/ai/conversations/:id/messages   (JSON or text/event-stream)
 *   DELETE /api/ai/messages/:id
 *   POST   /api/ai/upload                       (PDF/TXT/MD/CSV)
 *
 *   GET    /api/saved-materials  POST /api/saved-materials
 *   GET    /api/saved-materials/:id  PATCH /api/saved-materials/:id  DELETE /api/saved-materials/:id
 *
 *   GET    /api/music/tracks     GET /api/music/tracks/:id
 *   GET    /api/music/presets    GET /api/music/presets/:id
 *   GET    /api/music/favourites POST /api/music/favourites  DELETE /api/music/favourites/:trackId
 *   GET    /api/music/recent     POST /api/music/plays       GET /api/music/info
 *
 *   GET    /api/quotes/daily     GET /api/quotes            GET /api/quotes/categories
 *   GET    /api/quotes/favourites  POST /api/quotes/favourites  DELETE /api/quotes/favourites/:quoteId
 *
 *   GET    /api/progress         GET /api/progress/goals
 *   POST   /api/progress/goals   PATCH /api/progress/goals/:id   DELETE /api/progress/goals/:id
 */
export const apiRouter = Router();

apiRouter.use('/', metaRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/tasks', tasksRouter);
apiRouter.use('/study-sessions', studySessionsRouter);
apiRouter.use('/moods', moodsRouter);
apiRouter.use('/ai', aiRouter);
apiRouter.use('/saved-materials', savedMaterialsRouter);
apiRouter.use('/music', musicRouter);
apiRouter.use('/quotes', quotesRouter);
apiRouter.use('/progress', progressRouter);
