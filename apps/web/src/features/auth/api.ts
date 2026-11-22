import { type Credentials, meResponseSchema } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiFetch } from '../../api/client.ts';

const meQueryKey = ['me'] as const;
const ignoreBody = z.unknown();

export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => apiFetch('/api/me', { schema: meResponseSchema }),
    retry: false,
  });
}

/** Join (which also signs in) or log in; both refresh the cached current user on success. */
export function useCredentialsMutation(mode: 'join' | 'login') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (credentials: Credentials) =>
      mode === 'join'
        ? apiFetch('/api/auth/sign-up/email', {
            method: 'POST',
            // Better Auth requires a display name; the app identifies users by email only.
            body: { ...credentials, name: credentials.email },
            schema: ignoreBody,
          })
        : apiFetch('/api/auth/sign-in/email', {
            method: 'POST',
            body: credentials,
            schema: ignoreBody,
          }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meQueryKey }),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch('/api/auth/sign-out', { method: 'POST', body: {}, schema: ignoreBody }),
    // Drop every cached user-specific response, even if the request failed.
    onSettled: () => {
      queryClient.clear();
    },
  });
}
