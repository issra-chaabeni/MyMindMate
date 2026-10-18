import type { NextFunction, Request, Response } from 'express';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface FieldIssue {
  field: string;
  message: string;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(status: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, AppError);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);

export const validationError = (issues: FieldIssue[], message = 'Please check the highlighted fields.') =>
  new AppError(422, 'VALIDATION_ERROR', message, { issues });

export const unauthorized = (message = 'You need to sign in to continue.') =>
  new AppError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'You do not have access to this resource.') =>
  new AppError(403, 'FORBIDDEN', message);

export const notFound = (message = 'We could not find what you were looking for.') =>
  new AppError(404, 'NOT_FOUND', message);

export const conflict = (message: string, details?: unknown) => new AppError(409, 'CONFLICT', message, details);

export const tooLarge = (message: string, details?: unknown) =>
  new AppError(413, 'PAYLOAD_TOO_LARGE', message, details);

export const unsupportedMedia = (message: string, details?: unknown) =>
  new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', message, details);

export const aiUnavailable = (message: string, details?: unknown) =>
  new AppError(503, 'AI_UNAVAILABLE', message, details);

// ---------------------------------------------------------------------------
// Response envelope
// ---------------------------------------------------------------------------

export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/** Successful responses are always `{ data: ... }`. */
export function sendData<T>(res: Response, data: T, status = 200) {
  return res.status(status).json({ data });
}

/** Paginated responses also carry a `meta` block. */
export function sendPage<T>(res: Response, page: Paginated<T>, status = 200) {
  return res.status(status).json({
    data: page.items,
    meta: { total: page.total, limit: page.limit, offset: page.offset },
  });
}

/** Errors are always `{ error: { code, message, details? } }`. */
export function sendError(res: Response, error: AppError) {
  return res.status(error.status).json({
    error: {
      code: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    },
  });
}

/** Wraps an async route handler so rejections reach the error middleware. */
export function asyncHandler<T extends Request = Request>(
  handler: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as T, res, next)).catch(next);
  };
}
