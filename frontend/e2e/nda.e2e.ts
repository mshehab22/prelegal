import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type HTTPRequest, type Page } from "puppeteer-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ChatMessage, DraftState } from "../src/lib/chat";
import { defaultFormValues, type NdaFormValues, type Party } from "../src/lib/nda/types";
import { PORT } from "./server";

const URL = `http://localhost:${PORT}`;

/** A locally installed Chrome; set CHROME_PATH to use another. */
const CHROME_PATH =
  process.env.CHROME_PATH ??
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find(existsSync);

interface ChatRequest extends DraftState {
  messages: ChatMessage[];
}
type ChatReply = { status: number; body: unknown };

let browser: Browser;
let page: Page;
let pageErrors: string[];
/** Every /api/chat request the page made, in order. */
let chatRequests: ChatRequest[];
/** Answers /api/chat in place of the real model, which tests never call. */
let answer: (request: ChatRequest) => ChatReply;

beforeAll(async () => {
  if (!CHROME_PATH) throw new Error("No Chrome found. Set CHROME_PATH.");
  browser = await puppeteer.launch({ executablePath: CHROME_PATH, headless: true });
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  pageErrors = [];
  chatRequests = [];
  answer = (request) => reply("OK", request.values);
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") pageErrors.push(msg.text());
  });
  await page.setRequestInterception(true);
  page.on("request", (request: HTTPRequest) => {
    if (request.method() === "POST" && request.url() === `${URL}/api/chat`) {
      const body = JSON.parse(request.postData() ?? "{}") as ChatRequest;
      chatRequests.push(body);
      const { status, body: out } = answer(body);
      void request.respond({ status, contentType: "application/json", body: JSON.stringify(out) });
    } else {
      void request.continue();
    }
  });
  await page.goto(URL, { waitUntil: "networkidle0" });
});

afterEach(async () => {
  await page.close();
  expect(pageErrors).toEqual([]);
});

const preview = (p: Page = page) => p.$eval("article.nda-document", (el) => el.textContent ?? "");
const log = () => page.$eval('[role="log"]', (el) => el.textContent ?? "");
const draft = () => page.$eval("#chat-input", (el) => (el as HTMLTextAreaElement).value);

/** A reply while drafting the Mutual NDA; extra overrides the rest. */
const reply = (text: string, values: NdaFormValues, extra: Partial<DraftState> & { suggestion?: string } = {}): ChatReply => ({
  status: 200,
  body: { reply: text, docType: "mutual-nda", values, fields: {}, suggestion: null, ...extra },
});

/** The default values with some fields changed. */
function withValues(
  changes: Partial<Omit<NdaFormValues, "party1" | "party2">> & {
    party1?: Partial<Party>;
    party2?: Partial<Party>;
  } = {},
): NdaFormValues {
  return {
    ...defaultFormValues,
    ...changes,
    party1: { ...defaultFormValues.party1, ...changes.party1 },
    party2: { ...defaultFormValues.party2, ...changes.party2 },
  };
}

/** Types a message, sends it and waits for the assistant's reply to appear. */
async function say(text: string, expectedReply: string) {
  await page.type("#chat-input", text);
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (expected) => document.querySelector('[role="log"]')?.textContent?.includes(expected),
    {},
    expectedReply,
  );
}

