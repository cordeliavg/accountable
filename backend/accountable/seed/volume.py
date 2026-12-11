"""Fills a separate database file with the R42 volumes: 5,000 contacts, 5,000 deals and
20,000 activities. For the speed test, and for trying the app at that size (Risk 8).

    uv run --directory backend python -m accountable.seed.volume [path]

The default path is data/volume.db. It writes only to a SQLite file of its own: never to
DATABASE_URL, and never to data/accountable.db, the database from before Supabase.
"""

import os
import random
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy.engine import Connection

from accountable import clock
from accountable.company.tables import number_counters
from accountable.config import ROOT, is_sqlite, sqlite_path
from accountable.db import activities, contacts, deals, make_engine, organizations
from accountable.migrate import upgrade
from accountable.products.tables import products
from accountable.quotes.tables import quote_lines, quotes
from accountable.search import fold, search_text

CONTACTS = 5_000
DEALS = 5_000
ACTIVITIES = 20_000
ORGANIZATIONS = 500
STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}
WORDS = [
    "Atlas",
    "Beacon",
    "Cedar",
    "Delta",
    "Ember",
    "Falcon",
    "Granite",
    "Harbor",
    "Iris",
    "Juniper",
    "Kestrel",
    "Lumen",
    "Meridian",
    "Nova",
    "Orchid",
    "Pioneer",
    "Quarry",
    "Ridge",
    "Summit",
    "Tundra",
    "Union",
    "Vista",
    "Willow",
    "Yonder",
    "Zenith",
]
FIRST = [
    "Ana",
    "Ben",
    "Carla",
    "Diego",
    "Elena",
    "Farid",
    "Gina",
    "Hiro",
    "Ivan",
    "Julia",
    "Kemal",
    "Laura",
    "Mateo",
    "Nina",
    "Omar",
    "Paula",
    "Quinn",
    "Rosa",
    "Saul",
    "Tara",
]
LAST = [
    "Alvarez",
    "Brooks",
    "Chen",
    "Diaz",
    "Evans",
    "Fischer",
    "Garcia",
    "Haddad",
    "Ito",
    "Jensen",
    "Kowalski",
    "López",
    "Moreau",
    "Novak",
    "Ortiz",
    "Patel",
]


# The single-user database from before Supabase, kept on disk as it was.
OLD_LOCAL_DB = ROOT / "data" / "accountable.db"


class RefusedPath(ValueError):
    pass


def protected_paths() -> set[Path]:
    protected = {OLD_LOCAL_DB.resolve()}
    url = os.environ.get("DATABASE_URL", "")
    if is_sqlite(url):
        protected.add(sqlite_path(url).resolve())
    return protected


def check_path(path: Path) -> Path:
    resolved = path.resolve()
    if resolved in protected_paths():
        raise RefusedPath(f"Refusing to fill {resolved}: that's the app's own database. Choose another file.")
    return resolved


def fill(conn: Connection, today: date, now: datetime, seed: int = 42) -> None:
    rng = random.Random(seed)
    # In the order load_sample_data clears them: quotes hold deals (R97).
    for table in (quote_lines, quotes, number_counters, products, activities, deals, contacts, organizations):
        conn.execute(table.delete())

    org_rows = []
    for i in range(ORGANIZATIONS):
        name = f"{WORDS[i % len(WORDS)]} {WORDS[(i * 7 + 3) % len(WORDS)]} {i}"
        org_rows.append(
            {
                "id": i + 1,
                "name": name,
                "name_key": fold(name),
                "website": None,
                "industry": "Software",
                "notes": None,
                "search_text": search_text(name, "Software"),
                "created_at": now,
                "updated_at": now,
            }
        )
    conn.execute(organizations.insert(), org_rows)

    contact_rows = []
    for i in range(CONTACTS):
        name = f"{FIRST[i % len(FIRST)]} {LAST[(i * 3) % len(LAST)]} {i}"
        email = f"person{i}@example.com"
        contact_rows.append(
            {
                "id": i + 1,
                "name": name,
                "name_key": fold(name),
                "email": email,
                "phone": None,
                "job_title": "Buyer",
                "organization_id": rng.randint(1, ORGANIZATIONS),
                "status": rng.choice(("lead", "qualified", "customer")),
                "search_text": search_text(name, email, "Buyer"),
                "created_at": now,
                "updated_at": now,
            }
        )
    conn.execute(contacts.insert(), contact_rows)

    deal_rows: list[dict[str, Any]] = []
    for i in range(DEALS):
        stage = STAGES[i % len(STAGES)]
        closed = stage in ("won", "lost")
        name = f"{WORDS[(i * 5) % len(WORDS)]} project {i}"
        close = today - timedelta(days=rng.randint(0, 365)) if closed else today + timedelta(days=rng.randint(-20, 150))
        created = datetime.combine(today - timedelta(days=rng.randint(1, 400)), datetime.min.time())
        deal_rows.append(
            {
                "id": i + 1,
                "name": name,
                "name_key": fold(name),
                "organization_id": rng.randint(1, ORGANIZATIONS),
                "main_contact_id": rng.randint(1, CONTACTS),
                "stage": stage,
                "value_cents": rng.randint(2_000, 250_000) * 100,
                "probability": PROBABILITY[stage],
                "close_date": close,
                "position": float(i),
                "search_text": search_text(name),
                "created_at": created,
                "updated_at": created,
            }
        )
    conn.execute(deals.insert(), deal_rows)

    activity_rows = []
    for i in range(ACTIVITIES):
        deal_id = rng.randint(1, DEALS) if i % 2 else None
        occurred = now - timedelta(hours=rng.randint(1, 24 * 365))
        follow = today + timedelta(days=rng.randint(-30, 30)) if i % 10 == 0 else None
        activity_rows.append(
            {
                "kind": ("note", "call", "email")[i % 3],
                "description": f"Activity {i} about the next steps",
                "details": None,
                "contact_id": rng.randint(1, CONTACTS),
                "deal_id": deal_id,
                "occurred_at": occurred,
                "follow_up_date": follow,
                "follow_up_done": bool(follow and i % 20 == 0),
                "created_at": occurred,
                "updated_at": occurred,
            }
        )
    for row in deal_rows:
        if row["stage"] in ("won", "lost"):
            moment = datetime.combine(row["close_date"], datetime.min.time()) + timedelta(hours=12)
            activity_rows.append(
                {
                    "kind": "stage_change",
                    "description": None,
                    "details": {"from": "negotiation", "to": row["stage"]},
                    "contact_id": None,
                    "deal_id": row["id"],
                    "occurred_at": moment,
                    "follow_up_date": None,
                    "follow_up_done": False,
                    "created_at": moment,
                    "updated_at": moment,
                }
            )
    conn.execute(activities.insert(), activity_rows)


def build(path: Path) -> Path:
    path = check_path(path)
    engine = make_engine(f"sqlite:///{path}")
    upgrade(engine)
    with engine.begin() as conn:
        fill(conn, clock.today(), clock.now())
    engine.dispose()
    return path


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    path = Path(argv[0]) if argv else ROOT / "data" / "volume.db"
    if not path.is_absolute():
        path = Path.cwd() / path
    try:
        built = build(path)
    except RefusedPath as err:
        print(err, file=sys.stderr)
        return 2
    print(f"Filled {built} with {CONTACTS:,} contacts, {DEALS:,} deals and {ACTIVITIES:,} activities.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
