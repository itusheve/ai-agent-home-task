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

export const unauthorized = () =>
  new AppError(401, 'UNAUTHENTICATED', 'You need to log in to continue.');

// Another user's conversation is reported exactly like a missing one (no existence leak).
export const conversationNotFound = () =>
  new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found.');

export const runInProgress = () =>
  new AppError(
    409,
    'RUN_IN_PROGRESS',
    'The agent is still working on your previous message. Please wait for it to finish.',
  );

export const idempotencyKeyReused = () =>
  new AppError(
    422,
    'IDEMPOTENCY_KEY_REUSED',
    'This Idempotency-Key was already used for a different request.',
  );

export const tooManyRequests = (retryAfter: string) =>
  new AppError(429, 'RATE_LIMITED', `Too many requests. Please try again in ${retryAfter}.`);

export const forbidden = (message: string) => new AppError(403, 'FORBIDDEN', message);

export const serviceUnavailable = (message: string) =>
  new AppError(503, 'SERVICE_UNAVAILABLE', message);
