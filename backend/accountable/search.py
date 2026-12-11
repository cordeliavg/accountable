"""Accent- and case-free text for searching and sorting."""

import unicodedata
from collections.abc import Callable
from typing import Annotated

from fastapi import Query
from pydantic import AfterValidator
from sqlalchemy import ColumnElement, Text, func


def fold(text: str | None) -> str:
    """Lower case with accents removed: fold("México") == "mexico"."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return " ".join(stripped.casefold().split())


def search_text(*parts: str | None) -> str:
    """The folded text a record is found by: its own fields, joined."""
    return " ".join(f for f in (fold(p) for p in parts) if f)


# The course's search text and matcher (docs/specs/api.md, "Where the books code meets this app"),
# which the Journal's search uses (R129). This app's top-bar search folds its text above instead.

SEARCH_LONGEST = 100
LIKE_ESCAPE = "/"

Matcher = Callable[[ColumnElement[str]], ColumnElement[bool]]
"""Whether a text holds what's being searched for."""


def _search_text(value: str) -> str:
    value = value.strip()
    if not 1 <= len(value) <= SEARCH_LONGEST:
        raise ValueError(f"Search for 1 to {SEARCH_LONGEST} characters")
    if "\x00" in value:
        # Postgres can't hold it in text, so it would fail there and find nothing on SQLite.
        raise ValueError("Use plain text here")
    return value


SearchText = Annotated[str, Query(), AfterValidator(_search_text)]


def holding(text: str) -> Matcher:
    """Texts holding this one in any case, with the database's lower on both sides, so each
    database agrees with itself. autoescape only takes a plain string, and this text goes
    through lower first, so % and _ are escaped here to match only themselves."""
    escaped = text.replace(LIKE_ESCAPE, LIKE_ESCAPE * 2)
    for wildcard in ("%", "_"):
        escaped = escaped.replace(wildcard, LIKE_ESCAPE + wildcard)
    return lambda name: func.lower(name, type_=Text).contains(func.lower(escaped, type_=Text), escape=LIKE_ESCAPE)
