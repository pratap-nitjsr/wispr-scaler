import base64
import csv
import importlib
import io
import wave
from datetime import UTC, datetime, time, timedelta
from uuid import uuid4

import httpx
from sqlalchemy import create_engine, inspect, select, text

from asha.db import (
    Assignment,
    Beneficiary,
    Evidence,
    Job,
    Notification,
    StoredReport,
    Task,
    User,
    Visit,
)
from asha.services import today
from asha.speech import pcm_wav


def policy_payload(kind="schedule", **changes):
    content = {"delivery_offsets": {"home": [0, 3, 7], "institutional": [3, 7]}}
    return {
        "kind": kind,
        "state": "Karnataka",
        "key": "routine-demo",
        "version": 1,
        "title": {"en": "Routine visit", "hi": "भेंट", "kn": "ಭೇಟಿ"},
        "content": content,
        "source_url": "https://nhm.gov.in/",
        "effective_from": "2020-01-01",
        **changes,
    }


def test_rules_require_clinical_approval_and_confirmed_dates(context):
    client, identity, _ = context
    child = client.post(
        "/beneficiaries",
        json={
            "name": "Fictional child",
            "household": "DEMO-NEW",
            "village": "Demo",
            "programme": "newborn",
            "birth_date": str(today() - timedelta(days=2)),
            "delivery_setting": "institutional",
        },
    ).json()
    identity["uid"] = "admin"
    rule = client.post("/admin/policies", json=policy_payload()).json()
    assert (
        client.post(
            f"/policies/{rule['id']}/approve",
            json={"note": "Reviewed against current programme guidance"},
        ).status_code
        == 403
    )
    identity["uid"] = "clinical"
    assert (
        client.post(
            f"/policies/{rule['id']}/approve",
            json={"note": "Reviewed against current programme guidance"},
        ).status_code
        == 200
    )
    identity["uid"] = "worker-a"
    assert client.get(f"/beneficiaries/{child['id']}/care-plan").json()["proposals"] == []
    identity["uid"] = "clinical"
    assert (
        client.post(
            f"/beneficiaries/{child['id']}/care-review",
            json={"note": "Reviewed as routine for this fictional test"},
        ).status_code
        == 200
    )
    identity["uid"] = "worker-a"
    proposal = client.get(f"/beneficiaries/{child['id']}/care-plan").json()["proposals"][0]
    body = {"idempotency_key": str(uuid4()), "policy_id": rule["id"], "dates": proposal["dates"]}
    url = f"/beneficiaries/{child['id']}/care-plan"
    assert client.post(url, json={**body, "dates": ["2000-01-01"]}).status_code == 409
    result = client.post(url, json=body)
    assert result.status_code == 200 and len(result.json()["tasks"]) == 2
    assert client.post(url, json=body).json() == result.json()
    assert client.get(url).json()["proposals"][0]["dates"] == []


def test_referral_clinical_transitions_and_scope(context):
    client, identity, _ = context
    referral = client.post(
        "/referrals",
        json={
            "idempotency_key": str(uuid4()),
            "beneficiary_id": "a1",
            "facility": "Demo PHC",
            "reason": "Worker confirmed referral.",
            "date": str(today()),
        },
    ).json()
    url = f"/referrals/{referral['id']}"
    body = {"version": 1, "status": "acknowledged", "note": "Received by clinician"}
    assert client.patch(url, json=body).status_code == 403
    identity["uid"] = "worker-b"
    assert client.get("/referrals").json() == []
    identity["uid"] = "clinical"
    assert client.patch(url, json={**body, "status": "completed"}).status_code == 422
    assert client.patch(url, json=body).status_code == 200
    assert client.patch(url, json=body).status_code == 409
    assert client.patch(url, json={**body, "version": 2, "status": "completed"}).status_code == 200


