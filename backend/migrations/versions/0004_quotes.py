"""Quotes, and the company's settings they're made from (R75-R101, docs/specs/company.md and
docs/specs/quotes.md).

It only adds tables, so code from before it still runs on the database it leaves (R2). The
company settings get their one row here, with the defaults (R79): a database that already
existed, such as the team's, never gets the made-up company, whose name could end up on a
real quote. A new database gets it from its first start instead (main.py).

A quote holds its deal: `deal_id` has no delete rule, so the database refuses a deal's delete
too (R97). Accepting a quote sets its deal's value, up to $1 trillion (R81, R94), so on Postgres
`deals.value_cents` becomes a BIGINT: an INTEGER there stops at $21,474,836.47. SQLite's
integers already hold 64 bits, so it needs no change there, and the change only widens the
column, so code from before it still runs.

Its ids are never reused on SQLite either (AUTOINCREMENT), so an old address can't open a
different quote. On Postgres it turns on Row Level Security, with no policies, like every
other table, so Supabase's own API gives the publishable key nothing.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-10
"""

from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

TABLES = ("company_settings", "company_logo", "number_counters", "quotes", "quote_lines")
PERSON_ID = sa.String(36)


def _times() -> list[sa.Column]:
    return [sa.Column("created_at", sa.DateTime, nullable=False), sa.Column("updated_at", sa.DateTime, nullable=False)]


def _company() -> None:
    op.create_table(
        "company_settings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("company_name", sa.Text),
        sa.Column("address", sa.Text),
        sa.Column("email", sa.Text),
        sa.Column("phone", sa.Text),
        sa.Column("tax_label", sa.Text, server_default="Sales tax"),
        sa.Column("tax_rate", sa.Integer, nullable=False, server_default="0"),
        sa.Column("payment_terms_days", sa.Integer, nullable=False, server_default="30"),
        sa.Column("quote_prefix", sa.Text, nullable=False, server_default="QT-"),
        sa.Column("invoice_prefix", sa.Text, nullable=False, server_default="INV-"),
        sa.Column("invoice_design", sa.Text, nullable=False, server_default="classic"),
        sa.Column("accent_color", sa.Text, nullable=False, server_default="#073B4C"),
        *_times(),
        sa.Column("updated_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.CheckConstraint("id = 1", name="one_row"),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_company_settings_updated_by", "company_settings", ["updated_by"])
    # The one row, with every setting at its default and no one as having saved it (R79).
    now = datetime.now(UTC).replace(tzinfo=None)
    op.execute(
        sa.table("company_settings", sa.column("id"), sa.column("created_at"), sa.column("updated_at"))
        .insert()
        .values(id=1, created_at=now, updated_at=now)
    )

    op.create_table(
        "company_logo",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("image", sa.LargeBinary, nullable=False),
        sa.Column("media_type", sa.Text, nullable=False),
        sa.Column("width", sa.Integer, nullable=False),
        sa.Column("height", sa.Integer, nullable=False),
        *_times(),
        sa.CheckConstraint("id = 1", name="one_row"),
        sqlite_autoincrement=True,
    )

    op.create_table(
        "number_counters",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("last_number", sa.Integer, nullable=False),
        *_times(),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_number_counters_kind", "number_counters", ["kind"], unique=True)


def _quotes() -> None:
    accepted = sa.text("status = 'accepted'")
    op.create_table(
        "quotes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("number", sa.Text, nullable=False),
        sa.Column("deal_id", sa.Integer, sa.ForeignKey("deals.id"), nullable=False),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("quote_date", sa.Date, nullable=False),
        sa.Column("valid_until", sa.Date, nullable=False),
        sa.Column("subtotal_cents", sa.BigInteger, nullable=False),
        sa.Column("company_name", sa.Text),
        sa.Column("company_address", sa.Text),
        sa.Column("company_email", sa.Text),
        sa.Column("company_phone", sa.Text),
        sa.Column("tax_label", sa.Text),
        sa.Column("tax_rate", sa.Integer),
        sa.Column("prepared_for_organization", sa.Text),
        sa.Column("prepared_for_contact", sa.Text),
        sa.Column("prepared_for_email", sa.Text),
        sa.Column("sent_on", sa.Date),
        sa.Column("decided_on", sa.Date),
        *_times(),
        sa.Column("created_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("updated_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.CheckConstraint("status IN ('draft', 'sent', 'accepted', 'declined')", name="status"),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_quotes_deal_id", "quotes", ["deal_id"])
    op.create_index("ix_quotes_created_by", "quotes", ["created_by"])
    op.create_index("ix_quotes_updated_by", "quotes", ["updated_by"])
    # A deal has at most one accepted quote, however two accepts meet (R94).
    op.create_index(
        "ix_quotes_one_accepted_per_deal",
        "quotes",
        ["deal_id"],
        unique=True,
        sqlite_where=accepted,
        postgresql_where=accepted,
    )

    op.create_table(
        "quote_lines",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("quote_id", sa.Integer, sa.ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("product_id", sa.Integer, sa.ForeignKey("products.id"), nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("quantity", sa.Integer, nullable=False),
        sa.Column("unit_price_cents", sa.BigInteger, nullable=False),
        *_times(),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_quote_lines_quote_id", "quote_lines", ["quote_id"])
    op.create_index("ix_quote_lines_product_id", "quote_lines", ["product_id"])
    op.create_index("ix_quote_lines_quote_id_position", "quote_lines", ["quote_id", "position"])


def upgrade() -> None:
    _company()
    _quotes()
    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE deals ALTER COLUMN value_cents TYPE BIGINT")
        for table in TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
    # The deals' values stay BIGINT on Postgres: narrowing them back could fail on a value
    # past what an INTEGER holds, and a BIGINT works with the code from before 0004.
