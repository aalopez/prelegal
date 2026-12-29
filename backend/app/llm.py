"""Provider-agnostic LLM access. This is the only module that imports LiteLLM."""

from typing import TypeVar

import litellm
from pydantic import BaseModel, ValidationError

from app.settings import Settings

T = TypeVar("T", bound=BaseModel)

# LiteLLM's errors do not share one base class (several derive from the
# matching openai.* class instead of litellm.APIError), so use its own list.
_PROVIDER_ERRORS = tuple(litellm.exceptions.LITELLM_EXCEPTION_TYPES)


class LLMError(Exception):
    """The model could not produce a usable answer."""


class LLMUnavailable(LLMError):
    """The provider is not configured or rejected our credentials."""


class LLMTimeout(LLMError):
    """The provider did not answer in time."""


def complete(messages: list[dict[str, str]], response_model: type[T], settings: Settings) -> T:
    """Run one chat completion and parse the reply as ``response_model``.

    The model is asked for structured output matching the Pydantic schema
    (LiteLLM maps this to each provider's native mechanism).
    """
    try:
        response = litellm.completion(
            model=settings.llm_model,
            messages=messages,
            response_format=response_model,
            timeout=settings.llm_timeout_seconds,
            max_tokens=settings.llm_max_tokens,
        )
    except litellm.AuthenticationError as e:
        raise LLMUnavailable(str(e)) from e
    except litellm.Timeout as e:
        raise LLMTimeout(str(e)) from e
    except _PROVIDER_ERRORS as e:
        raise LLMError(str(e)) from e

    content = response.choices[0].message.content or ""
    try:
        return response_model.model_validate_json(content)
    except ValidationError as e:
        raise LLMError("model returned output that does not match the schema") from e
