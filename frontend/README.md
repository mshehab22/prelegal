# Prelegal frontend

A Next.js app, currently the **Mutual NDA Creator** (Jira PL-3). The user fills in the key terms of a Mutual NDA in a form, sees the full agreement with those terms filled in as they type, and downloads it.

## Run it

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Other scripts: `npm run build`, `npm start`, `npm run lint`, `npm test` (Vitest).

Run every command from `frontend/`: the app reads the agreement text from `../catalog.json` and `../templates/`.

## How it works

- `src/lib/nda/loadTemplates.ts` (server only) looks up the `mutual-nda` entry in `catalog.json` and reads its cover page and Standard Terms from `templates/`. The page is prerendered at build time.
- `src/lib/nda/fillCoverPage.ts` fills the cover page's blanks, checkboxes and signature table from the form values and appends the Standard Terms. User text is escaped so it reads as plain text. If an expected blank is missing from the template, it throws, and the page fills the template once at build time, so a change to the dataset fails the build rather than leaving a blank unfilled. The tests run against the real template files.
- `src/components/NdaCreator.tsx` holds the form state. The preview and the download are both built by `fillCoverPage`, so the file matches what the user sees.
- **Download (.md)** saves the filled agreement as Markdown. **Print / Save as PDF** opens the browser's print dialog. The print styles hide the form and start the Standard Terms on a new page.

The agreement is the Common Paper Mutual NDA v1.0, used under CC BY 4.0 (see `templates/LICENSE.txt`).
