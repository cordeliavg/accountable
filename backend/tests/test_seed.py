"""R2, R4, spec section 7, Risk 12: the sample data and `npm run seed`."""

import itertools
import os
import subprocess
import sys
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

import pytest
from conftest import NOW, SUPABASE_URL, TODAY, settings_for, signed_in_client, sqlite_url
from sqlalchemy import func, select, update

from accountable.bills.tables import bills
from accountable.books.tables import journal_entries
from accountable.company.tables import company_settings
from accountable.db import activities, contacts, deals, make_engine, organizations, user_settings, users
from accountable.invoices.tables import invoice_lines, invoices
from accountable.products.tables import products
from accountable.quotes.tables import quotes
from accountable.rules.dashboard import range_months
from accountable.search import fold
from accountable.seed import volume
from accountable.seed.__main__ import main as seed_main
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
    # The CRM's 16, and the six suppliers the sample bills come from (docs/specs/sample-data.md).
    assert 20 <= counts["organizations"] <= 22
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


POSTGRES_URL = "postgresql://postgres.testproject:not-a-password@127.0.0.1:9/postgres"


@pytest.fixture
def seed_env(monkeypatch):
    """Runs `npm run seed` in this process with a database URL and a typed answer."""

    def run(database_url, answer, *args):
        monkeypatch.setenv("DATABASE_URL", database_url)
        monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
        monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
        monkeypatch.setattr("builtins.input", lambda _prompt: answer)
        return seed_main(list(args))

    return run


def _add_mine(engine):
    with engine.begin() as conn:
        conn.execute(
            organizations.insert().values(
                name="Mine", name_key="mine", search_text="mine", created_at=NOW, updated_at=NOW
            )
        )


def _names(engine):
    with engine.connect() as conn:
        return [r.name for r in conn.execute(select(organizations.c.name))]


def test_the_command_does_nothing_unless_the_answer_is_yes(db_path, engine, seed_env, capsys):
    _add_mine(engine)
    for answer in ("no", "", "y", "testproject"):
        assert seed_env(sqlite_url(db_path), answer) == 0
        assert "Nothing changed" in capsys.readouterr().out
    assert _names(engine) == ["Mine"]

    assert seed_env(sqlite_url(db_path), "yes") == 0
    output = capsys.readouterr().out
    assert str(db_path) in output and "Done:" in output
    names = _names(engine)
    assert "Mine" not in names and "Halden Logistics" in names


