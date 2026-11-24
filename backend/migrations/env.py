from alembic import context

from asha.db import Base, engine

if context.is_offline_mode():
    raise RuntimeError(
        "Use online migrations so existing initial-schema installations are detected"
    )
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()
