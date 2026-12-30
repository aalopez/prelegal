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

    # Any LiteLLM model string; the prefix picks the provider. Credentials are
    # read by LiteLLM from the provider's own env vars (e.g. ANTHROPIC_API_KEY).
    llm_model: str = "anthropic/claude-haiku-5-5"
    llm_timeout_seconds: float = 60
    llm_max_tokens: int = 1024

    # Sign-in sessions (an HttpOnly cookie). Turn cookie_secure on when served
    # over HTTPS; it is off by default because the container serves plain HTTP.
    session_ttl_days: int = 14
    cookie_secure: bool = False
