import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app.db import connect, init_db
from app.main import create_app


def tables(path):
    with closing(sqlite3.connect(path)) as c:
        return {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def test_startup_creates_database_with_users_table(client, settings):
    assert settings.database_path.exists()
    assert {"users", "sessions", "documents"} <= tables(settings.database_path)
    with closing(sqlite3.connect(settings.database_path)) as c:
        cols = {r[1] for r in c.execute("PRAGMA table_info(users)")}
    assert cols == {"id", "email", "password_hash", "created_at"}


def test_startup_recreates_database_from_scratch(settings):
    init_db(settings.database_path)
    with closing(connect(settings.database_path)) as c, c:
        c.execute("INSERT INTO users (email, password_hash) VALUES ('a@b.c', 'x')")

    with TestClient(create_app(settings)):
        with closing(connect(settings.database_path)) as c:
            assert c.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0


def test_init_db_replaces_corrupt_file(tmp_path):
    path = tmp_path / "bad.db"
    path.write_bytes(b"not a database")
    init_db(path)
    assert "users" in tables(path)


def test_email_is_unique(tmp_path):
    path = tmp_path / "u.db"
    init_db(path)
    with closing(connect(path)) as c:
        c.execute("INSERT INTO users (email, password_hash) VALUES ('a@b.c', 'x')")
        with pytest.raises(sqlite3.IntegrityError):
            c.execute("INSERT INTO users (email, password_hash) VALUES ('a@b.c', 'y')")


def test_init_db_removes_stale_sidecar_files(tmp_path):
    path = tmp_path / "s.db"
    sidecars = [tmp_path / f"s.db{suffix}" for suffix in ("-wal", "-shm", "-journal")]
    for f in sidecars:
        f.write_bytes(b"stale")
    init_db(path)
    assert not any(f.exists() for f in sidecars)
    assert "users" in tables(path)
