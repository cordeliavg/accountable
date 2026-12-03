"""The board: every open deal, plus Won and Lost from the last 90 days, by column (R28, Concern 5)."""

from datetime import timedelta
from typing import Any

from fastapi import APIRouter
from sqlalchemy import and_, or_, select

from accountable import clock
from accountable.api.common import Conn
from accountable.api.deals import DEAL_COLUMNS, DEAL_JOINS, deal_item
from accountable.db import deals
from accountable.rules.stages import CLOSED_STAGES, OPEN_STAGES, STAGES

router = APIRouter(prefix="/api/pipeline", tags=["pipeline"])
CLOSED_WINDOW_DAYS = 90


@router.get("")
def read_pipeline(conn: Conn):
    today = clock.today()
    since = today - timedelta(days=CLOSED_WINDOW_DAYS)
    rows = conn.execute(
        select(*DEAL_COLUMNS)
        .select_from(DEAL_JOINS)
        .where(
            or_(
                deals.c.stage.in_(OPEN_STAGES),
                and_(deals.c.stage.in_(CLOSED_STAGES), deals.c.close_date >= since),
            )
        )
        .order_by(deals.c.position, deals.c.id)
    ).all()
    cards: dict[str, list] = {s.key: [] for s in STAGES}
    weighted: dict[str, int] = {s.key: 0 for s in STAGES}
    for row in rows:
        cards[row.stage].append(deal_item(row, today))
        weighted[row.stage] += row.value_cents * row.probability
    columns: list[dict[str, Any]] = [
        {
            "stage": s.key,
            "name": s.name,
            "probability": s.probability,
            "closed": s.closed,
            "count": len(cards[s.key]),
            "value_cents": sum(c["value_cents"] for c in cards[s.key]),
            "expected_cents": (weighted[s.key] + 50) // 100,
            "deals": cards[s.key],
        }
        for s in STAGES
    ]
    open_columns = [c for c in columns if not c["closed"]]
    return {
        "columns": columns,
        "open": {
            "count": sum(c["count"] for c in open_columns),
            "value_cents": sum(c["value_cents"] for c in open_columns),
            "expected_cents": (sum(weighted[k] for k in OPEN_STAGES) + 50) // 100,
        },
        "closed_since": since.isoformat(),
    }
