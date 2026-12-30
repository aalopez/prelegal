import json
import re
from datetime import date
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.documents import (
    DOCUMENTS,
    PARTY_FIELDS,
    REGISTRY,
    REGISTRY_PATH,
    ChatTurn,
    DocValues,
    Registry,
    missing_fields,
    switch_document,
    system_prompt,
)

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "templates"
_LINK = re.compile(r'<span class="[a-z]+_link">([^<]+)</span>')


def _norm(term: str) -> str:
    return re.sub(r"(['’]s|s)$", "", term.strip()).lower()


# ---- Registry ----


def test_registry_covers_every_catalog_template_once():
    catalog = {Path(e["filename"]).name for e in json.loads((ROOT / "catalog.json").read_text())}
    used = [f for d in DOCUMENTS.values() for f in (d.cover, d.terms) if f]
    assert sorted(used) == sorted(catalog)
    assert all((TEMPLATES / f).is_file() for f in used)


@pytest.mark.parametrize("doc", [d for d in DOCUMENTS.values() if not d.cover], ids=lambda d: d.id)
def test_every_term_a_template_references_is_a_role_or_field(doc):
    # Standard terms keep their defined terms; the generated cover page must define each one.
    known = {_norm(t) for t in (*doc.roles, *doc.shared.values(), *(f.label for f in doc.fields), "Notice Address")}
    referenced = {_norm(t) for t in _LINK.findall((TEMPLATES / doc.terms).read_text())}
    assert referenced - known == set()


def test_registry_rejects_bad_specs():
    raw = json.loads(REGISTRY_PATH.read_text())
    doc = raw["documents"][1]
    for broken in (
        {**doc, "fields": [*doc["fields"], doc["fields"][0]]},  # duplicate field id
        {**doc, "fields": [{"id": "governingLaw", "label": "x", "description": "x"}]},  # shadows a shared field
        {**doc, "fields": [{"id": "k", "label": "x", "description": "x", "type": "choice"}]},  # no options
        {**doc, "fields": [{"id": "k", "label": "x", "description": "x", "type": "years", "default": "0"}]},
    ):
        with pytest.raises(ValidationError):
            Registry.model_validate({**raw, "documents": [broken]})
    with pytest.raises(ValidationError):
        Registry.model_validate({**raw, "documents": [doc, doc]})  # duplicate document id


# ---- Values ----


def test_values_fill_defaults_and_validate_terms():
    v = DocValues(document_type="mutual-nda")
    assert v.terms["termYears"] == "1" and v.terms["purpose"].startswith("Evaluating")
    for bad in (
        {"document_type": "will"},
        {"terms": {"purpose": "x"}},  # terms without a document
        {"document_type": "csa", "terms": {"purpose": "x"}},  # not a CSA field
        {"document_type": "mutual-nda", "terms": {"termKind": "forever"}},
        {"document_type": "mutual-nda", "terms": {"termYears": "0"}},
        {"document_type": "csa", "terms": {"orderDate": "soon"}},
        {"document_type": "csa", "terms": {"dpa": "x" * 2001}},
        {"effective_date": "03/04/2026"},
        {"effective_date": "2026-02-31"},  # not a calendar date
        {"party1": {"date": "2026-13-01"}},
    ):
        with pytest.raises(ValidationError):
            DocValues(**bad)


def test_switching_documents_keeps_parties_and_shared_fields_only():
    nda = DocValues(document_type="mutual-nda", governing_law="Delaware", chosen_courts="DE courts",
                    effective_date="2026-01-02", party1={"company": "Acme"}, terms={"purpose": "Joint venture"})
    csa = switch_document(nda, "csa")
    assert csa.document_type == "csa"
    assert (csa.governing_law, csa.chosen_courts, csa.effective_date) == ("Delaware", "DE courts", "2026-01-02")
    assert csa.party1.company == "Acme"
    assert csa.terms == DOCUMENTS["csa"].defaults()


# ---- Chat turn ----


def _turn(document_type="unchanged", *pairs):
    return ChatTurn(reply="ok", document_type=document_type, updates=[{"field": f, "value": v} for f, v in pairs])


def test_turn_can_choose_a_document_and_fill_it_at_once():
    v = _turn("pilot", ("pilotPeriod", "90 days"), ("party2.company", "Globex"), ("governingLaw", "Delaware")).apply(DocValues())
    assert v.document_type == "pilot"
    assert v.terms == {"pilotPeriod": "90 days", "generalCapAmount": ""}
    assert (v.party2.company, v.governing_law) == ("Globex", "Delaware")


def test_unchanged_or_same_document_keeps_the_terms():
    current = DocValues(document_type="pilot", terms={"pilotPeriod": "90 days"})
    for doc_type in ("unchanged", "pilot"):
        assert _turn(doc_type).apply(current) == current


def test_turn_switch_resets_document_fields():
    current = DocValues(document_type="pilot", governing_law="Delaware", terms={"pilotPeriod": "90 days"})
    v = _turn("design-partner").apply(current)
    assert v.terms == DOCUMENTS["design-partner"].defaults() and v.governing_law == "Delaware"


