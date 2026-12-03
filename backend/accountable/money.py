"""Dollars and cents. The database and the API use whole cents."""

from decimal import Decimal, InvalidOperation


class MoneyError(ValueError):
    pass


def to_cents(dollars: str | int | float | Decimal) -> int:
    """Converts dollars to whole cents. Refuses negatives and more than two decimal places."""
    try:
        amount = Decimal(str(dollars).strip().replace(",", ""))
    except InvalidOperation as exc:
        raise MoneyError("Enter an amount in dollars, such as 1250.50") from exc
    if not amount.is_finite():
        raise MoneyError("Enter an amount in dollars, such as 1250.50")
    if amount < 0:
        raise MoneyError("The value can't be below 0")
    cents = amount * 100
    if cents != cents.to_integral_value():
        raise MoneyError("Use at most two decimal places")
    return int(cents)


def to_dollars(cents: int) -> Decimal:
    return (Decimal(cents) / 100).quantize(Decimal("0.01"))


def expected_cents(value_cents: int, probability: int) -> int:
    """Value times probability, rounded half up to whole cents."""
    return (value_cents * probability + 50) // 100
