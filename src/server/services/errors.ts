import type { z } from 'zod';

export type ServiceErrorCode =
  'validation' | 'conflict' | 'not_found' | 'unauthenticated' | 'rate_limited';

/**
 * An expected failure of a service operation. Its message is safe to show to the user.
 * Anything else thrown by a service is a bug and is reported as a generic error.
 */
export class ServiceError extends Error {
  constructor(
    readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

/** Per input field (by its name), the first message it failed with. */
export type FieldErrors = Readonly<Record<string, string>>;

export class ValidationError extends ServiceError {
  /** When the failure is a field's, which: a form can show each message beside its field. */
  readonly fieldErrors?: FieldErrors;

  constructor(message: string, fieldErrors?: FieldErrors) {
    super('validation', message);
    if (fieldErrors) this.fieldErrors = fieldErrors;
  }
}

export class ConflictError extends ServiceError {
  constructor(message: string) {
    super('conflict', message);
  }
}

export class NotFoundError extends ServiceError {
  constructor(message: string) {
    super('not_found', message);
  }
}

/** Missing or invalid credentials or session. */
export class UnauthenticatedError extends ServiceError {
  constructor(message: string) {
    super('unauthenticated', message);
  }
}

/** Too many failed attempts: try again later. */
export class RateLimitedError extends ServiceError {
  constructor(message: string) {
    super('rate_limited', message);
  }
}

/** Validates untrusted input at the service boundary. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const { issues } = result.error;
    const message = issues.map((issue) => issue.message).join('; ');
    const fieldErrors: Record<string, string> = {};
    for (const { path, message: fieldMessage } of issues) {
      const field = path[0];
      if (typeof field === 'string' && !(field in fieldErrors)) fieldErrors[field] = fieldMessage;
    }
    throw new ValidationError(
      message,
      Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    );
  }
  return result.data;
}

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';

/** True when a Postgres error is a unique-constraint violation (optionally on a named constraint). */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const pgError = error as { code?: string; constraint?: string };
  return (
    pgError.code === UNIQUE_VIOLATION &&
    (constraint === undefined || pgError.constraint === constraint)
  );
}

/** True when a Postgres error is a foreign-key violation: a row still referenced, or a missing one. */
export function isForeignKeyViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  return (error as { code?: string }).code === FOREIGN_KEY_VIOLATION;
}
