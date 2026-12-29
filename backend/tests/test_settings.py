from pathlib import Path

from app.settings import Settings


def test_settings_read_from_env(monkeypatch, tmp_path):
    monkeypatch.setenv("PRELEGAL_DATABASE_PATH", str(tmp_path / "x.db"))
    monkeypatch.setenv("PRELEGAL_STATIC_DIR", str(tmp_path / "web"))
    s = Settings()
    assert s.database_path == tmp_path / "x.db"
    assert s.static_dir == tmp_path / "web"


def test_settings_defaults(monkeypatch):
    monkeypatch.delenv("PRELEGAL_DATABASE_PATH", raising=False)
    monkeypatch.delenv("PRELEGAL_STATIC_DIR", raising=False)
    s = Settings()
    assert s.database_path == Path("data/prelegal.db")
    assert s.static_dir == Path("static")


def test_create_app_reads_settings_from_env(monkeypatch, tmp_path):
    from app.main import create_app

    monkeypatch.setenv("PRELEGAL_DATABASE_PATH", str(tmp_path / "env.db"))
    monkeypatch.setenv("PRELEGAL_STATIC_DIR", str(tmp_path / "none"))
    assert create_app().state.settings.database_path == tmp_path / "env.db"
