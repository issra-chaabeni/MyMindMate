import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { validationError, type FieldIssue } from '../lib/errors';

export interface ValidationSchemas {
  body?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  params?: z.ZodTypeAny;
}

function issuesFrom(error: z.ZodError, source: string): FieldIssue[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : source;
    // Field names are read from the client's own input path, never from user data values.
    return { field: path, message: issue.message };
  });
}

/**
 * Validates and *replaces* request input with the parsed result, so handlers
 * only ever see coerced, trimmed and whitelisted values.
 *
 * Validated values are stored on `req.validated` rather than assigned back onto
 * `req.body` / `req.query`, which Express 5 exposes as getter-only properties.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const issues: FieldIssue[] = [];
    const validated: NonNullable<Request['validated']> = {};

    for (const source of ['body', 'query', 'params'] as const) {
      const schema = schemas[source];
      const raw = source === 'body' ? req.body : source === 'query' ? req.query : req.params;
      if (!schema) {
        validated[source] = raw;
        continue;
      }
      const result = schema.safeParse(raw);
      if (result.success) {
        validated[source] = result.data;
      } else {
        issues.push(...issuesFrom(result.error, source));
      }
    }

    if (issues.length > 0) {
      next(validationError(issues));
      return;
    }

    req.validated = validated;
    next();
  };
}

// ---------------------------------------------------------------------------
// Reusable schema fragments
// ---------------------------------------------------------------------------

export const idParam = z.object({
  id: z.string().min(1, 'A record id is required.').max(64),
});

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});

export const cuidLike = z.string().min(1).max(64);

function toDate(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return value;
  if (value instanceof Date) return value;
  if (typeof value === 'string') return new Date(value);
  return value;
}

/** Accepts ISO date-time strings or date-only strings and yields a Date. */
export const dateInput = z.preprocess(toDate, z.date({ error: 'Please provide a valid date.' }));

/** Same as dateInput but also accepts null/empty to clear an optional date. */
export const optionalDateInput = z.preprocess(
  (value) => (value === '' || value === null ? null : toDate(value)),
  z.union([z.date({ error: 'Please provide a valid date.' }), z.null()]).optional(),
);

/** Trims and rejects whitespace-only strings. */
export const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

export const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .optional()
    .transform((value) => (value === '' ? undefined : value));
