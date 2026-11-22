import type { RunErrorCode } from '@app/shared';
import { APICallError, RetryError } from 'ai';

export interface RunFailure {
  code: RunErrorCode;
  /** Safe to show to the user: never contains provider messages, keys or stack traces. */
  message: string;
}

/** The model kept calling tools until the step limit without producing an answer. */
export class StepLimitError extends Error {
  constructor() {
    super('Agent reached the step limit without a final answer');
    this.name = 'StepLimitError';
  }
}

const FAILURES = {
  MODEL_ERROR: 'The AI model failed to respond. Please try again.',
  RATE_LIMITED: 'The AI model is receiving too many requests right now. Please try again shortly.',
  TIMEOUT: 'The agent took too long to respond and was stopped.',
  STEP_LIMIT: 'The agent could not finish within its step limit. Try a more specific request.',
  INTERRUPTED: 'This run was interrupted by a server restart. Please try again.',
} satisfies Record<RunErrorCode, string>;

export const runFailure = (code: RunErrorCode): RunFailure => ({ code, message: FAILURES[code] });

// Abort timeouts surface as a DOMException, which isn't always `instanceof Error` (other realms),
// so match on the name.
const isTimeout = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'name' in error &&
  (error.name === 'TimeoutError' || error.name === 'AbortError');

/** Maps any agent error to a stable code and a user-safe message (the one place this happens). */
export function classifyAgentError(error: unknown): RunFailure {
  if (error instanceof StepLimitError) return runFailure('STEP_LIMIT');
  if (isTimeout(error)) return runFailure('TIMEOUT');
  const apiError = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(apiError) && apiError.statusCode === 429) {
    return runFailure('RATE_LIMITED');
  }
  if (isTimeout(apiError)) return runFailure('TIMEOUT');
  return runFailure('MODEL_ERROR');
}
