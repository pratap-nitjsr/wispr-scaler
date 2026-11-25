from datetime import UTC, date, timedelta
from io import BytesIO

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from . import ai
from .auth import admin, current_user, worker
from .config import settings
from .db import Assignment, Audit, Beneficiary, Proposal, Task, User, Visit, get_db, now
from .language import message
from .schemas import (
    AssignmentInput,
    BeneficiaryInput,
    ConfirmInput,
    InterpretInput,
    Preferences,
    TaskInput,
    TaskUpdate,
    VisitInput,
    VisitUpdate,
)
from .services import (
    audit,
    beneficiary,
    exact_matches,
    mutate,
    public_beneficiary,
    public_task,
    public_visit,
    rate_limit,
    report_data,
    today,
    week_start,
    worker_scope,
)
from .speech import router as speech_router
from .workflows import ensure_evidence, guidance
from .workflows import router as workflow_router

app = FastAPI(title="ASHA Saathi", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings().cors_origins,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(speech_router)
app.include_router(workflow_router)


@app.middleware("http")
async def protect_transport(request: Request, call_next):
    if (
        not settings().allow_http
        and request.url.scheme != "https"
        and request.url.path != "/health"
    ):
        return Response("HTTPS is required", status_code=400)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.get("/health")
def health():
    return {"status": "ok", "service": "asha-saathi"}


@app.get("/me")
def me(user: User = Depends(current_user)):
    return {
        "id": user.id,
        "name": user.name,
        "role": user.role,
        "state": user.state,
        "district": user.district,
        "area": user.area,
        "facility": user.facility,
        "preferences": user.preferences,
        "today": today().isoformat(),
        "external_ai_enabled": settings().ai_enabled,
        "ai_provider": settings().ai_provider_name,
        "wispr_enabled": settings().allow_external_speech and bool(settings().wispr_api_key),
    }


@app.patch("/me/preferences")
def preferences(
    body: Preferences, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    user.preferences = body.model_dump()
    audit(db, user, "preferences_updated", user.id)
    db.commit()
    return user.preferences


@app.get("/beneficiaries")
def beneficiaries(
    q: str = Query(default="", max_length=120),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    records = db.scalars(
        select(Beneficiary)
        .where(Beneficiary.worker_id.in_(worker_scope(db, user)))
        .order_by(Beneficiary.name)
    )
    needle = q.casefold()
    result = [
        public_beneficiary(row)
        for row in records
        if needle in row.name.casefold() or needle in row.household.casefold()
    ]
    audit(db, user, "beneficiaries_read", user.id, count=len(result))
    db.commit()
    return result


@app.post("/beneficiaries", status_code=201)
def add_beneficiary(
    body: BeneficiaryInput,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    row = Beneficiary(worker_id=user.id, **body.model_dump(), fictional=False)
    db.add(row)
    db.flush()
    audit(db, user, "beneficiary_created", row.id)
    db.commit()
    return public_beneficiary(row)


@app.get("/beneficiaries/{record_id}/history")
def history(record_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    beneficiary(db, user, record_id)
    rows = db.scalars(
        select(Visit)
        .where(Visit.beneficiary_id == record_id)
        .order_by(Visit.date.desc(), Visit.created_at.desc())
    )
    result = [public_visit(row) for row in rows]
    audit(db, user, "beneficiary_history_read", record_id)
    db.commit()
    return result


@app.post("/visits", status_code=201)
def create_visit(body: VisitInput, user: User = Depends(worker), db: Session = Depends(get_db)):
    beneficiary(db, user, body.beneficiary_id, write=True)

    def create():
        row = Visit(worker_id=user.id, **body.model_dump(exclude={"idempotency_key"}))
        db.add(row)
        db.flush()
        audit(db, user, "visit_confirmed", row.id, source="manual")
        ensure_evidence(db, user, row)
        return public_visit(row)

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


@app.patch("/visits/{record_id}")
def edit_visit(
    record_id: str,
    body: VisitUpdate,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    row = db.get(Visit, record_id)
    if not row or row.worker_id != user.id:
        raise HTTPException(404, "Visit not found")
    old_notes = row.notes
    result = db.execute(
        update(Visit)
        .where(
            Visit.id == record_id,
            Visit.worker_id == user.id,
            Visit.version == body.version,
        )
        .values(notes=body.notes, version=body.version + 1)
    )
    if result.rowcount != 1:
        raise HTTPException(409, "Visit changed on another device. Reload before editing.")
    audit(
        db,
        user,
        "visit_corrected",
        row.id,
        old_notes=old_notes,
        new_notes=body.notes,
        reason=body.reason,
    )
    db.commit()
    db.refresh(row)
    return public_visit(row)


@app.get("/tasks")
def tasks(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [
        public_task(row)
        for row in db.scalars(
            select(Task)
            .where(Task.worker_id.in_(worker_scope(db, user)))
            .order_by(Task.due_date, Task.id)
        )
    ]


@app.post("/tasks", status_code=201)
def create_task(body: TaskInput, user: User = Depends(worker), db: Session = Depends(get_db)):
    beneficiary(db, user, body.beneficiary_id, write=True)

    def create():
        duplicate = db.scalar(
            select(Task).where(
                Task.worker_id == user.id,
                Task.beneficiary_id == body.beneficiary_id,
                Task.due_date == body.due_date,
                Task.title == body.title,
                Task.status == "pending",
            )
        )
        if duplicate:
            return public_task(duplicate)
        row = Task(
            worker_id=user.id,
            original_due_date=body.due_date,
            **body.model_dump(exclude={"idempotency_key"}),
        )
        db.add(row)
        db.flush()
        audit(db, user, "followup_confirmed", row.id)
        return public_task(row)

    return mutate(db, user, str(body.idempotency_key), body.model_dump(mode="json"), create)


@app.patch("/tasks/{record_id}")
def update_task(
    record_id: str,
    body: TaskUpdate,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    row = db.get(Task, record_id)
    if not row or row.worker_id != user.id:
        raise HTTPException(404, "Task not found")
    old = public_task(row)
    if row.due_date != body.due_date and len(body.reason.strip()) < 3:
        raise HTTPException(422, "A reason is required to reschedule")
    if body.status == "resolved" and len(body.reason.strip()) < 3:
        raise HTTPException(422, "A reason is required to resolve without a completed visit")
    if body.status == "completed" and row.due_date == body.due_date and not body.reason.strip():
        body = body.model_copy(update={"reason": row.reason})
    result = db.execute(
        update(Task)
        .where(
            Task.id == record_id,
            Task.worker_id == user.id,
            Task.version == body.version,
        )
        .values(**body.model_dump(exclude={"version"}), version=body.version + 1)
    )
    if result.rowcount != 1:
        raise HTTPException(409, "Task changed on another device. Reload to resolve the conflict.")
    audit(db, user, "task_updated", row.id, previous=old, change=body.model_dump(mode="json"))
    db.commit()
    db.refresh(row)
    return public_task(row)


@app.post("/assistant/interpret")
def interpret(
    body: InterpretInput,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    if not body.consent_to_external_ai:
        raise HTTPException(422, "Explicit consent to send this transcript to AI is required")
    if not settings().ai_enabled:
        raise HTTPException(503, "AI is not configured. Use the manual visit or follow-up form.")
    rate_limit(
        db,
        user,
        "ai_request",
        settings().ai_requests_per_minute,
        "Too many AI requests; wait a minute",
    )
    response_language = body.response_language or user.preferences.get("response", body.language)
    action = ai.extract(body.transcript, body.language, response_language)
    intent = action.intent
    if intent == "health_guidance":
        entries = guidance(body.transcript, user, db)
        if entries:
            language = response_language
            return {
                "kind": "answer",
                "message": "\n\n".join(
                    f"{p['title'][language]} (v{p['version']})\n"
                    f"{p['content']['texts'][language]}\n{p['source_url']}"
                    for p in entries[:3]
                ),
            }
    if intent in {"health_guidance", "unknown"}:
        return {
            "kind": "answer",
            "message": message("clinical_boundary", response_language),
        }
    if intent in {"list_tasks", "check_overdue"}:
        rows = list(
            db.scalars(
                select(Task)
                .where(
                    Task.worker_id == user.id,
                    Task.status == "pending",
                )
                .order_by(Task.due_date)
            )
        )
        if intent == "check_overdue":
            rows = [r for r in rows if r.due_date < today()]
        elif action.due_date:
            rows = [r for r in rows if r.due_date == action.due_date]
        people = {
            r.id: r.name
            for r in db.scalars(select(Beneficiary).where(Beneficiary.worker_id == user.id))
        }
        return {
            "kind": "tasks",
            "tasks": [public_task(r) for r in rows],
            "message": message(
                "task_summary",
                response_language,
                count=len(rows),
                details=". ".join(
                    f"{people.get(r.beneficiary_id, '')}: {r.title}, {r.due_date}"
                    for r in rows[:20]
                ),
            ),
        }
    if intent == "generate_report":
        if action.report_start and action.report_end:
            data = report_data(db, user, action.report_start, action.report_end)
            return {
                "kind": "report",
                "report": data,
                "message": message(
                    "report_summary",
                    response_language,
                    start=data["start"],
                    end=data["end"],
                    visits=data["completed_visits"],
                    overdue=data["overdue_tasks"],
                ),
            }
        return {"kind": "answer", "message": message("report_dates", response_language)}
    if intent == "incentive_summary":
        from .db import Evidence

        records = list(db.scalars(select(Evidence).where(Evidence.worker_id == user.id)))
        return {
            "kind": "answer",
            "message": message(
                "evidence_summary",
                response_language,
                draft=sum(e.status == "draft" for e in records),
                submitted=sum(e.status == "submitted" for e in records),
                verified=sum(e.status == "verified" for e in records),
            ),
        }
    matches = exact_matches(db, user, action.beneficiary_name)
    if intent == "beneficiary_history":
        if len(matches) != 1:
            return {
                "kind": "answer",
                "message": message("choose_history", response_language),
            }
        return {
            "kind": "history",
            "beneficiary": public_beneficiary(matches[0]),
            "visits": history(matches[0].id, user, db),
        }
    proposal = Proposal(
        worker_id=user.id,
        transcript=body.transcript,
        action=action.model_dump(mode="json"),
    )
    db.add(proposal)
    db.flush()
    audit(db, user, "ai_proposal_created", proposal.id)
    db.commit()
    return {
        "kind": "proposal",
        "id": proposal.id,
        "action": proposal.action,
        "candidates": [public_beneficiary(row) for row in matches],
        "clarification": action.clarification
        or (
            message("choose_household", response_language)
            if len(matches) != 1
            else message("review_fields", response_language)
        ),
    }


@app.post("/assistant/{proposal_id}/confirm")
def confirm(
    proposal_id: str,
    body: ConfirmInput,
    user: User = Depends(worker),
    db: Session = Depends(get_db),
):
    # One lock covers both proposal replay and concurrent manual writes.
    db.scalar(select(User).where(User.id == user.id).with_for_update())
    row = db.scalar(
        select(Proposal)
        .where(
            Proposal.id == proposal_id,
            Proposal.worker_id == user.id,
        )
        .with_for_update()
    )
    if not row:
        raise HTTPException(404, "Proposal not found")
    if row.result:
        if row.result.get("confirmation") != body.model_dump(mode="json"):
            raise HTTPException(409, "This proposal was already confirmed with different fields")
        return row.result
    created = (
        row.created_at.replace(tzinfo=UTC) if row.created_at.tzinfo is None else row.created_at
    )
    if now() - created > timedelta(hours=24):
        raise HTTPException(409, "Proposal expired. Submit the transcript again.")
    beneficiary(db, user, body.beneficiary_id, write=True)
    if row.action["intent"] == "create_followup":
        duplicate = db.scalar(
            select(Task).where(
                Task.worker_id == user.id,
                Task.beneficiary_id == body.beneficiary_id,
                Task.due_date == body.date,
                Task.title == body.title,
                Task.status == "pending",
            )
        )
        record = duplicate or Task(
            worker_id=user.id,
            beneficiary_id=body.beneficiary_id,
            title=body.title,
            due_date=body.date,
            original_due_date=body.date,
        )
        db.add(record)
        db.flush()
        result = {"kind": "task", "record": public_task(record)}
    elif row.action["intent"] in {"record_visit", "record_referral"}:
        if body.date > today():
            raise HTTPException(422, "Completed visits cannot be in the future")
        notes = body.notes
        if row.action["intent"] == "record_referral":
            if len(body.facility.strip()) < 3:
                raise HTTPException(422, "Confirm the referral facility before saving")
            notes = "[Worker-recorded referral; not clinically verified] " + notes
        record = Visit(
            worker_id=user.id,
            beneficiary_id=body.beneficiary_id,
            date=body.date,
            programme=body.programme,
            notes=notes,
            source=row.transcript,
        )
        db.add(record)
        db.flush()
        result = {"kind": "visit", "record": public_visit(record)}
        ensure_evidence(db, user, record)
        if row.action["intent"] == "record_referral":
            from .db import Referral

            referral = Referral(
                worker_id=user.id,
                beneficiary_id=body.beneficiary_id,
                visit_id=record.id,
                facility=body.facility,
                reason=body.notes,
                date=body.date,
            )
            db.add(referral)
            db.flush()
            result["referral_id"] = referral.id
            audit(db, user, "referral_confirmed", referral.id, proposal_id=row.id)
    else:
        raise HTTPException(422, "This action cannot be confirmed")
    result["confirmation"] = body.model_dump(mode="json")
    row.result = result
    audit(db, user, "ai_action_confirmed", record.id, proposal_id=row.id)
    db.commit()
    return result


@app.get("/reports")
def reports(
    start: date | None = None,
    end: date | None = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    result = report_data(db, user, start or week_start(), end or today())
    audit(db, user, "report_generated", user.id, start=result["start"], end=result["end"])
    db.commit()
    return result


@app.get("/reports/pdf")
def report_pdf(
    start: date,
    end: date,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    result = report_data(db, user, start, end)
    stream = BytesIO()
    pdf = canvas.Canvas(stream, pagesize=A4)
    pdf.setTitle("ASHA Saathi activity report")
    y = 800
    lines = [
        "ASHA Saathi | DRAFT activity report",
        f"{start} to {end}",
        f"Confirmed visits: {result['completed_visits']}",
        f"Currently overdue ({result['overdue_as_of']}): {result['overdue_tasks']}",
        "Activity evidence only. Not an official incentive claim.",
        *[f"{k}: {v}" for k, v in result["programmes"].items()],
        "Source visit IDs (traceable in app):",
        *[f"{v['date']} | {v['programme']} | {v['id']}" for v in result["visits"]],
    ]
    for line in lines:
        if y < 50:
            pdf.showPage()
            y = 800
        pdf.setFont("Helvetica", 10)
        pdf.drawString(40, y, line)
        y -= 20
    pdf.save()
    audit(db, user, "report_pdf_exported", user.id, start=str(start), end=str(end))
    db.commit()
    return Response(
        stream.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="asha-saathi-report.pdf"'},
    )


@app.get("/supervisor/summary")
def supervisor_summary(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role not in {"supervisor", "clinical"}:
        raise HTTPException(403, "Supervisor account required")
    scope = worker_scope(db, user)
    result = []
    for person in db.scalars(select(User).where(User.id.in_(scope)).order_by(User.name)):
        from .db import Referral, StoredReport, SupportRequest, SyncStatus

        sync = db.get(SyncStatus, person.id)
        stats = report_data(db, person, week_start(), today())
        result.append(
            {
                "id": person.id,
                "name": person.name,
                "area": person.area,
                "visits_this_week": stats["completed_visits"],
                "overdue": stats["overdue_tasks"],
                "queued_changes": sync.pending_count if sync else None,
                "last_sync": sync.updated_at.isoformat() if sync else None,
                "sync_issue": sync.error_category if sync else "unknown",
                "open_support": len(
                    list(
                        db.scalars(
                            select(SupportRequest).where(
                                SupportRequest.worker_id == person.id,
                                SupportRequest.status == "open",
                            )
                        )
                    )
                ),
                "open_referrals": len(
                    list(
                        db.scalars(
                            select(Referral).where(
                                Referral.worker_id == person.id,
                                Referral.status != "completed",
                            )
                        )
                    )
                ),
                "reports_to_review": len(
                    list(
                        db.scalars(
                            select(StoredReport).where(
                                StoredReport.owner_id == person.id,
                                StoredReport.status == "submitted",
                            )
                        )
                    )
                ),
            }
        )
    audit(db, user, "team_summary_read", user.id)
    db.commit()
    return result


@app.get("/audit")
def audit_history(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Audit)
        .where(Audit.actor_id.in_(worker_scope(db, user)))
        .order_by(Audit.created_at.desc())
        .limit(100)
    )
    return [
        {
            "id": r.id,
            "action": r.action,
            "record_id": r.record_id,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@app.get("/admin/users")
def users(user: User = Depends(admin), db: Session = Depends(get_db)):
    return [
        {"id": u.id, "name": u.name, "role": u.role, "area": u.area, "active": u.active}
        for u in db.scalars(select(User).order_by(User.name))
    ]


@app.post("/admin/assignments")
def assign(
    body: AssignmentInput,
    user: User = Depends(admin),
    db: Session = Depends(get_db),
):
    supervisor, target = db.get(User, body.supervisor_id), db.get(User, body.worker_id)
    if (
        not supervisor
        or supervisor.role not in {"supervisor", "clinical"}
        or not target
        or target.role != "worker"
    ):
        raise HTTPException(422, "Choose a provisioned supervisor and worker")
    if not db.get(Assignment, (supervisor.id, target.id)):
        db.add(Assignment(supervisor_id=supervisor.id, worker_id=target.id))
    audit(db, user, "assignment_created", target.id, supervisor_id=supervisor.id)
    db.commit()
    return {"status": "assigned"}


@app.delete("/admin/assignments")
def unassign(
    supervisor_id: str,
    worker_id: str,
    user: User = Depends(admin),
    db: Session = Depends(get_db),
):
    row = db.get(Assignment, (supervisor_id, worker_id))
    if not row:
        raise HTTPException(404, "Assignment not found")
    db.delete(row)
    audit(db, user, "assignment_removed", worker_id, supervisor_id=supervisor_id)
    db.commit()
    return {"status": "removed"}
