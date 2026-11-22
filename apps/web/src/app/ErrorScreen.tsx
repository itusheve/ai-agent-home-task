import { FullScreenMessage } from '../components/FullScreenMessage.tsx';

/** Last-resort boundary for unexpected render errors (wired as the router's errorElement). */
export function ErrorScreen() {
  return (
    <FullScreenMessage>
      <p>Something went wrong.</p>
      <button
        type="button"
        className="mt-3 underline"
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload
      </button>
    </FullScreenMessage>
  );
}
