import { Request, Response, NextFunction } from 'express';

/**
 * Strips MongoDB operator injection vectors from request input.
 *
 * Express parses `?status[$ne]=X` into `{ status: { $ne: 'X' } }`, and several
 * routes pass `req.query` values straight into a Mongoose filter. Without this
 * an unauthenticated-shaped query could smuggle operators ($ne, $gt, $regex,
 * $where, ...) into the filter and bypass the intended equality match — e.g.
 * `?status[$ne]=NOPE` returns every document instead of none.
 *
 * Any key beginning with `$` is dropped. Keys containing `.` are dropped too,
 * since dotted keys reach into subdocuments. Values are recursed so nested
 * bodies are cleaned as well.
 */
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
        continue;
      }
      value[key] = sanitizeValue(value[key]);
    }
  }
  return value;
}

/**
 * Mutates in place rather than reassigning, because `req.query` is a getter on
 * some Express/Node combinations and reassignment would be silently dropped.
 */
export const sanitizeRequest = (req: Request, _res: Response, next: NextFunction): void => {
  sanitizeValue(req.query);
  sanitizeValue(req.body);
  sanitizeValue(req.params);
  next();
};

/**
 * Escapes regular-expression metacharacters so a user-supplied search term is
 * matched literally. Without this, `?search=(((` makes Mongo throw on an
 * invalid pattern, and a term like `.*` scans the whole collection.
 */
export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Coerces a query parameter to a trimmed string, or undefined when it is absent
 * or not a primitive. Use for values that flow into a database filter so an
 * array (`?status=A&status=B`) cannot reach Mongo as `$in`-like input.
 */
export const queryString = (value: unknown): string | undefined => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return undefined;
};

/**
 * Pagination parsers that are NaN-safe.
 *
 * `Math.max(1, parseInt('abc', 10))` evaluates to NaN, which previously reached
 * Mongoose as `.skip(NaN)` / `.limit(NaN)`. These fall back to the default when
 * the input is not a finite number.
 */
export const parsePage = (value: unknown, fallback = 1): number => {
  const parsed = Number.parseInt(queryString(value) ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
};

export const parseLimit = (value: unknown, fallback = 20, max = 100): number => {
  const parsed = Number.parseInt(queryString(value) ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
};

/**
 * Parses a date query param, returning undefined for absent or unparseable
 * input. An `Invalid Date` reaching a Mongo range filter throws a CastError.
 */
export const parseDate = (value: unknown): Date | undefined => {
  const raw = queryString(value);
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
};
