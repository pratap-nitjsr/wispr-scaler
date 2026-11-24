"""Preserve the original tables and add complete workflow storage."""

from alembic import op
from sqlalchemy import Column, Date, String, inspect

from asha.db import Base

revision = "0001_workflows"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    connection = op.get_bind()
    Base.metadata.create_all(connection)
    existing = {c["name"] for c in inspect(connection).get_columns("beneficiaries")}
    for column in [
        Column("birth_date", Date, nullable=True),
        Column("delivery_setting", String(20), nullable=True),
        Column("care_review", String(20), nullable=False, server_default="unreviewed"),
    ]:
        if column.name not in existing:
            op.add_column("beneficiaries", column)


def downgrade():
    raise RuntimeError(
        "Destructive healthcare-data downgrade is disabled. Restore a reviewed backup."
    )
