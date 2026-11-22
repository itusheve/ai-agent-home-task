import { Outlet } from 'react-router';
import { isApiError } from '../../api/client.ts';
import { CenteredMessage } from '../../components/CenteredMessage.tsx';
import { useMe } from './api.ts';

export function RequireAuth() {
  const me = useMe();

  if (me.isSuccess) return <Outlet />;
  if (me.isPending || isApiError(me.error, 'UNAUTHENTICATED')) {
    return <CenteredMessage fullScreen>Loading…</CenteredMessage>;
  }
  return (
    <CenteredMessage fullScreen action={{ label: 'Retry', onClick: () => void me.refetch() }}>
      {me.error.message}
    </CenteredMessage>
  );
}
