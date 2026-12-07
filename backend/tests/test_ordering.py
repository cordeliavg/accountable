"""R29, Risk 17: card order within a column."""

from conftest import make_deal, make_org
from helpers import column_ids, deal

from accountable.rules import stages


def _column(conn, stage, count):
    org = make_org(conn)
    ids = [make_deal(conn, name=f"{stage} {i}", organization_id=org, stage=stage) for i in range(count)]
    return list(reversed(ids))  # each new deal goes on top, so the last made is first


def test_drop_between_two_cards(conn):
    a, b, c = _column(conn, "new", 3)
    stages.move_deal(conn, c, "new", before_id=a, after_id=b, by=None)
    assert column_ids(conn, "new") == [a, c, b]


def test_drop_at_the_top(conn):
    a, b, c = _column(conn, "new", 3)
    stages.move_deal(conn, c, "new", before_id=None, after_id=a, by=None)
    assert column_ids(conn, "new") == [c, a, b]


def test_drop_at_the_bottom(conn):
    a, b, c = _column(conn, "new", 3)
    stages.move_deal(conn, a, "new", before_id=c, after_id=None, by=None)
    assert column_ids(conn, "new") == [b, c, a]


def test_drop_into_an_empty_column(conn):
    [a] = _column(conn, "new", 1)
    stages.move_deal(conn, a, "proposal", by=None)
    assert column_ids(conn, "proposal") == [a]
    assert column_ids(conn, "new") == []


def test_move_to_another_column_at_a_given_place(conn):
    x, y = _column(conn, "qualified", 2)
    [moving] = _column(conn, "new", 1)
    stages.move_deal(conn, moving, "qualified", before_id=x, after_id=y, by=None)
    assert column_ids(conn, "qualified") == [x, moving, y]
    assert deal(conn, moving)["stage"] == "qualified"


def test_sixty_drops_into_one_spot_keep_their_order(conn, monkeypatch):
    from accountable.rules import ordering

    renumbers = []
    real_renumber = ordering.renumber
    monkeypatch.setattr(ordering, "renumber", lambda *a, **k: (renumbers.append(1), real_renumber(*a, **k)))
    a, b = _column(conn, "proposal", 2)
    org = make_org(conn, "Drops")
    expected_middle = []
    # Each new card is dropped just below `a`, so the newest sits nearest the top.
    for i in range(60):
        new_id = make_deal(conn, name=f"drop {i}", organization_id=org, stage="new")
        stages.move_deal(conn, new_id, "proposal", before_id=a, after_id=None, by=None)
        expected_middle.insert(0, new_id)
    assert column_ids(conn, "proposal") == [a, *expected_middle, b]
    positions = [deal(conn, i)["position"] for i in column_ids(conn, "proposal")]
    assert len(set(positions)) == len(positions)
    assert renumbers, "the gaps should have become small enough to renumber the column"


def test_a_card_must_drop_next_to_a_card_in_that_column(conn):
    import pytest

    from accountable.errors import ValidationFailed

    a, _ = _column(conn, "new", 2)
    [other] = _column(conn, "lost", 1)
    with pytest.raises(ValidationFailed):
        stages.move_deal(conn, a, "new", before_id=other, by=None)
