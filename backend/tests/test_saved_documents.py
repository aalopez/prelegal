"""Saving through POST /api/chat, and the /api/documents routes."""

import json
import sqlite3
from contextlib import closing

import litellm
import pytest

EMPTY_PARTY = {"name": "", "title": "", "company": "", "noticeAddress": "", "date": ""}
NOTHING_CHOSEN = {
    "documentType": "",
    "effectiveDate": "",
    "governingLaw": "",
    "chosenCourts": "",
    "party1": EMPTY_PARTY,
    "party2": EMPTY_PARTY,
    "terms": {},
}


@pytest.fixture
def client(client, sign_up):
    return sign_up(client)


def turn(reply="Got it.", updates=None, document_type="unchanged"):
    pairs = [{"field": f, "value": v} for f, v in (updates or {}).items()]
    return json.dumps({"reply": reply, "document_type": document_type, "updates": pairs})


def chat(c, text, values=NOTHING_CHOSEN, history=(), document_id=None):
    body = {
        "messages": [*history, {"role": "user", "content": text}],
        "values": values,
        "today": "2026-12-30",
    }
    if document_id is not None:
        body["documentId"] = document_id
    return c.post("/api/chat", json=body)


def start_pilot(c, fake_llm, company="Acme"):
    """One turn that chooses a Pilot Agreement; returns the response JSON."""
    fake_llm.reply(turn("A Pilot Agreement it is.", {"party1.company": company}, document_type="pilot"))
    r = chat(c, "I need a pilot agreement")
    assert r.status_code == 200, r.text
    return r.json()


def test_nothing_is_saved_until_a_document_is_chosen(client, fake_llm):
    fake_llm.reply(turn("What do you need?"))
    data = chat(client, "hello").json()
    assert data["documentId"] is None
    assert client.get("/api/documents").json() == {"documents": []}


def test_first_turn_that_chooses_a_document_creates_it(client, fake_llm):
    data = start_pilot(client, fake_llm)
    assert isinstance(data["documentId"], int)

    (summary,) = client.get("/api/documents").json()["documents"]
    assert summary["id"] == data["documentId"]
    assert summary["documentType"] == "pilot"
    assert summary["title"] == "Pilot Agreement – Acme"
    assert summary["createdAt"] == summary["updatedAt"]

    saved = client.get(f"/api/documents/{data['documentId']}").json()
    assert saved["values"] == data["values"]
    assert saved["messages"] == [
        {"role": "user", "content": "I need a pilot agreement"},
        {"role": "assistant", "content": "A Pilot Agreement it is."},
    ]


def test_later_turns_update_the_same_document_and_append_the_exchange(client, fake_llm):
    first = start_pilot(client, fake_llm)
    doc_id = first["documentId"]
    history = [
        {"role": "user", "content": "I need a pilot agreement"},
        {"role": "assistant", "content": "A Pilot Agreement it is."},
    ]
    fake_llm.reply(turn("And the customer?", {"party2.company": "Globex"}))
    second = chat(client, "Customer is Globex", values=first["values"], history=history, document_id=doc_id).json()
    assert second["documentId"] == doc_id

    (summary,) = client.get("/api/documents").json()["documents"]
    assert summary["title"] == "Pilot Agreement – Acme & Globex"
    assert summary["updatedAt"] > summary["createdAt"]
    saved = client.get(f"/api/documents/{doc_id}").json()
    assert saved["values"]["party2"]["company"] == "Globex"
    assert saved["messages"][2:] == [
        {"role": "user", "content": "Customer is Globex"},
        {"role": "assistant", "content": "And the customer?"},
    ]


def test_stored_chat_keeps_history_older_than_what_the_client_sends(client, fake_llm):
    doc_id = start_pilot(client, fake_llm)["documentId"]
    values = client.get(f"/api/documents/{doc_id}").json()["values"]
    for i in range(3):
        fake_llm.reply(turn(f"reply {i}"))
        # The client trims its history; here it sends only the new message.
        chat(client, f"message {i}", values=values, document_id=doc_id)
    messages = client.get(f"/api/documents/{doc_id}").json()["messages"]
    assert len(messages) == 8
    assert messages[0]["content"] == "I need a pilot agreement"
    assert messages[-1]["content"] == "reply 2"


