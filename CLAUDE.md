# Prelegal Project

## Overview

This is a SAAS project to allow user to draft legal documents based on templates inthe templates directory. The users will access an AI chat in order to estabnlish what document they want abd how to fill in the fields. Te availabale doucments are covered in catalog.json file in the project root, included here:

@catalog.json

Current state: the V1 technical foundation (frontend, backend, temporary database, Docker, start/stop scripts) is in place, every document in the catalog can be drafted through an AI chat, users sign up and sign in for real, and each user's drafts are saved and can be reopened. See "Implementation Status" at the end.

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

Backend available at http://localhost:8001 (host port overridable with PRELEGAL_PORT; the container listens on 8000)
```

# Color Scheme

Accent Yellow: #ecad0a
Blue primary: #209dd7
Purple secondar: #753991 (submit buttons)
Dark Navy: #032147 (headings)
Gray Text: #888888 (the UI uses Tailwind `zinc-500` for small gray text, since #888888 on white is below WCAG AA contrast)

# Implementation Status

**PL-2 (merged):** CommonPaper templates in `templates/` and `catalog.json` (CC BY 4.0).

**PL-3 (merged):** First Mutual NDA creator: live preview and download as PDF (`@react-pdf/renderer`, `frontend/lib/pdf.tsx`) or Markdown. Its form and NDA-only code were later replaced by the chat (PL-5) and the document registry (PL-6).

**PL-4 (merged): V1 foundation**
- **Backend** (`backend/`): a FastAPI app factory (`app/main.py`, run with `uvicorn --factory app.main:create_app`) and `PRELEGAL_*` settings via pydantic-settings (`app/settings.py`). API routes live under `/api` (`app/api/`): `GET /api/health` and `POST /api/chat` (since PL-7 also `/api/auth/*` and `/api/documents`). On startup, `app/db.py` deletes the SQLite database and its sidecar files and recreates it (since PL-7: `users`, `sessions` and `documents` tables). The static export is mounted at `/` after the API routes.
- **Frontend**: a Next.js 16 static export with `trailingSlash`, so pages are emitted as `login/index.html`. `cacheComponents` and `"use cache"` are off because static export doesn't support them. Route groups: `app/(public)/login`, and `app/(app)/`, which is guarded client-side by `RequireAuth` and shows `AppHeader`.
- **Auth boundary**: components use `useAuth()` from `lib/auth/AuthProvider.tsx`; the provider takes an `AuthClient` (`lib/auth/types.ts`). PL-4 shipped a mock; PL-7 replaced it with the API-backed client.
- **Brand colours** are Tailwind tokens in `globals.css`: `accent`, `primary`, `secondary`, `navy`, `muted`. The UI is light-only. Legal document typography is the `.legal-doc` class there.
- **Docker**: a multi-stage `Dockerfile` built from the repo root (the frontend build needs `templates/` and `backend/app/documents.json`). The mac and linux scripts wrap the shared `scripts/_start.sh` and `_stop.sh`. The scripts only touch the `prelegal` container, and if `.env` exists it is passed to the container.
- **Tests**: `cd backend && uv run pytest`, and `cd frontend && npm test` (vitest + jsdom + Testing Library). Also run `npm run lint` and `npm run build` in `frontend/`.

**PL-5 (merged): AI chat**
- The left pane is `components/ChatPanel.tsx`: a static greeting (listing the supported documents), then freeform chat. Each turn POSTs the recent history (`recentHistory` in `lib/chat.ts`), the current `DocValues` and today's date to `POST /api/chat`. The response's full values replace the client state, so the preview and downloads update. (Since PL-7 the chat is also saved with the document; see below.)
- `app/llm.py` is the only module that imports LiteLLM (`complete(messages, response_model, settings)`, structured output via `response_format`). It maps provider errors to `LLMUnavailable`/`LLMTimeout`/`LLMError`, which become 503/504/502. `app/api/chat.py` is the chat route; the model sees only what the client sends (since PL-7 it also saves each turn).
- Config: `PRELEGAL_LLM_MODEL` (default `anthropic/claude-haiku-5-5`), `PRELEGAL_LLM_TIMEOUT_SECONDS` and `PRELEGAL_LLM_MAX_TOKENS`. LiteLLM reads `ANTHROPIC_API_KEY` itself. See `.env.example`.
- Tests: an autouse `fake_llm` fixture in `backend/tests/conftest.py` replaces `litellm.completion`, so no test reaches a provider.
- Since PL-7, `/api/chat` requires sign-in (401 otherwise).

**PL-6 (merged): All catalog documents**
- **Registry**: `backend/app/documents.json` lists the 11 documents (id, name, templates, the two party roles, shared fields used, per-document fields with type text/date/years/choice, required, default, description, guidance). It is the single source for both sides: `app/documents.py` loads and validates it at import, and `frontend/scripts/sync-templates.mjs` copies it and every referenced template into `frontend/content/`. To add a document, add an entry here; for documents without their own cover template, tests check every term the template references is a role or field label.
- **Values** (`DocValues` in `app/documents.py`, mirrored in `frontend/lib/documents.ts`): `documentType` ("" until chosen), shared `effectiveDate`/`governingLaw`/`chosenCourts`, `party1`/`party2`, and `terms` (the document's own fields, all strings; "years" hold digits). The backend rejects unknown documents, terms or invalid values (including impossible dates such as 2026-02-31) with 422.
- **Chat turn**: the model returns `ChatTurn` with `document_type` (`"unchanged"` or an id; no nullable fields, because Anthropic rejects schemas with more than 16) plus a flat `{field, value}` list (`field` is a plain id, validated server-side against the current document). `ChatTurn.apply` switches documents (parties and shared fields carry over, terms reset to defaults) and skips unusable values one by one. The prompt lists every document with its field ids, so the model can choose and fill in one turn, and tells it to decline unsupported documents and offer the closest supported one.
- **Rendering** (`lib/documents.ts`): documents with their own cover template (the Mutual NDA) use `lib/nda.ts` (output unchanged; golden fixtures in `lib/__fixtures__/`); the others get a generated key-terms cover page plus their standard terms with spans turned into bold defined terms (`stripTemplateMarkup`, bold-aware). Shared Markdown helpers (escaping, dates, signature table) are in `lib/markdown.ts`. `components/DocumentCreator.tsx` lists the supported documents until one is chosen, then shows the preview with a not-legal-advice note above it (PL-7 turned this into the draft notice, also added to the downloads). `lib/pdf.tsx` exports `DocumentPdf` (hierarchical 1.1 numbering; the page-number footer is anchored with `top` because `bottom` broke long documents).

**PL-7 (merged): Accounts, saved documents, polish**
- **Auth** (`app/api/auth.py`): `POST /api/auth/signup|login|logout`, `GET /api/auth/me`. Passwords are hashed with stdlib scrypt (`app/security.py`); emails are lowercased; duplicates are 409; bad credentials are one 401 for unknown email and wrong password (a dummy hash keeps timing equal). A session is a random token in the HttpOnly, SameSite=Lax `prelegal_session` cookie; only its sha256 is stored (`sessions` table, `PRELEGAL_SESSION_TTL_DAYS`, `PRELEGAL_COOKIE_SECURE` for HTTPS). Restarting the container wipes the database, so everyone is signed out and drafts are gone.
- **Dependencies** (`app/api/deps.py`): `Db` is one SQLite connection per request (committed before the response is sent via `scope="function"`, rolled back on errors); `CurrentUser` raises 401. All SQL lives in `app/store.py`; every document query is scoped by `user_id` and another user's document is a 404.
- **Saving**: `POST /api/chat` requires sign-in and saves each successful turn: the first turn that chooses a document creates a row (title derived from the document name and companies), the response carries `documentId`, and later turns send it back; the server appends the exchange to the stored chat (the client only sends recent history). A bad `documentId` is a 404 before the model is called. `GET /api/documents`, `GET|DELETE /api/documents/{id}` list, reopen and delete.
- **Frontend**: `lib/api.ts` (`apiFetch`, `ApiError` with a user-safe message; a 401 outside `/api/auth/` signs the user out via `onUnauthorized`), `lib/auth/apiAuthClient.ts` (the default `AuthClient`; the mock is gone, tests use `fakeAuthClient` in `components/test-utils.tsx`), `lib/savedDocuments.ts`. `components/Workspace.tsx` reads `?doc=ID` (reopen) or `?new=` (fresh document; the header's New document sets it) since static export has no dynamic routes, and remounts `DocumentCreator` by key. `DocumentCreator` owns values, messages and `documentId`; `ChatPanel` is controlled and exposes a `ChatHandle` so the document cards can send a starter message. Assistant messages (and the greeting) render as Markdown via `components/ChatMarkdown.tsx` (no raw HTML; links open in a new tab; `.chat-md` styles in `globals.css`), and the prompt asks for light Markdown replies; user messages stay plain text. Pages: `/login/`, `/signup/` (`AuthShell` + `AuthForm`), `/` and `/documents/` (`DocumentsList`).
- **Disclaimer**: `DRAFT_NOTICE` (`lib/disclaimer.ts`) is a banner above the preview, a quote at the top of the Markdown download, and a line in the top margin of every PDF page (`DocumentPdf`'s `notice`). It is never part of `renderDocument`, so the golden fixtures are unchanged. The footer repeats it.
- **UI**: primitives in `components/ui/` (Button/ButtonLink, Input, Card, Alert, Spinner, Toast via `useToast`), `lucide-react` icons, `Logo`, header with nav and account menu, footer, Chat/Document tabs below `lg`. Geist is now actually used (the Arial override is gone).
- Tests: `stubFetch` (route by "METHOD path") and `renderWithProviders` in `components/test-utils.tsx`; backend `sign_up` and `other_client` fixtures in `tests/conftest.py`.

**Open follow-ups from the PL-6 review** (need a decision on legal wording):
- The generated cover-page intro says the cover page controls over conflicts; that wording is ours, not Common Paper's.
- The DPA's standard terms say the cover page holds the SCC/UK Addendum annex information, which the generated cover page doesn't collect.
- In the BAA an omitted term means "none", but blanks render as a blank line.
