"""All SQL for users, sessions and saved documents.

Callers own the transaction (see ``app.api.deps.get_db``). Every document query
is scoped by ``user_id``, so one user can never see or change another's.
"""

import json
import sqlite3
from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta

from app.documents import DocValues
from app.security import hash_token, new_token


class EmailTaken(Exception):
    pass


@dataclass(frozen=True)
class User:
    id: int
    email: str


@dataclass(frozen=True)
class StoredDocument:
    id: int
    document_type: str
    title: str
    created_at: str
    updated_at: str
    values: DocValues | None = None  # None in list summaries
    messages: list[dict] | None = None


def _now() -> str:
    # Microseconds keep "most recently updated first" ordering exact.
    return datetime.now(UTC).isoformat()


# ---- Users ----


def create_user(conn: sqlite3.Connection, email: str, password_hash: str) -> User:
    try:
        cur = conn.execute("INSERT INTO users (email, password_hash) VALUES (?, ?)", (email, password_hash))
    except sqlite3.IntegrityError as e:  # the UNIQUE email constraint
        raise EmailTaken(email) from e
    return User(id=cur.lastrowid, email=email)


def find_user(conn: sqlite3.Connection, email: str) -> tuple[User, str] | None:
    """The user with ``email`` and their password hash."""
    row = conn.execute("SELECT id, email, password_hash FROM users WHERE email = ?", (email,)).fetchone()
    return (User(id=row["id"], email=row["email"]), row["password_hash"]) if row else None


# ---- Sessions ----


def create_session(conn: sqlite3.Connection, user_id: int, ttl: timedelta) -> str:
    """A new session for ``user_id``; returns the token for the cookie (only its hash is stored)."""
    token = new_token()
    expires = (datetime.now(UTC) + ttl).isoformat()
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
        (hash_token(token), user_id, expires),
    )
    return token


def session_user(conn: sqlite3.Connection, token: str) -> User | None:
    row = conn.execute(
        "SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id"
        " WHERE s.token_hash = ? AND s.expires_at > ?",
        (hash_token(token), _now()),
    ).fetchone()
    return User(id=row["id"], email=row["email"]) if row else None


def delete_session(conn: sqlite3.Connection, token: str) -> None:
    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hash_token(token),))


# ---- Documents ----


def document_title(values: DocValues) -> str:
    """The document's name, then the parties' companies when known."""
    doc = values.document
    name = doc.name if doc else "Untitled document"
    companies = [c for c in (values.party1.company.strip(), values.party2.company.strip()) if c]
    return f"{name} – {' & '.join(companies)}" if companies else name


_SUMMARY_COLUMNS = ("id", "document_type", "title", "created_at", "updated_at")
_SUMMARY = ", ".join(_SUMMARY_COLUMNS)


def _summary(row: sqlite3.Row) -> StoredDocument:
    return StoredDocument(**{k: row[k] for k in _SUMMARY_COLUMNS})


def list_documents(conn: sqlite3.Connection, user_id: int) -> list[StoredDocument]:
    rows = conn.execute(
        f"SELECT {_SUMMARY} FROM documents WHERE user_id = ? ORDER BY updated_at DESC, id DESC", (user_id,)
    )
    return [_summary(r) for r in rows]


def get_document(conn: sqlite3.Connection, user_id: int, document_id: int) -> StoredDocument | None:
    row = conn.execute(
        f"SELECT {_SUMMARY}, values_json, messages_json FROM documents WHERE id = ? AND user_id = ?",
        (document_id, user_id),
    ).fetchone()
    if row is None:
        return None
    return replace(
        _summary(row),
        values=DocValues.model_validate_json(row["values_json"]),
        messages=json.loads(row["messages_json"]),
    )


def _payload(values: DocValues, messages: list[dict]) -> tuple[str, str, str, str]:
    return values.document_type, document_title(values), values.model_dump_json(by_alias=True), json.dumps(messages)


def create_document(conn: sqlite3.Connection, user_id: int, values: DocValues, messages: list[dict]) -> int:
    now = _now()
    cur = conn.execute(
        "INSERT INTO documents (user_id, document_type, title, values_json, messages_json, created_at, updated_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?)",
        (user_id, *_payload(values, messages), now, now),
    )
    return cur.lastrowid


def update_document(
    conn: sqlite3.Connection, user_id: int, document_id: int, values: DocValues, messages: list[dict]
) -> bool:
    """False if the user has no such document (any more)."""
    cur = conn.execute(
        "UPDATE documents SET document_type = ?, title = ?, values_json = ?, messages_json = ?, updated_at = ?"
        " WHERE id = ? AND user_id = ?",
        (*_payload(values, messages), _now(), document_id, user_id),
    )
    return cur.rowcount > 0


def delete_document(conn: sqlite3.Connection, user_id: int, document_id: int) -> bool:
    cur = conn.execute("DELETE FROM documents WHERE id = ? AND user_id = ?", (document_id, user_id))
    return cur.rowcount > 0
