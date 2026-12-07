"""Today's date and the current time.

"Today" belongs to the signed-in person: it's worked out in the time zone their browser
sends with each request (R56), held here for the length of the request. Without one, or
with one Python doesn't know, it's UTC. The server's own time zone is never used, since
Render's is UTC. Times are stored in UTC.

Tests replace `today` and `now` so dates and "late" checks are fixed. Always call them as
`clock.today()` and `clock.now()` so the replacement takes effect.
"""

from collections.abc import Generator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, date, datetime, time, tzinfo
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_zone: ContextVar[tzinfo] = ContextVar("accountable_time_zone", default=UTC)


def zone_named(name: str | None) -> tzinfo:
    """The time zone with this IANA name, such as "America/Mexico_City", or UTC."""
    if not name:
        return UTC
    try:
        return ZoneInfo(name.strip())
    except (ZoneInfoNotFoundError, ValueError):
        return UTC


@contextmanager
def time_zone(name: str | None) -> Generator[None]:
    """Works out "today" in the time zone with this name until the block ends."""
    with zone(zone_named(name)):
        yield


@contextmanager
def zone(value: tzinfo) -> Generator[None]:
    token = _zone.set(value)
    try:
        yield
    finally:
        _zone.reset(token)


def computer_zone() -> tzinfo:
    """This computer's own time zone, for work no person's request asks for, such as `npm run
    seed` and the first start. On Render it's UTC."""
    return datetime.now().astimezone().tzinfo or UTC


def current_zone() -> tzinfo:
    return _zone.get()


def today() -> date:
    return datetime.now(_zone.get()).date()


def now() -> datetime:
    """The current time in UTC, without tzinfo, as stored in the database."""
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc(value: datetime | None) -> datetime | None:
    """A time from the API, as stored: UTC without tzinfo. A time with no offset is taken as UTC."""
    if value is None or value.tzinfo is None:
        return value
    return value.astimezone(UTC).replace(tzinfo=None)


def start_of_day_utc(day: date) -> datetime:
    """Midnight at the start of `day` in the person's time zone, as a stored (UTC) time."""
    return datetime.combine(day, time.min, tzinfo=_zone.get()).astimezone(UTC).replace(tzinfo=None)
