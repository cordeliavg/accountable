"""Card positions on the pipeline board.

Cards are ordered by `position`, smallest at the top. A card dropped between two
others takes the halfway point. When a gap gets too small, the column is
renumbered in the same transaction (Risk 17).
"""

from sqlalchemy import select
from sqlalchemy.engine import Connection

from accountable.db import deals
from accountable.errors import ValidationFailed

MIN_GAP = 1e-6


def _column(conn: Connection, stage: str, exclude_id: int | None):
    query = select(deals.c.id, deals.c.position).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    return conn.execute(query.order_by(deals.c.position, deals.c.id)).all()


def top_position(conn: Connection, stage: str, exclude_id: int | None = None) -> float:
    """A position above every card in the column."""
    rows = _column(conn, stage, exclude_id)
    return rows[0].position - 1.0 if rows else 0.0


def renumber(conn: Connection, stage: str, exclude_id: int | None = None) -> None:
    """Spreads the column out to 0, 1, 2, ... keeping its order."""
    for index, row in enumerate(_column(conn, stage, exclude_id)):
        conn.execute(deals.update().where(deals.c.id == row.id).values(position=float(index)))


def drop_position(
    conn: Connection, stage: str, deal_id: int, before_id: int | None, after_id: int | None
) -> float:
    """The position for `deal_id` dropped into `stage`.

    `before_id` is the card that will sit just above it and `after_id` the card just
    below. Either may be None: both None means the top of the column. When both are
    given, `before_id` decides and the card below it is read from the database.
    """
    for _attempt in range(2):
        rows = _column(conn, stage, deal_id)
        ids = [r.id for r in rows]
        if before_id is not None:
            if before_id not in ids:
                raise ValidationFailed({"before_id": "That card isn't in this column"})
            i = ids.index(before_id)
            lo = rows[i].position
            hi = rows[i + 1].position if i + 1 < len(rows) else None
        elif after_id is not None:
            if after_id not in ids:
                raise ValidationFailed({"after_id": "That card isn't in this column"})
            i = ids.index(after_id)
            hi = rows[i].position
            lo = rows[i - 1].position if i > 0 else None
        else:
            lo, hi = None, (rows[0].position if rows else None)

        if lo is None and hi is None:
            return 0.0
        if lo is None:
            return hi - 1.0
        if hi is None:
            return lo + 1.0
        if hi - lo >= MIN_GAP * 2:
            return (lo + hi) / 2
        # The gap is too small to halve: spread the column out and try again.
        renumber(conn, stage, deal_id)
    raise RuntimeError("Could not place the card")  # pragma: no cover
