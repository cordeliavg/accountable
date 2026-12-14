"""What an answer is based on (R60).

The model marks each record it names as [[deal:12]] or [[invoice:7]]. Only records that came
back from a tool in this conversation are kept, each with its kind, its name and a muted line
like the search results' (R52); a mark naming any other record is dropped. Every mark is taken
out of the text. The books' records with a page of their own are kinds too: a product, a quote,
an invoice and a bill.
"""

import json
import re
from typing import Any

from accountable.rules.stages import STAGES

KINDS = "organization|contact|deal|product|quote|invoice|bill"
MARK = re.compile(rf"\s?\[\[\s*({KINDS})\s*:\s*(\d+)\s*\]\]")
REF = re.compile(rf"({KINDS}):\d+")
DATA = re.compile(r"<accountable-data[^>]*>\n(.*)\n</accountable-data>", re.DOTALL)
STAGE_KEYS = {stage.name: stage.key for stage in STAGES}


def _rows(value: Any):
    """Every dict in a tool result that names a record by its ref."""
    if isinstance(value, dict):
        if isinstance(value.get("ref"), str) and isinstance(value.get("name"), str):
            yield value
        for inner in value.values():
            yield from _rows(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from _rows(inner)


def _name(value: Any) -> str | None:
    """A name given as text, or as a record with its ref."""
    return value.get("name") if isinstance(value, dict) else value


def _line(kind: str, row: dict[str, Any]) -> str | None:
    """The muted line beside the record's name, like the search results' (R52)."""
    if kind == "organization":
        return row.get("industry")
    if kind == "deal":
        return " · ".join(part for part in (_name(row.get("organization")), row.get("stage")) if part)
    if kind == "product":
        return row.get("unit_price")
    if kind in ("quote", "invoice"):
        return " · ".join(part for part in (_name(row.get("organization")), row.get("shows_as")) if part)
    if kind == "bill":
        return " · ".join(part for part in (_name(row.get("supplier")), row.get("shows_as")) if part)
    return _name(row.get("organization"))


def _record(row: dict[str, Any]) -> dict[str, Any]:
    kind, _, record_id = row["ref"].partition(":")
    line = _line(kind, row)
    return {
        "kind": kind,
        "id": int(record_id),
        "name": row["name"],
        "line": line or None,
        "stage": STAGE_KEYS.get(row.get("stage") or "") if kind == "deal" else None,
    }


def looked_up(messages: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """The records the tools returned in this conversation, by ref, with the fullest line seen."""
    found: dict[str, dict[str, Any]] = {}
    for message in messages:
        if message.get("role") != "tool":
            continue
        data = DATA.search(message.get("content") or "")
        try:
            result = json.loads(data.group(1)) if data else None
        except ValueError:
            continue
        for row in _rows(result):
            if not REF.fullmatch(row["ref"]):
                continue
            record = _record(row)
            known = found.get(row["ref"])
            if known is None or (record["line"] and not known["line"]):
                found[row["ref"]] = record
    return found


def based_on(text: str, records: dict[str, dict[str, Any]]) -> tuple[str, list[dict[str, Any]]]:
    """The answer without its marks, and the records it marked that a tool returned, in order."""
    marked: list[dict[str, Any]] = []
    for kind, record_id in MARK.findall(text):
        record = records.get(f"{kind}:{int(record_id)}")
        if record is not None and record not in marked:
            marked.append(record)
    clean = MARK.sub("", text)
    clean = re.sub(r"[ \t]+([,.;:!?)])", r"\1", clean)
    return clean.strip(), marked


def used_tools(messages: list[dict[str, Any]]) -> bool:
    return any(message.get("role") == "tool" for message in messages)
