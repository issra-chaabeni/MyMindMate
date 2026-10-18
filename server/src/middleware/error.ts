import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError, notFound, sendError, type FieldIssue } from '../lib/errors';
import { logger } from '../lib/logger';

interface PrismaLikeError {
  code?: string;
  meta?: { target?: string[] | string };
}

/** Maps known Prisma error codes onto the API's error vocabulary. */
function fromPrisma(error: PrismaLikeError): AppError | null {
  switch (error.code) {
    case 'P2002': {
      const target = Array.isArray(error.meta?.target) ? error.meta?.target.join(', ') : error.meta?.target;
      return new AppError(409, 'CONFLICT', `That value is already in use${target ? ` (${target})` : ''}.`);
    }
    case 'P2025':
      return notFound('That record no longer exists.');
    case 'P2003':
      return new AppError(400, 'BAD_REQUEST', 'A referenced record does not exist.');
    case 'P1001':
    case 'P1002':
    case 'P1017':
      return new AppError(503, 'INTERNAL_ERROR', 'The database is temporarily unavailable. Please try again.');
    default:
      return null;
  }
}

function toAppError(error: unknown): { appError: AppError; unexpected: boolean } {
  if (error instanceof AppError) return { appError: error, unexpected: false };

  if (error instanceof ZodError) {
    const issues: FieldIssue[] = error.issues.map((issue) => ({
      field: issue.path.join('.') || 'request',
      message: issue.message,
    }));
    return {
      appError: new AppError(422, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { issues }),
      unexpected: false,
    };
  }

  if (error instanceof MulterError) {
    return {
      appError:
        error.code === 'LIMIT_FILE_SIZE'
          ? new AppError(413, 'PAYLOAD_TOO_LARGE', `That file is larger than the ${env.uploads.maxMb} MB limit.`)
          : new AppError(400, 'BAD_REQUEST', `The upload could not be read (${error.code}).`),
      unexpected: false,
    };
  }

  if (error instanceof SyntaxError && 'body' in error) {
    return { appError: new AppError(400, 'BAD_REQUEST', 'The request body was not valid JSON.'), unexpected: false };
  }

  const prismaMapped = fromPrisma(error as PrismaLikeError);
  if (prismaMapped) return { appError: prismaMapped, unexpected: false };

  return {
    appError: new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.'),
    unexpected: true,
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(notFound(`No API route matches ${req.method} ${req.path}.`));
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  const { appError, unexpected } = toAppError(error);

  const context = {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    status: appError.status,
    code: appError.code,
    userId: req.auth?.user.id,
  };

  if (unexpected) {
    logger.error('unhandled error', {
      ...context,
      error: error instanceof Error ? error : new Error(String(error)),
    });
  } else if (appError.status >= 400) {
    logger.warn('request rejected', context);
  }

  // Never leak stack traces or internal details to clients.
  sendError(res, appError);
}
