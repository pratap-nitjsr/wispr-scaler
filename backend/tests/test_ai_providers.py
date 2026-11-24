import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import HTTPException
from openai import BadRequestError
from sqlalchemy import func, select

from asha import ai
from asha.config import Settings, settings
from asha.db import Proposal
from asha.services import today

ACTION = {
    "intent": "record_visit",
    "beneficiary_name": "Meena",
    "programme": "antenatal",
    "visit_date": str(today()),
    "due_date": None,
    "notes": "Fictional visit completed.",
    "title": None,
    "clarification": None,
    "referral_facility": None,
    "report_start": None,
    "report_end": None,
}


@pytest.fixture()
def groq(monkeypatch):
    monkeypatch.setattr(settings(), "ai_provider", "groq")
    monkeypatch.setattr(settings(), "groq_api_key", "fictional-groq-key")
    monkeypatch.setattr(settings(), "openai_api_key", "")
    monkeypatch.setattr(settings(), "allow_external_ai", True)
    calls = {"clients": [], "requests": [], "reply": json.dumps(ACTION), "reject_strict": False}

    class FakeClient:
        def __init__(self, **kwargs):
            calls["clients"].append(kwargs)
            self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

        def create(self, **kwargs):
            calls["requests"].append(kwargs)
            if calls["reject_strict"] and kwargs["response_format"]["json_schema"]["strict"]:
                request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
                raise BadRequestError(
                    "strict unsupported", response=httpx.Response(400, request=request), body=None
                )
            message = SimpleNamespace(content=calls["reply"])
            return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setattr(ai, "OpenAI", FakeClient)
    return calls


def test_groq_uses_compatible_endpoint_strict_schema_and_validates(context, groq):
    client, _, _ = context
    assert client.get("/me").json()["ai_provider"] == "Groq"
    assert client.get("/me").json()["external_ai_enabled"] is True
    result = ai.extract("Aaj Meena se mili.", "hi", "kn")
    assert result.beneficiary_name == "Meena" and str(result.visit_date) == str(today())
    assert groq["clients"][0]["base_url"] == "https://api.groq.com/openai/v1"
    assert groq["clients"][0]["api_key"] == "fictional-groq-key"
    request = groq["requests"][0]
    assert request["model"] == "openai/gpt-oss-120b"
    schema = request["response_format"]["json_schema"]["schema"]
    assert request["response_format"]["json_schema"]["strict"] is True
    assert schema["additionalProperties"] is False
    # "title" is a real field and must survive annotation stripping.
    assert set(schema["required"]) == set(ACTION) == set(schema["properties"])
    assert "kn" in request["messages"][0]["content"]


def test_groq_falls_back_to_best_effort_when_strict_mode_is_rejected(groq):
    groq["reject_strict"] = True
    assert ai.extract("Visited Meena today.", "en").intent == "record_visit"
    assert [r["response_format"]["json_schema"]["strict"] for r in groq["requests"]] == [
        True,
        False,
    ]


def test_invalid_groq_output_is_rejected_without_saving(context, groq):
    client, _, factory = context
    groq["reply"] = json.dumps({**ACTION, "intent": "prescribe_medicine"})
    payload = {"transcript": "Visited Meena.", "language": "en", "consent_to_external_ai": True}
    assert client.post("/assistant/interpret", json=payload).status_code == 422
    groq["reply"] = "not json"
    assert client.post("/assistant/interpret", json=payload).status_code == 422
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Proposal)) == 0


def test_selected_provider_requires_its_own_key(context, monkeypatch):
    client, _, _ = context
    monkeypatch.setattr(settings(), "ai_provider", "groq")
    monkeypatch.setattr(settings(), "groq_api_key", "")
    monkeypatch.setattr(settings(), "openai_api_key", "fictional-openai-key")
    monkeypatch.setattr(settings(), "allow_external_ai", True)
    monkeypatch.setattr(ai, "extract", lambda *a: pytest.fail("AI must not be called"))
    payload = {"transcript": "Visited Meena.", "language": "en", "consent_to_external_ai": True}
    assert client.post("/assistant/interpret", json=payload).status_code == 503
    assert client.get("/me").json()["external_ai_enabled"] is False
    assert Settings(ai_provider=" GROQ ").ai_provider == "groq"
    with pytest.raises(ValueError):
        Settings(ai_provider="unknown")


def test_ai_requests_are_rate_limited_per_worker(context, monkeypatch, ai_on):
    client, identity, _ = context
    monkeypatch.setattr(settings(), "ai_requests_per_minute", 2)
    calls = []

    def unavailable(*args):
        calls.append(args)
        raise HTTPException(503, "AI service unavailable. Your text has not been saved.")

    monkeypatch.setattr(ai, "extract", unavailable)
    payload = {"transcript": "Visited Meena.", "language": "en", "consent_to_external_ai": True}
    assert [client.post("/assistant/interpret", json=payload).status_code for _ in range(3)] == [
        503,
        503,
        429,
    ]
    assert len(calls) == 2
    identity["uid"] = "worker-b"
    assert client.post("/assistant/interpret", json=payload).status_code == 503
