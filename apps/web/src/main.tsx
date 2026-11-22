import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { createQueryClient } from './api/query-client.ts';
import { router } from './app/router.tsx';
import { isAuthPath, loginPathFor } from './features/auth/redirect.ts';
import './index.css';

// Session missing/expired anywhere in the app: drop cached user data and go to login,
// remembering where the user was.
const queryClient = createQueryClient(() => {
  queryClient.clear();
  const { pathname, search } = router.state.location;
  if (!isAuthPath(pathname))
    void router.navigate(loginPathFor(pathname + search), { replace: true });
});

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
