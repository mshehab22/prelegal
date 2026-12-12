import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

/**
 * The templates use a little HTML: <label> for hints under a heading and
 * <span class="coverpage_link"> for terms defined on the cover page.
 * User text is escaped before it reaches here, so rehype-raw only ever sees
 * the template's own HTML.
 *
 * Headings move down one level: the page has its own h1, and the agreement's
 * two titles sit under it.
 */
const components: Components = {
  h1: ({ children }) => <h2 className="nda-title">{children}</h2>,
  h2: ({ children }) => <h3 className="nda-heading">{children}</h3>,
  h3: ({ children }) => <h4 className="nda-subheading">{children}</h4>,
  label: ({ children }) => (
    <span className="block text-sm italic text-zinc-500">{children}</span>
  ),
  span: ({ className, children }) =>
    className === "coverpage_link" ? (
      <span className="font-semibold">{children}</span>
    ) : (
      <span className={className}>{children}</span>
    ),
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
};

/**
 * Renders one part of the agreement. Memoised so the Standard Terms, which
 * never change, are not parsed again on every keystroke.
 */
const MarkdownPart = memo(function MarkdownPart({ markdown }: { markdown: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]} components={components}>
      {markdown}
    </ReactMarkdown>
  );
});

/** The agreement: the filled cover page, then the Standard Terms on a new page. */
export function NdaPreview({ coverPage, standardTerms }: { coverPage: string; standardTerms: string }) {
  return (
    <article className="nda-document">
      <MarkdownPart markdown={coverPage} />
      <hr />
      <MarkdownPart markdown={standardTerms} />
    </article>
  );
}
