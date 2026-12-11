"""Invoices, their payments and the books (R102-R132, docs/specs/invoices.md and
docs/specs/books.md), and the opening balance in the company settings (R119).

It only adds tables and two blank columns, so code from before it still runs on the database
it leaves (R2). It folds in the course's 0009 to 0014. Its tables are new and the opening
balance starts blank, so there's no record already there to post an entry for (R125): the
course's backfill has nothing to do here.

An invoice holds its deal and the organization it was issued to: `deal_id` and
`organization_id` have no delete rule, so the database refuses those deletes too (R113). A
quote makes one invoice: `quote_id` is unique (R118). The books' lines are checked by the
database: one of the twelve accounts, and exactly one side above 0 (R120, R121).

Amounts are BIGINTs, since an INTEGER on Postgres stops at $21,474,836.47. Ids are never
reused on SQLite either (AUTOINCREMENT). On Postgres the new tables get Row Level Security
with no policies, like every other table.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-11
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

TABLES = ("invoices", "invoice_lines", "payments", "journal_entries", "journal_lines")
PERSON_ID = sa.String(36)
ACCOUNTS = (
    "cash",
    "receivable",
    "payable",
    "tax_payable",
    "owners_equity",
    "revenue",
    "expense_software",
    "expense_contractors",
    "expense_travel",
    "expense_office",
    "expense_marketing",
    "expense_other",
)


def _opening_balance() -> None:
    # The rebuild SQLite needs for a check has to be told again to keep the table's ids.
    with op.batch_alter_table("company_settings", table_kwargs={"sqlite_autoincrement": True}) as batch_op:
        batch_op.add_column(sa.Column("opening_balance_cents", sa.BigInteger(), nullable=True))
        batch_op.add_column(sa.Column("opening_balance_on", sa.Date(), nullable=True))
        batch_op.create_check_constraint(
            "opening_balance_together",
            sa.column("opening_balance_cents").is_(None) == sa.column("opening_balance_on").is_(None),
        )


def _invoices() -> None:
    op.create_table(
        "invoices",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("deal_id", sa.Integer, sa.ForeignKey("deals.id"), nullable=False),
        sa.Column("organization_id", sa.Integer, sa.ForeignKey("organizations.id")),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("quote_id", sa.Integer, sa.ForeignKey("quotes.id")),
        sa.Column("number", sa.Text),
        sa.Column("issue_order", sa.Integer),
        sa.Column("bill_to", sa.Text),
        sa.Column("issue_date", sa.Date),
        sa.Column("due_date", sa.Date),
        sa.Column("company_name", sa.Text),
        sa.Column("company_address", sa.Text),
        sa.Column("company_email", sa.Text),
        sa.Column("company_phone", sa.Text),
        sa.Column("tax_label", sa.Text),
        sa.Column("tax_rate", sa.Integer),
        sa.Column("subtotal_cents", sa.BigInteger),
        sa.Column("tax_cents", sa.BigInteger),
        sa.Column("total_cents", sa.BigInteger),
        sa.Column("issued_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("voided_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("voided_at", sa.DateTime),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.Column("created_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("updated_by", PERSON_ID, sa.ForeignKey("users.id")),
        sqlite_autoincrement=True,
    )
    for column in ("deal_id", "organization_id", "due_date", "issued_by", "voided_by", "created_by", "updated_by"):
        op.create_index(f"ix_invoices_{column}", "invoices", [column])
    op.create_index("ix_invoices_quote_id", "invoices", ["quote_id"], unique=True)
    op.create_index("ix_invoices_number", "invoices", ["number"], unique=True)

    op.create_table(
        "invoice_lines",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("invoice_id", sa.Integer, sa.ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.Column("product_id", sa.Integer, sa.ForeignKey("products.id"), nullable=False),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("quantity", sa.Integer, nullable=False),
        sa.Column("unit_price_cents", sa.BigInteger, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sqlite_autoincrement=True,
    )
    for column in ("invoice_id", "product_id"):
        op.create_index(f"ix_invoice_lines_{column}", "invoice_lines", [column])

    op.create_table(
        "payments",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("invoice_id", sa.Integer, sa.ForeignKey("invoices.id"), nullable=False),
        sa.Column("paid_on", sa.Date, nullable=False),
        sa.Column("amount_cents", sa.BigInteger, nullable=False),
        sa.Column("method", sa.Text, nullable=False),
        sa.Column("reference", sa.Text),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("created_by", PERSON_ID, sa.ForeignKey("users.id")),
        sqlite_autoincrement=True,
    )
    for column in ("invoice_id", "paid_on", "created_by"):
        op.create_index(f"ix_payments_{column}", "payments", [column])


def _books() -> None:
    op.create_table(
        "journal_entries",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("entry_date", sa.Date, nullable=False),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("source_id", sa.Integer, nullable=False),
        sa.Column("event", sa.Text, nullable=False),
        sa.Column("link", sa.Text, nullable=False),
        sa.Column("description", sa.Text, nullable=False, server_default=""),
        sa.Column("document", sa.Text),
        sa.Column("reverses_id", sa.Integer, sa.ForeignKey("journal_entries.id")),
        sa.Column("created_by", PERSON_ID, sa.ForeignKey("users.id")),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_journal_entries_created_by", "journal_entries", ["created_by"])
    op.create_index("ix_journal_entries_entry_date", "journal_entries", ["entry_date"])
    op.create_index("ix_journal_entries_source", "journal_entries", ["kind", "source_id"])
    op.create_index("ix_journal_entries_reverses_id", "journal_entries", ["reverses_id"], unique=True)

    op.create_table(
        "journal_lines",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("entry_id", sa.Integer, sa.ForeignKey("journal_entries.id"), nullable=False),
        sa.Column("account", sa.Text, nullable=False),
        sa.Column("debit_cents", sa.BigInteger, nullable=False),
        sa.Column("credit_cents", sa.BigInteger, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.CheckConstraint(sa.column("account").in_(ACCOUNTS), name="account"),
        sa.CheckConstraint(
            sa.or_(
                sa.and_(sa.column("debit_cents") > 0, sa.column("credit_cents") == 0),
                sa.and_(sa.column("credit_cents") > 0, sa.column("debit_cents") == 0),
            ),
            name="one_side",
        ),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_journal_lines_entry_id", "journal_lines", ["entry_id"])
    op.create_index("ix_journal_lines_account", "journal_lines", ["account"])
    op.create_index("ix_journal_lines_account_entry", "journal_lines", ["account", "entry_id"])


def upgrade() -> None:
    _opening_balance()
    _invoices()
    _books()
    if op.get_bind().dialect.name == "postgresql":
        for table in TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
    with op.batch_alter_table("company_settings", table_kwargs={"sqlite_autoincrement": True}) as batch_op:
        batch_op.drop_constraint("opening_balance_together", type_="check")
        batch_op.drop_column("opening_balance_on")
        batch_op.drop_column("opening_balance_cents")
