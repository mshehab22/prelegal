import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCoverPage,
  buildDocumentMarkdown,
  documentFileName,
  standardTermsBody,
} from "./coverPage";
import { countFilledFields, NDA_ID, requiredFields, type DocumentDef } from "./types";

const ROOT = path.join(__dirname, "..", "..", "..", "..");
const { documents } = JSON.parse(
  readFileSync(path.join(ROOT, "backend", "app", "documents.json"), "utf8"),
) as { documents: DocumentDef[] };
const byId = (id: string) => documents.find((d) => d.id === id)!;
const pilot = byId("pilot-agreement");

describe("buildCoverPage", () => {
  it("shows a blank's label in brackets until it is filled", () => {
    const page = buildCoverPage(pilot, {});
    expect(page).toContain("# Pilot Agreement");
    expect(page).toContain("## Order Form");
    expect(page).toContain("| Customer | [Customer] |");
    expect(page).toContain("| Company | [Customer] | [Provider] |");
  });

  it("fills values, writing dates in words", () => {
    const page = buildCoverPage(pilot, { customer: "Acme Inc", effectiveDate: "2027-01-04" });
    expect(page).toContain("| Customer | Acme Inc |");
    expect(page).toContain("| Effective Date | January 4, 2027 |");
    expect(page).toContain("|| CUSTOMER | PROVIDER |");
    expect(page).toContain("| Company | Acme Inc | [Provider] |");
  });

  it("keeps user text plain and on one table row", () => {
    const page = buildCoverPage(pilot, { customer: "<b>A|B</b>\n2. Two" });
    expect(page).toContain("| Customer | \\<b\\>A\\|B\\</b\\><br>2\\. Two |");
  });

  it("marks values and blanks for the preview", () => {
    const page = buildCoverPage(pilot, { customer: "Acme" }, { highlight: true });
    expect(page).toContain('<span class="nda-filled" data-field="customer">Acme</span>');
    expect(page).toContain('<span class="nda-blank" data-field="provider">[Provider]</span>');
  });

  it("groups fields by section in the order they first appear", () => {
    const page = buildCoverPage(byId("professional-services-agreement"), {});
    expect(page.indexOf("## Key Terms")).toBeLessThan(page.indexOf("## Statement of Work"));
    expect(page.match(/^## /gm)).toHaveLength(2);
  });

  it("builds for every document", () => {
    for (const doc of documents.filter((d) => d.id !== NDA_ID)) {
      expect(buildCoverPage(doc, {})).toContain(`# ${doc.name}`);
    }
  });
});

describe("buildDocumentMarkdown", () => {
  it("puts the cover page before the Standard Terms", () => {
    const terms = readFileSync(path.join(ROOT, "templates", pilot.filename), "utf8");
    const markdown = buildDocumentMarkdown(pilot, { customer: "Acme" }, terms);
    expect(markdown).toMatch(/^# Pilot Agreement\n/);
    expect(markdown).toContain("\n\n---\n\n# Standard Terms\n");
    expect(markdown.match(/^# /gm)).toHaveLength(2);
  });

  it("renames only the template's title", () => {
    expect(standardTermsBody("# Pilot Agreement\n\n# Other")).toBe("# Standard Terms\n\n# Other");
  });
});

describe("documentFileName", () => {
  it("names the document and the parties", () => {
    expect(documentFileName(pilot, { customer: "Acme, Inc.", provider: "Globex" })).toBe(
      "Pilot-Agreement-Acme-Inc-Globex.md",
    );
    expect(documentFileName(pilot, {})).toBe("Pilot-Agreement.md");
  });
});

describe("progress", () => {
  it("counts only required fields", () => {
    const filled = { customer: "Acme", noticeAddress: "a@b.c", provider: " " };
    expect(countFilledFields(pilot, filled)).toBe(1);
    expect(requiredFields(pilot)).toHaveLength(7);
  });
});