def test_on_supabase_it_asks_for_the_project_ref_not_yes(seed_env, capsys, monkeypatch):
    """R4: no connection is made, since every wrong answer stops before one."""
    prompts = []
    monkeypatch.setattr("builtins.input", lambda prompt: prompts.append(prompt) or "yes")
    monkeypatch.setenv("DATABASE_URL", POSTGRES_URL)
    monkeypatch.setenv("SUPABASE_URL", SUPABASE_URL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    assert seed_main([]) == 0
    output = capsys.readouterr().out
    assert "the Supabase project testproject" in output and "Nothing changed" in output
    assert prompts == ["Type the project's ref, testproject, to continue: "]


def test_the_yes_flag_is_refused_on_supabase(seed_env, capsys):
    assert seed_env(POSTGRES_URL, "", "--yes") == 2
    assert "only on a SQLite database" in capsys.readouterr().err


def test_the_command_names_a_missing_setting(monkeypatch, capsys):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert seed_main(["--yes"]) == 1
    assert "Accountable needs DATABASE_URL in .env. See .env.example." in capsys.readouterr().err


def test_the_command_with_yes_flag_skips_the_question(tmp_path):
    """Run as `npm run seed` runs it, in a process of its own."""
    db_path = tmp_path / "fresh" / "new.db"
    env = {
        **os.environ,
        "DATABASE_URL": sqlite_url(db_path),
        "SUPABASE_URL": SUPABASE_URL,
        "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test",
    }
    result = subprocess.run(
        [sys.executable, "-m", "accountable.seed", "--yes"],
        cwd=BACKEND,
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    engine = make_engine(sqlite_url(db_path))
    with engine.connect() as conn:
        assert scalar(conn, select(func.count()).select_from(deals)) > 40
    engine.dispose()


def test_it_works_while_another_connection_has_the_database_open(db_path, engine, seed_env):
    with engine.begin() as conn:
        load_sample_data(conn, TODAY, NOW)
    other = make_engine(sqlite_url(db_path))
    with other.connect() as reader:
        before = scalar(reader, select(func.count()).select_from(deals))
        assert seed_env(sqlite_url(db_path), "yes") == 0
        assert db_path.exists()
    with other.connect() as reader:
        assert scalar(reader, select(func.count()).select_from(deals)) == before
    other.dispose()


def test_volume_refuses_the_apps_own_databases(tmp_path, monkeypatch):
    with pytest.raises(volume.RefusedPath):
        volume.check_path(volume.OLD_LOCAL_DB)
    assert volume.main([str(volume.OLD_LOCAL_DB)]) == 2
    offline = tmp_path / "offline.db"
    monkeypatch.setenv("DATABASE_URL", sqlite_url(offline))
    with pytest.raises(volume.RefusedPath):
        volume.check_path(offline)


def test_volume_fills_a_file_that_already_has_quotes_again(seeded):
    volume.fill(seeded, TODAY, NOW)
    assert scalar(seeded, select(func.count()).select_from(quotes)) == 0
    assert scalar(seeded, select(func.count()).select_from(deals)) == volume.DEALS


def test_every_description_reads_as_a_sentence(seeded):
    for r in seeded.execute(select(activities.c.description).where(activities.c.description.is_not(None))):
        assert r.description[0].isupper(), r.description


def test_the_seed_keeps_people_and_their_settings(conn):
    """R4, R51: the records go back to the sample data; people and their choices stay."""
    conn.execute(users.insert().values(id="u1", email="ana@example.com", created_at=NOW, updated_at=NOW))
    conn.execute(user_settings.insert().values(user_id="u1", key="theme", value="dark"))
    load_sample_data(conn, TODAY, NOW)
    assert scalar(conn, select(func.count()).select_from(users)) == 1
    assert conn.execute(select(user_settings.c.value)).scalar_one() == "dark"


def test_sample_records_have_no_person(seeded):
    """R49: the sample data shows "Sample data", not a person."""
    for table in (organizations, contacts, deals, activities):
        rows = seeded.execute(select(table.c.created_by, table.c.updated_by)).all()
        assert rows and all(r.created_by is None and r.updated_by is None for r in rows)


def test_the_price_list_has_twelve_products_two_of_them_archived(seeded):
    rows = seeded.execute(select(products).order_by(products.c.id)).all()
    assert len(rows) == 12
    assert sorted(r.name for r in rows if not r.active) == ["Label printer", "Phone system starter pack"]
    assert min(r.unit_price_cents for r in rows) == 4950 and max(r.unit_price_cents for r in rows) == 960000
    assert sum(r.description is None for r in rows) == 1
    assert sum("\n" in (r.description or "") for r in rows) == 1
    added_on = [r.created_at.date() for r in rows]
    assert len(set(added_on)) == 12 and TODAY - timedelta(days=305) <= min(added_on) and max(added_on) < TODAY
    assert all(r.search_name == fold(r.name) for r in rows)


def test_the_sample_products_have_no_person(seeded):
    """R49: they show "Sample data", like the rest; no made-up person is added to users."""
    rows = seeded.execute(select(products.c.created_by, products.c.updated_by)).all()
    assert all(r.created_by is None and r.updated_by is None for r in rows)
    assert scalar(seeded, select(func.count()).select_from(users)) == 0


def test_putting_the_sample_data_back_replaces_the_products(seeded):
    seeded.execute(products.update().values(name="Renamed", name_key="renamed-" + products.c.name_key))
    counts = load_sample_data(seeded, TODAY, NOW)
    assert counts["products"] == 12
    assert scalar(seeded, select(func.count()).select_from(products).where(products.c.name == "Renamed")) == 0


# The sample quotes (R79, R97, docs/specs/sample-data.md)


def sample_quotes(conn):
    return conn.execute(select(quotes).order_by(quotes.c.id)).all()


def test_the_sample_quotes_are_numbered_from_qt_0001_in_the_order_they_were_made(seeded):
    rows = sample_quotes(seeded)
    assert [row.number for row in rows] == [f"QT-{number:04d}" for number in range(1, len(rows) + 1)]
    assert [row.created_at for row in rows] == sorted(row.created_at for row in rows)
    assert {row.status for row in rows} == {"draft", "sent", "accepted", "declined"}


def test_the_sample_quotes_have_no_person(seeded):
    rows = seeded.execute(select(quotes.c.created_by, quotes.c.updated_by)).all()
    assert rows and set(rows) == {(None, None)}


def test_each_accepted_sample_quote_is_worth_its_won_deal_to_the_cent(seeded):
    accepted = seeded.execute(
        select(quotes.c.subtotal_cents, deals.c.value_cents, deals.c.stage)
        .join(deals, quotes.c.deal_id == deals.c.id)
        .where(quotes.c.status == "accepted")
    ).all()
    assert accepted and all(stage == "won" and subtotal == value for subtotal, value, stage in accepted)


def test_the_sample_quotes_sit_on_open_deals_from_proposal_on_and_recent_wins(seeded):
    stages = seeded.execute(select(quotes.c.status, deals.c.stage).join(deals, quotes.c.deal_id == deals.c.id)).all()
    assert {stage for status, stage in stages if status != "accepted"} == {"proposal", "negotiation"}
    assert all(quote_date <= TODAY for quote_date in seeded.execute(select(quotes.c.quote_date)).scalars())


def test_the_seed_keeps_the_company_settings_and_its_sent_quotes_carry_them(conn):
    conn.execute(company_settings.update().values(company_name="The team's own company"))
    load_sample_data(conn, TODAY, NOW)
    assert scalar(conn, select(company_settings.c.company_name)) == "The team's own company"
    sent = conn.execute(select(quotes.c.company_name).where(quotes.c.status == "sent")).scalars().all()
    assert sent and set(sent) == {"The team's own company"}


def test_putting_the_sample_data_back_numbers_the_quotes_from_1_again(seeded):
    first = [row.number for row in sample_quotes(seeded)]
    counts = load_sample_data(seeded, TODAY, NOW)
    assert [row.number for row in sample_quotes(seeded)] == first
    assert counts["quotes"] == len(first)


def test_a_new_database_starts_with_the_made_up_company(tmp_path):
    with signed_in_client(settings_for(tmp_path / "new.db")) as client:
        company = client.get("/api/company").json()
        sent = next(row for row in client.get("/api/quotes").json() if row["status"] == "sent")
        on_quote = client.get(f"/api/quotes/{sent['id']}").json()["company"]["name"]
    assert (company["company_name"], company["invoice_design"], company["updated_by"]) == (
        "Plainsong Systems",
        "banner",
        None,
    )
    assert company["logo"] == {"media_type": "image/png", "width": 600, "height": 200}
    assert on_quote == "Plainsong Systems"


def test_the_test_reset_puts_the_made_up_company_back(seeded_client):
    seeded_client.patch("/api/company", json={"company_name": "Changed by a test", "invoice_design": "ledger"})
    seeded_client.post("/api/test/reset")
    company = seeded_client.get("/api/company").json()
    assert (company["company_name"], company["invoice_design"]) == ("Plainsong Systems", "banner")


# The sample invoices and the books (docs/specs/sample-data.md, R125)


def test_the_sample_invoices_are_numbered_from_inv_0001_in_the_order_they_were_issued(seeded):
    rows = seeded.execute(
        select(invoices.c.number, invoices.c.issue_date).where(invoices.c.number.is_not(None)).order_by(invoices.c.id)
    ).all()
    assert rows, "no issued sample invoices"
    by_number = sorted(rows, key=lambda row: row.number)
    assert by_number[0].number == "INV-0001"
    assert [row.issue_date for row in by_number] == sorted(row.issue_date for row in rows)


def test_each_sample_invoice_is_worth_its_won_deal_and_has_no_person(seeded):
    rows = seeded.execute(
        select(invoices.c.id, invoices.c.created_by, invoices.c.issued_by, deals.c.value_cents, deals.c.stage)
        .join(deals, deals.c.id == invoices.c.deal_id)
        .where(invoices.c.status != "void")
    ).all()
    for row in rows:
        lines = seeded.execute(
            select(func.sum(invoice_lines.c.quantity * invoice_lines.c.unit_price_cents)).where(
                invoice_lines.c.invoice_id == row.id
            )
        ).scalar_one()
        assert (row.stage, lines, row.created_by, row.issued_by) == ("won", row.value_cents, None, None)


def test_a_won_deals_accepted_quote_is_linked_to_its_invoice(seeded):
    accepted = seeded.execute(select(quotes.c.id, quotes.c.deal_id).where(quotes.c.status == "accepted")).all()
    linked = dict(
        seeded.execute(select(invoices.c.quote_id, invoices.c.deal_id).where(invoices.c.quote_id.is_not(None))).all()
    )
    assert accepted and {quote.id: quote.deal_id for quote in accepted} == linked


def test_the_seed_posts_the_kept_opening_balance_again_and_nothing_else_for_it(conn):
    conn.execute(update(company_settings).values(opening_balance_cents=250_000, opening_balance_on=date(2026, 1, 1)))
    for _ in range(2):
        load_sample_data(conn, TODAY, NOW)
    opening = conn.execute(
        select(journal_entries.c.entry_date, journal_entries.c.event).where(journal_entries.c.kind == "opening_balance")
    ).all()
    assert opening == [(date(2026, 1, 1), "opening_balance_set")]


def test_the_sample_bills_have_no_person_and_each_supplier_numbers_its_own(seeded):
    rows = seeded.execute(select(bills.c.organization_id, bills.c.bill_number_key, bills.c.created_by)).all()
    assert len(rows) > 50
    assert {row.created_by for row in rows} == {None}
    assert len({(row.organization_id, row.bill_number_key) for row in rows}) == len(rows)


def test_the_four_customers_that_send_bills_were_already_held_by_their_invoices(seeded):
    """So no organization the delete tests use becomes held (docs/changes/bills/intent.md, decision 2)."""
    suppliers = set(seeded.execute(select(bills.c.organization_id)).scalars())
    customers = {
        name
        for name, organization_id in seeded.execute(select(organizations.c.name, organizations.c.id))
        if organization_id in suppliers
        and seeded.execute(
            select(func.count()).select_from(contacts).where(contacts.c.organization_id == organization_id)
        ).scalar_one()
    }
    billed = set(
        seeded.execute(select(invoices.c.organization_id).where(invoices.c.organization_id.is_not(None))).scalars()
    )
    held_names = {
        name
        for name, organization_id in seeded.execute(select(organizations.c.name, organizations.c.id))
        if organization_id in billed
    }
    assert customers == {"Sundial Analytics", "Ferrous Works", "Granite & Vale Legal", "Alder & Finch Advisory"}
    assert customers <= held_names


# Days 1 to 18 of a month after a 31-day one and of one after a 30-day one. Later, fewer than two
# of last month's wins are under 30 days old, and this month's one win is the draft, so Issued
# and Part paid can't both have one: see docs/specs/sample-data.md.
EVERY_STATUS_DAYS = [date(2026, 11, day) for day in range(1, 19)] + [date(2026, 12, day) for day in range(1, 19)]


@pytest.mark.parametrize("today", EVERY_STATUS_DAYS, ids=str)
def test_the_sample_invoices_show_every_status(client, fixed_clock, today):
    """R114's filter has something under each status whatever day the sample is loaded on."""
    from datetime import datetime

    fixed_clock.today, fixed_clock.now = today, datetime.combine(today, datetime.min.time()) + timedelta(hours=15)
    assert client.post("/api/test/reset").status_code == 200
    shown = Counter(row["shows_as"] for row in client.get("/api/invoices").json())
    assert set(shown) == {"draft", "issued", "part_paid", "overdue", "paid", "void"}, shown
