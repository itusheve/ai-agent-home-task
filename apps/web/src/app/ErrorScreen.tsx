import { CenteredMessage } from '../components/CenteredMessage.tsx';

export function ErrorScreen() {
  return (
    <CenteredMessage
      fullScreen
      action={{
        label: 'Reload',
        onClick: () => {
          window.location.reload();
        },
      }}
    >
      Something went wrong.
    </CenteredMessage>
  );
}

export function NotFoundScreen() {
  return (
    <CenteredMessage fullScreen action={{ label: 'Go to your chats', to: '/' }}>
      Page not found.
    </CenteredMessage>
  );
}
