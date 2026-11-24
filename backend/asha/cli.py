import argparse
from datetime import timedelta
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from firebase_admin import auth
from sqlalchemy import select

from .auth import firebase_app
from .db import Assignment, Beneficiary, SessionLocal, Task, User, Visit
from .services import today


def stable_id(value: str):
    return str(uuid5(NAMESPACE_URL, f"asha-saathi-fictional:{value}"))


def seed(db, worker_id: str):
    person = db.get(User, worker_id)
    if not person or person.role != "worker":
        raise ValueError("Provision a worker first")
    people = [
        ("Meena", "DEMO-H01", "antenatal", ["मीना", "ಮೀನಾ"]),
        ("Meena", "DEMO-H02", "general", ["मीना", "ಮೀನಾ"]),
        ("Lakshmi", "DEMO-H03", "newborn", ["लक्ष्मी", "ಲಕ್ಷ್ಮಿ"]),
        ("Sunita", "DEMO-H04", "immunization", ["सुनीता", "ಸುನೀತಾ"]),
    ]
    for index, (name, household, programme, aliases) in enumerate(people):
        bid = stable_id(worker_id + household)
        if not db.get(Beneficiary, bid):
            db.add(
                Beneficiary(
                    id=bid,
                    worker_id=worker_id,
                    name=name,
                    household=household,
                    village="Demo village",
                    programme=programme,
                    aliases=aliases,
                    fictional=True,
                    birth_date=today() - timedelta(days=2) if programme == "newborn" else None,
                    delivery_setting="institutional" if programme == "newborn" else None,
                )
            )
            db.flush()
        tid = stable_id(bid + ":task")
        due = today() + timedelta(days=index - 1)
        if not db.get(Task, tid):
            db.add(
                Task(
                    id=tid,
                    worker_id=worker_id,
                    beneficiary_id=bid,
                    title="Demo household follow-up (not a clinical schedule)",
                    due_date=due,
                    original_due_date=due,
                )
            )
        vid = stable_id(bid + ":visit")
        if not db.get(Visit, vid):
            db.add(
                Visit(
                    id=vid,
                    worker_id=worker_id,
                    beneficiary_id=bid,
                    date=today() - timedelta(days=2),
                    programme=programme,
                    notes="Fictional demonstration visit. No clinical observations.",
                    source="fictional_seed",
                )
            )
    db.commit()


def main():
    parser = argparse.ArgumentParser(description="Authorized ASHA Saathi operator tools")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("init-db")
    provision = commands.add_parser("provision")
    provision.add_argument("--uid", required=True)
    provision.add_argument("--name", required=True)
    provision.add_argument(
        "--role",
        choices=["worker", "supervisor", "clinical", "admin", "technical_admin"],
        required=True,
    )
    provision.add_argument("--state", default="Karnataka")
    provision.add_argument("--district", default="Mysuru")
    provision.add_argument("--area", required=True)
    provision.add_argument("--facility", required=True)
    demo = commands.add_parser("seed")
    demo.add_argument("--worker-uid", required=True)
    assign = commands.add_parser("assign")
    assign.add_argument("--supervisor-uid", required=True)
    assign.add_argument("--worker-uid", required=True)
    commands.add_parser("list-users")
    policy_seed = commands.add_parser("seed-policies")
    policy_seed.add_argument("--admin-uid", required=True)
    args = parser.parse_args()
    if args.command == "init-db":
        from alembic import command
        from alembic.config import Config

        command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
        print("Schema migrated without deleting existing records.")
        return
    with SessionLocal() as db:
        if args.command == "provision":
            identity = auth.get_user(args.uid, app=firebase_app())
            if not identity.phone_number:
                parser.error("Firebase identity must have a verified phone number")
            if db.get(User, args.uid):
                parser.error("Account already exists; refusing to change its role implicitly")
            db.add(
                User(
                    id=args.uid,
                    name=args.name,
                    role=args.role,
                    state=args.state,
                    district=args.district,
                    area=args.area,
                    facility=args.facility,
                )
            )
            db.commit()
            print("Provisioned. The account can now access its assigned records.")
        elif args.command == "seed-policies":
            from .policy_seed import seed_policies

            seed_policies(db, args.admin_uid)
            print("Cited draft policies seeded. Clinical review/approval is still required.")
        elif args.command == "seed":
            seed(db, args.worker_uid)
            print("Fictional beneficiaries, tasks and visits seeded idempotently.")
        elif args.command == "assign":
            supervisor = db.get(User, args.supervisor_uid)
            worker = db.get(User, args.worker_uid)
            if (
                not supervisor
                or supervisor.role not in {"supervisor", "clinical"}
                or not worker
                or worker.role != "worker"
            ):
                parser.error("Both accounts must exist with matching roles")
            if not db.get(Assignment, (supervisor.id, worker.id)):
                db.add(Assignment(supervisor_id=supervisor.id, worker_id=worker.id))
            db.commit()
            print("Assignment saved.")
        else:
            for user in db.scalars(select(User)):
                print(f"{user.id}\t{user.role}\t{user.name}\t{user.area}")


if __name__ == "__main__":
    main()
