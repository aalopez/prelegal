# Prelegal

Draft legal agreements from the [Common Paper](https://commonpaper.com) templates in `templates/`.

## Run it (Docker)

```bash
scripts/start-linux.sh     # or start-mac.sh / start-windows.ps1
scripts/stop-linux.sh      # or stop-mac.sh  / stop-windows.ps1
```

The app is served at http://localhost:8001. Sign in with any email and password; login is a mock for now.
To use another host port, set `PRELEGAL_PORT` (e.g. `PRELEGAL_PORT=8001 scripts/start-linux.sh`, or `$env:PRELEGAL_PORT=8001` in PowerShell).
The scripts only manage the container named `prelegal`; if the port is taken by anything else they stop with a message rather than touching it.
If a `.env` file exists (see `.env.example`) it is passed to the container.

## Layout

| Path         | What                                                                         |
| ------------ | ---------------------------------------------------------------------------- |
| `frontend/`  | Next.js app, statically exported (`output: "export"`) to `frontend/out/`     |
| `backend/`   | FastAPI (uv project): `/api/*` routes, and serves the static frontend at `/` |
| `templates/` | Source legal templates (CC BY 4.0), indexed by `catalog.json`                |
| `scripts/`   | Start/stop scripts that build and run the Docker image                       |

The SQLite database (`users` table) is deleted and recreated every time the backend starts.

## Develop

```bash
# Backend: http://localhost:8000/api/health
cd backend && uv sync && uv run uvicorn --factory app.main:create_app --reload
uv run pytest

# Frontend: http://localhost:3000
cd frontend && npm install && npm run dev
npm test && npm run lint
npm run build   # static export to out/
```

Backend settings use `PRELEGAL_*` environment variables (`backend/app/settings.py`).