def test_evidence_and_immutable_report_review(context):
    client, identity, factory = context
    visit = client.post(
        "/visits",
        json={
            "idempotency_key": str(uuid4()),
            "beneficiary_id": "a1",
            "programme": "antenatal",
            "date": str(today()),
            "notes": "Fictional original notes.",
        },
    ).json()
    evidence = client.get("/evidence").json()[0]
    assert evidence["amount_paise"] is None
    assert (
        client.patch(
            f"/evidence/{evidence['id']}",
            json={
                "version": 1,
                "status": "submitted",
            },
        ).status_code
        == 200
    )
    report = client.post(
        "/report-records",
        json={
            "idempotency_key": str(uuid4()),
            "start": str(today()),
            "end": str(today()),
            "language": "hi",
        },
    ).json()
    url = f"/report-records/{report['id']}"
    assert (
        client.patch(
            f"/visits/{visit['id']}",
            json={
                "version": 1,
                "notes": "Changed notes.",
                "reason": "Fictional correction",
            },
        ).status_code
        == 200
    )
    assert client.get(url).json()["snapshot"]["visits"][0]["notes"] == "Fictional original notes."
    pdf = client.get(url + "/pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert client.patch(url, json={"version": 1, "status": "submitted"}).status_code == 200
    identity["uid"] = "supervisor"
    assert (
        client.patch(
            f"/evidence/{evidence['id']}",
            json={
                "version": 2,
                "status": "verified",
                "note": "Reviewed activity evidence",
            },
        ).status_code
        == 200
    )
    assert (
        client.patch(
            url,
            json={
                "version": 2,
                "status": "approved",
                "note": "Reviewed source records",
            },
        ).status_code
        == 200
    )
    with factory() as db:
        db.delete(db.get(Assignment, ("supervisor", "worker-a")))
        db.commit()
    assert client.get(url).status_code == 404
    assert client.get(url + "/pdf").status_code == 404


def test_technical_admin_cannot_read_patient_workflows(context):
    client, identity, _ = context
    identity["uid"] = "technical"
    assert client.get("/beneficiaries").json() == []
    assert client.get("/referrals").json() == []
    assert client.get("/operations").status_code == 200
    assert client.get("/admin/users").status_code == 403


def wav_audio(rate=16000):
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\x00\x00" * rate)
    return output.getvalue()


def test_wispr_consent_actual_schema_and_pcm_conversion(context, monkeypatch):
    client, _, _ = context
    from asha.config import settings

    monkeypatch.setattr(settings(), "wispr_api_key", "fictional-key")
    monkeypatch.setattr(settings(), "allow_external_speech", True)
    captured = []

    def provider_post(self, url, **kwargs):
        captured.append((url, kwargs))
        return httpx.Response(
            200, json={"text": "Fictional voice transcript.", "detected_language": "hi"}
        )

    class ProviderClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        post = provider_post

    monkeypatch.setattr("asha.speech.httpx.Client", ProviderClient)
    files = {"audio": ("demo.wav", wav_audio(), "audio/wav")}
    assert (
        client.post(
            "/speech/transcribe",
            files=files,
            data={
                "language": "hi",
                "consent": "false",
            },
        ).status_code
        == 422
    )
    assert captured == []
    response = client.post(
        "/speech/transcribe",
        files=files,
        data={
            "language": "hi",
            "consent": "true",
        },
    )
    assert response.status_code == 200
    url, request = captured[0]
    assert url == "https://platform-api.wisprflow.ai/api/v1/dash/api"
    assert request["headers"]["Authorization"] == "Bearer fictional-key"
    assert request["json"]["language"] == ["hi"]
    assert base64.b64decode(request["json"]["audio"]) == wav_audio()
    converted = pcm_wav(wav_audio(rate=8000))
    with wave.open(io.BytesIO(converted)) as wav:
        assert wav.getframerate() == 16000 and wav.getnchannels() == 1


def test_persistent_report_job_and_reminder_deduplication(context, monkeypatch):
    client, _, factory = context
    import asha.jobs as jobs

    monkeypatch.setattr(jobs, "SessionLocal", factory)
    monkeypatch.setattr(jobs, "now", lambda: datetime.combine(today(), time(6), tzinfo=UTC))
    job = client.post(
        "/report-jobs",
        json={
            "idempotency_key": str(uuid4()),
            "start": str(today()),
            "end": str(today()),
            "language": "kn",
        },
    ).json()
    with factory() as db:
        db.get(Job, job["id"]).run_after = datetime.combine(today(), time(6), tzinfo=UTC)
        db.commit()
    assert jobs.run_once() is True
    result = client.get(f"/jobs/{job['id']}").json()
    assert result["status"] == "done"
    with factory() as db:
        assert db.get(StoredReport, result["result"]["report_id"]).language == "kn"
        task = Task(
            worker_id="worker-a",
            beneficiary_id="a1",
            title="Demo due visit",
            due_date=today(),
            original_due_date=today(),
        )
        db.add(task)
        db.add(
            Task(
                worker_id="worker-a",
                beneficiary_id="a1",
                title="Another fictional overdue visit",
                due_date=today() - timedelta(days=1),
                original_due_date=today() - timedelta(days=1),
            )
        )
        db.commit()
        jobs.schedule_reminders(db)
        jobs.schedule_reminders(db)
        reminders = list(
            db.scalars(select(Notification).where(Notification.dedupe_key.like("daily:%")))
        )
        assert len(reminders) == 1
        assert "Meena" not in reminders[0].message
        assert list(db.scalars(select(Job).where(Job.dedupe_key == reminders[0].dedupe_key)))


def test_additive_migration_preserves_initial_schema_records():
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    engine = create_engine("sqlite://")
    with engine.begin() as db:
        db.execute(
            text(
                "CREATE TABLE beneficiaries (id VARCHAR(36) PRIMARY KEY, worker_id VARCHAR(128), "
                "name VARCHAR(120), household VARCHAR(80), village VARCHAR(120), "
                "programme VARCHAR(30), aliases JSON, fictional BOOLEAN)"
            )
        )
        db.execute(
            text(
                "INSERT INTO beneficiaries VALUES "
                "('demo-old', 'worker-a', 'Fictional original', 'DEMO', 'Demo', 'general', '[]', 1)"
            )
        )
        with Operations.context(MigrationContext.configure(db)):
            importlib.import_module("migrations.versions.0001_workflows").upgrade()
        row = db.execute(text("SELECT name, care_review, birth_date FROM beneficiaries")).one()
        assert tuple(row) == ("Fictional original", "unreviewed", None)
        assert {"jobs", "referrals", "policies"}.issubset(inspect(db).get_table_names())
    engine.dispose()


def test_policy_validation_jurisdiction_and_retirement(context):
    client, identity, factory = context
    identity["uid"] = "admin"
    for changes in (
        {"source_url": "https://nhm.gov.in.untrusted.example/"},
        {"effective_to": "2019-12-31"},
        {"content": {"delivery_offsets": {"home": [3, 3], "institutional": [3]}}},
    ):
        assert client.post("/admin/policies", json=policy_payload(**changes)).status_code == 422
    rule = client.post("/admin/policies", json=policy_payload()).json()
    identity["uid"] = "clinical"
    with factory() as db:
        db.get(User, "clinical").state = "Other state"
        db.commit()
    url = f"/policies/{rule['id']}"
    review = {"note": "Reviewed against cited current programme source"}
    assert client.post(url + "/approve", json=review).status_code == 403
    with factory() as db:
        db.get(User, "clinical").state = "Karnataka"
        db.commit()
    assert client.post(url + "/approve", json=review).status_code == 200
    assert client.post(url + "/approve", json=review).status_code == 409
    assert client.post(url + "/retire", json=review).status_code == 200
    identity["uid"] = "worker-a"
    assert client.get("/policies?kind=schedule").json() == []


def test_schedule_accounts_for_completed_visits_and_original_clinical_dates(context):
    client, identity, factory = context
    identity["uid"] = "admin"
    rule = client.post("/admin/policies", json=policy_payload()).json()
    identity["uid"] = "clinical"
    client.post(
        f"/policies/{rule['id']}/approve", json={"note": "Reviewed fictional routine schedule"}
    )
    with factory() as db:
        child = db.get(Beneficiary, "a1")
        child.programme = "newborn"
        child.birth_date = today() - timedelta(days=10)
        child.delivery_setting = "institutional"
        child.care_review = "routine"
        db.add(
            Visit(
                worker_id="worker-a",
                beneficiary_id="a1",
                programme="newborn",
                date=child.birth_date + timedelta(days=3),
                notes="Fictional confirmed follow-up",
            )
        )
        db.add(
            Task(
                worker_id="worker-a",
                beneficiary_id="a1",
                title="Fictional rescheduled clinical visit",
                original_due_date=child.birth_date + timedelta(days=7),
                due_date=today(),
                rule_reference=rule["id"],
            )
        )
        db.commit()
    identity["uid"] = "worker-a"
    assert client.get("/beneficiaries/a1/care-plan").json()["proposals"][0]["dates"] == []


def test_csv_export_scope_formula_escaping_and_zero_amount(context):
    client, identity, factory = context
    visit = client.post(
        "/visits",
        json={
            "idempotency_key": str(uuid4()),
            "beneficiary_id": "a1",
            "programme": "antenatal",
            "date": str(today()),
            "notes": "Fictional CSV test visit.",
        },
    ).json()
    with factory() as db:
        row = db.scalar(select(Evidence).where(Evidence.visit_id == visit["id"]))
        row.amount_paise = 0
        row.review_note = ' =HYPERLINK("fictional")'
        db.commit()
    response = client.get("/evidence/export")
    assert response.status_code == 200
    rows = list(csv.DictReader(io.StringIO(response.text.lstrip("\ufeff"))))
    assert rows[0]["amount_paise"] == "0"
    assert rows[0]["review_note"].startswith("' =")
    identity["uid"] = "worker-b"
    assert (
        list(csv.DictReader(io.StringIO(client.get("/evidence/export").text.lstrip("\ufeff"))))
        == []
    )


def test_followup_resolution_requires_reason_without_creating_a_visit(context):
    client, _, factory = context
    task = client.post(
        "/tasks",
        json={
            "idempotency_key": str(uuid4()),
            "beneficiary_id": "a1",
            "title": "Fictional household follow-up",
            "due_date": str(today()),
        },
    ).json()
    payload = {"version": 1, "due_date": str(today()), "status": "resolved", "reason": ""}
    url = f"/tasks/{task['id']}"
    assert client.patch(url, json=payload).status_code == 422
    response = client.patch(url, json={**payload, "reason": "Fictional household relocated"})
    assert response.status_code == 200 and response.json()["status"] == "resolved"
    with factory() as db:
        assert list(db.scalars(select(Visit))) == []


def test_jobs_cancel_stale_or_inactive_and_bound_retries(context, monkeypatch):
    import asha.jobs as jobs
    from asha.workflows import notify

    _, _, factory = context
    clock = {"now": datetime.now(UTC) + timedelta(days=1)}
    monkeypatch.setattr(jobs, "SessionLocal", factory)
    monkeypatch.setattr(jobs, "now", lambda: clock["now"])
    with factory() as db:
        task = Task(
            worker_id="worker-a",
            beneficiary_id="a1",
            title="Demo stale reminder",
            due_date=today(),
            original_due_date=today(),
            status="completed",
        )
        db.add(task)
        db.flush()
        notify(db, "worker-a", f"task:{task.id}:v1:{today()}", "Reminder", "Open app.")
        db.commit()
    assert jobs.run_once()
    with factory() as db:
        stale = db.scalar(select(Job))
        assert stale.status == "done" and stale.result["delivery"] == "cancelled"
        db.get(User, "worker-b").active = False
        inactive = Job(user_id="worker-b", kind="report", dedupe_key="inactive", payload={})
        broken = Job(user_id="worker-a", kind="unsupported", dedupe_key="retry", payload={})
        db.add_all([inactive, broken])
        db.commit()
        inactive_id, broken_id = inactive.id, broken.id
    assert jobs.run_once()
    with factory() as db:
        assert db.get(Job, inactive_id).status == "cancelled"
    for attempt in range(5):
        clock["now"] += timedelta(hours=3)
        assert jobs.run_once()
        with factory() as db:
            row = db.get(Job, broken_id)
            assert row.attempts == attempt + 1
            assert row.status == ("failed" if attempt == 4 else "pending")
    assert not jobs.run_once()


def test_voice_queries_use_independent_response_language_and_traceable_report(
    context, monkeypatch, ai_on
):
    from asha.schemas import ExtractedAction

    client, _, factory = context
    captured = []
    action = ExtractedAction(
        intent="list_tasks",
        beneficiary_name=None,
        programme=None,
        visit_date=None,
        due_date=None,
        notes=None,
        title=None,
        clarification=None,
    )

    def extract(transcript, language, response_language):
        captured.append((language, response_language))
        return action

    monkeypatch.setattr("asha.ai.extract", extract)
    with factory() as db:
        db.add(
            Task(
                worker_id="worker-a",
                beneficiary_id="a1",
                title="Fictional household follow-up",
                due_date=today(),
                original_due_date=today(),
            )
        )
        db.commit()
    payload = {
        "transcript": "What work is pending?",
        "language": "en",
        "response_language": "hi",
        "consent_to_external_ai": True,
    }
    response = client.post("/assistant/interpret", json=payload).json()
    assert captured == [("en", "hi")]
    assert "लंबित" in response["message"] and "Meena" in response["message"]
    action.intent = "generate_report"
    assert client.post("/assistant/interpret", json=payload).json()["kind"] == "answer"
    action.report_start = action.report_end = today()
    response = client.post("/assistant/interpret", json=payload).json()
    assert response["kind"] == "report" and response["report"]["completed_visits"] == 0
    assert "ड्राफ़्ट" in response["message"]
    with factory() as db:
        assert list(db.scalars(select(StoredReport))) == []
