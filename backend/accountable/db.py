"""The database: Postgres on Supabase or SQLite, through SQLAlchemy Core, with the tables from
the data model (docs/specs/data-model.md)."""

from collections.abc import Generator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import date, datetime
from typing import TypedDict

from sqlalchemy import (
    JSON,
    BigInteger,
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
    PrimaryKeyConstraint,
    String,
    Table,
    Text,
    create_engine,
    event,
    func,
    select,
)
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.sql.dml import Insert

from accountable import clock, config
from accountable.config import is_sqlite, sqlite_path

# The repo's root, where the books areas read the cases both sides run from shared/ (R81-R83).
ROOT = config.ROOT

metadata = MetaData()

STAGE_KEYS = ("new", "qualified", "proposal", "negotiation", "won", "lost")
STATUS_KEYS = ("lead", "qualified", "customer")
ACTIVITY_KINDS = ("note", "call", "email", "stage_change", "status_change")
# A person's id is their Supabase user id, a UUID kept as text.
PERSON_ID = String(36)


def who_columns() -> list[Column]:
    """Who added a row and who last changed it, null for the sample data (R49).

    They hold a `users` id but have no foreign key: SQLite can only add one by rebuilding
    the table, and `users` rows are never deleted.
    """
    return [Column("created_by", PERSON_ID), Column("updated_by", PERSON_ID)]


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
    *who_columns(),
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
    *who_columns(),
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
    # A BIGINT on Postgres, so a value past $21,474,836.47 fits (0004). SQLite's INTEGER
    # already holds 64 bits, so it stays as 0001 made it.
    Column("value_cents", BigInteger().with_variant(Integer, "sqlite"), nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Float, nullable=False),
    Column("search_text", Text, nullable=False),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
    *who_columns(),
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
    # Null only on rows that code from before migration 0002 added.
    Column("updated_at", DateTime),
    *who_columns(),
    CheckConstraint("kind IN ('note', 'call', 'email', 'stage_change', 'status_change')", name="ck_activities_kind"),
    CheckConstraint("contact_id IS NOT NULL OR deal_id IS NOT NULL", name="ck_activities_link"),
    Index("ix_activities_contact_id", "contact_id"),
    Index("ix_activities_deal_id", "deal_id"),
    Index("ix_activities_occurred_at", "occurred_at"),
    Index("ix_activities_follow_up_date", "follow_up_date"),
)

# The shared settings from before people had their own. Nothing reads or writes it; it stays
# so that code from before migration 0002 still runs on a migrated database (R2).
settings = Table(
    "settings",
    metadata,
    Column("key", String(60), primary_key=True),
    Column("value", String(200), nullable=False),
)

users = Table(
    "users",
    metadata,
    Column("id", PERSON_ID, primary_key=True),
    Column("email", String(320), nullable=False),
    Column("display_name", String(200)),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

user_settings = Table(
    "user_settings",
    metadata,
    Column("user_id", PERSON_ID, ForeignKey("users.id"), nullable=False),
    Column("key", String(60), nullable=False),
    Column("value", String(200), nullable=False),
    PrimaryKeyConstraint("user_id", "key", name="pk_user_settings"),
)


# The execution option that marks a transaction that may write. It takes the database's
# write lock when the transaction begins, so saves run one at a time (R3).
IMMEDIATE = "accountable_begin_immediate"
# The Postgres advisory lock key: any fixed number, the same in every process.
WRITE_LOCK = 4_202_612


def _lower(value):
    """Lowercase for every language, for SQLite's lower(). Anything but text, a blank included, stays as it is."""
    return value.lower() if isinstance(value, str) else value


def make_engine(url: str) -> Engine:
    """An engine for a `sqlite:///…` address or a Postgres one."""
    return _sqlite_engine(url) if is_sqlite(url) else _postgres_engine(url)


def _sqlite_engine(url: str) -> Engine:
    """Foreign keys on and WAL mode."""
    path = sqlite_path(url)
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
        # SQLite's own lower() knows only A to Z, so the Journal's search, which compares
        # lower() on both sides as the course's does, would miss "École" for "école". Postgres's
        # lower() folds every language; this makes SQLite agree with it (R129).
        dbapi_conn.create_function("lower", 1, _lower, deterministic=True)

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # A transaction that may write starts with BEGIN IMMEDIATE, which takes the write
        # lock at once (waiting up to `timeout` for another save). With a plain BEGIN, a
        # save that reads first fails with "database is locked" if another save
        # finished in between (WAL mode). Reads keep a plain BEGIN, so they never wait.
        immediate = conn.get_execution_options().get(IMMEDIATE, False)
        conn.exec_driver_sql("BEGIN IMMEDIATE" if immediate else "BEGIN")

    return engine


def postgres_driver_url(url: str) -> str:
    """Supabase gives `postgresql://…`; SQLAlchemy reaches it through psycopg 3."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


def _postgres_engine(url: str) -> Engine:
    # A small pool: npm run dev and Render share the session pooler's client limit.
    engine = create_engine(postgres_driver_url(url), pool_size=3, max_overflow=2, pool_pre_ping=True)

    @event.listens_for(engine, "begin")
    def _on_begin(conn):
        # The same rule as SQLite's BEGIN IMMEDIATE: a transaction that may write waits for
        # the write lock first, held until it commits or rolls back. Reads don't take it.
        if conn.get_execution_options().get(IMMEDIATE, False):
            conn.execute(select(func.pg_advisory_xact_lock(WRITE_LOCK)))

    return engine


@contextmanager
def write_transaction(engine: Engine) -> Generator[Connection]:
    """A transaction that holds the write lock from its start, for work outside a request."""
    with engine.connect() as conn:
        conn.execution_options(**{IMMEDIATE: True})
        with conn.begin():
            yield conn


# The books areas' code, copied from the course (docs/specs/api.md, "Where the books code meets
# this app"), reaches the database through reading() and writing(), and asks for the time
# through utc_now() and local_today(). These give it this app's engine, lock rule and clock.

# The engine of the request being answered, set by main.RequestEngine.
current_engine: ContextVar[Engine] = ContextVar("accountable_engine")


class TableOptions(TypedDict):
    sqlite_autoincrement: bool


# The books areas' tables have these. SQLite would otherwise give the newest record's id to
# the next one after a delete, so an old address could open a different record. Postgres
# never reuses an id.
TABLE_OPTIONS: TableOptions = {"sqlite_autoincrement": True}


def utc_now() -> datetime:
    """The time in UTC, with no zone attached, as stored: this app's clock."""
    return clock.now()


def local_today() -> date:
    """The signed-in person's today, in the time zone their browser sends (R56)."""
    return clock.today()


def _request_engine() -> Engine:
    try:
        return current_engine.get()
    except LookupError:
        # Outside a request there's no database anyone chose, so it stops rather than guess.
        raise RuntimeError("db.reading() and db.writing() only work while answering a request") from None


@contextmanager
def reading() -> Generator[Connection]:
    """A transaction for reads, which never waits for a save."""
    with _request_engine().connect() as conn, conn.begin():
        yield conn


@contextmanager
def writing() -> Generator[Connection]:
    """A transaction that holds the write lock from its start, so saves run one at a time (R3)."""
    with write_transaction(_request_engine()) as conn:
        yield conn


def insert_one(conn: Connection, statement: Insert) -> int:
    """Runs an insert of one row and gives back the new row's id."""
    key = conn.execute(statement).inserted_primary_key
    if key is None:
        raise RuntimeError("The insert gave back no id")
    return key[0]
