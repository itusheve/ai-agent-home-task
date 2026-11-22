import { type Credentials, credentialsSchema } from '@app/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { useCredentialsMutation } from './api.ts';
import { safeNextPath } from './redirect.ts';

interface AuthFormProps {
  mode: 'join' | 'login';
  title: string;
  submitLabel: string;
  footer: ReactNode;
}

/** Shared by the join and login pages: same fields, same validation schema as the server. */
export function AuthForm({ mode, title, submitLabel, footer }: AuthFormProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mutation = useCredentialsMutation(mode);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credentials>({ resolver: zodResolver(credentialsSchema) });

  const onSubmit = handleSubmit((credentials) => {
    mutation.mutate(credentials, {
      onSuccess: () => void navigate(safeNextPath(searchParams.get('next')), { replace: true }),
    });
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <form
        onSubmit={(event) => void onSubmit(event)}
        noValidate
        className="w-full max-w-sm space-y-4 rounded-xl bg-white p-8 shadow-sm ring-1 ring-gray-200"
      >
        <h1 className="text-xl font-semibold text-gray-900">{title}</h1>

        <Field label="Email" error={errors.email?.message}>
          <input type="email" autoComplete="email" className={inputClass} {...register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <input
            type="password"
            autoComplete={mode === 'join' ? 'new-password' : 'current-password'}
            className={inputClass}
            {...register('password')}
          />
        </Field>

        {mutation.error && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {mutation.error.message}
          </p>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="w-full rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {mutation.isPending ? 'Please wait…' : submitLabel}
        </button>

        <p className="text-center text-sm text-gray-600">{footer}</p>
      </form>
    </main>
  );
}

const inputClass =
  'mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none';

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {children}
      {error && <span className="mt-1 block text-xs font-normal text-red-600">{error}</span>}
    </label>
  );
}
