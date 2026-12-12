import type { NdaFormValues, NdaTemplates, Party } from "./types";

/**
 * Fills the Common Paper Mutual NDA cover page with the user's answers.
 *
 * The cover page is Markdown with bracketed blanks ("[Fill in state]"),
 * checkbox choices and a signature table. Each blank is replaced by an exact
 * match, and a missing match throws: if the template in the dataset ever
 * changes, this fails loudly instead of producing an NDA with a blank left in.
 * A field the user leaves empty keeps the template's own placeholder, so the
 * preview shows what is still to be filled in.
 */
export function fillCoverPage(template: string, values: NdaFormValues): string {
  let doc = template;
  // Each blank is first swapped for a token and filled at the end, so text the
  // user typed is never searched for a later blank.
  const fills: string[] = [];

  const replace = (pattern: string | RegExp, replacement: string) => {
    const found =
      typeof pattern === "string" ? doc.includes(pattern) : pattern.test(doc);
    if (!found) {
      throw new Error(`Mutual NDA cover page is missing expected text: ${pattern}`);
    }
    doc = doc.replace(pattern, `\u0000${fills.push(replacement) - 1}\u0000`);
  };

  const purpose = values.purpose.trim();
  if (purpose) {
    replace(/^\[Evaluating whether .*\]$/m, paragraph(purpose));
  }

  if (values.effectiveDate) {
    replace("[Today’s date]", formatDate(values.effectiveDate));
  }

  const term = values.mndaTerm;
  replace(
    /^- \[[ x]\] +Expires .* from Effective Date\.$/m,
    checkbox(term.kind === "expires") + `Expires ${years(term.years)} from Effective Date.`,
  );
  replace(
    /^- \[[ x]\] +Continues until terminated/m,
    checkbox(term.kind === "untilTerminated") + "Continues until terminated",
  );

  const conf = values.confidentialityTerm;
  replace(
    /^- \[[ x]\] +\[.*?\] from Effective Date, but in the case of trade secrets/m,
    checkbox(conf.kind === "years") +
      `${years(conf.years)} from Effective Date, but in the case of trade secrets`,
  );
  replace(/^- \[[ x]\] +In perpetuity\./m, checkbox(conf.kind === "perpetual") + "In perpetuity.");

  const governingLaw = values.governingLaw.trim();
  if (governingLaw) {
    replace("[Fill in state]", escapeMarkdown(governingLaw));
  }

  const jurisdiction = values.jurisdiction.trim();
  if (jurisdiction) {
    replace(/\[Fill in city or county and state, .*\]/, escapeMarkdown(jurisdiction));
  }

  const modifications = values.modifications.trim();
  replace("List any modifications to the MNDA", modifications ? paragraph(modifications) : "None.");

  const row = (label: string, field: keyof Party) =>
    `| ${label} | ${tableCell(values.party1[field])} | ${tableCell(values.party2[field])} |`;
  replace(/^\| Print Name \|.*$/m, row("Print Name", "name"));
  replace(/^\| Title \|.*$/m, row("Title", "title"));
  replace(/^\| Company \|.*$/m, row("Company", "company"));
  // The template's row label carries a hint for the form ("Use either email or
  // postal address"); the filled document drops it.
  replace(/^\| Notice Address .*$/m, row("Notice Address", "noticeAddress"));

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
const tableCell = (text: string) => paragraph(text.trim());
