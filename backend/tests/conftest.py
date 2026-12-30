from types import SimpleNamespace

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
def app(settings):
    return create_app(settings)


@pytest.fixture
def client(app):
    """An anonymous browser. The context manager runs the lifespan (database creation)."""
    with TestClient(app) as c:
        yield c


@pytest.fixture
def other_client(app, client):
    """A second browser (its own cookie jar) on the same running app."""
    # Not a context manager: that would rerun the lifespan and wipe the database.
    c = TestClient(app)
    yield c
    c.close()


PASSWORD = "correct horse battery"


@pytest.fixture
def sign_up():
    """``sign_up(client, email)`` registers and signs that client in."""

    def _sign_up(c: TestClient, email: str = "ada@example.com", password: str = PASSWORD) -> TestClient:
        r = c.post("/api/auth/signup", json={"email": email, "password": password})
        assert r.status_code == 201, r.text
        return c

    return _sign_up


class FakeLLM:
    """Stands in for ``litellm.completion``: returns queued outputs, records calls."""

    def __init__(self):
        self.outputs: list = []
        self.calls: list[dict] = []

    def reply(self, content: str):
        self.outputs.append(content)

    def fail(self, exc: Exception):
        self.outputs.append(exc)

    def __call__(self, **kwargs):
        self.calls.append(kwargs)
        if not self.outputs:
            raise AssertionError("unexpected LLM call")
        out = self.outputs.pop(0)
        if isinstance(out, Exception):
            raise out
        message = SimpleNamespace(content=out)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])


@pytest.fixture(autouse=True)
def fake_llm(monkeypatch):
    # Autouse so no test can ever reach a real provider.
    fake = FakeLLM()
    monkeypatch.setattr("litellm.completion", fake)
    return fake
