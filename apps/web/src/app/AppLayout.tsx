import { Outlet, useNavigate } from 'react-router';
import { useLogout, useMe } from '../features/auth/api.ts';

/** Signed-in shell. The conversation sidebar is added in the chat phase. */
export function AppLayout() {
  const navigate = useNavigate();
  const { data } = useMe();
  const logout = useLogout();

  const onLogout = () => {
    logout.mutate(undefined, { onSettled: () => void navigate('/login', { replace: true }) });
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 text-gray-900">
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <span className="font-semibold">AI Agent</span>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-gray-600">{data?.user.email}</span>
          <button
            type="button"
            onClick={onLogout}
            disabled={logout.isPending}
            className="rounded-md px-3 py-1.5 font-medium hover:bg-gray-100 disabled:opacity-50"
          >
            Log out
          </button>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
