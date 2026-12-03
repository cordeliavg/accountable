"""Today's date and the current time.

"Today" is the computer's own date, in its own time zone. Times are stored in UTC.
Tests replace these two functions so dates and "late" checks are fixed.
Always call them as `clock.today()` and `clock.now()` so the replacement takes effect.
"""

from datetime import date, datetime, time, timezone


def today() -> date:
    return datetime.now().astimezone().date()


def now() -> datetime:
    """The current time in UTC, without tzinfo, as stored in the database."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_utc(value: datetime | None) -> datetime | None:
    """A time from the API, as stored: UTC without tzinfo. A time with no offset is taken as UTC."""
    if value is None or value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


def start_of_day_utc(day: date) -> datetime:
    """Midnight at the start of `day` in the computer's time zone, as a stored (UTC) time."""
    return datetime.combine(day, time.min).astimezone().astimezone(timezone.utc).replace(tzinfo=None)
