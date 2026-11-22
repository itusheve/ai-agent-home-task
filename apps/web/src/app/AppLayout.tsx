import { Outlet } from 'react-router';
import { Sidebar } from './Sidebar.tsx';

/** Signed-in shell: conversation sidebar + the selected conversation (or the empty state). */
export function AppLayout() {
  return (
    <div className="flex h-screen bg-gray-50 text-gray-900">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
