"""Money, dates and percents as the app writes them (R40), so the model never converts figures."""

from datetime import date
from decimal import Decimal

MISSING = "–"


def money(cents: int | None) -> str:
    """ "$1,234,567.50" """
    if cents is None:
        return MISSING
    return f"${Decimal(cents) / 100:,.2f}"


def day(value: date | str | None) -> str:
    """ "Dec 2, 2026" """
    if not value:
        return MISSING
    if isinstance(value, str):
        try:
            value = date.fromisoformat(value[:10])
        except ValueError:
            return value
    return f"{value:%b} {value.day}, {value.year}"


def day_range(start: date | str | None, end: date | str | None) -> str:
    """ "Dec 1 – Dec 31, 2026", or with both years when they differ."""
    if not start:
        return f"until {day(end)}"
    if not end:
        return f"from {day(start)}"
    first, last = day(start), day(end)
    if first[-4:] == last[-4:]:
        first = first[:-6]
    return f"{first} – {last}"


def percent(value: float | None) -> str:
    """25 gives "25%"."""
    return MISSING if value is None else f"{round(value)}%"


def ratio(value: float | None) -> str:
    """0.25 gives "25%"."""
    return MISSING if value is None else f"{round(value * 100)}%"


def count(number: int, noun: str) -> str:
    """ "1 deal", "6 deals" """
    return f"{number:,} {noun}" if number == 1 else f"{number:,} {noun}s"
