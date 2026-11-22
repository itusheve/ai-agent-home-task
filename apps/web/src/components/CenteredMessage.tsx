import type { ReactNode } from 'react';
import { Link } from 'react-router';

type Action = { label: string; onClick: () => void } | { label: string; to: string };

interface CenteredMessageProps {
  children: ReactNode;
  action?: Action;
  fullScreen?: boolean;
}

const actionClass = 'font-medium text-gray-900 underline';

export function CenteredMessage({ children, action, fullScreen = false }: CenteredMessageProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 px-4 text-center text-sm text-gray-600 ${
        fullScreen ? 'min-h-screen bg-gray-50' : 'h-full'
      }`}
    >
      <p>{children}</p>
      {action &&
        ('to' in action ? (
          <Link to={action.to} className={actionClass}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={actionClass}>
            {action.label}
          </button>
        ))}
    </div>
  );
}
