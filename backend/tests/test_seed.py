"""R2, R4, spec section 7, Risk 12: the sample data and `npm run seed`."""

import itertools
import os
import subprocess
import sys
from collections import Counter
from datetime import timedelta
from pathlib import Path

import pytest
from conftest import NOW, TODAY
from sqlalchemy import func, select

from accountable.api.settings import read_setting
from accountable.db import activities, contacts, deals, make_engine, organizations, settings
from accountable.rules.dashboard import range_months
from accountable.seed import volume
from accountable.seed.load import load_sample_data

BACKEND = Path(__file__).resolve().parents[1]


@pytest.fixture
def seeded(conn):
    load_sample_data(conn, TODAY, NOW)
    return conn


def scalar(conn, query):
    return conn.execute(query).scalar_one()


def test_every_kind_of_record_stage_and_status_is_present(seeded):
    counts = load_sample_data(seeded, TODAY, NOW)
    assert 14 <= counts["organizations"] <= 16
    assert 40 <= counts["contacts"] <= 50
    assert 45 <= counts["deals"] <= 55
    assert 140 <= counts["activities"] <= 160
    stages = {r.stage for r in seeded.execute(select(deals.c.stage))}
    assert stages == {"new", "qualified", "proposal", "negotiation", "won", "lost"}
    statuses = Counter(r.status for r in seeded.execute(select(contacts.c.status)))
    assert set(statuses) == {"lead", "qualified", "customer"}
    assert statuses["lead"] > statuses["qualified"] and statuses["lead"] > statuses["customer"]
    kinds = {r.kind for r in seeded.execute(select(activities.c.kind))}
    assert kinds == {"note", "call", "email", "stage_change", "status_change"}
    no_org = scalar(seeded, select(func.count()).select_from(contacts).where(contacts.c.organization_id.is_(None)))
    assert 1 <= no_org <= 5
    values = [r.value_cents for r in seeded.execute(select(deals.c.value_cents))]
    assert min(values) >= 2_000_00 and max(values) <= 250_000_00
    assert (
        scalar(
            seeded, select(func.count()).select_from(organizations).where(organizations.c.name == "Casa Solana México")
        )
        == 1
    )


def test_late_deals_and_follow_ups(seeded):
    late = scalar(
        seeded,
        select(func.count())
        .select_from(deals)
        .where(deals.c.stage.in_(("new", "qualified", "proposal", "negotiation")), deals.c.close_date < TODAY),
    )
    assert late in (3, 4)
    open_follow_ups = (
        select(func.count())
        .select_from(activities)
        .where(activities.c.follow_up_date.is_not(None), activities.c.follow_up_done.is_(False))
    )
    overdue = scalar(seeded, open_follow_ups.where(activities.c.follow_up_date < TODAY))
    soon = scalar(
        seeded,
        open_follow_ups.where(
            activities.c.follow_up_date >= TODAY, activities.c.follow_up_date <= TODAY + timedelta(days=14)
        ),
    )
    done = scalar(seeded, select(func.count()).select_from(activities).where(activities.c.follow_up_done.is_(True)))
    assert (overdue, soon) == (5, 6)
    assert done > 0


def test_some_deal_activities_stay_off_the_contact_timeline(seeded):
    off = scalar(
        seeded,
        select(func.count())
        .select_from(activities)
        .where(
            activities.c.deal_id.is_not(None),
            activities.c.contact_id.is_(None),
            activities.c.kind.in_(("note", "call", "email")),
        ),
    )
    assert off >= 3


def test_open_deals_close_over_the_next_four_months(seeded):
    upcoming = [
        r.close_date
        for r in seeded.execute(
            select(deals.c.close_date).where(
                deals.c.stage.in_(("new", "qualified", "proposal", "negotiation")), deals.c.close_date >= TODAY
            )
        )
    ]
    assert max(upcoming) <= TODAY + timedelta(days=125)


def _check_months(conn, today):
    by_month = Counter()
    for r in conn.execute(select(deals.c.stage, deals.c.close_date).where(deals.c.stage.in_(("won", "lost")))):
        by_month[(r.close_date.year, r.close_date.month, r.stage)] += 1
        assert r.close_date <= today
    for year, month in range_months("12m", today):
        assert by_month[(year, month, "won")] >= 1, (year, month)
        assert by_month[(year, month, "lost")] >= 1, (year, month)


@pytest.mark.parametrize("today_offset", [0, -1, 29, 88, 120, 240])
def test_won_and_lost_deals_in_each_of_the_last_12_months(conn, today_offset):
    # Whatever day it's seeded on, including the 1st and the end of a month.
    from datetime import date, datetime

    today = date(2026, 12, 2) + timedelta(days=today_offset)
    load_sample_data(conn, today, datetime.combine(today, datetime.min.time()) + timedelta(hours=1))
    _check_months(conn, today)


