/** One signing party, as it appears on the Mutual NDA cover page. */
export interface Party {
  name: string;
  title: string;
  company: string;
  noticeAddress: string;
}

/** Everything the user enters to fill in the Mutual NDA cover page. */
export interface NdaFormValues {
  purpose: string;
  /** ISO date (yyyy-mm-dd) from a date input, or empty. */
  effectiveDate: string;
  /** `years` is kept when the other option is chosen, so switching back restores it. */
  mndaTerm: { kind: "expires" | "untilTerminated"; years: number };
  confidentialityTerm: { kind: "years" | "perpetual"; years: number };
  governingLaw: string;
  jurisdiction: string;
  modifications: string;
  party1: Party;
  party2: Party;
}

/** The raw Markdown of the Mutual NDA, as stored in the templates dataset. */
export interface NdaTemplates {
  coverPage: string;
  standardTerms: string;
}

export const emptyParty: Party = {
  name: "",
  title: "",
  company: "",
  noticeAddress: "",
};

/** Defaults match the choices pre-selected in the Common Paper cover page. */
export const defaultFormValues: NdaFormValues = {
  purpose:
    "Evaluating whether to enter into a business relationship with the other party.",
  effectiveDate: "",
  mndaTerm: { kind: "expires", years: 1 },
  confidentialityTerm: { kind: "years", years: 1 },
  governingLaw: "",
  jurisdiction: "",
  modifications: "",
  party1: emptyParty,
  party2: emptyParty,
};

/** A form field, as named in the preview's data-field attributes. */
export type FieldKey =
  | Exclude<keyof NdaFormValues, "party1" | "party2">
  | `${"party1" | "party2"}.${keyof Party}`;

/** The DOM id of a field's input, so the preview can focus it. */
export const fieldId = (field: FieldKey) => `field-${field.replace(".", "-")}`;

/** The fields the user should fill in; Modifications is optional. */
export const REQUIRED_FIELDS: FieldKey[] = [
  "purpose",
  "effectiveDate",
  "governingLaw",
  "jurisdiction",
  ...(["party1", "party2"] as const).flatMap((party) =>
    (["name", "title", "company", "noticeAddress"] as const).map(
      (field) => `${party}.${field}` as const,
    ),
  ),
];

/** The text of a field, for checking whether it is filled. */
export function fieldValue(values: NdaFormValues, field: FieldKey): string {
  if (field.includes(".")) {
    const [party, key] = field.split(".") as ["party1" | "party2", keyof Party];
    return values[party][key];
  }
  const value = values[field as Exclude<FieldKey, `${string}.${string}`>];
  return typeof value === "string" ? value : String(value.years);
}

/** How many required fields hold text. */
export const countFilled = (values: NdaFormValues) =>
  REQUIRED_FIELDS.filter((field) => fieldValue(values, field).trim() !== "").length;
