import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Renders CMS markdown. Raw HTML is not rendered (react-markdown default), preventing XSS. */
export function Markdown({ children }: { children: string }) {
  return <div className="prose-winnet"><ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown></div>;
}
