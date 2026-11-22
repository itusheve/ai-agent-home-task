const UNIQUE_VIOLATION = '23505';

interface PgError {
  code?: unknown;
  constraint?: unknown;
}

export function isUniqueViolation(error: unknown, constraint: string): boolean {
  for (let current: unknown = error; current instanceof Error; current = current.cause) {
    const pgError = current as PgError;
    if (pgError.code === UNIQUE_VIOLATION && pgError.constraint === constraint) return true;
  }
  return false;
}
