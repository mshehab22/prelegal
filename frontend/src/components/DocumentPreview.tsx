import { memo, type MouseEvent } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

/**
 * The templates use a little HTML: <label> for hints under a heading and
 * <span class="coverpage_link"> (or keyterms_link, orderform_link...) for terms
 * defined on the cover page. In the preview, fillCoverPage and buildCoverPage
 * also wrap each value in <span data-field>.
 * User text is escaped before it reaches here, so rehype-raw only ever sees
 * that HTML, never HTML the user typed.
 *
 * Headings move down one level: the page has its own h1, and the agreement's
 * two titles sit under it.
 */
const components: Components = {
  h1: ({ children }) => <h2 className="nda-title">{children}</h2>,
  h2: ({ children }) => <h3 className="nda-heading">{children}</h3>,
  h3: ({ children }) => <h4 className="nda-subheading">{children}</h4>,
  label: ({ children }) => <span className="nda-hint">{children}</span>,
  // A GFM task-list checkbox, drawn as a box so it prints crisply.
  input: ({ type, checked }) =>
    type === "checkbox" ? (
      <span
        role="img"
        aria-label={checked ? "Selected" : "Not selected"}
        className={`nda-check${checked ? " nda-check-on" : ""}`}
      />
    ) : null,
  // The signature table's corner cell is empty in the template.
  th: ({ children, style }) => (
    <th style={style}>{children ?? <span className="sr-only">Detail</span>}</th>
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

interface DocumentPreviewProps {
  coverPage: string;
  /** Null while a document's Standard Terms are still loading. */
  standardTerms: string | null;
  /** Called with a field's key when the user clicks its value or blank. */
  onFieldClick?: (field: string) => void;
}

/** The agreement: the filled cover page, then the Standard Terms on a new page. */
export function DocumentPreview({ coverPage, standardTerms, onFieldClick }: DocumentPreviewProps) {
  const handleClick = (e: MouseEvent<HTMLElement>) => {
    const field = (e.target as HTMLElement).closest<HTMLElement>("[data-field]")?.dataset.field;
    if (field) onFieldClick?.(field);
  };

  return (
    // Every value can also be changed by typing in the chat, so this click is
    // a shortcut, not the only way in.
    <article className="nda-document" onClick={handleClick}>
      <MarkdownPart markdown={coverPage} />
      <hr />
      {standardTerms === null ? (
        <p className="nda-hint" role="status">
          Loading the Standard Terms…
        </p>
      ) : (
        <MarkdownPart markdown={standardTerms} />
      )}
    </article>
  );
}
