"""Application configuration, read from ``PRELEGAL_*`` environment variables."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PRELEGAL_")

    # SQLite file; deleted and recreated on every startup.
    database_path: Path = Path("data/prelegal.db")
    # Statically exported frontend (``next build`` output). Skipped if missing,
    # so the API can run on its own in development and tests.
    static_dir: Path | None = Path("static")
