import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// Headings would be too loud inside a chat bubble: show them as bold lines.
const Heading = ({ children }: { children?: React.ReactNode }) => <p className="font-semibold text-navy">{children}</p>;

const components: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
};

/**
 * An assistant message as Markdown (bold, lists, links, code). Raw HTML is not
 * rendered (react-markdown's default), so model output cannot inject markup.
 */
export default function ChatMarkdown({ children }: { children: string }) {
  return (
    <div className="chat-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
