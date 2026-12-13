import { afterEach, describe, expect, it, vi } from "vitest";
import { fieldPrompt, REJECTED, sendChat, UNAVAILABLE } from "./chat";
import { defaultFormValues } from "./types";

describe("fieldPrompt", () => {
  it("asks to change the clicked field", () => {
    expect(fieldPrompt("governingLaw")).toBe("Change the governing law to ");
    expect(fieldPrompt("party1.company")).toBe("For Party 1, the company is ");
    expect(fieldPrompt("party2.noticeAddress")).toBe("For Party 2, the notice address is ");
    expect(fieldPrompt("party2.name")).toBe("For Party 2, the signer's name is ");
  });

  it("gives nothing for an unknown field", () => {
    expect(fieldPrompt("nope")).toBe("");
    expect(fieldPrompt("party1.nope")).toBe("");
  });
});

describe("sendChat", () => {
  afterEach(() => vi.unstubAllGlobals());

  const messages = [{ role: "user" as const, content: "Hello" }];
  const respond = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(body), { status })),
    );

  it("posts the messages and values and returns the reply", async () => {
    const values = { ...defaultFormValues, governingLaw: "Delaware" };
    respond(200, { reply: "Done", values });
    await expect(sendChat(messages, defaultFormValues)).resolves.toEqual({ reply: "Done", values });

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(String(init?.body))).toEqual({ messages, values: defaultFormValues });
  });

  it("shows the server's message when the assistant is unavailable", async () => {
    respond(502, { detail: "Busy, try again." });
    await expect(sendChat(messages, defaultFormValues)).rejects.toThrow("Busy, try again.");
  });

  it("explains a rejected message and hides other server errors", async () => {
    respond(422, { detail: [{ msg: "bad" }] });
    await expect(sendChat(messages, defaultFormValues)).rejects.toThrow(REJECTED);
    respond(500, "Internal Server Error");
    await expect(sendChat(messages, defaultFormValues)).rejects.toThrow(UNAVAILABLE);
  });

  it("sends only recent, size-capped history", async () => {
    respond(200, { reply: "Done", values: defaultFormValues });
    const long = Array.from({ length: 31 }, (_, i) => ({
      role: (i % 2 ? "assistant" : "user") as "user" | "assistant",
      content: i === 30 ? "x".repeat(5000) : `message ${i}`,
    }));
    await sendChat(long, defaultFormValues);
    const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)).messages;
    expect(sent).toHaveLength(20);
    expect(sent[0].content).toBe("message 11");
    expect(sent.at(-1).content).toHaveLength(4000);
  });

  it("explains when the server cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    await expect(sendChat(messages, defaultFormValues)).rejects.toThrow("Couldn't reach the server");
  });
});
