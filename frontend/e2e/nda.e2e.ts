import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

let browser: Browser;
let page: Page;
let pageErrors: string[];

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
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") pageErrors.push(msg.text());
  });
  await page.goto(URL, { waitUntil: "networkidle0" });
});

afterEach(async () => {
  await page.close();
  expect(pageErrors).toEqual([]);
});

const preview = (p: Page = page) => p.$eval("article.nda-document", (el) => el.textContent ?? "");

async function type(selector: string, text: string) {
  await page.click(selector, { count: 3 });
  await page.keyboard.press("Backspace");
  await page.type(selector, text);
}

describe("Mutual NDA creator", () => {
  it("loads with the form, the agreement and no errors", async () => {
    expect(await page.title()).toBe("Mutual NDA Creator | Prelegal");
    expect(await page.$eval("h1", (el) => el.textContent)).toBe("Mutual NDA Creator");
    const text = await preview();
    expect(text).toContain("Mutual Non-Disclosure Agreement");
    expect(text).toContain("Standard Terms");
    expect(text).toContain("[Fill in state]");
  });

  it("fills the agreement as the user types and tracks progress", async () => {
    await type("#field-governingLaw", "Delaware");
    await type("#field-jurisdiction", "New Castle, DE");
    await type("#field-party1-company", "Acme Inc");
    await type("#field-party2-company", "Globex");

    await page.waitForFunction(() =>
      document.querySelector('[data-field="party2.company"]')?.textContent === "Globex",
    );
    const text = await preview();
    expect(text).toContain("Governing Law: Delaware");
    expect(text).toContain("Jurisdiction: New Castle, DE");
    expect(text).not.toContain("[Fill in state]");
    expect(
      await page.$eval('[data-field="governingLaw"]', (el) => el.className),
    ).toBe("nda-filled");
    expect(
      await page.$eval('[role="progressbar"]', (el) => el.getAttribute("aria-valuenow")),
    ).toBe("5");
  });

  it("switches the term options and keeps the chosen years", async () => {
    await page.select('select[aria-label="MNDA term in years"]', "3");
    await page.waitForFunction(() =>
      document.querySelector('[data-field="mndaTerm"]')?.textContent === "3 years",
    );

    await page.click('input[name="mndaTerm"]:not(:checked)');
    await page.waitForFunction(
      () => document.querySelectorAll(".nda-check-on").length === 2 &&
        [...document.querySelectorAll(".task-list-item")]
          .find((li) => li.textContent?.includes("Continues until terminated"))
          ?.querySelector(".nda-check-on") != null,
    );

    // Back to "Expires": the 3 years are still chosen.
    await page.click('input[name="mndaTerm"]:not(:checked)');
    expect(await page.$eval('select[aria-label="MNDA term in years"]', (el) => el.value)).toBe("3");
    expect(await preview()).toContain("Expires 3 years from Effective Date.");
  });

  it("fills the effective date with today", async () => {
    await page.evaluate(() => {
      [...document.querySelectorAll("button")].find((b) => b.textContent === "Use today")?.click();
    });
    const expected = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    await page.waitForFunction(
      (date) => document.querySelector('[data-field="effectiveDate"]')?.textContent === date,
      {},
      expected,
    );
  });

  it("jumps to the form field when a blank in the agreement is clicked", async () => {
    await page.click('[data-field="governingLaw"]');
    await page.waitForFunction(() => document.activeElement?.id === "field-governingLaw");
  });

  it("shows typed HTML as text and never runs it", async () => {
    await type("#field-party1-company", '<img src=x onerror="window.__xss=1">');
    await page.waitForFunction(() =>
      document.querySelector('[data-field="party1.company"]')?.textContent?.includes("<img"),
    );
    expect(await page.$$eval("article img", (imgs) => imgs.length)).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  it("downloads the filled agreement as Markdown without preview marks", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "nda-download-"));
    try {
      const cdp = await page.createCDPSession();
      await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir });

      await type("#field-party1-company", "Acme Inc");
      await type("#field-party2-company", "Globex");
      await type("#field-governingLaw", "Delaware");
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
    expect(await visible("#pane-edit")).toBe(false);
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

    expect(await shown("#pane-edit")).toBe(true);
    expect(await shown("#pane-preview")).toBe(false);

    await page.click('[role="tab"][aria-controls="pane-preview"]');
    expect(await shown("#pane-edit")).toBe(false);
    expect(await shown("#pane-preview")).toBe(true);

    // Tapping a blank takes the user back to its field.
    await page.click('[data-field="jurisdiction"]');
    await page.waitForFunction(() => document.activeElement?.id === "field-jurisdiction");
    expect(await shown("#pane-edit")).toBe(true);

    // Nothing is wider than the screen.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  it("stays responsive while typing", async () => {
    // Record every input event's duration (what INP measures).
    await page.evaluate(() => {
      (window as unknown as { __events: number[] }).__events = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          (window as unknown as { __events: number[] }).__events.push(entry.duration);
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
    });

    const sentence = "Exploring a joint venture to build and sell widgets together. ";
    await page.click("#field-purpose", { count: 3 });
    await page.type("#field-purpose", sentence.repeat(2));
    await page.waitForFunction(
      (text) => document.querySelector('[data-field="purpose"]')?.textContent === text,
      {},
      sentence.repeat(2).trim(),
    );

    const durations = await page.evaluate(() => (window as unknown as { __events: number[] }).__events);
    const slowest = Math.max(0, ...durations);
    // "Good" INP is under 200 ms.
    expect(slowest).toBeLessThan(200);
  });

  it("has no serious accessibility problems (axe-core)", async () => {
    const require = createRequire(import.meta.url);
    await page.addScriptTag({ path: require.resolve("axe-core") });
    const violations = await page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; impact: string; nodes: unknown[] }[] }> } }).axe;
      const result = await axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"],
      });
      return result.violations.map((v) => `${v.impact}: ${v.id} (${v.nodes.length})`);
    });
    expect(violations.filter((v) => v.startsWith("serious") || v.startsWith("critical"))).toEqual([]);
    expect(violations).toEqual([]);
  });
});
