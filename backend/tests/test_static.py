from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


def test_serves_index(client):
    res = client.get("/")
    assert res.status_code == 200
    assert "home" in res.text


def test_serves_exported_route_directory(client):
    assert "login" in client.get("/login/").text


def test_route_without_trailing_slash_redirects(client):
    res = client.get("/login", follow_redirects=False)
    assert res.status_code in (307, 308)
    assert res.headers["location"].endswith("/login/")


def test_unknown_path_serves_404_page(client):
    res = client.get("/nope")
    assert res.status_code == 404
    assert "not found" in res.text


def test_api_takes_precedence_over_static(client, settings):
    (settings.static_dir / "api").mkdir()
    (settings.static_dir / "api" / "health").write_text("static")
    assert client.get("/api/health").json() == {"status": "ok"}


def test_runs_without_frontend_build(tmp_path):
    settings = Settings(database_path=tmp_path / "t.db", static_dir=tmp_path / "missing")
    with TestClient(create_app(settings)) as c:
        assert c.get("/api/health").status_code == 200
        assert c.get("/").status_code == 404
