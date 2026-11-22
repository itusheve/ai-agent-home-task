const UNIQUE_VIOLATION = '23505';

interface PgError {
  code?: unknown;
  constraint?: unknown;
}

/** True if `error` (or a wrapped cause, as Drizzle wraps driver errors) violates the named unique index. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    const pgError = current as PgError;
    if (pgError.code === UNIQUE_VIOLATION && pgError.constraint === constraint) return true;
  }
  return false;
}
