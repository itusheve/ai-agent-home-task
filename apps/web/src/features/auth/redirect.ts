const AUTH_PATHS = ['/login', '/join'];

export const isAuthPath = (pathname: string) => AUTH_PATHS.includes(pathname);

/** Only same-app paths are allowed as a post-login destination (no open redirects). */
export function safeNextPath(next: string | null): string {
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return isAuthPath(new URL(next, window.location.origin).pathname) ? '/' : next;
}

export const loginPathFor = (currentPath: string) =>
  `/login?next=${encodeURIComponent(currentPath)}`;
