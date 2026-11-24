from datetime import timedelta
from uuid import uuid4

from sqlalchemy import func, select

from asha.db import Audit, Proposal, Task, Visit
from asha.schemas import ExtractedAction
from asha.services import today


def visit_payload(**changes):
    return {
        "idempotency_key": str(uuid4()),
        "beneficiary_id": "a1",
        "date": today().isoformat(),
        "programme": "antenatal",
        "notes": "Worker confirmed household visit.",
        **changes,
    }


def test_permissions_and_no_self_provisioning(context):
    client, identity, _ = context
    assert {r["id"] for r in client.get("/beneficiaries").json()} == {"a1", "a2"}
    assert client.get("/beneficiaries/b1/history").status_code == 404
    assert client.post("/visits", json=visit_payload(beneficiary_id="b1")).status_code == 404
    identity["uid"] = "supervisor"
    assert {r["id"] for r in client.get("/beneficiaries").json()} == {"a1", "a2"}
    assert client.post("/visits", json=visit_payload()).status_code == 403
    assert client.get("/supervisor/summary").json()[0]["id"] == "worker-a"
    identity["uid"] = "admin"
    assert client.get("/beneficiaries").json() == []
    assert client.get("/admin/users").status_code == 200


def test_visit_idempotency_validation_and_report_traceability(context):
    client, _, factory = context
    payload = visit_payload()
    first = client.post("/visits", json=payload)
    assert first.status_code == 201
    assert client.post("/visits", json=payload).json()["id"] == first.json()["id"]
    assert client.post("/visits", json={**payload, "notes": "Changed"}).status_code == 409
    assert (
        client.post(
            "/visits",
            json=visit_payload(
                date=(today() + timedelta(days=1)).isoformat(),
            ),
        ).status_code
        == 422
    )
    report = client.get("/reports").json()
    assert report["completed_visits"] == 1
    assert report["visits"][0]["id"] == first.json()["id"]
    assert sum(report["programmes"].values()) == 1
    pdf = client.get(f"/reports/pdf?start={today()}&end={today()}")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Visit)) == 1
        assert (
            db.scalar(
                select(func.count()).select_from(Audit).where(Audit.action == "visit_confirmed")
            )
            == 1
        )


def test_ai_requires_consent_duplicate_clarification_and_confirmation(context, monkeypatch, ai_on):
    client, _, factory = context
    calls = []

    def extract(text, language, response_language=None):
        calls.append(text)
        return ExtractedAction(
            intent="record_visit",
            beneficiary_name="मीना",
            programme="antenatal",
            visit_date=today(),
            due_date=None,
            notes="Visit completed.",
            title=None,
            clarification=None,
        )

    monkeypatch.setattr("asha.ai.extract", extract)
    payload = {
        "transcript": "Aaj Meena se mili.",
        "language": "hi",
        "consent_to_external_ai": False,
    }
    assert client.post("/assistant/interpret", json=payload).status_code == 422
    assert calls == []
    proposal = client.post(
        "/assistant/interpret",
        json={
            **payload,
            "consent_to_external_ai": True,
        },
    ).json()
    assert len(proposal["candidates"]) == 2
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Visit)) == 0
    body = {
        "beneficiary_id": "b1",
        "programme": "antenatal",
        "date": str(today()),
        "notes": "Visit completed.",
        "title": "Follow-up",
    }
    url = f"/assistant/{proposal['id']}/confirm"
    assert client.post(url, json=body).status_code == 404
    body["beneficiary_id"] = "a2"
    result = client.post(url, json=body)
    assert result.status_code == 200
    assert client.post(url, json=body).json() == result.json()
    assert client.post(url, json={**body, "notes": "Different"}).status_code == 409
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(Visit)) == 1


def test_conflict_rescheduling_and_duplicate_tasks(context):
    client, _, _ = context
    payload = {
        "idempotency_key": str(uuid4()),
        "beneficiary_id": "a1",
        "title": "Household follow-up",
        "due_date": str(today()),
    }
    task = client.post("/tasks", json=payload).json()
    duplicate = client.post("/tasks", json={**payload, "idempotency_key": str(uuid4())}).json()
    assert duplicate["id"] == task["id"]
    tomorrow = str(today() + timedelta(days=1))
    update = {"version": 1, "status": "pending", "due_date": tomorrow, "reason": ""}
    assert client.patch(f"/tasks/{task['id']}", json=update).status_code == 422
    update["reason"] = "Household requested a different date"
    result = client.patch(f"/tasks/{task['id']}", json=update)
    assert result.status_code == 200
    assert result.json()["original_due_date"] == str(today())
    assert result.json()["due_date"] == tomorrow
    assert client.patch(f"/tasks/{task['id']}", json=update).status_code == 409


def test_proposals_are_scoped_and_expire(context):
    client, identity, factory = context
    from asha.db import now

    with factory() as db:
        proposal = Proposal(
            worker_id="worker-a",
            transcript="Visit",
            action={"intent": "record_visit"},
            created_at=now() - timedelta(days=2),
        )
        db.add(proposal)
        db.commit()
        pid = proposal.id
    body = {
        "beneficiary_id": "a1",
        "programme": "antenatal",
        "date": str(today()),
        "notes": "Visit completed.",
    }
    identity["uid"] = "worker-b"
    assert client.post(f"/assistant/{pid}/confirm", json=body).status_code == 404
    identity["uid"] = "worker-a"
    assert client.post(f"/assistant/{pid}/confirm", json=body).status_code == 409


def test_corrections_preserve_audit_and_require_version(context):
    client, _, factory = context
    visit = client.post("/visits", json=visit_payload()).json()
    body = {"version": 1, "notes": "Corrected by the worker.", "reason": "Typing correction"}
    assert client.patch(f"/visits/{visit['id']}", json=body).status_code == 200
    assert client.patch(f"/visits/{visit['id']}", json=body).status_code == 409
    with factory() as db:
        audit = db.scalar(select(Audit).where(Audit.action == "visit_corrected"))
        assert audit.detail["old_notes"] == visit["notes"]


def test_seed_is_idempotent(context):
    _, _, factory = context
    from asha.cli import seed

    with factory() as db:
        seed(db, "worker-a")
        seed(db, "worker-a")
        assert db.scalar(select(func.count()).select_from(Visit)) == 4
        assert db.scalar(select(func.count()).select_from(Task)) == 4
