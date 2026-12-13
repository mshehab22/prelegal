/** Helpers for putting user text into an agreement's Markdown. */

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

/**
 * Multi-line user text kept as one block (or one table cell), with its line
 * breaks, and with a leading "1." or "-" read as text rather than as the
 * start of a list.
 */
export const paragraph = (text: string) =>
  escapeMarkdown(text)
    .replace(/^(\s*\d*)([-+.)])(?=\s|$)/gm, "$1\\$2")
    .replace(/\r?\n/g, "<br>");
