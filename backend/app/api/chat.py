"""AI chat that picks a document and fills it in, one turn per request.

The model sees only what the client sends (recent history and the current
values). Each successful turn is also saved as the signed-in user's document:
the first turn that chooses a document creates it, and later turns (which send
its ``documentId``) update it.
"""

import logging
from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator, model_validator

from app import store
from app.api.deps import CurrentUser, Db
from app.documents import CamelModel, ChatTurn, DocValues, system_prompt
from app.llm import LLMError, LLMTimeout, LLMUnavailable, complete

log = logging.getLogger(__name__)
router = APIRouter()

# MAX_USER_MESSAGE must match MAX_MESSAGE_LENGTH in frontend/lib/chat.ts, and
# MAX_MESSAGES must be at least its MAX_HISTORY (the messages the client sends).
MAX_USER_MESSAGE = 4000
MAX_ASSISTANT_MESSAGE = 20000  # our own earlier replies, echoed back by the client
MAX_MESSAGES = 60
MAX_STORED_MESSAGES = 400  # a saved document keeps its latest messages

# Most specific first: LLMUnavailable and LLMTimeout are LLMErrors.
_ERRORS: list[tuple[type[LLMError], int, str]] = [
    (LLMUnavailable, 503, "The AI assistant is not configured."),
    (LLMTimeout, 504, "The AI assistant took too long to answer. Please try again."),
    (LLMError, 502, "The AI assistant could not answer. Please try again."),
]
_FALLBACK_REPLY = "Noted. What would you like to cover next?"
DOCUMENT_GONE = "This document no longer exists. Start a new one from the menu."


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_ASSISTANT_MESSAGE)

    @model_validator(mode="after")
    def _user_length(self) -> "ChatMessage":
        if self.role == "user" and len(self.content) > MAX_USER_MESSAGE:
            raise ValueError(f"user messages are limited to {MAX_USER_MESSAGE} characters")
        return self


class ChatRequest(CamelModel):
    # Recent history (the client trims it and omits its static greeting); the server keeps no state.
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    values: DocValues
    today: date  # the user's local date, for resolving "today" etc.
    document_id: int | None = None  # the saved document this chat continues

    @field_validator("messages")
    @classmethod
    def _ends_with_user(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        if messages[-1].role != "user":
            raise ValueError("the last message must be from the user")
        return messages


class ChatResponse(CamelModel):
    reply: str
    values: DocValues
    document_id: int | None  # set once a document has been chosen and saved


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, request: Request, user: CurrentUser, db: Db) -> ChatResponse:
    settings = request.app.state.settings
    saved = None
    if body.document_id is not None:
        # Checked before the model is called, so a bad id costs nothing.
        saved = store.get_document(db, user.id, body.document_id)
        if saved is None:
            raise HTTPException(404, DOCUMENT_GONE)
    messages = [
        {"role": "system", "content": system_prompt(body.values, body.today)},
        *(m.model_dump() for m in body.messages),
    ]
    try:
        turn = complete(messages, ChatTurn, settings)
    except LLMError as e:
        status, detail = next((s, d) for cls, s, d in _ERRORS if isinstance(e, cls))
        # Log the cause's type only: provider messages can echo user content.
        log.error("LLM call failed (model=%s): %s", settings.llm_model, type(e.__cause__ or e).__name__)
        raise HTTPException(status, detail) from e
    # An empty reply would be rejected when the client sends it back next turn.
    reply = turn.reply.strip()[:MAX_ASSISTANT_MESSAGE] or _FALLBACK_REPLY
    values = turn.apply(body.values)
    return ChatResponse(reply=reply, values=values, document_id=_save(db, user, saved, body, values, reply))


def _save(
    db: Db, user: store.User, saved: store.StoredDocument | None, body: ChatRequest, values: DocValues, reply: str
) -> int | None:
    """Saves the turn to the user's document; returns its id, or None while no document is chosen."""
    if saved is None and not values.document_type:
        return None
    # The client only sends recent history, so a saved chat grows by this exchange.
    earlier = saved.messages if saved else [m.model_dump() for m in body.messages[:-1]]
    messages = [*earlier, body.messages[-1].model_dump(), {"role": "assistant", "content": reply}]
    messages = messages[-MAX_STORED_MESSAGES:]
    if saved is None:
        return store.create_document(db, user.id, values, messages)
    if not store.update_document(db, user.id, saved.id, values, messages):
        raise HTTPException(404, DOCUMENT_GONE)  # deleted (e.g. in another tab) during the turn
    return saved.id
