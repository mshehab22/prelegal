import type { FieldKey, NdaFormValues, NdaTemplates, Party } from "./types";

/** Options for {@link fillCoverPage}. */
export interface FillOptions {
  /**
   * Wrap each value the user supplies, and each blank still open, in a
   * <span data-field="..."> so the preview can highlight it and link it back
   * to its form field. Off for the download.
   */
  highlight?: boolean;
}

/**
 * Fills the Common Paper Mutual NDA cover page with the user's answers.
 *
 * The cover page is Markdown with bracketed blanks ("[Fill in state]"),
 * checkbox choices and a signature table. Every blank is matched exactly,
 * filled or not, and a missing match throws: if the template in the dataset
 * ever changes, this fails loudly instead of producing an NDA with a blank
 * left in. A field the user leaves empty keeps the template's own
 * placeholder, so the preview shows what is still to be filled in.
 */
export function fillCoverPage(
  template: string,
  values: NdaFormValues,
  { highlight = false }: FillOptions = {},
): string {
  let doc = template;
  // Each blank is first swapped for a token and filled at the end, so text the
  // user typed is never searched for a later blank.
  const fills: string[] = [];

  /** Replaces the one match of `pattern`; `fill` gets the matched text. */
  const replace = (pattern: string | RegExp, fill: (match: string) => string) => {
    const match = typeof pattern === "string" ? (doc.includes(pattern) ? pattern : null) : pattern.exec(doc)?.[0];
    if (match == null) {
      throw new Error(`Mutual NDA cover page is missing expected text: ${pattern}`);
    }
    doc = doc.replace(pattern, `\u0000${fills.push(fill(match)) - 1}\u0000`);
  };

  /** Marks a value (or an open blank) for the preview. */
  const mark = (field: FieldKey, text: string, filled: boolean) =>
    highlight
      ? `<span class="${filled ? "nda-filled" : "nda-blank"}" data-field="${field}">${text}</span>`
      : text;

  /** A blank holding user text, or its placeholder when the text is empty. */
  const blank = (pattern: string | RegExp, field: FieldKey, value: string, format = escapeMarkdown) => {
    const text = value.trim();
    replace(pattern, (placeholder) => (text ? mark(field, format(text), true) : mark(field, placeholder, false)));
  };

  blank(/^\[Evaluating whether .*\]$/m, "purpose", values.purpose, paragraph);
  blank("[Today’s date]", "effectiveDate", values.effectiveDate, formatDate);

  const term = values.mndaTerm;
  replace(
    /^- \[[ x]\] +Expires .* from Effective Date\.$/m,
    () =>
      checkbox(term.kind === "expires") +
      `Expires ${mark("mndaTerm", years(term.years), true)} from Effective Date.`,
  );
  replace(
    /^- \[[ x]\] +Continues until terminated/m,
    () => checkbox(term.kind === "untilTerminated") + "Continues until terminated",
  );

  const conf = values.confidentialityTerm;
  replace(
    /^- \[[ x]\] +\[.*?\] from Effective Date, but in the case of trade secrets/m,
    () =>
      checkbox(conf.kind === "years") +
      `${mark("confidentialityTerm", years(conf.years), true)} from Effective Date, but in the case of trade secrets`,
  );
  replace(/^- \[[ x]\] +In perpetuity\./m, () => checkbox(conf.kind === "perpetual") + "In perpetuity.");

  blank("[Fill in state]", "governingLaw", values.governingLaw);
  blank(/\[Fill in city or county and state, .*\]/, "jurisdiction", values.jurisdiction);

  const modifications = values.modifications.trim();
  replace("List any modifications to the MNDA", () =>
    modifications ? mark("modifications", paragraph(modifications), true) : "None.",
  );

  const cell = (party: "party1" | "party2", field: keyof Party, label: string) => {
    const text = values[party][field].trim();
    if (text) return mark(`${party}.${field}`, tableCell(text), true);
    return highlight ? mark(`${party}.${field}`, `[${label}]`, false) : "";
  };
  const row = (label: string, field: keyof Party) =>
    `| ${label} | ${cell("party1", field, label)} | ${cell("party2", field, label)} |`;
  replace(/^\| Print Name \|.*$/m, () => row("Print Name", "name"));
  replace(/^\| Title \|.*$/m, () => row("Title", "title"));
  replace(/^\| Company \|.*$/m, () => row("Company", "company"));
  // The template's row label carries a hint for the form ("Use either email or
  // postal address"); the filled document drops it.
  replace(/^\| Notice Address .*$/m, () => row("Notice Address", "noticeAddress"));

  return doc.replace(/\u0000(\d+)\u0000/g, (_, i: string) => fills[Number(i)]);
}

/** The whole NDA: the filled cover page, then the Standard Terms. */
export function buildNdaMarkdown(templates: NdaTemplates, values: NdaFormValues): string {
  return [
    fillCoverPage(templates.coverPage, values).trim(),
    "---",
    templates.standardTerms.trim(),
    "",
  ].join("\n\n");
}

/** A file name for the download, e.g. "Mutual-NDA-Acme-Globex.md". */
export function ndaFileName(values: NdaFormValues): string {
  const parts = [values.party1.company, values.party2.company]
    .map((c) => c.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))
    .filter(Boolean);
  return ["Mutual-NDA", ...parts].join("-") + ".md";
}

/** "2026-12-12" → "December 12, 2026", without a time-zone shift. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year); // Date.UTC reads years 0–99 as 1900–1999.
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Escapes user text so it reads as plain text in Markdown, never as
 * formatting or HTML.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>|~#&]/g, "\\$&");
}

const checkbox = (checked: boolean) => `- [${checked ? "x" : " "}]     `;

const years = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

/**
 * Multi-line user text kept as one block, with its line breaks, and with a
 * leading "1." or "-" read as text rather than as the start of a list.
 */
const paragraph = (text: string) =>
  escapeMarkdown(text)
    .replace(/^(\s*\d*)([-+.)])(?=\s|$)/gm, "$1\\$2")
    .replace(/\r?\n/g, "<br>");

/** A table cell must stay on one line. */
const tableCell = paragraph;
