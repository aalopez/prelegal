import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings


@pytest.fixture
def settings(tmp_path):
    static = tmp_path / "static"
    (static / "login").mkdir(parents=True)
    (static / "index.html").write_text("<h1>home</h1>")
    (static / "login" / "index.html").write_text("<h1>login</h1>")
    (static / "404.html").write_text("<h1>not found</h1>")
    return Settings(database_path=tmp_path / "data" / "test.db", static_dir=static)


@pytest.fixture
def client(settings):
    # The context manager runs the lifespan (database creation).
    with TestClient(create_app(settings)) as c:
        yield c
