"""AI chat that fills in the Mutual NDA, one stateless turn per request."""

import logging
from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator, model_validator

from app.llm import LLMError, LLMTimeout, LLMUnavailable, complete
from app.nda import CamelModel, ChatTurn, NdaValues, apply_updates, system_prompt

log = logging.getLogger(__name__)
router = APIRouter()

# Keep in sync with MAX_MESSAGE_LENGTH and MAX_HISTORY in frontend/lib/chat.ts.
MAX_USER_MESSAGE = 4000
MAX_ASSISTANT_MESSAGE = 20000  # our own earlier replies, echoed back by the client
MAX_MESSAGES = 60

# Most specific first: LLMUnavailable and LLMTimeout are LLMErrors.
_ERRORS: list[tuple[type[LLMError], int, str]] = [
    (LLMUnavailable, 503, "The AI assistant is not configured."),
    (LLMTimeout, 504, "The AI assistant took too long to answer. Please try again."),
    (LLMError, 502, "The AI assistant could not answer. Please try again."),
]
_FALLBACK_REPLY = "Noted. What would you like to cover next?"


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
    values: NdaValues
    today: date  # the user's local date, for resolving "today" etc.

    @field_validator("messages")
    @classmethod
    def _ends_with_user(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        if messages[-1].role != "user":
            raise ValueError("the last message must be from the user")
        return messages


class ChatResponse(CamelModel):
    reply: str
    values: NdaValues


# TODO: require real authentication once sign-in exists; this spends API credits.
@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, request: Request) -> ChatResponse:
    settings = request.app.state.settings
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
    return ChatResponse(reply=reply, values=apply_updates(body.values, turn.nda_update()))
