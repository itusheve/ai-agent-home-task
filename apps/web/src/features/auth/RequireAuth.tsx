import { Outlet } from 'react-router';
import { isApiError } from '../../api/client.ts';
import { FullScreenMessage } from '../../components/FullScreenMessage.tsx';
import { useMe } from './api.ts';

/** Protected layout: renders child routes only for a logged-in user. */
export function RequireAuth() {
  const me = useMe();

  if (me.isSuccess) return <Outlet />;
  // A 401 is handled globally (redirect to /login); keep showing the loader meanwhile.
  if (me.isPending || isApiError(me.error, 'UNAUTHENTICATED')) {
    return <FullScreenMessage>Loading…</FullScreenMessage>;
  }
  return (
    <FullScreenMessage>
      <p>{me.error.message}</p>
      <button type="button" className="mt-3 underline" onClick={() => void me.refetch()}>
        Retry
      </button>
    </FullScreenMessage>
  );
}
