import csv
import io
import json
from datetime import timedelta
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from firebase_admin import auth as firebase_auth
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth import admin, current_user, firebase_app, worker
from .db import (
    Device,
    Evidence,
    Job,
    Notification,
    Policy,
    Referral,
    StoredReport,
    SupportRequest,
    SyncStatus,
    User,
    Visit,
    get_db,
    now,
)
from .schemas import (
    ApprovalInput,
    CarePlanConfirm,
    DeviceInput,
    PolicyInput,
    ProvisionInput,
    ReferralInput,
    ReferralUpdate,
    ReportInput,
    ReviewInput,
    SupportInput,
    SupportReply,
    SyncInput,
)
from .services import audit, beneficiary, mutate, public_task, report_data, today, worker_scope

router = APIRouter()
LANGUAGES = {"en", "hi", "kn"}
CLINICAL_HOSTS = {"nhm.gov.in", "mohfw.gov.in", "nhsrcindia.org"}


def scoped_record(db, user, model, record_id):
    row = db.get(model, record_id)
    owner = getattr(row, "worker_id", getattr(row, "owner_id", None))
    if not row or owner not in [user.id, *worker_scope(db, user)]:
        raise HTTPException(404, "Record not found")
    return row


def serialize(row, fields):
    result = {key: getattr(row, key) for key in fields}
    return {
        key: value.isoformat() if hasattr(value, "isoformat") else value
        for key, value in result.items()
    }


def policy_json(row):
    return serialize(
        row,
        (
            "id",
            "kind",
            "state",
            "key",
            "version",
            "title",
            "content",
            "source_url",
            "effective_from",
            "effective_to",
            "status",
            "approved_by",
            "approval_note",
        ),
    )


def approved_policies(db, state, kind, on_date=None):
    on_date = on_date or today()
    rows = list(
        db.scalars(
            select(Policy)
            .where(
                Policy.state == state,
                Policy.kind == kind,
                Policy.status == "approved",
                Policy.effective_from <= on_date,
                (Policy.effective_to.is_(None) | (Policy.effective_to >= on_date)),
            )
            .order_by(Policy.version.desc())
        )
    )
    latest = {}
    for row in rows:
        latest.setdefault(row.key, row)
    return list(latest.values())


def validate_policy(body: PolicyInput):
    if set(body.title) != LANGUAGES or any(not t.strip() for t in body.title.values()):
        raise HTTPException(422, "Supply English, Hindi and Kannada titles")
    if body.effective_to and body.effective_to < body.effective_from:
        raise HTTPException(422, "Invalid effective date range")
    url = urlparse(body.source_url)
    if url.scheme != "https" or not url.hostname:
        raise HTTPException(422, "A HTTPS source citation is required")
    if len(json.dumps(body.content)) > 32000:
        raise HTTPException(422, "Policy content is too large")
    content = body.content
    if body.kind in {"guidance", "schedule"}:
        if not any(
            url.hostname == host or url.hostname.endswith("." + host) for host in CLINICAL_HOSTS
        ):
            raise HTTPException(422, "Use a Ministry/NHM/NHSRC source for clinical policies")
    if body.kind == "schedule":
        offsets = content.get("delivery_offsets")
        if not isinstance(offsets, dict) or set(offsets) != {"home", "institutional"}:
            raise HTTPException(422, "Provide home and institutional delivery offsets")
        for days in offsets.values():
            if (
                not isinstance(days, list)
                or not 1 <= len(days) <= 20
                or any(type(day) is not int or not 0 <= day <= 365 for day in days)
                or days != sorted(set(days))
            ):
                raise HTTPException(422, "Offsets must be unique ascending integers from 0 to 365")
    elif body.kind == "guidance":
        texts = content.get("texts")
        if (
            not isinstance(texts, dict)
            or set(texts) != LANGUAGES
            or any(not isinstance(t, str) or not t.strip() for t in texts.values())
        ):
            raise HTTPException(422, "Supply reviewed guidance text in all three languages")
        if not isinstance(content.get("tags", []), list):
            raise HTTPException(422, "Tags must be a list")
    elif body.kind == "incentive":
        if content.get("programme") not in {"antenatal", "newborn", "immunization", "general"}:
            raise HTTPException(422, "Choose an activity programme")
        amount = content.get("amount_paise")
        if amount is not None and (type(amount) is not int or not 0 <= amount <= 10000000):
            raise HTTPException(
                422, "Amount must be integer paise, or null for unknown eligibility"
            )
        if not content.get("eligibility_note"):
            raise HTTPException(
                422, "Document eligibility conditions; a visit alone is not a claim"
            )
    elif body.kind == "report_template":
        if set(content.get("headings", {})) != LANGUAGES:
            raise HTTPException(422, "Supply report headings in all three languages")


