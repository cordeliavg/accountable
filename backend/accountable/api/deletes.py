"""What a delete would affect, and carrying out the user's choice (R33-R35)."""

from typing import Literal

from fastapi import APIRouter

from accountable.api.common import Conn
from accountable.auth.person import CurrentPerson
from accountable.holds import Holds
from accountable.rules import deletes
from accountable.schemas import DeleteIn

router = APIRouter(prefix="/api", tags=["deletes"])
KindPath = Literal["organizations", "contacts", "deals"]
KINDS: dict[KindPath, deletes.Kind] = {"organizations": "organization", "contacts": "contact", "deals": "deal"}


@router.get("/{kind}/{record_id}/links")
def read_links(kind: KindPath, record_id: int, conn: Conn, holds: Holds):
    return deletes.links(conn, KINDS[kind], record_id, holds)


@router.post("/{kind}/{record_id}/delete")
def delete(kind: KindPath, record_id: int, body: DeleteIn, conn: Conn, person: CurrentPerson, holds: Holds):
    """Whatever holds a deal, such as its quotes, is read from the app's holds (R97)."""
    if body.dry_run:
        return deletes.preview(conn, KINDS[kind], record_id, body.mode, body.delete_ids, holds)
    return deletes.delete_record(conn, KINDS[kind], record_id, body.mode, body.delete_ids, by=person.id, holds=holds)
