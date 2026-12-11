"""The open deals as the cash flow's likely deals (Y13, here R154), from this app's deals: each one's expected revenue, expected on
its close date plus the payment terms. They're shown apart from the forecast, never in it (Y14)."""

from datetime import date, timedelta

from sqlalchemy import Connection, Row, select

from accountable.cash import Cash, Item
from accountable.db import deals, organizations
from accountable.money import expected_cents
from accountable.rules.stages import OPEN_STAGES


def _pays_on(close_date: date, terms: timedelta) -> date:
    """Its close date plus the payment terms. The CRM saves any date, and one near enough the end of
    the calendar would go past its last day, so that's kept as the last day, long after the
    forecast, which leaves it out (Y13)."""
    return close_date + terms if close_date <= date.max - terms else date.max


def _expected(conn: Connection, settings: Row) -> list[Item]:
    terms = timedelta(days=settings.payment_terms_days)
    rows = conn.execute(
        select(
            deals.c.id,
            deals.c.name,
            organizations.c.name.label("organization"),
            deals.c.close_date,
            deals.c.value_cents,
            deals.c.probability,
        )
        .outerjoin(organizations, organizations.c.id == deals.c.organization_id)
        # This app's CRM, unlike the course's, saves an open deal with no close date: it has no day to be
        # expected on, so it's left out, as one past the forecast is (R154).
        .where(deals.c.stage.in_(OPEN_STAGES), deals.c.close_date.is_not(None))
    ).all()
    return [
        Item(
            id=row.id,
            name=row.name,
            organization=row.organization,
            due_on=row.close_date,
            pays_on=_pays_on(row.close_date, terms),
            # This app's expected revenue, to the cent, rounded deal by deal (R154).
            cents=expected_cents(row.value_cents, row.probability),
        )
        for row in rows
    ]


CASH = Cash(flow="likely", moved=None, expected=_expected)
