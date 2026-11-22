import { createBrowserRouter, Navigate } from 'react-router';
import { JoinPage, LoginPage } from '../features/auth/AuthPages.tsx';
import { RequireAuth } from '../features/auth/RequireAuth.tsx';
import { AppLayout } from './AppLayout.tsx';
import { ErrorScreen } from './ErrorScreen.tsx';

export const router = createBrowserRouter([
  {
    errorElement: <ErrorScreen />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/join', element: <JoinPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppLayout />,
            children: [
              {
                index: true,
                element: <p className="p-8 text-gray-600">Chat arrives in the next phase.</p>,
              },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
