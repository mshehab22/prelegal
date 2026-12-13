# Prelegal frontend

A Next.js app, currently the **Mutual NDA Creator** (Jira PL-3, chat added in PL-5). The user chats with an AI assistant about their deal; it asks about the agreement and fills in the Mutual NDA as they answer. The full agreement updates beside the chat, and the user can download or print it.

## Run it

The chat calls the FastAPI backend at `/api/chat`, so run the app through the backend:

```bash
cd frontend && npm install && npm run build        # static export to out/
cd ../backend && uv run uvicorn app.main:app       # http://localhost:8000
```

`npm run dev` (http://localhost:3000) still works for layout work, but it has no `/api`, so sending a chat message shows an error. Other scripts: `npm run lint`.

## Tests

- `npm test`: unit tests (Vitest) for filling the agreement, run against the real template files, and for the chat client (`src/lib/nda/chat.ts`).
- `npm run test:e2e`: builds the static export, serves it through the FastAPI backend on port 3210 (needs `uv` on PATH, or set `UV` to its path) and drives it in headless Chrome (puppeteer-core). The tests never call the real model: they answer `/api/chat` themselves. They cover filling the agreement from chat replies, the request sent each turn, term options and dates, clicking a field to ask for a change, errors (the message is kept), Send rules (Enter, Shift+Enter, one request at a time), escaping of HTML in replies and values, the Markdown download, print layout, the phone layout, responsiveness (every input event under 200 ms), and axe-core accessibility scans before and during a conversation. It uses your installed Chrome; set `CHROME_PATH` if it is somewhere unusual.

Run every command from `frontend/`: the app reads the agreement text from `../catalog.json` and `../templates/`.

## How it works

- `src/lib/nda/loadTemplates.ts` (server only) looks up the `mutual-nda` entry in `catalog.json` and reads its cover page and Standard Terms from `templates/`. The page is prerendered at build time into a static export (`output: "export"` in `next.config.ts`), so server-only features such as API routes, server actions and Cache Components are not available; API calls go to the FastAPI backend under `/api`.
- `src/components/NdaChat.tsx` is the conversation. Each message sends the whole conversation and the current values to `/api/chat` (`src/lib/nda/chat.ts`); the reply comes back with the updated values. The backend asks the model only for the fields the user just gave and merges them in (`backend/app/chat.py`). Messages are shown as plain text. If the assistant is unavailable, the message goes back into the box so the user can send it again.
- `src/lib/nda/fillCoverPage.ts` fills the cover page's blanks, checkboxes and signature table from the values and appends the Standard Terms. Values are escaped so they read as plain text. If an expected blank is missing from the template, it throws, and the page fills the template once at build time, so a change to the dataset fails the build rather than leaving a blank unfilled.
- `src/components/NdaCreator.tsx` holds the values, the toolbar and the two panes (tabs on phones). The preview and the download are both built by `fillCoverPage`; the preview adds highlights (`{ highlight: true }`): filled values, and blanks still open in amber. Clicking one puts a change request ("Change the governing law to ") in the chat box.
- The interface is set in Inter and the agreement in Source Serif 4, both self-hosted by `next/font`.
- **Download (.md)** saves the filled agreement as Markdown. **Print / Save as PDF** opens the browser's print dialog. The print styles hide the chat and start the Standard Terms on a new page.

The agreement is the Common Paper Mutual NDA v1.0, used under CC BY 4.0 (see `templates/LICENSE.txt`).
