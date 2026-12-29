from datetime import date

import pytest
from pydantic import ValidationError

from app.nda import ChatTurn, NdaUpdate, NdaValues, apply_updates, missing_fields, system_prompt


def test_none_means_unchanged_and_empty_string_clears():
    current = NdaValues(governing_law="Delaware", jurisdiction="courts in DE")
    merged = apply_updates(current, NdaUpdate(jurisdiction=""))
    assert merged.governing_law == "Delaware"
    assert merged.jurisdiction == ""


def test_party_updates_merge_per_field():
    current = NdaValues(party1={"name": "Ada", "company": "Acme"})
    merged = apply_updates(current, NdaUpdate.model_validate({"party1": {"title": "CEO"}}))
    assert merged.party1.model_dump() == {
        "name": "Ada", "title": "CEO", "company": "Acme", "notice_address": "", "date": "",
    }
    assert merged.party2 == current.party2


def test_updates_accept_camel_case_from_the_model():
    u = NdaUpdate.model_validate_json('{"termKind": "continues", "party2": {"noticeAddress": "a@b.co"}}')
    merged = apply_updates(NdaValues(), u)
    assert merged.term_kind == "continues"
    assert merged.party2.notice_address == "a@b.co"


def test_updates_normalise_bad_years_and_dates():
    u = NdaUpdate.model_validate({"termYears": 0, "confidentialityYears": 500, "effectiveDate": "next week",
                                  "party1": {"date": "March 1"}})
    assert (u.term_years, u.confidentiality_years) == (1, 100)
    assert u.effective_date is None and u.party1.date is None


def test_updates_reject_unknown_enum_values():
    with pytest.raises(ValidationError):
        NdaUpdate.model_validate({"termKind": "forever"})


def _turn(*pairs):
    return ChatTurn(reply="ok", updates=[{"field": f, "value": v} for f, v in pairs])


def test_chat_turn_builds_nested_typed_updates():
    u = _turn(("termYears", "3"), ("termKind", "expires"), ("party1.company", "Acme"),
              ("party1.noticeAddress", "a@b.co"), ("jurisdiction", "")).nda_update()
    assert u.model_dump(exclude_none=True) == {
        "term_years": 3, "term_kind": "expires", "jurisdiction": "",
        "party1": {"company": "Acme", "notice_address": "a@b.co"},
    }


def test_chat_turn_skips_only_the_unusable_values():
    u = _turn(("termYears", "a few"), ("termKind", "forever"), ("governingLaw", "Delaware")).nda_update()
    assert u.model_dump(exclude_none=True) == {"governing_law": "Delaware"}


def test_chat_turn_schema_stays_within_provider_limits():
    # Anthropic rejects structured output with more than 16 nullable fields or
    # 24 optional ones; the list format needs neither.
    schema = ChatTurn.model_json_schema()
    assert "anyOf" not in str(schema)
    for obj in (schema, *schema["$defs"].values()):
        assert set(obj["required"]) == set(obj["properties"])


def test_values_validate_dates_and_years():
    with pytest.raises(ValidationError):
        NdaValues(effective_date="03/04/2026")
    with pytest.raises(ValidationError):
        NdaValues(term_years=0)


def test_missing_fields():
    assert "governing law" in missing_fields(NdaValues())
    full_party = {"name": "A", "title": "T", "company": "C", "notice_address": "x"}
    done = NdaValues(purpose="p", governing_law="DE", jurisdiction="j", party1=full_party, party2=full_party)
    assert missing_fields(done) == []


def test_system_prompt_asks_to_confirm_the_default_purpose():
    assert "confirm it or describe a more specific purpose" in system_prompt(NdaValues(), date(2026, 1, 1))


def test_system_prompt_includes_state():
    prompt = system_prompt(NdaValues(governing_law="Delaware"), date(2026, 12, 29))
    assert "2026-12-29" in prompt
    assert '"governingLaw": "Delaware"' in prompt
    assert "party 1 company" in prompt
