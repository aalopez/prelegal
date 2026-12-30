import json

import httpx
import litellm
import pytest

EMPTY_PARTY = {"name": "", "title": "", "company": "", "noticeAddress": "", "date": ""}
NDA_TERMS = {
    "purpose": "Evaluating a partnership.",
    "termKind": "expires",
    "termYears": "1",
    "confidentialityKind": "years",
    "confidentialityYears": "1",
    "modifications": "",
}
DEFAULTS = {
    "documentType": "mutual-nda",
    "effectiveDate": "2026-12-29",
    "governingLaw": "",
    "chosenCourts": "",
    "party1": EMPTY_PARTY,
    "party2": EMPTY_PARTY,
    "terms": NDA_TERMS,
}
NOTHING_CHOSEN = {**DEFAULTS, "documentType": "", "terms": {}}


@pytest.fixture
def client(client, sign_up):
    """The chat requires sign-in: every test here runs as a signed-in user."""
    return sign_up(client)


def body(messages=None, values=None):
    return {
        "messages": [{"role": "user", "content": "Acme and Globex"}] if messages is None else messages,
        "values": DEFAULTS if values is None else values,
        "today": "2026-12-29",
    }


def turn(reply="Got it.", updates=None, document_type="unchanged"):
    pairs = [{"field": f, "value": v} for f, v in (updates or {}).items()]
    return json.dumps({"reply": reply, "document_type": document_type, "updates": pairs})


def test_chat_returns_reply_and_merged_values(client, fake_llm):
    fake_llm.reply(turn("Thanks! Who signs for Acme?", {"governingLaw": "Delaware", "party1.company": "Acme"}))
    r = client.post("/api/chat", json=body())
    assert r.status_code == 200
    data = r.json()
    assert data["reply"] == "Thanks! Who signs for Acme?"
    assert data["values"] == {
        **DEFAULTS,
        "governingLaw": "Delaware",
        "party1": {**DEFAULTS["party1"], "company": "Acme"},
    }


def test_chat_sends_system_prompt_history_and_settings(client, fake_llm, settings):
    fake_llm.reply(turn())
    history = [
        {"role": "user", "content": "hi"},
        {"role": "assistant", "content": "Who are the parties?"},
        {"role": "user", "content": "Acme"},
    ]
    client.post("/api/chat", json=body(messages=history))
    (call,) = fake_llm.calls
    assert call["model"] == settings.llm_model
    assert call["messages"][0]["role"] == "system"
    assert "2026-12-29" in call["messages"][0]["content"]
    assert call["messages"][1:] == history
    assert call["response_format"].__name__ == "ChatTurn"


def test_chat_can_choose_a_document_and_start_filling_it(client, fake_llm):
    fake_llm.reply(turn("A Pilot Agreement it is.", {"pilotPeriod": "90 days"}, document_type="pilot"))
    data = client.post("/api/chat", json=body(values={**NOTHING_CHOSEN, "governingLaw": "Delaware"})).json()
    assert data["values"] == {
        **NOTHING_CHOSEN,
        "documentType": "pilot",
        "governingLaw": "Delaware",
        "terms": {"pilotPeriod": "90 days", "generalCapAmount": ""},
    }


def test_unsupported_request_leaves_the_document_unchanged(client, fake_llm):
    fake_llm.reply(turn("I can't draft a will, but ..."))
    data = client.post("/api/chat", json=body(values=NOTHING_CHOSEN)).json()
    assert data["values"] == NOTHING_CHOSEN


def test_switching_documents_carries_parties_and_shared_fields(client, fake_llm):
    fake_llm.reply(turn("Switched.", document_type="csa"))
    current = {**DEFAULTS, "governingLaw": "Delaware", "party1": {**EMPTY_PARTY, "company": "Acme"}}
    values = client.post("/api/chat", json=body(values=current)).json()["values"]
    assert values["documentType"] == "csa"
    assert values["governingLaw"] == "Delaware" and values["party1"]["company"] == "Acme"
    assert "purpose" not in values["terms"] and values["terms"]["subscriptionPeriod"] == ""


def test_no_updates_leave_values_unchanged(client, fake_llm):
    fake_llm.reply(turn())
    assert client.post("/api/chat", json=body()).json()["values"] == DEFAULTS


@pytest.mark.parametrize(
    "payload",
    [
        body(messages=[]),
        body(messages=[{"role": "assistant", "content": "hi"}]),
        body(messages=[{"role": "system", "content": "hi"}]),
        body(messages=[{"role": "user", "content": "x" * 4001}]),
        body(messages=[{"role": "user", "content": "x"}] * 61),
        body(values={**DEFAULTS, "terms": {**NDA_TERMS, "termKind": "forever"}}),
        body(values={**DEFAULTS, "terms": {**NDA_TERMS, "termYears": "0"}}),
        body(values={**DEFAULTS, "terms": {"pilotPeriod": "90 days"}}),
        body(values={**DEFAULTS, "documentType": "will"}),
        body(values={**DEFAULTS, "chosenCourts": "x" * 2001}),
        {**body(), "today": "not a date"},
    ],
)
def test_invalid_requests_are_rejected_without_calling_the_llm(client, fake_llm, payload):
    assert client.post("/api/chat", json=payload).status_code == 422
    assert fake_llm.calls == []


def _status_error(cls):
    response = httpx.Response(500, request=httpx.Request("POST", "https://example.test"))
    return cls("boom", llm_provider="anthropic", model="m", response=response)


@pytest.mark.parametrize(
    ("exc", "status"),
    [
        (lambda: litellm.AuthenticationError("no key", llm_provider="anthropic", model="m"), 503),
        (lambda: litellm.Timeout("slow", model="m", llm_provider="anthropic"), 504),
        (lambda: litellm.APIConnectionError("down", llm_provider="anthropic", model="m"), 502),
        (lambda: _status_error(litellm.InternalServerError), 502),
    ],
)
def test_llm_errors_map_to_http_errors(client, fake_llm, exc, status):
    fake_llm.fail(exc())
    r = client.post("/api/chat", json=body())
    assert r.status_code == status
    assert "boom" not in r.text and "no key" not in r.text  # provider details stay server-side


def test_blank_reply_gets_a_fallback_so_history_stays_valid(client, fake_llm):
    fake_llm.reply(turn("   "))
    assert client.post("/api/chat", json=body()).json()["reply"].strip()


def test_long_assistant_messages_are_accepted_in_history(client, fake_llm):
    fake_llm.reply(turn())
    history = [
        {"role": "user", "content": "hi"},
        {"role": "assistant", "content": "x" * 10000},
        {"role": "user", "content": "ok"},
    ]
    assert client.post("/api/chat", json=body(messages=history)).status_code == 200


def test_oversized_model_text_is_truncated_not_an_error(client, fake_llm):
    fake_llm.reply(turn(updates={"purpose": "p" * 5000}))
    r = client.post("/api/chat", json=body())
    assert r.status_code == 200
    assert len(r.json()["values"]["terms"]["purpose"]) == 2000


def test_unparseable_model_output_is_a_502(client, fake_llm):
    fake_llm.reply("not json")
    assert client.post("/api/chat", json=body()).status_code == 502
