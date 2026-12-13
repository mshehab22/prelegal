import os
from datetime import date

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.chat import (
    UNAVAILABLE,
    NdaPatch,
    NdaTurn,
    NdaValues,
    apply_patch,
    build_nda_prompt,
    get_llm,
    turn_model,
)
from app.documents import DOCS, NDA_ID
from app.main import create_app

GREETING = {"role": "assistant", "content": "Hi! Tell me about the deal."}
PILOT = "pilot-agreement"


class FakeLlm:
    """Stands in for the model: returns a fixed turn and records each prompt."""

    def __init__(self, turn: BaseModel | Exception):
        self.turn = turn
        self.calls: list[list[dict]] = []
        self.schemas: list[type[BaseModel]] = []

    def __call__(self, messages, response_model):
        self.calls.append(messages)
        self.schemas.append(response_model)
        if isinstance(self.turn, Exception):
            raise self.turn
        return self.turn


@pytest.fixture
def chat(settings):
    """Returns (client, set_turn): set_turn swaps what the fake model answers."""
    app = create_app(settings)
    fake = FakeLlm(NdaTurn(reply="OK", updates=NdaPatch()))
    app.dependency_overrides[get_llm] = lambda: fake

    def set_turn(turn):
        fake.turn = turn
        return fake

    with TestClient(app) as client:
        yield client, set_turn


def ask(client, text, values=None, history=(GREETING,)):
    return client.post(
        "/api/chat",
        json={
            "messages": [*history, {"role": "user", "content": text}],
            "values": values or NdaValues().model_dump(),
        },
    )


def turn(reply="Noted.", **updates):
    return NdaTurn(reply=reply, updates=NdaPatch.model_validate(updates))


# --- apply_patch --------------------------------------------------------------


def test_patch_fills_only_given_fields():
    current = NdaValues(governingLaw="Delaware", party1={"company": "Acme Inc"})
    values, notes = apply_patch(current, NdaPatch.model_validate({"party1": {"name": "Ada"}}))
    assert values.party1.company == "Acme Inc"
    assert values.party1.name == "Ada"
    assert values.governingLaw == "Delaware"
    assert notes == []


def test_patch_ignores_nulls_and_blank_strings():
    current = NdaValues(governingLaw="Delaware")
    values, _ = apply_patch(current, NdaPatch(governingLaw="  ", jurisdiction=None))
    assert values == current


def test_term_kind_change_keeps_years():
    current = NdaValues(mndaTerm={"kind": "expires", "years": 3})
    values, _ = apply_patch(current, NdaPatch.model_validate({"mndaTerm": {"kind": "untilTerminated"}}))
    assert values.mndaTerm.kind == "untilTerminated"
    assert values.mndaTerm.years == 3


def test_invalid_values_are_dropped_with_a_note():
    current = NdaValues(effectiveDate="2027-01-01")
    patch = NdaPatch.model_validate(
        {"mndaTerm": {"years": 15}, "effectiveDate": "next week", "governingLaw": "Delaware"}
    )
    values, notes = apply_patch(current, patch)
    assert values.mndaTerm.years == 1
    assert values.effectiveDate == "2027-01-01"
    assert values.governingLaw == "Delaware"  # the valid part still applies
    assert len(notes) == 2
    assert any("mndaTerm.years" in n for n in notes)
    assert any("effectiveDate" in n for n in notes)


def test_prompt_lists_today_values_and_blanks():
    prompt = build_nda_prompt(NdaValues(governingLaw="Delaware"), date(2026, 12, 13))
    assert "Today is 2026-12-13" in prompt
    assert '"governingLaw": "Delaware"' in prompt
    assert "Still blank: effectiveDate, jurisdiction, party1.name" in prompt


def test_prompt_says_when_everything_is_filled():
    party = {"name": "A", "title": "B", "company": "C", "noticeAddress": "D"}
    values = NdaValues(
        effectiveDate="2027-01-01",
        governingLaw="Delaware",
        jurisdiction="courts located in New Castle, DE",
        party1=party,
        party2=party,
    )
    assert "Every required field is filled in." in build_nda_prompt(values, date.today())


# --- POST /api/chat -----------------------------------------------------------


def test_chat_returns_reply_and_merged_values(chat):
    client, set_turn = chat
    fake = set_turn(turn("Got it.", governingLaw="Delaware", party2={"company": "Globex"}))
    values = NdaValues(party1={"company": "Acme Inc"}).model_dump()

    response = ask(client, "Delaware law; the other side is Globex.", values)

    assert response.status_code == 200
    body = response.json()
    assert body["reply"] == "Got it."
    assert body["values"]["governingLaw"] == "Delaware"
    assert body["values"]["party1"]["company"] == "Acme Inc"
    assert body["values"]["party2"]["company"] == "Globex"

    system, *history = fake.calls[0]
    assert system["role"] == "system"
    assert '"company": "Acme Inc"' in system["content"]
    assert history[-1] == {"role": "user", "content": "Delaware law; the other side is Globex."}


def test_chat_appends_notes_for_rejected_values(chat):
    client, set_turn = chat
    set_turn(turn("Set to 20 years.", confidentialityTerm={"years": 20}))
    body = ask(client, "20 years please").json()
    assert body["values"]["confidentialityTerm"]["years"] == 1
    assert body["reply"] == "Set to 20 years. (I couldn't use that value for confidentialityTerm.years.)"


def test_chat_sends_only_recent_history(chat):
    client, set_turn = chat
    fake = set_turn(turn())
    history = [
        {"role": "user" if i % 2 else "assistant", "content": f"message {i}"} for i in range(30)
    ]
    ask(client, "latest", history=history)
    sent = fake.calls[0][1:]
    assert len(sent) == 20
    assert sent[-1]["content"] == "latest"


