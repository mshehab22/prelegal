# prelegal
A platform for drafting common legal agreements

> **Status: In progress.** This project is under active development and is expected to be completed by **December 18, 2026**.

## Run it

Needs Docker. Copy `.env.example` to `.env` and add your `OPENROUTER_API_KEY`, then:

| OS | Start | Stop |
|---|---|---|
| macOS | `scripts/start-mac.sh` | `scripts/stop-mac.sh` |
| Linux | `scripts/start-linux.sh` | `scripts/stop-linux.sh` |
| Windows | `scripts\start-windows.ps1` | `scripts\stop-windows.ps1` |

Start builds the image and runs one container named `prelegal` at http://localhost:8000. Stop removes that container. The SQLite database lives inside the container and is recreated empty on every start.

## Layout

- `frontend/`: Next.js app, exported as static files (`frontend/out`). See [frontend/README.md](frontend/README.md).
- `backend/`: FastAPI app (uv project). It serves the JSON API under `/api` (including `/api/chat`, the AI assistant, which calls a free OpenRouter model through LiteLLM) and the exported frontend for every other path. `app/documents.json` lists the documents the assistant can draft and their fields; the frontend build reads it too.
- `catalog.json` and `templates/`: the legal agreement templates (Common Paper, CC BY 4.0).
- `scripts/`: start and stop scripts. `Dockerfile`: the two-stage image (Node builds the frontend, Python runs the backend).

## Develop without Docker

```bash
cd frontend && npm install && npm run build    # writes frontend/out
cd ../backend && uv run uvicorn app.main:app --reload    # http://localhost:8000
```

For UI work, `cd frontend && npm run dev` runs the Next.js dev server on http://localhost:3000.

## Tests

- Backend: `cd backend && uv run pytest` (the chat tests use a fake model; set `RUN_LIVE_LLM=1` to also run one test against the real model, which uses one free OpenRouter request)
- Frontend unit tests: `cd frontend && npm test`
- Browser tests: `cd frontend && npm run test:e2e` (builds the frontend, then serves it through the FastAPI backend on port 3210; needs `uv` on PATH and Chrome)
