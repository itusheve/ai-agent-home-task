const AUTH_PATHS = ['/login', '/join'];

export const isAuthPath = (pathname: string) => AUTH_PATHS.includes(pathname);

export function safeNextPath(next: string | null): string {
  if (!next?.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return isAuthPath(new URL(next, window.location.origin).pathname) ? '/' : next;
}

export const loginPathFor = (currentPath: string) =>
  `/login?next=${encodeURIComponent(currentPath)}`;
