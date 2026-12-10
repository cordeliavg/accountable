"""Products: the price list (R67-R73, docs/specs/products.md).

It only adds a table, so code from before it still runs on the database it leaves (R2). Its
ids are never reused on SQLite either (AUTOINCREMENT), so an old address can't open a
different product. On Postgres it turns on Row Level Security, with no policies, like every
other table, so Supabase's own API gives the publishable key nothing.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-10
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "products",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("name_key", sa.Text, nullable=False),
        sa.Column("search_name", sa.Text, nullable=False),
        sa.Column("description", sa.Text),
        sa.Column("unit_price_cents", sa.BigInteger, nullable=False),
        sa.Column("active", sa.Boolean, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False),
        sa.Column("updated_at", sa.DateTime, nullable=False),
        sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id")),
        sa.Column("updated_by", sa.String(36), sa.ForeignKey("users.id")),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_products_name_key", "products", ["name_key"], unique=True)
    op.create_index("ix_products_search_name", "products", ["search_name"])
    op.create_index("ix_products_created_by", "products", ["created_by"])
    op.create_index("ix_products_updated_by", "products", ["updated_by"])

    if op.get_bind().dialect.name == "postgresql":
        op.execute("ALTER TABLE products ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("products")
