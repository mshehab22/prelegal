# Prelegal frontend

A Next.js app, currently the **Mutual NDA Creator** (Jira PL-3). The user fills in the key terms of a Mutual NDA in a form, sees the full agreement with those terms filled in as they type, and downloads it.

## Run it

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Other scripts: `npm run build` (static export to `out/`, which the FastAPI backend serves), `npm run lint`.

## Tests

- `npm test`: unit tests (Vitest) for filling the agreement, run against the real template files.
- `npm run test:e2e`: builds the static export, serves it through the FastAPI backend on port 3210 (needs `uv` on PATH, or set `UV` to its path) and drives it in headless Chrome (puppeteer-core). It covers live filling, the term options, "Use today", clicking a blank to jump to its field, escaping of typed HTML, the Markdown download, print layout, the phone layout, typing responsiveness (every input event under 200 ms), and an axe-core accessibility scan. It uses your installed Chrome; set `CHROME_PATH` if it is somewhere unusual.

Run every command from `frontend/`: the app reads the agreement text from `../catalog.json` and `../templates/`.

## How it works

- `src/lib/nda/loadTemplates.ts` (server only) looks up the `mutual-nda` entry in `catalog.json` and reads its cover page and Standard Terms from `templates/`. The page is prerendered at build time into a static export (`output: "export"` in `next.config.ts`), so server-only features such as API routes, server actions and Cache Components are not available; API calls go to the FastAPI backend under `/api`.
- `src/lib/nda/fillCoverPage.ts` fills the cover page's blanks, checkboxes and signature table from the form values and appends the Standard Terms. User text is escaped so it reads as plain text. If an expected blank is missing from the template, it throws, and the page fills the template once at build time, so a change to the dataset fails the build rather than leaving a blank unfilled. The tests run against the real template files.
- `src/components/NdaCreator.tsx` holds the form state, the toolbar and the two panes (tabs on phones). The preview and the download are both built by `fillCoverPage`; the preview adds highlights (`{ highlight: true }`): values the user filled in, and blanks still open in amber. Clicking one focuses its form field.
- The interface is set in Inter and the agreement in Source Serif 4, both self-hosted by `next/font`.
- **Download (.md)** saves the filled agreement as Markdown. **Print / Save as PDF** opens the browser's print dialog. The print styles hide the form and start the Standard Terms on a new page.

The agreement is the Common Paper Mutual NDA v1.0, used under CC BY 4.0 (see `templates/LICENSE.txt`).
