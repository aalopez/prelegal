"""Sign-up, sign-in and sign-out with an HttpOnly session cookie."""

import re
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import AfterValidator, Field

from app import store
from app.api.deps import SESSION_COOKIE, CurrentUser, Db
from app.documents import CamelModel
from app.security import DUMMY_HASH, hash_password, verify_password

router = APIRouter(prefix="/auth")

# Keep in sync with MIN_PASSWORD_LENGTH in frontend/lib/auth/types.ts.
MIN_PASSWORD = 8
MAX_PASSWORD = 128  # bounds the hashing work per request
_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
BAD_CREDENTIALS = "Incorrect email or password."
# Shared by set_cookie and delete_cookie: a mismatch would leave the cookie behind.
_COOKIE = {"path": "/", "httponly": True, "samesite": "lax"}


def _normalize(email: str) -> str:
    return email.strip().lower()  # the UNIQUE constraint is case-sensitive


def _valid_email(email: str) -> str:
    if not _EMAIL.fullmatch(email):
        raise ValueError("enter a valid email address")
    return email


Email = Annotated[str, Field(max_length=254), AfterValidator(_normalize)]


class SignUp(CamelModel):
    email: Annotated[Email, AfterValidator(_valid_email)]
    password: str = Field(min_length=MIN_PASSWORD, max_length=MAX_PASSWORD)


class LogIn(CamelModel):
    email: Email
    password: str = Field(min_length=1, max_length=MAX_PASSWORD)


class Account(CamelModel):
    email: str


def _start_session(request: Request, response: Response, db: Db, user: store.User) -> Account:
    settings = request.app.state.settings
    ttl = timedelta(days=settings.session_ttl_days)
    token = store.create_session(db, user.id, ttl)
    response.set_cookie(
        SESSION_COOKIE, token, max_age=int(ttl.total_seconds()), secure=settings.cookie_secure, **_COOKIE
    )
    return Account(email=user.email)


@router.post("/signup", status_code=201)
def signup(body: SignUp, request: Request, response: Response, db: Db) -> Account:
    try:
        user = store.create_user(db, body.email, hash_password(body.password))
    except store.EmailTaken:
        raise HTTPException(409, "An account with this email already exists. Sign in instead.") from None
    return _start_session(request, response, db, user)


@router.post("/login")
def login(body: LogIn, request: Request, response: Response, db: Db) -> Account:
    user, password_hash = store.find_user(db, body.email) or (None, DUMMY_HASH)
    # Unknown emails are checked against a dummy hash: same work, same answer.
    if not verify_password(body.password, password_hash) or user is None:
        raise HTTPException(401, BAD_CREDENTIALS)
    return _start_session(request, response, db, user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Db) -> None:
    if token := request.cookies.get(SESSION_COOKIE):
        store.delete_session(db, token)
    response.delete_cookie(SESSION_COOKIE, secure=request.app.state.settings.cookie_secure, **_COOKIE)


@router.get("/me")
def me(user: CurrentUser) -> Account:
    return Account(email=user.email)
