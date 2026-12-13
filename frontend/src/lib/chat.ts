import type { DocumentDef, FieldValues } from "@/lib/documents/types";
import type { FieldKey, NdaFormValues, Party } from "@/lib/nda/types";

/** One turn of the conversation, as sent to /api/chat. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** The assistant's opening line. Shown without calling the model. */
export const GREETING =
  "Hi! I can draft 11 kinds of agreement, from NDAs to cloud service and data processing " +
  "agreements. Tell me what you need, or pick a document at the top. We're starting with a " +
  "Mutual NDA: who are the two companies, and why are you sharing confidential information?";

/** What the assistant says when the user picks a document themselves. */
export const switchMessage = (doc: DocumentDef) => `Let's draft a ${doc.name}. ${doc.intro}`;

export const UNAVAILABLE = "The assistant is unavailable right now. Please try again in a moment.";
export const REJECTED = "That message couldn't be sent. Try a shorter message.";

/** The longest message the server takes, and how much history it reads. */
export const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY = 20; // Same as MAX_HISTORY in backend/app/chat.py.

const PARTY_LABELS: Record<keyof Party, string> = {
  name: "signer's name",
  title: "signer's title",
  company: "company",
  noticeAddress: "notice address",
};

/** The text put in the chat box when the user clicks a field in the agreement. */
const FIELD_PROMPTS: Record<FieldKey, string> = {
  purpose: "Change the purpose to ",
  effectiveDate: "Change the effective date to ",
  mndaTerm: "Change the MNDA term to ",
  confidentialityTerm: "Change the term of confidentiality to ",
  governingLaw: "Change the governing law to ",
  jurisdiction: "Change the jurisdiction to ",
  modifications: "Add this modification: ",
  ...(Object.fromEntries(
    ([1, 2] as const).flatMap((n) =>
      Object.entries(PARTY_LABELS).map(([key, label]) => [
        `party${n}.${key}`,
        `For Party ${n}, the ${label} is `,
      ]),
    ),
  ) as Record<`${"party1" | "party2"}.${keyof Party}`, string>),
};

/** For the Mutual NDA, `doc` is left out; any other document passes itself. */
export const fieldPrompt = (field: string, doc?: DocumentDef): string => {
  if (!doc) return FIELD_PROMPTS[field as FieldKey] ?? "";
  const label = doc.fields.find((f) => f.key === field)?.label;
  return label ? `Change the ${label} to ` : "";
};

/** The document being drafted and its values, as sent with each message. */
export interface DraftState {
  docType: string;
  /** The Mutual NDA's values. */
  values: NdaFormValues;
  /** The values of any other document. */
  fields: FieldValues;
}

export interface ChatResult extends DraftState {
  reply: string;
  /** The closest document we offer, when the user asked for one we don't. */
  suggestion: string | null;
}

/**
 * Sends the recent conversation and the current draft; returns the
 * assistant's reply and the updated draft. If the reply's docType differs
 * from the one sent, the assistant switched documents and nothing was filled
 * in. Throws an Error with a message fit to show.
 */
export async function sendChat(messages: ChatMessage[], draft: DraftState): Promise<ChatResult> {
  // The model only reads recent turns, and the server caps message sizes.
  const recent = messages
    .slice(-MAX_HISTORY)
    .map((m) => ({ ...m, content: m.content.slice(0, MAX_MESSAGE_LENGTH) }));
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: recent, ...draft }),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body;
  if (response.status === 502 && body?.detail) throw new Error(body.detail);
  throw new Error(response.status === 422 ? REJECTED : UNAVAILABLE);
}
