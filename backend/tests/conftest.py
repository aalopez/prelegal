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
def client(settings):
    # The context manager runs the lifespan (database creation).
    with TestClient(create_app(settings)) as c:
        yield c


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
