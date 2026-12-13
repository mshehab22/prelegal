# Prelegal frontend

A Next.js app that drafts any of the 11 agreements in `catalog.json` by chat (Jira PL-3, chat added in PL-5, all document types in PL-6). The user tells an AI assistant what they need; it picks the document (or, for one we don't offer, suggests the closest one), asks about the deal and fills in the agreement as they answer. The full agreement updates beside the chat, and the user can download or print it.

## Run it

The chat calls the FastAPI backend at `/api/chat`, so run the app through the backend:

```bash
cd frontend && npm install && npm run build        # static export to out/
cd ../backend && uv run uvicorn app.main:app       # http://localhost:8000
```

`npm run dev` (http://localhost:3000) still works for layout work, but it has no `/api`, so sending a chat message shows an error. Other scripts: `npm run lint`.

## Tests

- `npm test`: unit tests (Vitest) for filling the NDA cover page and building the other documents' cover pages, run against the real template files and document list, and for the chat client (`src/lib/chat.ts`).
- `npm run test:e2e`: builds the static export, serves it through the FastAPI backend on port 3210 (needs `uv` on PATH, or set `UV` to its path) and drives it in headless Chrome (puppeteer-core). The tests never call the real model: they answer `/api/chat` themselves. They cover filling the NDA from chat replies, the request sent each turn, term options and dates, clicking a field to ask for a change, errors (the message is kept), Send rules (Enter, Shift+Enter, one request at a time), escaping of HTML in replies and values, the Markdown download, print layout, the phone layout, responsiveness (every input event under 200 ms) and axe-core scans. For the other documents they cover picking one from the list, the assistant switching documents, the "Switch to" suggestion for a document we don't offer, values kept per document, the download, and rendering all 10. It uses your installed Chrome; set `CHROME_PATH` if it is somewhere unusual.

Run every command from `frontend/`: the app reads `../catalog.json`, `../templates/` and `../backend/app/documents.json`.

## How it works

- `backend/app/documents.json` lists the documents: name, description, template file, the question to start with, and, for every document but the Mutual NDA, its fields (label, cover page section, hint, required or not). The backend reads it at runtime and `src/lib/documents/loadDocuments.ts` reads it at build time, so the two always agree.
- The Mutual NDA, the default, has its own cover page in the dataset. `src/lib/nda/loadTemplates.ts` (server only) reads it and the Standard Terms at build time, and `src/lib/nda/fillCoverPage.ts` fills its blanks, checkboxes and signature table. If an expected blank is missing from the template, it throws, and the page fills the template once at build time, so a change to the dataset fails the build.
- The other 10 documents are Standard Terms only. `src/lib/documents/coverPage.ts` generates their cover page: one table per section (Cover Page, Key Terms, Order Form, Statement of Work, Business Terms), a signature block for the two parties, and the CC BY 4.0 credit. Their Standard Terms are fetched from `/templates/` when the document is first opened; `scripts/copy-templates.mjs` copies them into `public/templates/` before `npm run dev` and `npm run build`.
- `src/components/DocumentCreator.tsx` holds the current document, each document's values (switching loses nothing), the conversation, the toolbar and the two panes (tabs on phones). Each message sends the recent conversation, the document and its values to `/api/chat` (`src/lib/chat.ts`); the reply comes back with the updated values, or with another document if the assistant switched, or with a suggested document, shown as a "Switch to" button. `src/components/ChatPanel.tsx` shows the conversation as plain text. If the assistant is unavailable, the message goes back into the box so the user can send it again.
- `src/components/DocumentPreview.tsx` renders the cover page and Standard Terms. The preview and the download are built by the same functions; the preview adds highlights (`{ highlight: true }`): filled values, and blanks still open in amber. Clicking one puts a change request ("Change the governing law to ") in the chat box.
- The page is prerendered at build time into a static export (`output: "export"` in `next.config.ts`), so server-only features such as API routes, server actions and Cache Components are not available; API calls go to the FastAPI backend under `/api`.
- The interface is set in Inter and the agreement in Source Serif 4, both self-hosted by `next/font`.
- **Download (.md)** saves the filled agreement as Markdown. **Print / Save as PDF** opens the browser's print dialog. The print styles hide the chat and start the Standard Terms on a new page.

The agreements are Common Paper standards, used under CC BY 4.0 (see `templates/LICENSE.txt`).
