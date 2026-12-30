# syntax=docker/dockerfile:1
# Build context is the repo root: the frontend build reads ../templates and
# the document registry in ../backend/app/documents.json.

# ---- Stage 1: static frontend export ----
FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY templates/ /app/templates/
COPY backend/app/documents.json /app/backend/app/documents.json
COPY frontend/ ./
# prebuild syncs the registry and templates into content/; output goes to out/
RUN npm run build

# ---- Stage 2: FastAPI backend serving the export ----
FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
COPY --from=frontend /app/frontend/out ./static

ENV PATH="/app/.venv/bin:$PATH" \
    PRELEGAL_STATIC_DIR=/app/static \
    PRELEGAL_DATABASE_PATH=/app/data/prelegal.db
EXPOSE 8000
CMD ["uvicorn", "--factory", "app.main:create_app", "--host", "0.0.0.0", "--port", "8000"]