def test_failed_turn_saves_nothing(client, fake_llm):
    fake_llm.fail(litellm.Timeout("slow", model="m", llm_provider="anthropic"))
    assert chat(client, "I need a pilot agreement").status_code == 504
    assert client.get("/api/documents").json() == {"documents": []}


def test_continuing_a_document_that_does_not_exist_is_404_without_calling_the_model(client, fake_llm):
    r = chat(client, "hello", document_id=999)
    assert r.status_code == 404
    assert "no longer exists" in r.json()["detail"]
    assert fake_llm.calls == []


def test_document_deleted_during_a_turn_is_404(client, fake_llm, settings, monkeypatch):
    doc_id = start_pilot(client, fake_llm)["documentId"]
    values = client.get(f"/api/documents/{doc_id}").json()["values"]

    def delete_then_answer(**kwargs):  # e.g. deleted from another tab while the model thinks
        with closing(sqlite3.connect(settings.database_path)) as c, c:
            c.execute("DELETE FROM documents")
        return fake_llm(**kwargs)

    monkeypatch.setattr("litellm.completion", delete_then_answer)
    fake_llm.reply(turn("Noted."))
    r = chat(client, "more", values=values, document_id=doc_id)
    assert r.status_code == 404
    assert "no longer exists" in r.json()["detail"]
    assert client.get("/api/documents").json() == {"documents": []}


def test_documents_are_listed_most_recent_first(client, fake_llm):
    a = start_pilot(client, fake_llm, "A")["documentId"]
    b = start_pilot(client, fake_llm, "B")["documentId"]
    assert [d["id"] for d in client.get("/api/documents").json()["documents"]] == [b, a]

    values = client.get(f"/api/documents/{a}").json()["values"]
    fake_llm.reply(turn())
    chat(client, "more", values=values, document_id=a)
    assert [d["id"] for d in client.get("/api/documents").json()["documents"]] == [a, b]


def test_delete_document(client, fake_llm):
    doc_id = start_pilot(client, fake_llm)["documentId"]
    assert client.delete(f"/api/documents/{doc_id}").status_code == 204
    assert client.get(f"/api/documents/{doc_id}").status_code == 404
    assert client.delete(f"/api/documents/{doc_id}").status_code == 404
    assert client.get("/api/documents").json() == {"documents": []}


def test_users_cannot_see_or_change_each_others_documents(client, other_client, sign_up, fake_llm):
    doc_id = start_pilot(client, fake_llm)["documentId"]
    sign_up(other_client, "eve@example.com")

    assert other_client.get("/api/documents").json() == {"documents": []}
    assert other_client.get(f"/api/documents/{doc_id}").status_code == 404
    assert other_client.delete(f"/api/documents/{doc_id}").status_code == 404
    assert chat(other_client, "hijack", document_id=doc_id).status_code == 404
    assert fake_llm.calls and len(fake_llm.calls) == 1  # only the owner's turn reached the model
    # Still there for its owner.
    assert client.get(f"/api/documents/{doc_id}").status_code == 200


def test_unknown_document_id_is_404_and_non_integer_is_422(client):
    assert client.get("/api/documents/12345").status_code == 404
    assert client.get("/api/documents/abc").status_code == 422


def test_deleting_a_user_deletes_their_documents_and_sessions(client, fake_llm, settings):
    start_pilot(client, fake_llm)
    with closing(sqlite3.connect(settings.database_path)) as c, c:
        c.execute("PRAGMA foreign_keys = ON")
        c.execute("DELETE FROM users")
        assert c.execute("SELECT COUNT(*) FROM documents").fetchone()[0] == 0
        assert c.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 0