def test_llm_failure_is_a_friendly_502(chat):
    client, set_turn = chat
    set_turn(RuntimeError("rate limited"))
    response = ask(client, "hello")
    assert response.status_code == 502
    assert response.json() == {"detail": UNAVAILABLE}


@pytest.mark.parametrize(
    "body",
    [
        {"messages": [], "values": {}},
        {"messages": [GREETING], "values": {}},  # last message is not the user's
        {"messages": [{"role": "system", "content": "hi"}], "values": {}},
        {"messages": [{"role": "user", "content": ""}], "values": {}},
        {"messages": [{"role": "user", "content": "x" * 4001}], "values": {}},
        {"messages": [{"role": "user", "content": "hi"}], "values": {"mndaTerm": {"years": 11}}},
        {"messages": [{"role": "user", "content": "hi"}], "values": {"effectiveDate": "soon"}},
        {"messages": [{"role": "user", "content": "hi"}], "values": {"effectiveDate": "20261214"}},
        {"messages": [{"role": "user", "content": "hi"}], "values": {"effectiveDate": "2026-02-30"}},
        {"messages": [{"role": "user", "content": "hi"}], "docType": "employment-contract"},
        {"messages": [{"role": "user", "content": "hi"}], "docType": PILOT, "fields": {"salary": "1"}},
        {"messages": [{"role": "user", "content": "hi"}], "docType": PILOT, "fields": {"effectiveDate": "soon"}},
        {"messages": [{"role": "user", "content": "hi"}], "docType": PILOT, "fields": {"customer": "x" * 2001}},
    ],
)
def test_bad_requests_are_rejected(chat, body):
    client, _ = chat
    assert client.post("/api/chat", json=body).status_code == 422


def test_unknown_api_paths_still_404(chat):
    client, _ = chat
    assert client.post("/api/chats").status_code == 404


# --- Other documents ----------------------------------------------------------


def doc_turn(doc_id, reply="Noted.", document=None, suggestion=None, **updates):
    model = turn_model(doc_id)
    patch = model.model_fields["updates"].annotation.model_validate(updates)
    return model(reply=reply, updates=patch, document=document, suggestion=suggestion)


def ask_doc(client, text, doc_id=PILOT, fields=None):
    return client.post(
        "/api/chat",
        json={
            "messages": [GREETING, {"role": "user", "content": text}],
            "docType": doc_id,
            "fields": fields or {},
        },
    )


def test_other_document_fills_its_fields(chat):
    client, set_turn = chat
    fake = set_turn(doc_turn(PILOT, "Got it.", customer="Acme Inc", pilotPeriod="90 days"))

    body = ask_doc(client, "Acme Inc, 90 days", fields={"provider": "Globex"}).json()

    assert body["docType"] == PILOT
    assert body["fields"] == {"provider": "Globex", "customer": "Acme Inc", "pilotPeriod": "90 days"}
    assert body["reply"] == "Got it."
    assert fake.schemas[0] is turn_model(PILOT)
    prompt = fake.calls[0][0]["content"]
    assert "Pilot Agreement" in prompt
    assert '"provider": "Globex"' in prompt
    assert "Still blank: customer, effectiveDate, pilotPeriod" in prompt


def test_other_document_drops_bad_dates_with_a_note(chat):
    client, set_turn = chat
    set_turn(doc_turn(PILOT, "Done.", effectiveDate="next week", governingLaw="Delaware"))
    body = ask_doc(client, "next week, Delaware").json()
    assert body["fields"] == {"governingLaw": "Delaware"}
    assert body["reply"] == "Done. (I couldn't use that value for Effective Date.)"


def test_switching_documents_keeps_values_and_asks_the_intro(chat):
    client, set_turn = chat
    set_turn(doc_turn(NDA_ID, "Sure, let's do a pilot agreement.", document=PILOT, governingLaw="Ohio"))
    values = NdaValues(governingLaw="Delaware").model_dump()

    body = ask(client, "Actually I need a pilot agreement", values).json()

    assert body["docType"] == PILOT
    assert body["values"]["governingLaw"] == "Delaware"  # nothing applied on a switch
    assert body["reply"].startswith("Sure, let's do a pilot agreement. ")
    assert body["reply"].endswith(DOCS[PILOT].intro)


def test_unsupported_request_returns_a_suggestion(chat):
    client, set_turn = chat
    set_turn(doc_turn(NDA_ID, "I can't draft employment contracts.", suggestion="professional-services-agreement"))
    body = ask(client, "I need an employment contract").json()
    assert body["docType"] == NDA_ID
    assert body["suggestion"] == "professional-services-agreement"


def test_suggesting_the_current_document_is_ignored(chat):
    client, set_turn = chat
    set_turn(doc_turn(PILOT, "OK.", suggestion=PILOT))
    assert ask_doc(client, "hi").json()["suggestion"] is None


def test_turn_schema_limits_documents_to_known_ids():
    with pytest.raises(ValueError):
        turn_model(PILOT).model_validate({"reply": "x", "updates": {}, "document": "lease"})


# --- Real model (opt in: costs one free OpenRouter request) --------------------


@pytest.mark.skipif(os.environ.get("RUN_LIVE_LLM") != "1", reason="set RUN_LIVE_LLM=1 to call the real model")
def test_live_model_fills_fields(settings):
    with TestClient(create_app(settings)) as client:
        response = ask(
            client,
            "We're Acme Inc and the other company is Globex LLC. Delaware law should govern.",
        )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["reply"]
    values = body["values"]
    assert values["governingLaw"] == "Delaware"
    assert {values["party1"]["company"], values["party2"]["company"]} >= {"Acme Inc", "Globex LLC"}