def test_every_deal_has_a_stage_history(seeded):
    """Each deal's stage changes form an unbroken chain ending at its current stage.
    A deal with none is still in the open stage it was created in; every closed deal has some."""
    from collections import defaultdict

    chains = defaultdict(list)
    for r in seeded.execute(
        select(activities.c.deal_id, activities.c.details)
        .where(activities.c.kind == "stage_change")
        .order_by(activities.c.occurred_at, activities.c.id)
    ):
        chains[r.deal_id].append(r.details)
    skipped_new = 0
    for row in seeded.execute(select(deals.c.id, deals.c.stage)):
        chain = chains[row.id]
        if row.stage in ("won", "lost"):
            assert chain, row
        if not chain:
            assert row.stage in ("new", "qualified", "proposal", "negotiation"), row
            skipped_new += row.stage != "new"
            continue
        for earlier, later in itertools.pairwise(chain):
            assert earlier["to"] == later["from"], (row, chain)
        assert chain[-1]["to"] == row.stage, (row, chain)
        skipped_new += chain[0]["from"] != "new"
    assert skipped_new >= 3  # some deals were created past New, for the funnel (Risk 1)
    for r in seeded.execute(select(activities.c.occurred_at)):
        assert r.occurred_at <= NOW


def test_customers_came_from_won_deals(seeded):
    customers = {r.id for r in seeded.execute(select(contacts.c.id).where(contacts.c.status == "customer"))}
    won_contacts = {
        r.main_contact_id for r in seeded.execute(select(deals.c.main_contact_id).where(deals.c.stage == "won"))
    } - {None}
    assert won_contacts <= customers
    entries = {
        r.contact_id
        for r in seeded.execute(select(activities.c.contact_id).where(activities.c.kind == "status_change"))
    }
    assert entries == won_contacts


def test_seeding_twice_gives_the_same_counts(conn):
    first = load_sample_data(conn, TODAY, NOW)
    second = load_sample_data(conn, TODAY, NOW)
    assert first == second


def _run_seed(db_path, answer, *args):
    env = {**os.environ, "ACCOUNTABLE_DB_PATH": str(db_path)}
    return subprocess.run(
        [sys.executable, "-m", "accountable.seed", *args],
        cwd=BACKEND,
        env=env,
        input=answer,
        capture_output=True,
        text=True,
        timeout=60,
        # The tests check the exit code themselves, with stderr in the message.
        check=False,
    )


def test_the_command_does_nothing_unless_the_answer_is_yes(db_path, engine):
    with engine.begin() as conn:
        conn.execute(
            organizations.insert().values(
                name="Mine", name_key="mine", search_text="mine", created_at=NOW, updated_at=NOW
            )
        )
    for answer in ("no\n", "\n", "y\n", ""):
        result = _run_seed(db_path, answer)
        assert result.returncode == 0, result.stderr
        assert "Nothing changed" in result.stdout
    with engine.connect() as conn:
        assert [r.name for r in conn.execute(select(organizations.c.name))] == ["Mine"]

    result = _run_seed(db_path, "yes\n")
    assert result.returncode == 0, result.stderr
    assert "Done:" in result.stdout
    with engine.connect() as conn:
        names = [r.name for r in conn.execute(select(organizations.c.name))]
    assert "Mine" not in names and "Halden Logistics" in names


def test_the_command_with_yes_flag_skips_the_question(tmp_path):
    db_path = tmp_path / "fresh" / "new.db"
    result = _run_seed(db_path, "", "--yes")
    assert result.returncode == 0, result.stderr
    engine = make_engine(db_path)
    with engine.connect() as conn:
        assert scalar(conn, select(func.count()).select_from(deals)) > 40
    engine.dispose()


def test_it_works_while_another_connection_has_the_database_open(db_path, engine):
    with engine.begin() as conn:
        load_sample_data(conn, TODAY, NOW)
    other = make_engine(db_path)
    with other.connect() as reader:
        before = scalar(reader, select(func.count()).select_from(deals))
        result = _run_seed(db_path, "yes\n")
        assert result.returncode == 0, result.stderr
        assert db_path.exists()
    with other.connect() as reader:
        assert scalar(reader, select(func.count()).select_from(deals)) == before
    other.dispose()


def test_volume_refuses_the_users_database():
    with pytest.raises(volume.RefusedPath):
        volume.check_path(volume.DEFAULT_DB_PATH)
    assert volume.main([str(volume.DEFAULT_DB_PATH)]) == 2


def test_every_description_reads_as_a_sentence(seeded):
    for r in seeded.execute(select(activities.c.description).where(activities.c.description.is_not(None))):
        assert r.description[0].isupper(), r.description


def test_the_seed_puts_the_color_mode_back_to_light(conn):
    """R45: `npm run seed` empties the settings table, so the mode reads as light again."""
    conn.execute(settings.insert().values(key="color_mode", value="dark"))
    load_sample_data(conn, TODAY, NOW)
    assert scalar(conn, select(func.count()).select_from(settings)) == 0
    assert read_setting(conn, "color_mode") == "light"
