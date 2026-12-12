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