describe("Mutual NDA creator", () => {
  it("loads with the chat, the agreement and no errors", async () => {
    expect(await page.title()).toBe("Prelegal | Draft legal agreements by chat");
    expect(await page.$eval("h1", (el) => el.textContent)).toBe("Mutual Non-Disclosure Agreement");
    expect(await log()).toContain("I can draft 11 kinds of agreement");
    expect(await page.$eval("#document-select", (el) => (el as HTMLSelectElement).options.length)).toBe(11);
    expect(await page.$eval('label[for="chat-input"]', (el) => el.textContent)).toBe(
      "Message to the assistant",
    );
    const text = await preview();
    expect(text).toContain("Mutual Non-Disclosure Agreement");
    expect(text).toContain("Standard Terms");
    expect(text).toContain("[Fill in state]");
    expect(chatRequests).toEqual([]); // The greeting does not call the model.
  });

  it("fills the agreement from the chat and tracks progress", async () => {
    answer = () =>
      reply(
        "Got it: Acme Inc and Globex, Delaware law, courts in New Castle. Who signs for Acme?",
        withValues({
          governingLaw: "Delaware",
          jurisdiction: "New Castle, DE",
          party1: { company: "Acme Inc" },
          party2: { company: "Globex" },
        }),
      );
    await say("Acme Inc and Globex, Delaware law, courts in New Castle, DE.", "Who signs for Acme?");

    await page.waitForFunction(() =>
      document.querySelector('[data-field="party2.company"]')?.textContent === "Globex",
    );
    const text = await preview();
    expect(text).toContain("Governing Law: Delaware");
    expect(text).toContain("Jurisdiction: New Castle, DE");
    expect(text).not.toContain("[Fill in state]");
    expect(await page.$eval('[data-field="governingLaw"]', (el) => el.className)).toBe("nda-filled");
    expect(
      await page.$eval('[role="progressbar"]', (el) => el.getAttribute("aria-valuenow")),
    ).toBe("5");

    // The request carried the whole conversation and the current values.
    const [request] = chatRequests;
    expect(request.messages.map((m) => m.role)).toEqual(["assistant", "user"]);
    expect(request.messages[1].content).toBe("Acme Inc and Globex, Delaware law, courts in New Castle, DE.");
    expect(request.values).toEqual(defaultFormValues);
    expect(await draft()).toBe("");
  });

  it("sends the latest values and history on the next turn", async () => {
    const first = withValues({ governingLaw: "Delaware" });
    answer = () => reply("Delaware it is. What is the purpose?", first);
    await say("Delaware law", "What is the purpose?");

    answer = (request) => reply("Thanks.", request.values);
    await say("Keep the default purpose", "Thanks.");

    expect(chatRequests).toHaveLength(2);
    expect(chatRequests[1].values).toEqual(first);
    expect(chatRequests[1].messages.map((m) => m.role)).toEqual([
      "assistant",
      "user",
      "assistant",
      "user",
    ]);
  });

  it("shows the term choices the assistant makes", async () => {
    answer = () =>
      reply("The NDA runs for 3 years.", withValues({ mndaTerm: { kind: "expires", years: 3 } }));
    await say("Make it 3 years", "runs for 3 years");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="mndaTerm"]')?.textContent === "3 years",
    );
    expect(await preview()).toContain("Expires 3 years from Effective Date.");

    answer = () =>
      reply(
        "Now it continues until terminated, and information stays confidential forever.",
        withValues({
          mndaTerm: { kind: "untilTerminated", years: 3 },
          confidentialityTerm: { kind: "perpetual", years: 1 },
        }),
      );
    await say("Actually, until terminated, and perpetual confidentiality", "until terminated");
    await page.waitForFunction(() => {
      const checked = (text: string) =>
        [...document.querySelectorAll(".task-list-item")]
          .find((li) => li.textContent?.includes(text))
          ?.querySelector(".nda-check-on") != null;
      return checked("Continues until terminated") && checked("In perpetuity");
    });
  });

  it("fills the effective date the assistant works out", async () => {
    answer = () => reply("Starting January 4, 2027.", withValues({ effectiveDate: "2027-01-04" }));
    await say("Start next Monday", "Starting January 4, 2027.");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="effectiveDate"]')?.textContent === "January 4, 2027",
    );
  });

  it("starts a change request when a field in the agreement is clicked", async () => {
    await page.click('[data-field="governingLaw"]');
    await page.waitForFunction(() => document.activeElement?.id === "chat-input");
    expect(await draft()).toBe("Change the governing law to ");

    await page.click('[data-field="party2.company"]');
    expect(await draft()).toBe("For Party 2, the company is ");
  });

  it("keeps the message and explains when the assistant is unavailable", async () => {
    answer = () => ({ status: 502, body: { detail: "The assistant is busy. Try again soon." } });
    await page.type("#chat-input", "Delaware law");
    await page.keyboard.press("Enter");

    await page.waitForSelector('[role="alert"]');
    expect(await page.$eval('[role="alert"]', (el) => el.textContent)).toBe(
      "The assistant is busy. Try again soon.",
    );
    expect(await draft()).toBe("Delaware law");
    expect(await log()).not.toContain("Delaware law");
    expect(await preview()).toContain("[Fill in state]");

    // Trying again clears the error.
    answer = (request) => reply("Delaware noted.", withValues({ ...request.values, governingLaw: "Delaware" }));
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector('[role="alert"]') === null);
    expect(await log()).toContain("Delaware noted.");

    // Chrome logs the failed request itself; that is expected here.
    pageErrors = pageErrors.filter((e) => !e.includes("502"));
  });

  it("only sends real messages, and only one at a time", async () => {
    const send = 'form button[type="submit"]';
    expect(await page.$eval(send, (el) => (el as HTMLButtonElement).disabled)).toBe(true);
    await page.type("#chat-input", "   ");
    expect(await page.$eval(send, (el) => (el as HTMLButtonElement).disabled)).toBe(true);

    // Shift+Enter adds a line instead of sending.
    await page.type("#chat-input", "Line one");
    await page.keyboard.down("Shift");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Shift");
    await page.type("#chat-input", "Line two");
    expect(chatRequests).toHaveLength(0);
    expect(await draft()).toContain("Line one\nLine two");

    // While a reply is on its way, Send is disabled. This one then fails.
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    page.removeAllListeners("request");
    page.on("request", async (request: HTTPRequest) => {
      if (request.method() === "POST" && request.url() === `${URL}/api/chat`) {
        chatRequests.push(JSON.parse(request.postData() ?? "{}"));
        await held;
        void request.respond({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({ detail: "Busy." }),
        });
      } else {
        void request.continue();
      }
    });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector('[role="log"]')?.textContent?.includes("Thinking"));
    await page.type("#chat-input", "Another");
    await page.keyboard.press("Enter");
    expect(await page.$eval(send, (el) => (el as HTMLButtonElement).disabled)).toBe(true);
    release();
    await page.waitForSelector('[role="alert"]');
    expect(chatRequests).toHaveLength(1);
    // What the user typed while waiting is kept, not replaced by the failed message.
    expect(await draft()).toBe("Another");
    expect(await log()).not.toContain("Line one");
    pageErrors = pageErrors.filter((e) => !e.includes("502"));
  });

  it("shows HTML as text and never runs it", async () => {
    const html = '<img src=x onerror="window.__xss=1">';
    answer = () => reply(`Saved ${html} as the company.`, withValues({ party1: { company: html } }));
    await say(html, "as the company.");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="party1.company"]')?.textContent?.includes("<img"),
    );
    expect(await page.$$eval("article img, [role=log] img", (imgs) => imgs.length)).toBe(0);
    expect(await log()).toContain(html);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  it("downloads the filled agreement as Markdown without preview marks", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "nda-download-"));
    try {
      const cdp = await page.createCDPSession();
      await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });

      answer = () =>
        reply(
          "Filled in.",
          withValues({
            governingLaw: "Delaware",
            party1: { company: "Acme Inc" },
            party2: { company: "Globex" },
          }),
        );
      await say("Acme Inc and Globex under Delaware law", "Filled in.");
      await page.click("header button:last-of-type");

      const file = path.join(dir, "Mutual-NDA-Acme-Inc-Globex.md");
      const deadline = Date.now() + 10_000;
      while (!existsSync(file) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(readdirSync(dir)).toEqual(["Mutual-NDA-Acme-Inc-Globex.md"]);

      const markdown = readFileSync(file, "utf8");
      expect(markdown).toContain("| Company | Acme Inc | Globex |");
      expect(markdown).toContain("Governing Law: Delaware");
      expect(markdown).toContain("# Standard Terms");
      expect(markdown).not.toContain("data-field");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("prints only the agreement", async () => {
    await page.emulateMediaType("print");
    const visible = (selector: string) =>
      page.$eval(selector, (el) => getComputedStyle(el).display !== "none");
    expect(await visible("header")).toBe(false);
    expect(await visible("#pane-chat")).toBe(false);
    expect(await visible("#pane-preview")).toBe(true);
    // Values print as plain text, without the preview's highlight.
    expect(
      await page.$eval(".nda-blank", (el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgba(0, 0, 0, 0)");
  });

  it("shows one pane at a time on a phone", async () => {
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    const shown = (id: string) =>
      page.$eval(id, (el) => getComputedStyle(el).display !== "none");

    expect(await shown("#pane-chat")).toBe(true);
    expect(await shown("#pane-preview")).toBe(false);
    // The chat box and Send button fit on the first screen, without scrolling.
    const bottom = await page.$eval("#pane-chat form", (el) => el.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(844);

    await page.click('[role="tab"][aria-controls="pane-preview"]');
    expect(await shown("#pane-chat")).toBe(false);
    expect(await shown("#pane-preview")).toBe(true);

    // Tapping a blank takes the user back to the chat with a change request.
    await page.click('[data-field="jurisdiction"]');
    await page.waitForFunction(() => document.activeElement?.id === "chat-input");
    expect(await shown("#pane-chat")).toBe(true);
    expect(await draft()).toBe("Change the jurisdiction to ");

    // Nothing is wider than the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  it("stays responsive while typing and while a reply fills the agreement", async () => {
    // Record every input event's duration (what INP measures).
    await page.evaluate(() => {
      (window as unknown as { __events: number[] }).__events = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          (window as unknown as { __events: number[] }).__events.push(entry.duration);
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
    });

    const sentence = "We are exploring a joint venture to build and sell widgets together. ";
    answer = () =>
      reply("Purpose updated.", withValues({ purpose: sentence.repeat(6).trim(), governingLaw: "Delaware" }));
    await say(sentence.repeat(2), "Purpose updated.");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="governingLaw"]')?.textContent === "Delaware",
    );

    const durations = await page.evaluate(() => (window as unknown as { __events: number[] }).__events);
    const slowest = Math.max(0, ...durations);
    // "Good" INP is under 200 ms.
    expect(slowest).toBeLessThan(200);
  });

  it("has no accessibility problems (axe-core), before and during a conversation", async () => {
    const require = createRequire(import.meta.url);
    const scan = async () => {
      await page.addScriptTag({ path: require.resolve("axe-core") });
      return page.evaluate(async () => {
        const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe;
        const result = await axe.run(document, {
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
        });
        return result.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length})`);
      });
    };
    expect(await scan()).toEqual([]);

    answer = () => reply("Thanks! Who signs for each company?", withValues({ governingLaw: "Delaware" }));
    await say("Delaware law", "Who signs for each company?");
    answer = () => ({ status: 502, body: { detail: "The assistant is busy. Try again soon." } });
    await page.type("#chat-input", "Retry me");
    await page.keyboard.press("Enter");
    await page.waitForSelector('[role="alert"]');
    expect(await scan()).toEqual([]);
    pageErrors = pageErrors.filter((e) => !e.includes("502"));
  });
});

describe("Other documents", () => {
  const PILOT = "pilot-agreement";
  const pilotReply = (text: string, fields: Record<string, string>, extra = {}) =>
    reply(text, defaultFormValues, { docType: PILOT, fields, ...extra });
  const progress = () =>
    page.$eval('[role="progressbar"]', (el) => [el.getAttribute("aria-valuenow"), el.getAttribute("aria-valuemax")]);

  /** Picks a document from the list and waits for its Standard Terms. */
  async function pick(id: string, name: string) {
    await page.select("#document-select", id);
    await page.waitForFunction(
      (title) => document.querySelector("h1")?.textContent === title,
      {},
      name,
    );
    await page.waitForFunction(() => !document.querySelector("article [role=status]"));
  }

  it("switches to a document picked from the list", async () => {
    await pick(PILOT, "Pilot Agreement");
    expect(await log()).toContain("Let's draft a Pilot Agreement. Who is the Customer trying the product");
    const text = await preview();
    expect(text).toContain("Order Form");
    expect(text).toContain("[Pilot Period]");
    expect(text).toContain("Standard Terms");
    expect(text).toContain("Pilot Period"); // from the fetched template
    expect(text).not.toContain("[Fill in state]");
    expect(await progress()).toEqual(["0", "7"]);
    expect(chatRequests).toEqual([]); // Picking needs no model call.
  });

  it("fills the picked document from the chat and keeps each document's values", async () => {
    await pick(PILOT, "Pilot Agreement");
    answer = () => pilotReply("Got it. How long is the pilot?", { customer: "Acme Inc", provider: "Globex" });
    await say("Acme Inc is trying Globex's product", "How long is the pilot?");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="provider"]')?.textContent === "Globex",
    );
    expect(await progress()).toEqual(["2", "7"]);
    expect(chatRequests[0]).toMatchObject({ docType: PILOT, fields: {} });

    answer = (request) => pilotReply("90 days it is.", { ...request.fields, pilotPeriod: "90 days" });
    await say("90 days", "90 days it is.");
    expect(chatRequests[1].fields).toEqual({ customer: "Acme Inc", provider: "Globex" });

    // Clicking a value asks to change it, by its label.
    await page.click('[data-field="pilotPeriod"]');
    expect(await draft()).toBe("Change the Pilot Period to ");

    // Back to the NDA and forth again: nothing is lost.
    await pick("mutual-nda", "Mutual Non-Disclosure Agreement");
    expect(await preview()).toContain("[Fill in state]");
    await pick(PILOT, "Pilot Agreement");
    expect(await preview()).toContain("90 days");
  });

  it("follows the assistant when it switches documents", async () => {
    answer = () =>
      reply("Sure, a pilot agreement. Who is the Customer trying the product?", defaultFormValues, {
        docType: PILOT,
      });
    await say("I actually need a pilot agreement", "Who is the Customer trying the product?");
    await page.waitForFunction(() => document.querySelector("h1")?.textContent === "Pilot Agreement");
    await page.waitForFunction(() => document.querySelector("article")?.textContent?.includes("[Pilot Period]"));

    answer = (request) => pilotReply("Noted.", request.fields);
    await say("Acme", "Noted.");
    expect(chatRequests[1].docType).toBe(PILOT);
  });

  it("offers the closest document when the one asked for isn't available", async () => {
    answer = () =>
      reply(
        "I can't draft employment contracts. The closest is the Professional Services Agreement. Switch to it?",
        defaultFormValues,
        { suggestion: "professional-services-agreement" },
      );
    await say("I need an employment contract", "Switch to it?");
    const button = await page.waitForSelector("::-p-text(Switch to the Professional Services Agreement)");
    await button!.click();
    await page.waitForFunction(
      () => document.querySelector("h1")?.textContent === "Professional Services Agreement",
    );
    expect(await log()).toContain("Let's draft a Professional Services Agreement.");
    expect(await page.$("::-p-text(Switch to the Professional Services Agreement)")).toBeNull();
    expect(chatRequests).toHaveLength(1);
  });

  it("downloads the picked document with its cover page", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "doc-download-"));
    try {
      const cdp = await page.createCDPSession();
      await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
      await pick(PILOT, "Pilot Agreement");
      answer = () => pilotReply("Filled in.", { customer: "Acme Inc", provider: "Globex", effectiveDate: "2027-01-04" });
      await say("Acme Inc and Globex, starting January 4, 2027", "Filled in.");
      await page.click("header button:last-of-type");

      const file = path.join(dir, "Pilot-Agreement-Acme-Inc-Globex.md");
      const deadline = Date.now() + 10_000;
      while (!existsSync(file) && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      const markdown = readFileSync(file, "utf8");
      expect(markdown).toContain("| Customer | Acme Inc |");
      expect(markdown).toContain("| Effective Date | January 4, 2027 |");
      expect(markdown).toContain("# Standard Terms");
      expect(markdown).toContain("CC BY 4.0");
      expect(markdown).not.toContain("data-field");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("renders every document without errors or accessibility problems", async () => {
    const require = createRequire(import.meta.url);
    const ids = await page.$$eval("#document-select option", (options) =>
      options.map((o) => [(o as HTMLOptionElement).value, o.textContent ?? ""]),
    );
    for (const [id, name] of ids.slice(1)) {
      await pick(id, name);
      expect(await preview()).toContain("Standard Terms");
    }
    await page.addScriptTag({ path: require.resolve("axe-core") });
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe;
      const result = await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] });
      return result.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length})`);
    });
    expect(violations).toEqual([]);
  });
});