@router.get("/policies")
def policies(
    kind: str | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    query = select(Policy).where(Policy.state == user.state)
    if kind:
        query = query.where(Policy.kind == kind)
    if user.role not in {"admin", "clinical"}:
        query = query.where(Policy.status == "approved")
    return [policy_json(p) for p in db.scalars(query.order_by(Policy.key, Policy.version.desc()))]


@router.post("/admin/policies", status_code=201)
def create_policy(body: PolicyInput, user: User = Depends(admin), db: Session = Depends(get_db)):
    validate_policy(body)
    row = Policy(author_id=user.id, **body.model_dump())
    db.add(row)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409, "This policy version already exists; create a new version"
        ) from None
    audit(db, user, "policy_drafted", row.id)
    db.commit()
    return policy_json(row)


@router.post("/policies/{record_id}/approve")
def approve_policy(
    record_id: str,
    body: ApprovalInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = db.get(Policy, record_id)
    if not row:
        raise HTTPException(404, "Policy not found")
    db.refresh(row, with_for_update=True)
    required = "clinical" if row.kind in {"guidance", "schedule"} else "admin"
    if user.role != required or (required == "clinical" and row.state != user.state):
        raise HTTPException(403, "A jurisdiction-authorized clinical reviewer is required")
    if row.status != "draft":
        raise HTTPException(409, "Approved versions are immutable")
    validate_policy(PolicyInput(**{k: getattr(row, k) for k in PolicyInput.model_fields}))
    row.status, row.approved_by, row.approval_note = "approved", user.id, body.note
    audit(db, user, "policy_approved", row.id, version=row.version)
    db.commit()
    return policy_json(row)


@router.post("/policies/{record_id}/retire")
def retire_policy(
    record_id: str,
    body: ApprovalInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = db.get(Policy, record_id)
    if not row:
        raise HTTPException(404, "Policy not found")
    db.refresh(row, with_for_update=True)
    required = "clinical" if row.kind in {"guidance", "schedule"} else "admin"
    if user.role != required or (required == "clinical" and row.state != user.state):
        raise HTTPException(403, "A jurisdiction-authorized reviewer is required")
    if row.status != "approved":
        raise HTTPException(409, "Only approved versions can be retired")
    row.status = "retired"
    audit(db, user, "policy_retired", row.id, version=row.version, reason=body.note)
    db.commit()
    return policy_json(row)


@router.get("/guidance")
def guidance(
    q: str = Query(default="", max_length=200),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    rows = approved_policies(db, user.state, "guidance")
    terms = q.casefold().split()
    return [
        policy_json(row)
        for row in rows
        if not terms
        or any(
            term in json.dumps(row.title | row.content, ensure_ascii=False).casefold()
            for term in terms
        )
    ]


@router.post("/beneficiaries/{record_id}/care-review")
def care_review(
    record_id: str,
    body: ApprovalInput,
    routine: bool = True,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if user.role != "clinical":
        raise HTTPException(403, "Clinical account required")
    person = beneficiary(db, user, record_id)
    db.refresh(person, with_for_update=True)
    person.care_review = "routine" if routine else "individual"
    audit(db, user, "care_plan_reviewed", person.id, note=body.note, routine=routine)
    db.commit()
    return {"status": person.care_review}


def schedule_proposals(db, user, person):
    if person.programme != "newborn" or not person.birth_date or not person.delivery_setting:
        return []
    if person.care_review != "routine":
        return []
    from .db import Task

    existing = {
        t.original_due_date
        for t in db.scalars(
            select(Task).where(
                Task.beneficiary_id == person.id,
                Task.rule_reference.is_not(None),
            )
        )
    }
    completed_dates = set(
        db.scalars(
            select(Visit.date).where(
                Visit.beneficiary_id == person.id, Visit.programme == "newborn"
            )
        )
    )
    result = []
    for rule in approved_policies(db, user.state, "schedule", person.birth_date):
        offsets = rule.content["delivery_offsets"][person.delivery_setting]
        dates = [person.birth_date + timedelta(days=offset) for offset in offsets]
        result.append(
            {
                "policy": policy_json(rule),
                "dates": [
                    d.isoformat() for d in dates if d not in existing and d not in completed_dates
                ],
                "birth_date": str(person.birth_date),
                "delivery_setting": person.delivery_setting,
            }
        )
    return result


@router.get("/beneficiaries/{record_id}/care-plan")
def care_plan(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    person = beneficiary(db, user, record_id)
    owner = db.get(User, person.worker_id)
    return {
        "review": person.care_review,
        "proposals": schedule_proposals(db, owner, person),
        "message": "Only clinically reviewed routine newborns and approved rules are scheduled.",
    }


@router.post("/beneficiaries/{record_id}/care-plan")
def confirm_care_plan(
    record_id: str,
    body: CarePlanConfirm,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    person = beneficiary(db, user, record_id, write=True)
    from .db import Task

    def create():
        db.refresh(person, with_for_update=True)
        proposals = schedule_proposals(db, user, person)
        match = next((p for p in proposals if p["policy"]["id"] == body.policy_id), None)
        if not match or any(str(d) not in match["dates"] for d in body.dates):
            raise HTTPException(409, "Care plan changed or is not approved. Reload proposals.")
        records = []
        for due in sorted(set(body.dates)):
            row = Task(
                worker_id=user.id,
                beneficiary_id=record_id,
                due_date=due,
                original_due_date=due,
                rule_reference=body.policy_id,
                title=match["policy"]["title"].get(user.preferences.get("interface", "en"), "HBNC"),
            )
            db.add(row)
            db.flush()
            audit(db, user, "approved_followup_confirmed", row.id, policy_id=body.policy_id)
            records.append(public_task(row))
        return {"tasks": records}

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


def ensure_evidence(db, user, visit):
    existing = db.scalar(select(Evidence).where(Evidence.visit_id == visit.id))
    if existing:
        return existing
    rules = [
        p
        for p in approved_policies(db, user.state, "incentive", visit.date)
        if p.content["programme"] == visit.programme
    ]
    policy = rules[0] if len(rules) == 1 else None
    row = Evidence(
        worker_id=user.id,
        visit_id=visit.id,
        policy_id=policy.id if policy else None,
        amount_paise=policy.content.get("amount_paise") if policy else None,
    )
    db.add(row)
    db.flush()
    return row


@router.get("/evidence")
def evidence(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role == "worker":
        db.scalar(select(User).where(User.id == user.id).with_for_update())
        for visit in db.scalars(select(Visit).where(Visit.worker_id == user.id)):
            ensure_evidence(db, user, visit)
        db.commit()
    rows = db.scalars(select(Evidence).where(Evidence.worker_id.in_(worker_scope(db, user))))
    return [
        serialize(
            row,
            (
                "id",
                "worker_id",
                "visit_id",
                "policy_id",
                "amount_paise",
                "status",
                "review_note",
                "version",
            ),
        )
        for row in rows
    ]


@router.get("/evidence/export")
def evidence_export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = evidence(user, db)
    output = io.StringIO()
    writer = csv.writer(output)
    fields = ["id", "visit_id", "policy_id", "amount_paise", "status", "review_note"]
    writer.writerow(fields)
    for row in rows:
        cells = []
        for key in fields:
            value = str(row[key]) if row.get(key) is not None else ""
            if value.lstrip().startswith(("=", "+", "-", "@", "\t", "\r", "\n")):
                value = "'" + value
            cells.append(value)
        writer.writerow(cells)
    audit(db, user, "evidence_exported", user.id)
    db.commit()
    return Response(
        "\ufeff" + output.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="activity-evidence.csv"'},
    )


@router.patch("/evidence/{record_id}")
def review_evidence(
    record_id: str,
    body: ReviewInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = scoped_record(db, user, Evidence, record_id)
    db.refresh(row, with_for_update=True)
    if row.version != body.version:
        raise HTTPException(409, "Evidence changed. Reload before reviewing.")
    if user.id == row.worker_id and user.role == "worker":
        if row.status not in {"draft", "needs_correction"} or body.status != "submitted":
            raise HTTPException(422, "Only draft/corrected evidence can be submitted")
    elif user.role in {"supervisor", "clinical"}:
        if row.status != "submitted" or body.status not in {"verified", "needs_correction"}:
            raise HTTPException(422, "Only submitted evidence can be reviewed")
        if len(body.note) < 3:
            raise HTTPException(422, "Review note required")
    else:
        raise HTTPException(403, "Reviewer is not assigned to this worker")
    row.status, row.review_note = body.status, body.note
    row.version += 1
    audit(db, user, "evidence_status_changed", row.id, status=row.status)
    db.commit()
    return {
        "status": row.status,
        "version": row.version,
        "notice": "Internal evidence review only; not official payment confirmation",
    }


@router.get("/referrals")
def referrals(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Referral).where(Referral.worker_id.in_(worker_scope(db, user))))
    return [
        serialize(
            row,
            (
                "id",
                "worker_id",
                "beneficiary_id",
                "visit_id",
                "facility",
                "reason",
                "date",
                "status",
                "clinical_note",
                "version",
            ),
        )
        for row in rows
    ]


@router.post("/referrals", status_code=201)
def add_referral(body: ReferralInput, user: User = Depends(worker), db: Session = Depends(get_db)):
    beneficiary(db, user, body.beneficiary_id, write=True)
    if body.date > today():
        raise HTTPException(422, "A sent referral cannot be in the future")
    if body.visit_id:
        visit = scoped_record(db, user, Visit, body.visit_id)
        if visit.beneficiary_id != body.beneficiary_id or visit.worker_id != user.id:
            raise HTTPException(422, "Referral and visit must belong to the same beneficiary")

    def create():
        row = Referral(worker_id=user.id, **body.model_dump(exclude={"idempotency_key"}))
        db.add(row)
        db.flush()
        audit(db, user, "referral_confirmed", row.id)
        notify(
            db, user.id, f"referral:{row.id}", "Referral recorded", "Check your referral history."
        )
        return serialize(row, ("id", "status", "version"))

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


@router.patch("/referrals/{record_id}")
def update_referral(
    record_id: str,
    body: ReferralUpdate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if user.role != "clinical":
        raise HTTPException(403, "Assigned clinical staff must acknowledge/complete referrals")
    row = scoped_record(db, user, Referral, record_id)
    db.refresh(row, with_for_update=True)
    if row.version != body.version:
        raise HTTPException(409, "Referral changed. Reload before updating.")
    if (row.status, body.status) not in {("sent", "acknowledged"), ("acknowledged", "completed")}:
        raise HTTPException(422, "Acknowledge the referral before marking it completed")
    row.status, row.clinical_note = body.status, body.note
    row.version += 1
    audit(db, user, "referral_reviewed", row.id, status=row.status, note=body.note)
    notify(
        db,
        row.worker_id,
        f"referral:{row.id}:v{row.version}",
        "Referral update",
        "An assigned clinician updated a referral. Open ASHA Saathi.",
    )
    db.commit()
    return {"status": row.status, "version": row.version}


def new_report(db, user, start, end, language):
    db.scalar(select(User).where(User.id == user.id).with_for_update())
    snapshot = report_data(db, user, start, end)
    templates = approved_policies(db, user.state, "report_template")
    if templates:
        template = templates[0]
        snapshot["template"] = {
            "id": template.id,
            "version": template.version,
            "headings": template.content["headings"],
        }
    previous = db.scalar(
        select(StoredReport)
        .where(
            StoredReport.owner_id == user.id,
            StoredReport.start == start,
            StoredReport.end == end,
        )
        .order_by(StoredReport.revision.desc())
    )
    row = StoredReport(
        owner_id=user.id,
        start=start,
        end=end,
        language=language,
        revision=(previous.revision + 1) if previous else 1,
        snapshot=snapshot,
    )
    db.add(row)
    db.flush()
    audit(db, user, "report_snapshot_created", row.id, revision=row.revision)
    return row


@router.post("/report-records", status_code=201)
def generate_stored_report(
    body: ReportInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    if user.role not in {"worker", "supervisor", "clinical"}:
        raise HTTPException(403, "Care-team account required")

    def create():
        row = new_report(db, user, body.start, body.end, body.language)
        return {"id": row.id, "revision": row.revision, "status": row.status}

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


@router.get("/report-records")
def report_records(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(StoredReport)
        .where(
            StoredReport.owner_id.in_(
                [user.id, *worker_scope(db, user)],
            )
        )
        .order_by(StoredReport.created_at.desc())
    )
    return [
        serialize(
            row,
            (
                "id",
                "owner_id",
                "start",
                "end",
                "language",
                "revision",
                "status",
                "version",
                "review_note",
                "created_at",
            ),
        )
        for row in rows
    ]


@router.get("/report-records/{record_id}")
def report_record(
    record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = scoped_record(db, user, StoredReport, record_id)
    permitted = set(worker_scope(db, user))
    if any(v["worker_id"] not in permitted for v in row.snapshot["visits"]):
        raise HTTPException(404, "Report permissions changed")
    audit(db, user, "report_snapshot_read", row.id)
    db.commit()
    return serialize(
        row,
        (
            "id",
            "snapshot",
            "language",
            "revision",
            "status",
            "version",
            "review_note",
            "start",
            "end",
        ),
    )


@router.get("/report-records/{record_id}/pdf")
def stored_pdf(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    record = report_record(record_id, user, db)
    from .pdf import render_pdf

    return Response(
        render_pdf(record["snapshot"], record["language"], record["status"], record["revision"]),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="asha-saathi-report.pdf"'},
    )


@router.post("/report-jobs", status_code=202)
def enqueue_report(
    body: ReportInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    if user.role not in {"worker", "supervisor", "clinical"}:
        raise HTTPException(403, "Care-team account required")
    if body.end < body.start or (body.end - body.start).days > 366:
        raise HTTPException(422, "Invalid reporting period")

    def create():
        row = Job(
            user_id=user.id,
            kind="report",
            dedupe_key=f"report:{body.idempotency_key}",
            payload=body.model_dump(mode="json"),
        )
        db.add(row)
        db.flush()
        return {"id": row.id, "status": row.status}

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


@router.get("/jobs/{record_id}")
def job_status(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(Job, record_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Job not found")
    return serialize(row, ("id", "status", "result", "error_code"))


@router.patch("/report-records/{record_id}")
def review_report(
    record_id: str,
    body: ReviewInput,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = scoped_record(db, user, StoredReport, record_id)
    db.refresh(row, with_for_update=True)
    if row.version != body.version:
        raise HTTPException(409, "Report changed. Reload before reviewing.")
    if user.id == row.owner_id and user.role == "worker":
        if row.status != "draft" or body.status != "submitted":
            raise HTTPException(
                422,
                "Only draft reports can be submitted. Generate a new revision after corrections.",
            )
    elif user.role in {"supervisor", "clinical"} and user.id != row.owner_id:
        if row.status != "submitted" or body.status not in {"approved", "needs_correction"}:
            raise HTTPException(422, "Only submitted reports can be reviewed")
        if len(body.note) < 3:
            raise HTTPException(422, "Review note required")
        row.reviewer_id = user.id
    else:
        raise HTTPException(403, "Assigned reviewer required")
    row.status, row.review_note = body.status, body.note
    row.version += 1
    audit(db, user, "report_status_changed", row.id, status=row.status)
    notify(
        db,
        row.owner_id,
        f"report:{row.id}:v{row.version}",
        "Report update",
        "Your report has an update. Open ASHA Saathi to review.",
    )
    db.commit()
    return {"status": row.status, "version": row.version}


def notify(db, uid, key, title, message):
    existing = db.scalar(select(Notification).where(Notification.dedupe_key == key))
    if existing:
        return existing
    row = Notification(user_id=uid, dedupe_key=key, title=title, message=message)
    db.add(row)
    db.flush()
    db.add(
        Job(user_id=uid, kind="notification", dedupe_key=key, payload={"notification_id": row.id})
    )
    return row


@router.get("/notifications")
def notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [
        serialize(row, ("id", "title", "message", "read", "created_at"))
        for row in db.scalars(
            select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.desc())
            .limit(100)
        )
    ]


@router.patch("/notifications/{record_id}")
def read_notification(
    record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = db.get(Notification, record_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Notification not found")
    row.read = True
    db.commit()
    return {"read": True}


@router.post("/devices")
def register_device(
    body: DeviceInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = db.get(Device, body.token)
    if row:
        row.user_id, row.updated_at = user.id, now()
    else:
        db.add(Device(token=body.token, user_id=user.id))
    db.commit()
    return {"registered": True}


@router.delete("/devices")
def unregister_device(
    body: DeviceInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    row = db.get(Device, body.token)
    if row and row.user_id == user.id:
        db.delete(row)
        db.commit()
    return {"registered": False}


@router.post("/sync/status")
def sync_status(body: SyncInput, user: User = Depends(worker), db: Session = Depends(get_db)):
    row = db.get(SyncStatus, user.id)
    if not row:
        row = SyncStatus(user_id=user.id)
        db.add(row)
    row.pending_count, row.error_category, row.updated_at = (
        body.pending_count,
        body.error_category,
        now(),
    )
    db.commit()
    return {"received": True}


@router.get("/support")
def support_requests(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [
        serialize(
            row,
            (
                "id",
                "worker_id",
                "author_id",
                "record_id",
                "message",
                "response",
                "status",
                "created_at",
            ),
        )
        for row in db.scalars(
            select(SupportRequest)
            .where(SupportRequest.worker_id.in_(worker_scope(db, user)))
            .order_by(SupportRequest.created_at.desc())
        )
    ]


@router.post("/support", status_code=201)
def create_support(
    body: SupportInput, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    if body.worker_id not in worker_scope(db, user):
        raise HTTPException(404, "Worker not assigned")
    if body.record_id:
        visit = scoped_record(db, user, Visit, body.record_id)
        if visit.worker_id != body.worker_id:
            raise HTTPException(422, "Record does not belong to this worker")
    row = SupportRequest(author_id=user.id, **body.model_dump())
    db.add(row)
    db.flush()
    audit(db, user, "support_requested", row.id)
    notify(
        db,
        body.worker_id,
        f"support:{row.id}",
        "Support / correction request",
        "There is a new support request. Open ASHA Saathi.",
    )
    db.commit()
    return serialize(row, ("id", "status"))


@router.patch("/support/{record_id}")
def reply_support(
    record_id: str,
    body: SupportReply,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    row = scoped_record(db, user, SupportRequest, record_id)
    row.response, row.status = body.response, "resolved" if body.resolved else "open"
    audit(db, user, "support_replied", row.id)
    db.commit()
    return {"status": row.status}


@router.post("/admin/users", status_code=201)
def provision_user(
    body: ProvisionInput, user: User = Depends(admin), db: Session = Depends(get_db)
):
    if db.get(User, body.uid):
        raise HTTPException(409, "Account already exists")
    try:
        identity = firebase_auth.get_user(body.uid, app=firebase_app())
    except Exception:
        raise HTTPException(422, "Verify this Firebase phone account before provisioning") from None
    if not identity.phone_number:
        raise HTTPException(422, "A verified phone identity is required")
    row = User(id=body.uid, **body.model_dump(exclude={"uid"}))
    db.add(row)
    audit(db, user, "account_provisioned", body.uid, role=body.role)
    db.commit()
    return {"id": row.id, "role": row.role}


@router.patch("/admin/users/{record_id}")
def deactivate_user(
    record_id: str, active: bool, user: User = Depends(admin), db: Session = Depends(get_db)
):
    row = db.get(User, record_id)
    if not row or record_id == user.id:
        raise HTTPException(422, "Choose another provisioned account")
    row.active = active
    audit(db, user, "account_status_changed", record_id, active=active)
    db.commit()
    return {"active": active}


@router.get("/operations")
def operations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role not in {"admin", "technical_admin"}:
        raise HTTPException(403, "Operations account required")
    counts = dict(db.execute(select(Job.status, func.count()).group_by(Job.status)).all())
    rows = list(db.scalars(select(Job).order_by(Job.run_after.desc(), Job.id.desc()).limit(50)))
    return {
        "jobs": {
            state: counts.get(state, 0) for state in ("pending", "done", "failed", "cancelled")
        },
        "notification_delivery": "At-least-once with bounded retry",
        "contains_patient_details": False,
        "recent_jobs": [
            serialize(row, ("id", "kind", "status", "attempts", "error_code")) for row in rows
        ],
    }


@router.post("/operations/jobs/{record_id}/retry")
def retry_job(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role not in {"admin", "technical_admin"}:
        raise HTTPException(403, "Operations account required")
    row = db.get(Job, record_id)
    if not row or row.status != "failed":
        raise HTTPException(422, "Choose a failed job")
    row.status, row.attempts, row.run_after, row.error_code = "pending", 0, now(), ""
    audit(db, user, "job_retried", row.id)
    db.commit()
    return {"status": row.status}
