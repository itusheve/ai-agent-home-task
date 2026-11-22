import type { ErrorCode } from '@app/shared';

/** The only error type request paths throw. The error handler turns it into the shared response shape. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const unauthenticated = () =>
  new AppError(401, 'UNAUTHENTICATED', 'You need to log in to continue.');

export const forbidden = (message: string) => new AppError(403, 'FORBIDDEN', message);

export const serviceUnavailable = (message: string) =>
  new AppError(503, 'SERVICE_UNAVAILABLE', message);
