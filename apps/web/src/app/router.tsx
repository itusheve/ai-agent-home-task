import { createBrowserRouter, Navigate } from 'react-router';
import { JoinPage, LoginPage } from '../features/auth/AuthPages.tsx';
import { RequireAuth } from '../features/auth/RequireAuth.tsx';
import { ConversationPage } from '../features/chat/ConversationPage.tsx';
import { HomePage } from '../features/chat/HomePage.tsx';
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
              { index: true, element: <HomePage /> },
              { path: '/c/:conversationId', element: <ConversationPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
