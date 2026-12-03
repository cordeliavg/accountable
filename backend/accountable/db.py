"""The database: SQLite through SQLAlchemy Core, with the tables from spec section 3."""

from pathlib import Path

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
)
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.sql.dml import Insert

metadata = MetaData()

STAGE_KEYS = ("new", "qualified", "proposal", "negotiation", "won", "lost")
STATUS_KEYS = ("lead", "qualified", "customer")
ACTIVITY_KINDS = ("note", "call", "email", "stage_change", "status_change")

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("name_key", String(200), nullable=False),
    Column("website", String(300)),
    Column("industry", String(120)),
    Column("notes", Text),
    Column("search_text", Text, nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    Index("ix_organizations_name_key", "name_key"),
    Index("ix_organizations_search_text", "search_text"),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("name_key", String(200), nullable=False),
    Column("email", String(320)),
    Column("phone", String(60)),
    Column("job_title", String(200)),
    Column("organization_id", Integer, ForeignKey("organizations.id")),
    Column("status", String(20), nullable=False, server_default="lead"),
    Column("search_text", Text, nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint("status IN ('lead', 'qualified', 'customer')", name="ck_contacts_status"),
    Index("ix_contacts_organization_id", "organization_id"),
    Index("ix_contacts_name_key", "name_key"),
    Index("ix_contacts_status", "status"),
    Index("ix_contacts_search_text", "search_text"),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("name_key", String(200), nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id")),
    Column("main_contact_id", Integer, ForeignKey("contacts.id")),
    Column("stage", String(20), nullable=False),
    Column("value_cents", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Float, nullable=False),
    Column("search_text", Text, nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    CheckConstraint("stage IN ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')", name="ck_deals_stage"),
    CheckConstraint("value_cents >= 0", name="ck_deals_value"),
    CheckConstraint("probability BETWEEN 0 AND 100", name="ck_deals_probability"),
    Index("ix_deals_organization_id", "organization_id"),
    Index("ix_deals_main_contact_id", "main_contact_id"),
    Index("ix_deals_stage_position", "stage", "position"),
    Index("ix_deals_close_date", "close_date"),
    Index("ix_deals_name_key", "name_key"),
    Index("ix_deals_search_text", "search_text"),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("kind", String(20), nullable=False),
    Column("description", Text),
    Column("details", JSON),
    Column("contact_id", Integer, ForeignKey("contacts.id")),
    Column("deal_id", Integer, ForeignKey("deals.id")),
    Column("occurred_at", DateTime, nullable=False),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean, nullable=False, server_default="0"),
    Column("created_at", DateTime, nullable=False),
    CheckConstraint("kind IN ('note', 'call', 'email', 'stage_change', 'status_change')", name="ck_activities_kind"),
    CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="ck_activities_link"),
    Index("ix_activities_contact_id", "contact_id"),
    Index("ix_activities_deal_id", "deal_id"),
    Index("ix_activities_occurred_at", "occurred_at"),
    Index("ix_activities_follow_up_date", "follow_up_date"),
)

settings = Table(
    "settings",
    metadata,
    Column("key", String(60), primary_key=True),
    Column("value", String(200), nullable=False),
)


# The execution option that makes a connection's transactions start with BEGIN IMMEDIATE.
IMMEDIATE = "accountable_begin_immediate"


def make_engine(path: Path) -> Engine:
    """An engine for the SQLite file at `path`, with foreign keys on and WAL mode."""
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False, "timeout": 15},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        # Let SQLAlchemy, not the sqlite3 module, decide when transactions begin,
        # so every transaction covers its reads as well as its writes.
        dbapi_conn.isolation_level = None
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.execute("PRAGMA journal_mode = WAL")
        cursor.execute("PRAGMA synchronous = NORMAL")
        cursor.close()

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # A transaction that may write starts with BEGIN IMMEDIATE, which takes the write
        # lock at once (waiting up to `timeout` for another save). With a plain BEGIN, a
        # save that reads first fails with "database is locked" if another save
        # finished in between (WAL mode). Reads keep a plain BEGIN, so they never wait.
        immediate = conn.get_execution_options().get(IMMEDIATE, False)
        conn.exec_driver_sql("BEGIN IMMEDIATE" if immediate else "BEGIN")

    return engine


def insert_one(conn: Connection, statement: Insert) -> int:
    """Runs an insert of one row and gives back the new row's id."""
    key = conn.execute(statement).inserted_primary_key
    if key is None:
        raise RuntimeError("The insert gave back no id")
    return key[0]
