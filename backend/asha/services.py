import hashlib
import json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import Assignment, Audit, Beneficiary, Mutation, Task, User, Visit


def today() -> date:
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def worker_scope(db: Session, user: User) -> list[str]:
    if user.role == "worker":
        return [user.id]
    if user.role in {"supervisor", "clinical"}:
        return list(
            db.scalars(
                select(Assignment.worker_id)
                .join(User, User.id == Assignment.worker_id)
                .where(Assignment.supervisor_id == user.id, User.active.is_(True))
            )
        )
    return []


def beneficiary(db: Session, user: User, record_id: str, write=False) -> Beneficiary:
    record = db.get(Beneficiary, record_id)
    allowed = [user.id] if write and user.role == "worker" else worker_scope(db, user)
    if not record or record.worker_id not in allowed:
        raise HTTPException(404, "Beneficiary not found")
    return record


def audit(db: Session, user: User, action: str, record_id: str, **detail):
    db.add(Audit(actor_id=user.id, action=action, record_id=record_id, detail=detail))


def rate_limit(db: Session, user: User, action: str, per_minute: int, message: str):
    """Count and record one external-service request; the user row lock serializes counting."""
    from .db import now

    db.scalar(select(User).where(User.id == user.id).with_for_update())
    recent = db.scalar(
        select(func.count())
        .select_from(Audit)
        .where(
            Audit.actor_id == user.id,
            Audit.action == action,
            Audit.created_at >= now() - timedelta(minutes=1),
        )
    )
    if recent >= per_minute:
        raise HTTPException(429, message)
    audit(db, user, action, user.id)
    db.commit()


def public_beneficiary(row: Beneficiary):
    return {
        key: getattr(row, key)
        for key in (
            "id",
            "worker_id",
            "name",
            "household",
            "village",
            "programme",
            "aliases",
            "fictional",
            "delivery_setting",
            "care_review",
        )
    } | {"birth_date": row.birth_date.isoformat() if row.birth_date else None}


def public_visit(row: Visit):
    return {
        "id": row.id,
        "worker_id": row.worker_id,
        "beneficiary_id": row.beneficiary_id,
        "date": row.date.isoformat(),
        "programme": row.programme,
        "notes": row.notes,
        "version": row.version,
        "created_at": row.created_at.isoformat(),
    }


def public_task(row: Task):
    return {
        "id": row.id,
        "worker_id": row.worker_id,
        "beneficiary_id": row.beneficiary_id,
        "title": row.title,
        "due_date": row.due_date.isoformat(),
        "original_due_date": row.original_due_date.isoformat(),
        "status": row.status,
        "reason": row.reason,
        "version": row.version,
        "rule_reference": row.rule_reference,
    }


def mutate(db: Session, user: User, key: str, payload: dict, create):
    # Serialize per worker so concurrent retries cannot create two records.
    db.scalar(select(User).where(User.id == user.id).with_for_update())
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    existing = db.get(Mutation, (user.id, key))
    if existing:
        if existing.payload_hash != digest:
            raise HTTPException(409, "This operation ID was already used with different data")
        return existing.result
    result = create()
    db.add(Mutation(worker_id=user.id, key=key, payload_hash=digest, result=result))
    db.commit()
    return result


def report_data(db: Session, user: User, start: date, end: date):
    if end < start or (end - start).days > 366:
        raise HTTPException(422, "Report period must be 0-366 days")
    scope = worker_scope(db, user)
    visits = list(
        db.scalars(
            select(Visit)
            .where(
                Visit.worker_id.in_(scope),
                Visit.date >= start,
                Visit.date <= end,
            )
            .order_by(Visit.date, Visit.id)
        )
    )
    tasks = list(db.scalars(select(Task).where(Task.worker_id.in_(scope))))
    counts = {
        p: sum(v.programme == p for v in visits)
        for p in ("antenatal", "newborn", "immunization", "general")
    }
    return {
        "start": start.isoformat(),
        "end": end.isoformat(),
        "status": "draft",
        "completed_visits": len(visits),
        "programmes": counts,
        "overdue_tasks": sum(t.status == "pending" and t.due_date < today() for t in tasks),
        "overdue_as_of": today().isoformat(),
        "visits": [public_visit(v) for v in visits],
        "payment_status": "Not connected to an official claims system",
    }


def exact_matches(db: Session, user: User, name: str | None):
    if not name:
        return []
    needle = name.casefold().strip()
    return [
        row
        for row in db.scalars(select(Beneficiary).where(Beneficiary.worker_id == user.id))
        if needle in [row.name.casefold(), *(a.casefold() for a in row.aliases)]
    ]


def week_start():
    return today() - timedelta(days=today().weekday())
