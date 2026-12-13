import type { DocumentDef } from "./types";

const cache = new Map<string, Promise<string>>();

/**
 * Fetches a document's Standard Terms from /templates (copied there by
 * scripts/copy-templates.mjs). Each file is fetched once; a failed fetch is
 * forgotten so the next attempt tries again.
 */
export function loadTerms(doc: DocumentDef): Promise<string> {
  let terms = cache.get(doc.id);
  if (!terms) {
    terms = fetch(`/templates/${doc.filename}`).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    });
    terms.catch(() => cache.delete(doc.id));
    cache.set(doc.id, terms);
  }
  return terms;
}
