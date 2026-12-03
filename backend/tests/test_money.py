"""R14, Risk 18: money is whole cents."""

from decimal import Decimal

import pytest

from accountable.money import MoneyError, expected_cents, to_cents, to_dollars


@pytest.mark.parametrize(
    "dollars, cents",
    [
        ("0", 0),
        ("12", 1200),
        ("12.5", 1250),
        ("1234567.50", 123456750),
        (0.1 + 0.2 - 0.30000000000000004, 0),
        ("1,250.05", 125005),
    ],
)
def test_dollars_to_cents(dollars, cents):
    assert to_cents(dollars) == cents


def test_cents_to_dollars():
    assert to_dollars(123456750) == Decimal("1234567.50")
    assert to_dollars(5) == Decimal("0.05")


@pytest.mark.parametrize("bad", ["12.345", "-1", "abc", "NaN", ""])
def test_refuses_bad_amounts(bad):
    with pytest.raises(MoneyError):
        to_cents(bad)


def test_expected_revenue_rounds_to_whole_cents():
    assert expected_cents(100_000, 25) == 25_000
    assert expected_cents(1, 50) == 1  # half a cent rounds up
    assert expected_cents(333, 10) == 33
