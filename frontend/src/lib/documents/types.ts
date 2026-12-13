/**
 * The documents Prelegal can draft, as described in backend/app/documents.json
 * (read at build time by loadDocuments.ts). The Mutual NDA (NDA_ID) is special: its
 * values and cover page live in lib/nda. Every other document is a flat set
 * of text fields shown on a generated cover page.
 */

export interface FieldDef {
  key: string;
  label: string;
  /** The cover page section it appears under, e.g. "Key Terms". */
  section: string;
  hint: string;
  kind?: "text" | "date";
  required?: boolean;
}

export interface DocumentDef {
  id: string;
  name: string;
  description: string;
  filename: string;
  standardUrl: string;
  /** The assistant's first question after switching to this document. */
  intro: string;
  /** The two party fields, in signature-block order. */
  parties: string[];
  fields: FieldDef[];
}

/** A generic document's values, keyed by field key. */
export type FieldValues = Record<string, string>;

export const NDA_ID = "mutual-nda";

export const requiredFields = (doc: DocumentDef) => doc.fields.filter((f) => f.required);

export const countFilledFields = (doc: DocumentDef, values: FieldValues) =>
  requiredFields(doc).filter((f) => values[f.key]?.trim()).length;
