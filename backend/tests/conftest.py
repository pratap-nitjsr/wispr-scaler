import os

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["ALLOW_HTTP"] = "true"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from asha.auth import current_user
from asha.db import Assignment, Base, Beneficiary, User, get_db
from asha.main import app


@pytest.fixture()
def context():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        db.add_all(
            [
                User(id="worker-a", name="Asha", role="worker"),
                User(id="worker-b", name="Other worker", role="worker"),
                User(id="supervisor", name="Facilitator", role="supervisor"),
                User(id="admin", name="Admin", role="admin"),
                User(id="clinical", name="ANM", role="clinical"),
                User(id="technical", name="Operations", role="technical_admin"),
            ]
        )
        db.flush()
        db.add(Assignment(supervisor_id="supervisor", worker_id="worker-a"))
        db.add(Assignment(supervisor_id="clinical", worker_id="worker-a"))
        db.add_all(
            [
                Beneficiary(
                    id="a1",
                    worker_id="worker-a",
                    name="Meena",
                    household="H01",
                    village="Demo",
                    programme="antenatal",
                    aliases=["मीना"],
                ),
                Beneficiary(
                    id="a2",
                    worker_id="worker-a",
                    name="Meena",
                    household="H02",
                    village="Demo",
                    programme="general",
                    aliases=["मीना"],
                ),
                Beneficiary(
                    id="b1",
                    worker_id="worker-b",
                    name="Secret",
                    household="H03",
                    village="Other",
                    programme="newborn",
                ),
            ]
        )
        db.commit()
    identity = {"uid": "worker-a"}

    def database():
        with factory() as db:
            yield db

    # Use the request session for mutable user preferences as production does.
    from fastapi import Depends
    from sqlalchemy.orm import Session

    def request_user(db: Session = Depends(get_db)):
        return db.get(User, identity["uid"])

    app.dependency_overrides[get_db] = database
    app.dependency_overrides[current_user] = request_user
    with TestClient(app) as client:
        yield client, identity, factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture()
def ai_on(monkeypatch):
    from asha.config import settings

    monkeypatch.setattr(settings(), "allow_external_ai", True)
    monkeypatch.setattr(settings(), "openai_api_key", "fictional-openai-key")
    return settings()
