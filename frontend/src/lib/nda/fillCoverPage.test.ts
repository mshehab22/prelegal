import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildNdaMarkdown,
  escapeMarkdown,
  fillCoverPage,
  formatDate,
  ndaFileName,
} from "./fillCoverPage";
import { countFilled, defaultFormValues, fieldId, REQUIRED_FIELDS, type NdaFormValues } from "./types";

// The real templates from the dataset, so a change there that breaks filling
// fails here.
const templatesDir = path.join(__dirname, "..", "..", "..", "..", "templates");
const coverPage = readFileSync(path.join(templatesDir, "mutual-nda-cover-page.md"), "utf8");
const standardTerms = readFileSync(path.join(templatesDir, "mutual-nda.md"), "utf8");

const filledValues: NdaFormValues = {
  purpose: "Exploring a joint venture.",
  effectiveDate: "2026-12-12",
  mndaTerm: { kind: "expires", years: 2 },
  confidentialityTerm: { kind: "years", years: 3 },
  governingLaw: "Delaware",
  jurisdiction: "courts located in New Castle, DE",
  modifications: "",
  party1: { name: "Ada Lovelace", title: "CEO", company: "Acme Inc", noticeAddress: "ada@acme.test" },
  party2: { name: "Alan Turing", title: "CTO", company: "Globex", noticeAddress: "alan@globex.test" },
};

