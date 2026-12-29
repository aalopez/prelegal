"""FastAPI entry point: ``uvicorn --factory app.main:create_app``."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.api import api_router
from app.db import init_db
from app.settings import Settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db(app.state.settings.database_path)
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(title="Prelegal", lifespan=lifespan)
    app.state.settings = settings
    app.include_router(api_router)

    # Mounted last: a mount at "/" matches every path, so API routes must be
    # registered first. html=True serves index.html for directories (Next's
    # trailingSlash export emits login/index.html) and 404.html when missing.
    if settings.static_dir and settings.static_dir.is_dir():
        app.mount("/", StaticFiles(directory=settings.static_dir, html=True), name="frontend")
    return app
