import type { FieldKey, NdaFormValues, Party } from "./types";

/** One turn of the conversation, as sent to /api/chat. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** The assistant's opening line. Shown without calling the model. */
export const GREETING =
  "Hi! I'll help you draft a Mutual NDA. Tell me about the deal: who are the two companies, " +
  "and why are you sharing confidential information?";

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

export const fieldPrompt = (field: string): string =>
  FIELD_PROMPTS[field as FieldKey] ?? "";

/**
 * Sends the recent conversation and the current values; returns the
 * assistant's reply and the updated values. Throws an Error with a message
 * fit to show.
 */
export async function sendChat(
  messages: ChatMessage[],
  values: NdaFormValues,
): Promise<{ reply: string; values: NdaFormValues }> {
  // The model only reads recent turns, and the server caps message sizes.
  const recent = messages
    .slice(-MAX_HISTORY)
    .map((m) => ({ ...m, content: m.content.slice(0, MAX_MESSAGE_LENGTH) }));
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: recent, values }),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body;
  if (response.status === 502 && body?.detail) throw new Error(body.detail);
  throw new Error(response.status === 422 ? REJECTED : UNAVAILABLE);
}
