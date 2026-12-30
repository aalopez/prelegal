import sqlite3
from contextlib import closing

import pytest

from app.api.deps import SESSION_COOKIE

PASSWORD = "correct horse battery"  # as in conftest


def creds(email="ada@example.com", password=PASSWORD):
    return {"email": email, "password": password}


def test_signup_signs_the_user_in_with_an_httponly_cookie(client):
    r = client.post("/api/auth/signup", json=creds())
    assert r.status_code == 201
    assert r.json() == {"email": "ada@example.com"}
    cookie = r.headers["set-cookie"].lower()
    assert f"{SESSION_COOKIE}=" in cookie
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/" in cookie
    assert "secure" not in cookie  # plain HTTP by default
    assert client.get("/api/auth/me").json() == {"email": "ada@example.com"}


def test_cookie_is_secure_when_configured(client, settings):
    settings.cookie_secure = True
    r = client.post("/api/auth/signup", json=creds())
    assert "secure" in r.headers["set-cookie"].lower()


def test_passwords_and_tokens_are_stored_hashed(client, settings):
    client.post("/api/auth/signup", json=creds())
    token = client.cookies[SESSION_COOKIE]
    with closing(sqlite3.connect(settings.database_path)) as c:
        (password_hash,) = c.execute("SELECT password_hash FROM users").fetchone()
        (token_hash,) = c.execute("SELECT token_hash FROM sessions").fetchone()
    assert PASSWORD not in password_hash
    assert token_hash != token


def test_email_is_normalized(client, other_client):
    assert client.post("/api/auth/signup", json=creds("  Ada@Example.COM ")).json() == {"email": "ada@example.com"}
    assert other_client.post("/api/auth/login", json=creds("ADA@example.com")).status_code == 200


def test_duplicate_email_is_409(client):
    client.post("/api/auth/signup", json=creds())
    r = client.post("/api/auth/signup", json=creds("ADA@example.com"))
    assert r.status_code == 409
    assert "already exists" in r.json()["detail"]


@pytest.mark.parametrize(
    "body",
    [creds(password="short"), creds(password="x" * 129), creds("not-an-email"), creds("a@b"), {"email": "a@b.co"}],
)
def test_signup_rejects_invalid_input(client, body):
    assert client.post("/api/auth/signup", json=body).status_code == 422


def test_login_and_logout(client, other_client, sign_up):
    sign_up(client)
    r = other_client.post("/api/auth/login", json=creds())
    assert r.status_code == 200
    assert r.json() == {"email": "ada@example.com"}
    assert other_client.get("/api/auth/me").status_code == 200

    assert other_client.post("/api/auth/logout").status_code == 204
    assert other_client.get("/api/auth/me").status_code == 401
    # Logging out one browser leaves the other signed in.
    assert client.get("/api/auth/me").status_code == 200


def test_old_session_cookie_stops_working_after_logout(client, other_client, sign_up):
    sign_up(client)
    token = client.cookies[SESSION_COOKIE]
    client.post("/api/auth/logout")
    other_client.cookies.set(SESSION_COOKIE, token)
    assert other_client.get("/api/auth/me").status_code == 401


def test_wrong_password_and_unknown_email_get_the_same_401(client, other_client, sign_up):
    sign_up(client)
    wrong = other_client.post("/api/auth/login", json=creds(password="wrong password"))
    unknown = other_client.post("/api/auth/login", json=creds("nobody@example.com"))
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Incorrect email or password."}
    assert SESSION_COOKIE not in other_client.cookies


def test_logout_without_a_session_is_fine(client):
    assert client.post("/api/auth/logout").status_code == 204


def test_me_without_or_with_a_bogus_cookie_is_401(client):
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set(SESSION_COOKIE, "bogus")
    r = client.get("/api/auth/me")
    assert r.status_code == 401
    assert r.json() == {"detail": "Please sign in to continue."}


def test_expired_session_is_401(client, sign_up, settings):
    sign_up(client)
    with closing(sqlite3.connect(settings.database_path)) as c, c:
        c.execute("UPDATE sessions SET expires_at = '2000-01-01T00:00:00+00:00'")
    assert client.get("/api/auth/me").status_code == 401


def test_sessions_do_not_survive_a_restart(app, settings, sign_up):
    from fastapi.testclient import TestClient

    with TestClient(app) as c:
        sign_up(c)
        token = c.cookies[SESSION_COOKIE]
    with TestClient(app) as c:  # the lifespan recreates the database
        c.cookies.set(SESSION_COOKIE, token)
        assert c.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize(
    ("method", "path"),
    [("post", "/api/chat"), ("get", "/api/documents"), ("get", "/api/documents/1"), ("delete", "/api/documents/1")],
)
def test_protected_routes_require_sign_in(client, fake_llm, method, path):
    r = client.request(method, path, json={})
    assert r.status_code == 401
    assert fake_llm.calls == []
