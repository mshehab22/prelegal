import { afterEach, describe, expect, it, vi } from "vitest";
import { fieldPrompt, REJECTED, sendChat, switchMessage, UNAVAILABLE, type DraftState } from "./chat";
import type { DocumentDef } from "./documents/types";
import { defaultFormValues } from "./nda/types";

const pilot: DocumentDef = {
  id: "pilot-agreement",
  name: "Pilot Agreement",
  description: "",
  filename: "pilot-agreement.md",
  standardUrl: "",
  intro: "Who is trying the product?",
  parties: ["customer", "provider"],
  fields: [
    { key: "customer", label: "Customer", section: "Order Form", hint: "", required: true },
    { key: "provider", label: "Provider", section: "Order Form", hint: "", required: true },
  ],
};

describe("fieldPrompt", () => {
  it("asks to change the clicked NDA field", () => {
    expect(fieldPrompt("governingLaw")).toBe("Change the governing law to ");
    expect(fieldPrompt("party1.company")).toBe("For Party 1, the company is ");
    expect(fieldPrompt("party2.noticeAddress")).toBe("For Party 2, the notice address is ");
    expect(fieldPrompt("party2.name")).toBe("For Party 2, the signer's name is ");
  });

  it("uses the field's label for other documents", () => {
    expect(fieldPrompt("provider", pilot)).toBe("Change the Provider to ");
  });

  it("gives nothing for an unknown field", () => {
    expect(fieldPrompt("nope")).toBe("");
    expect(fieldPrompt("party1.nope")).toBe("");
    expect(fieldPrompt("nope", pilot)).toBe("");
  });
});

describe("switchMessage", () => {
  it("names the document and asks its first question", () => {
    expect(switchMessage(pilot)).toBe("Let's draft a Pilot Agreement. Who is trying the product?");
  });
});

describe("sendChat", () => {
  afterEach(() => vi.unstubAllGlobals());

  const messages = [{ role: "user" as const, content: "Hello" }];
  const draft: DraftState = { docType: "mutual-nda", values: defaultFormValues, fields: {} };
  const respond = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );

  it("posts the messages and the draft and returns the reply", async () => {
    const result = {
      reply: "Done",
      docType: "pilot-agreement",
      values: defaultFormValues,
      fields: { customer: "Acme" },
      suggestion: null,
    };
    respond(200, result);
    const sent = { ...draft, docType: "pilot-agreement", fields: { provider: "Globex" } };
    await expect(sendChat(messages, sent)).resolves.toEqual(result);

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(String(init?.body))).toEqual({ messages, ...sent });
  });

  it("shows the server's message when the assistant is unavailable", async () => {
    respond(502, { detail: "Busy, try again." });
    await expect(sendChat(messages, draft)).rejects.toThrow("Busy, try again.");
  });

  it("explains a rejected message and hides other server errors", async () => {
    respond(422, { detail: [{ msg: "bad" }] });
    await expect(sendChat(messages, draft)).rejects.toThrow(REJECTED);
    respond(500, "Internal Server Error");
    await expect(sendChat(messages, draft)).rejects.toThrow(UNAVAILABLE);
  });

  it("sends only recent, size-capped history", async () => {
    respond(200, { reply: "Done", ...draft, suggestion: null });
    const long = Array.from({ length: 31 }, (_, i) => ({
      role: (i % 2 ? "assistant" : "user") as "user" | "assistant",
      content: i === 30 ? "x".repeat(5000) : `message ${i}`,
    }));
    await sendChat(long, draft);
    const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).messages;
    expect(sent).toHaveLength(20);
    expect(sent[0].content).toBe("message 11");
    expect(sent.at(-1).content).toHaveLength(4000);
  });

  it("explains when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    await expect(sendChat(messages, draft)).rejects.toThrow("Couldn't reach the server");
  });
});
