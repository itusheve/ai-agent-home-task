import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isApiError } from './client.ts';

const MAX_RETRIES = 3;

// Retry only what can succeed on another attempt (network errors, 5xx, an instance restarting).
// 4xx are final: retrying a 404 or 422 would only delay the error.
const isRetryable = (error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500);

/** Retry policy for queries, and for mutations that are idempotent (they carry an Idempotency-Key). */
export const retryTransientErrors = (failureCount: number, error: Error) =>
  isRetryable(error) && failureCount < MAX_RETRIES;

/** `onUnauthenticated` runs whenever any request finds the session missing or expired. */
export function createQueryClient(onUnauthenticated: () => void) {
  const handleError = (error: unknown) => {
    if (isApiError(error, 'UNAUTHENTICATED')) onUnauthenticated();
  };

  return new QueryClient({
    queryCache: new QueryCache({ onError: handleError }),
    mutationCache: new MutationCache({ onError: handleError }),
    defaultOptions: {
      queries: {
        retry: retryTransientErrors,
        refetchOnWindowFocus: false,
      },
    },
  });
}
