import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ExternalLink } from '../../components/ExternalLink.tsx';

// Model output is untrusted: react-markdown renders no raw HTML (no rehype-raw) and its default
// URL transform drops javascript: and similar schemes; ExternalLink allows only http(s).
const components: Components = {
  a: ({ href, children }) => <ExternalLink href={href}>{children}</ExternalLink>,
};

export function AssistantMarkdown({ content }: { content: string }) {
  return (
    <div className="space-y-2 [&_li]:ml-5 [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-gray-100 [&_pre]:p-2 [&_table]:text-left [&_td]:pr-3 [&_th]:pr-3 [&_ul]:list-disc">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </Markdown>
    </div>
  );
}