describe("fillCoverPage", () => {
  it("fills every blank of the cover page", () => {
    const doc = fillCoverPage(coverPage, filledValues);

    expect(doc).toContain("Exploring a joint venture.");
    expect(doc).toContain("December 12, 2026");
    expect(doc).toContain("- [x]     Expires 2 years from Effective Date.");
    expect(doc).toContain("- [ ]     Continues until terminated");
    expect(doc).toContain("- [x]     3 years from Effective Date, but in the case of trade secrets");
    expect(doc).toContain("- [ ]     In perpetuity.");
    expect(doc).toContain("Governing Law: Delaware");
    expect(doc).toContain("Jurisdiction: courts located in New Castle, DE");
    expect(doc).toContain("None.");
    expect(doc).toContain("| Print Name | Ada Lovelace | Alan Turing |");
    expect(doc).toContain("| Title | CEO | CTO |");
    expect(doc).toContain("| Company | Acme Inc | Globex |");
    expect(doc).toContain("| Notice Address | ada@acme.test | alan@globex.test |");
    expect(doc).not.toMatch(/\[Fill in|\[Today’s date\]|\[Evaluating/);
  });

  it("switches the checkboxes for the open-ended choices", () => {
    const doc = fillCoverPage(coverPage, {
      ...filledValues,
      mndaTerm: { kind: "untilTerminated", years: 2 },
      confidentialityTerm: { kind: "perpetual", years: 3 },
    });

    expect(doc).toContain("- [ ]     Expires 2 years from Effective Date.");
    expect(doc).toContain("- [x]     Continues until terminated");
    expect(doc).toContain("- [ ]     3 years from Effective Date, but in the case of trade secrets");
    expect(doc).toContain("- [x]     In perpetuity.");
  });

  it("keeps the template placeholders for fields left empty", () => {
    const doc = fillCoverPage(coverPage, { ...defaultFormValues, purpose: "" });

    expect(doc).toContain("[Evaluating whether to enter into a business relationship");
    expect(doc).toContain("[Today’s date]");
    expect(doc).toContain("[Fill in state]");
    expect(doc).toContain("- [x]     Expires 1 year from Effective Date.");
    expect(doc).toContain("| Print Name |  |  |");
  });

  it("uses singular 'year' for one year", () => {
    const doc = fillCoverPage(coverPage, {
      ...filledValues,
      mndaTerm: { kind: "expires", years: 1 },
    });
    expect(doc).toContain("Expires 1 year from");
  });

  it("keeps line breaks in multi-line text and does not start a list", () => {
    const doc = fillCoverPage(coverPage, {
      ...filledValues,
      purpose: "1. Evaluate a deal",
      modifications: "(a) Term extended\n(b) Section 4 deleted",
    });
    expect(doc).toContain("1\\. Evaluate a deal");
    expect(doc).toContain("(a) Term extended<br>(b) Section 4 deleted");
  });

  it("never fills a blank inside text the user typed", () => {
    const doc = fillCoverPage(coverPage, {
      ...filledValues,
      purpose: "List any modifications to the MNDA",
    });
    expect(doc).toMatch(/^List any modifications to the MNDA$/m);
    expect(doc).toContain("None.");
  });

  it("escapes user text so it cannot inject HTML or break the table", () => {
    const doc = fillCoverPage(coverPage, {
      ...filledValues,
      purpose: "<script>alert(1)</script>",
      party1: { ...filledValues.party1, company: "A | B", noticeAddress: "1 Main St\nSpringfield" },
    });

    expect(doc).not.toContain("<script>");
    expect(doc).toContain("\\<script\\>");
    expect(doc).toContain("| Company | A \\| B | Globex |");
    expect(doc).toContain("| Notice Address | 1 Main St<br>Springfield | alan@globex.test |");
  });

  it("keeps a $ in user text literally", () => {
    const doc = fillCoverPage(coverPage, { ...filledValues, governingLaw: "$& $1" });
    expect(doc).toContain("Governing Law: $\\& $1");
  });

  it("throws when the template no longer has an expected blank", () => {
    expect(() => fillCoverPage("# Not an NDA", filledValues)).toThrow(/missing expected text/);
  });
});

describe("buildNdaMarkdown", () => {
  it("joins the filled cover page and the standard terms", () => {
    const doc = buildNdaMarkdown({ coverPage, standardTerms }, filledValues);
    expect(doc.indexOf("# Mutual Non-Disclosure Agreement")).toBeLessThan(
      doc.indexOf("# Standard Terms"),
    );
    expect(doc).toContain("\n\n---\n\n");
  });
});

describe("helpers", () => {
  it("formats ISO dates without shifting the day or the year", () => {
    expect(formatDate("2026-01-01")).toBe("January 1, 2026");
    expect(formatDate("0002-03-04")).toBe("March 4, 2");
  });

  it("escapes Markdown and HTML characters", () => {
    expect(escapeMarkdown("*a* _b_ <i> & #1")).toBe("\\*a\\* \\_b\\_ \\<i\\> \\& \\#1");
  });

  it("names the file after both companies", () => {
    expect(ndaFileName(filledValues)).toBe("Mutual-NDA-Acme-Inc-Globex.md");
    expect(ndaFileName(defaultFormValues)).toBe("Mutual-NDA.md");
    expect(ndaFileName({ ...filledValues, party2: { ...filledValues.party2, company: "Müller GmbH" } })).toBe(
      "Mutual-NDA-Acme-Inc-Müller-GmbH.md",
    );
  });
});

describe("fillCoverPage with highlight", () => {
  it("marks filled values with their field", () => {
    const doc = fillCoverPage(coverPage, filledValues, { highlight: true });
    expect(doc).toContain('Governing Law: <span class="nda-filled" data-field="governingLaw">Delaware</span>');
    expect(doc).toContain('<span class="nda-filled" data-field="party2.company">Globex</span>');
    expect(doc).toContain('Expires <span class="nda-filled" data-field="mndaTerm">2 years</span>');
  });

  it("marks open blanks with their placeholder", () => {
    const doc = fillCoverPage(coverPage, defaultFormValues, { highlight: true });
    expect(doc).toContain('<span class="nda-blank" data-field="governingLaw">[Fill in state]</span>');
    expect(doc).toContain('<span class="nda-blank" data-field="effectiveDate">[Today’s date]</span>');
    expect(doc).toContain('<span class="nda-blank" data-field="party1.name">[Print Name]</span>');
  });

  it("still escapes user text inside the marks", () => {
    const doc = fillCoverPage(
      coverPage,
      { ...filledValues, governingLaw: '"><img src=x onerror=alert(1)>' },
      { highlight: true },
    );
    expect(doc).toContain('data-field="governingLaw">"\\>\\<img src=x onerror=alert(1)\\></span>');
  });

  it("adds no marks to the download", () => {
    const doc = buildNdaMarkdown({ coverPage, standardTerms }, filledValues);
    expect(doc).not.toContain("nda-filled");
    expect(doc).not.toContain("data-field");
  });
});

describe("progress", () => {
  it("counts the required fields that hold text", () => {
    expect(REQUIRED_FIELDS).toHaveLength(12);
    // Purpose has default text; nothing else is filled.
    expect(countFilled(defaultFormValues)).toBe(1);
    expect(countFilled(filledValues)).toBe(12);
    expect(countFilled({ ...filledValues, governingLaw: "   " })).toBe(11);
  });

  it("gives each field a DOM id", () => {
    expect(fieldId("party1.noticeAddress")).toBe("field-party1-noticeAddress");
    expect(fieldId("purpose")).toBe("field-purpose");
  });
});
