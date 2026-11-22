import { NavLink, useNavigate } from 'react-router';
import { useLogout, useMe } from '../features/auth/api.ts';
import { useConversations } from '../features/chat/api.ts';

export function Sidebar() {
  const navigate = useNavigate();
  const me = useMe();
  const conversations = useConversations();
  const logout = useLogout();

  const onLogout = () => {
    logout.mutate(undefined, { onSettled: () => void navigate('/login', { replace: true }) });
  };

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-gray-200 bg-gray-100">
      <div className="p-3">
        <button
          type="button"
          onClick={() => void navigate('/')}
          className="w-full rounded-lg bg-white px-3 py-2 text-left text-sm font-medium ring-1 ring-gray-200 hover:bg-gray-50"
        >
          + New chat
        </button>
      </div>

      <nav aria-label="Conversations" className="flex-1 overflow-y-auto px-2">
        {conversations.isPending && <p className="px-2 text-xs text-gray-500">Loading…</p>}
        {conversations.isError && (
          <button
            type="button"
            onClick={() => void conversations.refetch()}
            className="px-2 text-xs text-red-600 underline"
          >
            Couldn't load conversations. Retry
          </button>
        )}
        {conversations.data?.conversations.length === 0 && (
          <p className="px-2 text-xs text-gray-500">No conversations yet.</p>
        )}
        <ul className="space-y-0.5">
          {conversations.data?.conversations.map((conversation) => (
            <li key={conversation.id}>
              <NavLink
                to={`/c/${conversation.id}`}
                className={({ isActive }) =>
                  `block truncate rounded-md px-2 py-1.5 text-sm ${
                    isActive ? 'bg-gray-200 font-medium' : 'hover:bg-gray-200/60'
                  } ${conversation.title ? '' : 'text-gray-500 italic'}`
                }
              >
                {conversation.title ?? 'New chat'}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center justify-between gap-2 border-t border-gray-200 p-3 text-sm">
        <span className="truncate text-gray-600" title={me.data?.user.email}>
          {me.data?.user.email}
        </span>
        <button
          type="button"
          onClick={onLogout}
          disabled={logout.isPending}
          className="shrink-0 rounded-md px-2 py-1 font-medium hover:bg-gray-200 disabled:opacity-50"
        >
          Log out
        </button>
      </div>
    </aside>
  );
}
