# syntax=docker/dockerfile:1

# Stage 1: build the Next.js frontend as static files (frontend/out).
FROM node:24-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
# The build reads ../catalog.json, ../templates (src/lib/nda/loadTemplates.ts,
# scripts/copy-templates.mjs) and the document list (src/lib/documents/loadDocuments.ts).
COPY catalog.json /app/catalog.json
COPY templates /app/templates
COPY backend/app/documents.json /app/backend/app/documents.json
COPY frontend/ ./
RUN npm run build

# Stage 2: the FastAPI backend, which serves the API and the static files.
FROM python:3.13-slim AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev
COPY backend/app ./app
COPY --from=frontend /app/frontend/out /app/frontend/out

ENV PATH="/app/backend/.venv/bin:$PATH" \
    PRELEGAL_STATIC_DIR=/app/frontend/out \
    PRELEGAL_DB_PATH=/app/data/prelegal.db

RUN useradd --system app && mkdir /app/data && chown app /app/data
USER app

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"

# One worker only: each startup deletes and recreates the SQLite database.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
