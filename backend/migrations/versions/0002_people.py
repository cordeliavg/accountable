"""People: who added and last changed each record, and each person's settings (R48, R49, R51).

Code from before this migration still runs on the database it leaves (R2): every new
column may be null, and the old `settings` table stays. On Postgres it also turns on Row
Level Security, with no policies, for every table, so Supabase's own API gives the
publishable key nothing.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-06
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

RECORD_TABLES = ("organizations", "contacts", "deals", "activities")
ALL_TABLES = (*RECORD_TABLES, "settings", "users", "user_settings", "alembic_version")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("display_name", sa.String(200)),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
    )
    op.create_table(
        "user_settings",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("key", sa.String(60), nullable=False),
        sa.Column("value", sa.String(200), nullable=False),
        sa.PrimaryKeyConstraint("user_id", "key", name="pk_user_settings"),
    )
    for table in RECORD_TABLES:
        op.add_column(table, sa.Column("created_by", sa.String(36)))
        op.add_column(table, sa.Column("updated_by", sa.String(36)))
    op.add_column("activities", sa.Column("updated_at", sa.DateTime))
    activities = sa.table("activities", sa.column("created_at"), sa.column("updated_at"))
    op.execute(activities.update().values(updated_at=activities.c.created_at))

    if op.get_bind().dialect.name == "postgresql":
        for table in ALL_TABLES:
            # Alembic has no operation for this; the table names are fixed above.
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for table in ALL_TABLES:
            if table not in ("users", "user_settings"):
                op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY")
    # Plain DROP COLUMN, which SQLite has had since 3.35: batch mode would rebuild each table,
    # and SQLite refuses to drop a table other rows point to while foreign keys are on.
    op.drop_column("activities", "updated_at")
    for table in RECORD_TABLES:
        op.drop_column(table, "updated_by")
        op.drop_column(table, "created_by")
    op.drop_table("user_settings")
    op.drop_table("users")
