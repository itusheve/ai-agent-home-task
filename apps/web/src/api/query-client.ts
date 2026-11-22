import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isApiError } from './client.ts';

const MAX_RETRIES = 3;

const isRetryable = (error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500);

export const retryTransientErrors = (failureCount: number, error: Error) =>
  isRetryable(error) && failureCount < MAX_RETRIES;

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
