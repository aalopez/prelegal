"""SQLite access. The database is temporary: rebuilt from scratch at startup."""

import sqlite3
from contextlib import closing
from pathlib import Path

SCHEMA = """
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,  -- sha256 of the cookie value
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL      -- ISO 8601 UTC
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL,
    title TEXT NOT NULL,
    values_json TEXT NOT NULL,    -- DocValues, camelCase
    messages_json TEXT NOT NULL,  -- the chat, without the static greeting
    created_at TEXT NOT NULL,     -- ISO 8601 UTC
    updated_at TEXT NOT NULL
);
CREATE INDEX documents_user_updated ON documents(user_id, updated_at DESC);
"""


def connect(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(path: Path) -> None:
    """Delete any existing database at ``path`` and create a fresh schema."""
    path.parent.mkdir(parents=True, exist_ok=True)
    # Remove sidecar files too: a leftover hot rollback journal (default mode)
    # or WAL paired with a new database file is a documented corruption risk
    # (https://www.sqlite.org/howtocorrupt.html, section 1.4).
    for suffix in ("", "-wal", "-shm", "-journal"):
        Path(f"{path}{suffix}").unlink(missing_ok=True)
    with closing(connect(path)) as conn, conn:
        conn.executescript(SCHEMA)
