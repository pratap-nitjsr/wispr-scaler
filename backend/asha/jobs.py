import time
from datetime import timedelta
from zoneinfo import ZoneInfo

import httpx
from firebase_admin import auth as firebase_auth
from firebase_admin import messaging
from sqlalchemy import select

from .auth import firebase_app
from .config import settings
from .db import Device, Job, Notification, SessionLocal, Task, User, now
from .services import today
from .workflows import new_report, notify


def schedule_reminders(db):
    if now().astimezone(ZoneInfo("Asia/Kolkata")).hour < 9:
        return
    workers = db.scalars(
        select(User)
        .join(Task, Task.worker_id == User.id)
        .where(User.active.is_(True), Task.status == "pending", Task.due_date <= today())
        .distinct()
    )
    for person in workers:
        notify(
            db,
            person.id,
            f"daily:{person.id}:{today()}",
            "ASHA Saathi reminder",
            "You have pending follow-ups. Open the app to review.",
        )
    db.commit()


def deliver(db, user, job):
    notification = db.get(Notification, job.payload["notification_id"])
    if not notification:
        return {"delivery": "cancelled"}
    if notification.dedupe_key.startswith("daily:") and not db.scalar(
        select(Task.id)
        .where(Task.worker_id == user.id, Task.status == "pending", Task.due_date <= today())
        .limit(1)
    ):
        return {"delivery": "cancelled"}
    if notification.dedupe_key.startswith("task:"):
        parts = notification.dedupe_key.split(":")
        task = db.get(Task, parts[1])
        if (
            not task
            or task.status != "pending"
            or f"v{task.version}" != parts[2]
            or task.due_date > today()
        ):
            return {"delivery": "cancelled"}
    config = settings()
    delivered = dict(job.result or {})
    if user.preferences.get("push_reminders", True) and not delivered.get("push"):
        devices = list(db.scalars(select(Device).where(Device.user_id == user.id)))
        if devices:
            app = firebase_app()
            for device in devices:
                try:
                    messaging.send(
                        messaging.Message(
                            token=device.token,
                            notification=messaging.Notification(
                                title=notification.title,
                                body=notification.message,
                            ),
                            data={"notification_id": notification.id},
                        ),
                        app=app,
                    )
                except messaging.UnregisteredError:
                    db.delete(device)
            delivered["push"] = True
            job.result = delivered
    if user.preferences.get("sms_reminders", False) and not delivered.get("sms"):
        if not all(
            (config.twilio_account_sid, config.twilio_auth_token, config.twilio_from_number)
        ):
            raise RuntimeError("sms_not_configured")
        identity = firebase_auth.get_user(user.id, app=firebase_app())
        if not identity.phone_number:
            raise RuntimeError("phone_not_available")
        with httpx.Client(timeout=15) as client:
            response = client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{config.twilio_account_sid}/Messages.json",
                auth=(config.twilio_account_sid, config.twilio_auth_token),
                data={
                    "To": identity.phone_number,
                    "From": config.twilio_from_number,
                    "Body": "ASHA Saathi: please open your app to review pending work.",
                },
            )
            response.raise_for_status()
        delivered["sms"] = True
    return delivered | {"in_app": True}


def run_once():
    with SessionLocal() as db:
        # One short coordination lock keeps reminder insertion idempotent across workers.
        users = list(db.scalars(select(User.id).order_by(User.id).limit(1).with_for_update()))
        if users:
            schedule_reminders(db)
        job = db.scalar(
            select(Job)
            .where(Job.status == "pending", Job.run_after <= now())
            .order_by(Job.run_after)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if not job:
            return False
        user = db.get(User, job.user_id)
        if not user or not user.active:
            job.status = "cancelled"
            db.commit()
            return True
        job.attempts += 1
        try:
            with db.begin_nested():
                if job.kind == "notification":
                    job.result = deliver(db, user, job)
                elif job.kind == "report":
                    from datetime import date

                    row = new_report(
                        db,
                        user,
                        date.fromisoformat(job.payload["start"]),
                        date.fromisoformat(job.payload["end"]),
                        job.payload["language"],
                    )
                    job.result = {"report_id": row.id}
                    notify(
                        db,
                        user.id,
                        f"report-job:{job.id}",
                        "Report ready",
                        "Your draft report is ready to review.",
                    )
                else:
                    raise RuntimeError("unsupported_job")
            job.status, job.error_code = "done", ""
        except Exception:
            job.error_code = "delivery_or_processing_failed"
            job.status = "failed" if job.attempts >= 5 else "pending"
            job.run_after = now() + timedelta(seconds=min(3600, 30 * 2**job.attempts))
        db.commit()
        return True


def main():
    while True:
        try:
            worked = run_once()
        except Exception:
            worked = False
        time.sleep(1 if worked else settings().worker_poll_seconds)


if __name__ == "__main__":
    main()
