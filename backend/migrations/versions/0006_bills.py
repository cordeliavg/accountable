"""Bills from suppliers (R133-R141, docs/specs/bills.md).

It only adds a table, so code from before it still runs on the database it leaves (R2). The
table is new, so there's no bill already there to post an entry for (R125).

A bill holds its supplier: `organization_id` has no delete rule, so the database refuses that
delete too (R133). A supplier's bill numbers are unique ignoring case, through the case-folded
`bill_number_key` (R134). Amounts are BIGINTs, since an INTEGER on Postgres stops at
$21,474,836.47. Ids are never reused on SQLite either (AUTOINCREMENT). On Postgres the table gets
Row Level Security with no policies, like every other table.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-11
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

PERSON_ID = sa.String(36)
CATEGORIES = ("software", "contractors", "travel", "office", "marketing", "other")


def upgrade() -> None:
    op.create_table(
        "bills",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("bill_number", sa.Text, nullable=False),
        sa.Column("bill_number_key", sa.Text, nullable=False),
        sa.Column("bill_date", sa.Date, nullable=False),
        sa.Column("due_date", sa.Date, nullable=False),
        sa.Column("amount_cents", sa.BigInteger, nullable=False),
        sa.Column("tax_cents", sa.BigInteger, nullable=False),
        sa.Column("category", sa.Text, nullable=False),
        sa.Column("notes", sa.Text),
        sa.Column("paid_on", sa.Date),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.Column("created_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("updated_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.CheckConstraint(sa.column("category").in_(CATEGORIES), name="category"),
        sqlite_autoincrement=True,
    )
    for column in ("organization_id", "bill_date", "due_date", "created_by", "updated_by"):
        op.create_index(f"ix_bills_{column}", "bills", [column])
    op.create_index("ix_bills_supplier_number", "bills", ["organization_id", "bill_number_key"], unique=True)
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE bills ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("bills")
