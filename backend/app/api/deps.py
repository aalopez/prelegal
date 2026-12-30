"""Request dependencies: a database connection and the signed-in user."""

import sqlite3
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request

from app import store
from app.db import connect

SESSION_COOKIE = "prelegal_session"


def get_db(request: Request) -> Iterator[sqlite3.Connection]:
    """One connection per request: committed if the route succeeds, rolled back if it raises."""
    conn = connect(request.app.state.settings.database_path)
    try:
        with conn:
            yield conn
    finally:
        conn.close()


# scope="function": commit before the response is sent, so the client's next
# request always sees this one's writes.
Db = Annotated[sqlite3.Connection, Depends(get_db, scope="function")]


def current_user(request: Request, db: Db) -> store.User:
    token = request.cookies.get(SESSION_COOKIE)
    user = store.session_user(db, token) if token else None
    if user is None:
        raise HTTPException(401, "Please sign in to continue.")
    return user


CurrentUser = Annotated[store.User, Depends(current_user)]
