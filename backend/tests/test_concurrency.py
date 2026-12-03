"""R3: two saves that overlap both succeed, and reading never waits for a save.

Every save reads before it writes. With SQLite in WAL mode, a transaction that starts
with a plain BEGIN and reads can't switch to writing once another save has finished in
between: it fails at once with "database is locked". So a request that may write starts
with BEGIN IMMEDIATE, and the second save waits for the first instead of failing.
"""

import threading
import time
from contextlib import contextmanager
from types import SimpleNamespace

from conftest import make_org
from sqlalchemy import select, update
from starlette.requests import Request

from accountable.api.common import get_conn
from accountable.db import organizations


def request_conn(engine, method: str):
    """The connection a request gets, through the app's own dependency."""
    app = SimpleNamespace(state=SimpleNamespace(engine=engine))
    return contextmanager(get_conn)(Request({"type": "http", "method": method, "headers": [], "app": app}))


def read_name(conn, org_id):
    return conn.execute(select(organizations.c.name).where(organizations.c.id == org_id)).scalar_one()


def rename(conn, org_id, name):
    conn.execute(update(organizations).where(organizations.c.id == org_id).values(name=name))


def run(*targets):
    errors: list[BaseException] = []

    def wrap(target):
        def go():
            try:
                target()
            except BaseException as exc:  # noqa: BLE001 - reported by the test
                errors.append(exc)

        return go

    threads = [threading.Thread(target=wrap(t)) for t in targets]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=20)
    return errors


def test_two_overlapping_saves_both_succeed(engine):
    with engine.begin() as conn:
        org_id = make_org(conn, "Acme")
    first_has_read = threading.Event()
    second_is_starting = threading.Event()

    def first_save():
        with request_conn(engine, "PATCH") as conn:
            read_name(conn, org_id)
            first_has_read.set()
            second_is_starting.wait(5)
            time.sleep(0.3)  # the second save starts while this one is still open
            rename(conn, org_id, "First")

    def second_save():
        first_has_read.wait(5)
        second_is_starting.set()
        with request_conn(engine, "PATCH") as conn:
            read_name(conn, org_id)
            rename(conn, org_id, "Second")

    errors = run(first_save, second_save)

    assert errors == []
    with engine.connect() as conn:
        assert read_name(conn, org_id) == "Second"  # it waited for the first, then saved


def test_reading_does_not_wait_for_a_save(engine):
    with engine.begin() as conn:
        org_id = make_org(conn, "Acme")
    save_is_open = threading.Event()
    read_is_done = threading.Event()
    seen: list[str] = []

    def slow_save():
        with request_conn(engine, "PATCH") as conn:
            read_name(conn, org_id)
            save_is_open.set()
            # The read below finishes while this save is still open.
            assert read_is_done.wait(5)
            rename(conn, org_id, "Renamed")

    def read():
        save_is_open.wait(5)
        with request_conn(engine, "GET") as conn:
            seen.append(read_name(conn, org_id))
        read_is_done.set()

    errors = run(slow_save, read)

    assert errors == []
    assert seen == ["Acme"]
