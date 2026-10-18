import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../lib/logger';

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.get('x-request-id');
  req.requestId = incoming && incoming.length <= 64 ? incoming : crypto.randomUUID();
  req.startTime = Date.now();
  res.setHeader('x-request-id', req.requestId);

  res.on('finish', () => {
    // Bodies are never logged: they can contain private notes and study material.
    logger.request({
      method: req.method,
      path: req.originalUrl.split('?')[0] ?? req.path,
      status: res.statusCode,
      durationMs: Date.now() - (req.startTime ?? Date.now()),
      userId: req.auth?.user.id,
    });
  });

  next();
}
