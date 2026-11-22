import type { ReactNode } from 'react';

const isHttpUrl = (href: string | undefined): href is string =>
  !!href && /^https?:\/\//i.test(href);

/** Links from model output or search results: http(s) only, new tab, no opener or referrer. */
export function ExternalLink({
  href,
  children,
}: {
  href: string | undefined;
  children: ReactNode;
}) {
  if (!isHttpUrl(href)) return <span>{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-700 underline underline-offset-2 hover:text-blue-900"
    >
      {children}
    </a>
  );
}
