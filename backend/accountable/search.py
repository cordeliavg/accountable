"""Accent- and case-free text for searching and sorting."""

import unicodedata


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
