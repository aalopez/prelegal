# Prelegal Project

## Overview

This is a SAAS project to allow user to draft legal documents based on templates inthe templates directory. The users will access an AI chat in order to estabnlish what document they want abd how to fill in the fields. Te availabale doucments are covered in catalog.json file in the project root, included here:

@catalog.json

Current state: the V1 technical foundation (frontend, backend, temporary database, Docker, start/stop scripts) is in place, and the Mutual NDA is filled in through an AI chat. It is still the only document, and login is a mock. See "Implementation Status" at the end.

# Developmnet process

WHne instructed to build a feature: 1. user your attalssian tools to read the feature instruction from Jira.

2. Develop the feature - do note skip any step ffrom the feature-dev 7 step process
3. Thoroughly test the feature with =unit test and integration tests and fix any issues.
4. Submit a PR using your github tools.

# AI Design

When writing code to make calls to LLMs, Use LiteLLM as the LLM abstraction layer. Initially use the Anthropic API with my existing API credentials. Make the model configurable through environment variables. Do not tightly couple application logic to any particular inference provider.

# Technical Design

the entire project should be packaged in a docker container. The backend should be in backend/ abnd be a uv project, using FastAPI.
THe fronend should be in frontend/
The database should be SQLLite and be created from scratch each time the Docker container is brought up, allowing for user table with sign up and sign in.
The frontend is statically built (Next.js `output: "export"`) and served by FastAPI. There are scripts/ for:

```bash
# Mac

scripts/start-mac.sh #start
scripts/stop-mac.sh #stop

# Linux

scripts/start-linux.sh #start
scripts/stop-linux.sh #stop

# Windows

scripts/start-windows.ps1 #start
scripts/stop-windows.ps1

Backend available at http://localhost:8000 (host port overridable with PRELEGAL_PORT)
```

# Color Scheme

Accent Yellow: #ecad0a
Blue primary: #209dd7
Purple secondar: #753991 (submit buttons)
Dark Navy: #032147 (headings)
Gray Text: #888888

# Implementation Status

**PL-2 (merged):** CommonPaper templates in `templates/` and `catalog.json` (CC BY 4.0).

**PL-3 (merged):** Mutual NDA creator. A form fills the cover page and standard terms with a live preview (`frontend/lib/nda.ts`), and you can download the result as a PDF (`@react-pdf/renderer`, `lib/pdf.tsx`) or as Markdown. Templates are copied into `frontend/content/` at build time by `frontend/scripts/sync-templates.mjs`.

**PL-4 (merged): V1 foundation**
- **Backend** (`backend/`): a FastAPI app factory (`app/main.py`, run with `uvicorn --factory app.main:create_app`) and `PRELEGAL_*` settings via pydantic-settings (`app/settings.py`). API routes live under `/api` (`app/api/`); so far there is only `GET /api/health`. On startup, `app/db.py` deletes the SQLite database and its sidecar files and recreates it with a `users` table (email UNIQUE, password_hash), which is not used yet. The static export is mounted at `/` after the API routes.
- **Frontend**: a Next.js 16 static export with `trailingSlash`, so pages are emitted as `login/index.html`. `cacheComponents` and `"use cache"` are off because static export doesn't support them. Route groups: `app/(public)/login`, and `app/(app)/`, which is guarded client-side by `RequireAuth` and shows `AppHeader`.
- **Mock auth**: any credentials work, and the session is kept in localStorage. It is UX only, not security. Components use `useAuth()` from `lib/auth/AuthProvider.tsx`; the provider takes an `AuthClient` (`lib/auth/types.ts`). To add real auth, write an API-backed client to replace `mockAuthClient`.
- **Brand colours** are Tailwind tokens in `globals.css`: `accent`, `primary`, `secondary`, `navy`, `muted`. The UI is light-only.
- **Docker**: a multi-stage `Dockerfile` built from the repo root (the templates are needed). The mac and linux scripts wrap the shared `scripts/_start.sh` and `_stop.sh`. The scripts only touch the `prelegal` container, and if `.env` exists it is passed to the container.
- **Tests**: `cd backend && uv run pytest`, and `cd frontend && npm test` (vitest + jsdom + Testing Library). Also run `npm run lint` and `npm run build` in `frontend/`.

**PL-5: AI chat (Mutual NDA only)**
- The NDA form is gone. The left pane is `components/ChatPanel.tsx`: a static greeting, then freeform chat. Each turn POSTs the recent history (`recentHistory` in `lib/chat.ts`), the current `NdaValues` and today's date to `POST /api/chat`. The response's full values replace the client state, so the preview and downloads update as before. Chat state is in memory only.
- Backend: `app/llm.py` is the only module that imports LiteLLM (`complete(messages, response_model, settings)`, structured output via `response_format`). It maps provider errors to `LLMUnavailable`/`LLMTimeout`/`LLMError`, which become 503/504/502. `app/nda.py` holds the Pydantic `NdaValues` (camelCase aliases mirroring `lib/nda.ts`), the `ChatTurn` the model returns (a flat list of `{field, value}` updates, because Anthropic rejects schemas with more than 16 nullable fields), the all-optional `NdaUpdate` built from it, `apply_updates` (None = unchanged, parties merge per field) and the system prompt. `app/api/chat.py` is the stateless route.
- Config: `PRELEGAL_LLM_MODEL` (default `anthropic/claude-haiku-5-5`), `PRELEGAL_LLM_TIMEOUT_SECONDS` and `PRELEGAL_LLM_MAX_TOKENS`. LiteLLM reads `ANTHROPIC_API_KEY` itself. See `.env.example`.
- Tests: an autouse `fake_llm` fixture in `backend/tests/conftest.py` replaces `litellm.completion`, so no test reaches a provider.
- `/api/chat` is unauthenticated until real sign-in exists.

**Not yet built:** real sign-up/sign-in, and documents other than the Mutual NDA.
