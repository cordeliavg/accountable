"""Every dashboard figure (R36-R39, Concern 6, Risks 1 and 13).

Ranges: "Last N months" is the N calendar months ending with this month; "This year"
runs from January to this month. The previous period is the same number of months
just before. A figure that can't be worked out (a division by zero) is None.
"""

from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from accountable import clock
from accountable.db import activities, deals
from accountable.rules import timeline
from accountable.rules.stages import BY_KEY, OPEN_STAGES, ORDER

RANGES = ("3m", "6m", "12m", "ytd")
DEFAULT_RANGE = "6m"


def _shift(year: int, month: int, delta: int) -> tuple[int, int]:
    index = year * 12 + (month - 1) + delta
    return index // 12, index % 12 + 1


def range_months(range_key: str, today: date) -> list[tuple[int, int]]:
    if range_key not in RANGES:
        raise ValueError(f"Unknown range {range_key}")
    count = today.month if range_key == "ytd" else int(range_key[:-1])
    return [_shift(today.year, today.month, -i) for i in reversed(range(count))]


def _bounds(months: list[tuple[int, int]]) -> tuple[date, date]:
    (y1, m1), (y2, m2) = months[0], months[-1]
    return date(y1, m1, 1), date(y2, m2, monthrange(y2, m2)[1])


def _ratio(part: int, whole: int) -> float | None:
    return round(part / whole, 4) if whole else None


def _closed_figures(conn: Connection, start: date, end: date) -> dict[str, Any]:
    rows = conn.execute(
        select(deals.c.stage, func.count(), func.coalesce(func.sum(deals.c.value_cents), 0))
        .where(deals.c.stage.in_(("won", "lost")), deals.c.close_date >= start, deals.c.close_date <= end)
        .group_by(deals.c.stage)
    ).all()
    by_stage = {stage: (count, total) for stage, count, total in rows}
    won, revenue = by_stage.get("won", (0, 0))
    lost, _ = by_stage.get("lost", (0, 0))
    return {"won": won, "lost": lost, "revenue": revenue, "win_rate": _ratio(won, won + lost)}


def _monthly(conn: Connection, months: list[tuple[int, int]]) -> list[dict[str, Any]]:
    start, end = _bounds(months)
    series = {f"{y:04d}-{m:02d}": {"revenue_won_cents": 0, "won": 0, "lost": 0} for y, m in months}
    rows = conn.execute(
        select(deals.c.stage, deals.c.close_date, deals.c.value_cents).where(
            deals.c.stage.in_(("won", "lost")), deals.c.close_date >= start, deals.c.close_date <= end
        )
    )
    for stage, close_date, value in rows:
        month = series[close_date.strftime("%Y-%m")]
        month[stage] += 1
        if stage == "won":
            month["revenue_won_cents"] += value
    return [{"month": key, **values} for key, values in series.items()]


def _furthest_open(current_stage: str, history: list[dict[str, Any]]) -> int | None:
    """The order of the furthest open stage a deal reached (Risk 1).

    A won deal passed every open stage. Otherwise it is the furthest open stage in its
    history, which starts from the stage it was created in.
    """
    if current_stage == "won":
        return ORDER["negotiation"]
    visited = {current_stage}
    for details in history:
        visited.update(s for s in (details.get("from"), details.get("to")) if s)
    if "won" in visited:  # won once, then reopened or lost
        return ORDER["negotiation"]
    open_orders = [ORDER[s] for s in visited if s in OPEN_STAGES]
    return max(open_orders) if open_orders else None


