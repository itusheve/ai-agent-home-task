import { type ErrorCode, errorResponseSchema } from '@app/shared';
import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR',
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const isApiError = (error: unknown, code?: ApiError['code']): error is ApiError =>
  error instanceof ApiError && (code === undefined || error.code === code);

interface ApiFetchOptions<T> {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  schema: z.ZodType<T>;
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = errorResponseSchema.safeParse(await response.json().catch(() => null));
  if (parsed.success) {
    return new ApiError(response.status, parsed.data.error.code, parsed.data.error.message);
  }
  return new ApiError(
    response.status,
    'INTERNAL_ERROR',
    'The server could not be reached properly.',
  );
}

export async function apiFetch<T>(
  path: string,
  { method = 'GET', body, headers = {}, schema }: ApiFetchOptions<T>,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Network error. Check your connection and try again.');
  }

  if (!response.ok) throw await toApiError(response);
  return schema.parse(await response.json().catch(() => null));
}