def test_turn_skips_only_the_unusable_updates():
    v = _turn(
        "mutual-nda",
        ("termYears", "a few"), ("termKind", "forever"), ("effectiveDate", "next week"), ("party1.date", "March 1"),
        ("party2.date", "2026-02-30"),  # not a calendar date
        ("pilotPeriod", "90 days"),  # another document's field
        ("party3.name", "Eve"), ("party1.ssn", "x"), ("nonsense", "x"),
        ("confidentialityYears", "500"), ("party1.noticeAddress", "a@b.co"), ("modifications", "None"),
    ).apply(DocValues())
    assert v.terms["termYears"] == "1" and v.terms["termKind"] == "expires"
    assert v.terms["confidentialityYears"] == "100"  # clamped
    assert v.effective_date == "" and v.party1.date == "" and v.party2.date == ""
    assert v.party1.notice_address == "a@b.co" and v.terms["modifications"] == "None"


def test_before_choosing_only_parties_and_shared_fields_are_recorded():
    v = _turn("unchanged", ("party1.company", "Acme"), ("chosenCourts", "DE courts"), ("purpose", "x")).apply(DocValues())
    assert v.document_type == "" and v.terms == {}
    assert (v.party1.company, v.chosen_courts) == ("Acme", "DE courts")


def test_shared_fields_a_document_does_not_use_are_ignored():
    v = _turn("dpa", ("governingLaw", "Delaware"), ("effectiveDate", "2026-02-01")).apply(DocValues())
    assert v.governing_law == "" and v.effective_date == "2026-02-01"


def test_empty_string_clears_and_text_is_truncated():
    current = DocValues(document_type="csa", governing_law="Delaware")
    v = _turn("unchanged", ("governingLaw", ""), ("dpa", "d" * 5000)).apply(current)
    assert v.governing_law == "" and len(v.terms["dpa"]) == 2000


def test_chat_turn_schema_stays_within_provider_limits():
    # Anthropic rejects structured output with more than 16 nullable fields or
    # 24 optional ones; the list format needs neither.
    schema = ChatTurn.model_json_schema()
    assert "anyOf" not in str(schema)
    for obj in (schema, *schema["$defs"].values()):
        assert set(obj["required"]) == set(obj["properties"])
    assert schema["properties"]["document_type"]["enum"] == ["unchanged", *DOCUMENTS]


# ---- Prompt ----


def test_missing_fields():
    assert missing_fields(DocValues()) == []
    missing = missing_fields(DocValues(document_type="baa"))
    assert {"Agreement", "Breach Notification Period", "Provider company", "Company notice address"} <= set(missing)
    assert "Limitations" not in missing and "Governing Law" not in missing
    party = {k: "x" for k in ("name", "title", "company", "notice_address")}
    done = DocValues(document_type="pilot", governing_law="DE", chosen_courts="c", party1=party, party2=party,
                     terms={"pilotPeriod": "90 days", "generalCapAmount": "$10k"})
    assert missing_fields(done) == []


def test_prompt_before_choosing_lists_every_document_and_the_unsupported_policy():
    prompt = system_prompt(DocValues(), date(2026, 12, 29))
    assert all(f"- {d.id}: {d.name}" in prompt for d in DOCUMENTS.values())
    assert "you can't generate it" in prompt and "closest supported document" in prompt
    assert "No document has been chosen yet" in prompt
    assert "Still missing: a document choice" in prompt
    # Field ids are listed up front so the model can fill them in the turn it chooses a document.
    assert "Fields: pilotPeriod, generalCapAmount" in prompt


def test_prompt_for_a_document_lists_its_fields_roles_and_state():
    v = DocValues(document_type="mutual-nda", governing_law="Delaware")
    prompt = system_prompt(v, date(2026, 12, 29))
    assert "Current document: Mutual Non-Disclosure Agreement (mutual-nda)" in prompt
    assert "- termKind (MNDA Term, one of: expires | continues)" in prompt
    assert "confirm it or describe a more specific purpose" in prompt  # the NDA's guidance
    assert "2026-12-29" in prompt and '"governingLaw": "Delaware"' in prompt
    assert "Party 1 company" in prompt  # still missing
    assert all(f"party1.{k}" in prompt for k in PARTY_FIELDS)
    csa = system_prompt(DocValues(document_type="csa"), date(2026, 12, 29))
    assert "Party 1 is the Provider; party 2 is the Customer." in csa
    assert "purpose" not in csa.split("Current document")[1].split("Today's date")[0]


def test_registry_loads_from_the_shipped_file():
    assert REGISTRY.documents[0].id == "mutual-nda" and len(DOCUMENTS) == 11


def test_prompt_asks_for_light_markdown_replies():
    prompt = system_prompt(DocValues(), date(2026, 12, 29))
    assert "light Markdown" in prompt
    assert "No headings, tables or code blocks" in prompt