def funnel(conn: Connection, start: date, end: date) -> list[dict[str, Any]]:
    """The value of the deals created in the range that reached each stage (Concern 6).

    A deal counts at every open stage up to the furthest it reached, so the funnel
    always narrows. Won counts only deals that are won now.
    """
    # created_at is stored in UTC, and the range is in the person's own days (R56).
    created = conn.execute(
        select(deals.c.id, deals.c.stage, deals.c.value_cents).where(
            deals.c.created_at >= clock.start_of_day_utc(start),
            deals.c.created_at < clock.start_of_day_utc(end + timedelta(days=1)),
        )
    ).all()
    history: dict[int, list[dict[str, Any]]] = defaultdict(list)
    if created:
        ids = [d.id for d in created]
        for chunk_start in range(0, len(ids), 900):
            chunk = ids[chunk_start : chunk_start + 900]
            for deal_id, details in conn.execute(
                select(activities.c.deal_id, activities.c.details).where(
                    activities.c.kind == "stage_change", activities.c.deal_id.in_(chunk)
                )
            ):
                history[deal_id].append(details or {})

    steps = {key: {"count": 0, "value_cents": 0} for key in (*OPEN_STAGES, "won")}
    for d in created:
        furthest = _furthest_open(d.stage, history[d.id])
        if furthest is not None:
            for key in OPEN_STAGES:
                if ORDER[key] <= furthest:
                    steps[key]["count"] += 1
                    steps[key]["value_cents"] += d.value_cents
        if d.stage == "won":
            steps["won"]["count"] += 1
            steps["won"]["value_cents"] += d.value_cents

    result = []
    previous = None
    for key, values in steps.items():
        carried = None if previous is None else _ratio(values["value_cents"], previous["value_cents"])
        result.append({"stage": key, **values, "carried_on": carried})
        previous = values
    return result


def pipeline(conn: Connection) -> dict[str, Any]:
    """The open pipeline now, whatever the range (R38)."""
    rows = conn.execute(
        select(
            deals.c.stage,
            func.count(),
            func.coalesce(func.sum(deals.c.value_cents), 0),
            func.coalesce(func.sum(deals.c.value_cents * deals.c.probability), 0),
        )
        .where(deals.c.stage.in_(OPEN_STAGES))
        .group_by(deals.c.stage)
    ).all()
    found = {stage: (count, value, weighted) for stage, count, value, weighted in rows}
    stages_out: list[dict[str, Any]] = []
    for key in OPEN_STAGES:
        count, value, weighted = found.get(key, (0, 0, 0))
        stages_out.append(
            {
                "stage": key,
                "count": count,
                "value_cents": value,
                "expected_cents": (weighted + 50) // 100,
                "probability": BY_KEY[key].probability,
            }
        )
    total_weighted = sum(w for _, _, w in found.values())
    return {
        "stages": stages_out,
        "count": sum(s["count"] for s in stages_out),
        "value_cents": sum(s["value_cents"] for s in stages_out),
        "expected_cents": (total_weighted + 50) // 100,
    }


def dashboard(conn: Connection, range_key: str, today: date) -> dict[str, Any]:
    months = range_months(range_key, today)
    start, end = _bounds(months)
    previous_months = [_shift(*months[0], -i) for i in reversed(range(1, len(months) + 1))]
    p_start, p_end = _bounds(previous_months)

    now = _closed_figures(conn, start, end)
    before = _closed_figures(conn, p_start, p_end)
    revenue_change = round((now["revenue"] - before["revenue"]) / before["revenue"], 4) if before["revenue"] else None
    win_rate_change = (
        round((now["win_rate"] - before["win_rate"]) * 100, 1)
        if now["win_rate"] is not None and before["win_rate"] is not None
        else None
    )
    return {
        "range": range_key,
        "start": start.isoformat(),
        "end": end.isoformat(),
        "today": today.isoformat(),
        "revenue_won_cents": now["revenue"],
        "previous_revenue_won_cents": before["revenue"],
        "revenue_change": revenue_change,
        "deals_won": now["won"],
        "previous_deals_won": before["won"],
        "deals_won_change": now["won"] - before["won"],
        "deals_lost": now["lost"],
        "win_rate": now["win_rate"],
        "previous_win_rate": before["win_rate"],
        "win_rate_change_points": win_rate_change,
        "months": _monthly(conn, months),
        "funnel": funnel(conn, start, end),
        "pipeline": pipeline(conn),
        "follow_ups": timeline.follow_ups(conn, today),
        "recent_activity": timeline.recent_activity(conn, 10),
    }
