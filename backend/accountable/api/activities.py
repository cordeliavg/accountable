"""Logging, editing and deleting notes, calls and emails."""

from fastapi import APIRouter, Response, status
from sqlalchemy import select

from accountable.api.common import Conn
from accountable.db import activities, contacts, deals
from accountable.records import create_activity, delete_activity, update_activity
from accountable.rules.timeline import serialize
from accountable.schemas import ActivityIn, ActivityPatch, check_required

router = APIRouter(prefix="/api/activities", tags=["activities"])


def activity_detail(conn, activity_id: int):
    c = contacts.alias("c")
    d = deals.alias("d")
    row = conn.execute(
        select(activities, c.c.name.label("contact_name"), d.c.name.label("deal_name"), d.c.stage.label("deal_stage"))
        .select_from(
            activities.outerjoin(c, c.c.id == activities.c.contact_id).outerjoin(d, d.c.id == activities.c.deal_id)
        )
        .where(activities.c.id == activity_id)
    ).one()
    return serialize(row)


@router.post("", status_code=status.HTTP_201_CREATED)
def log_activity(body: ActivityIn, conn: Conn):
    check_required(body, ("kind", "description"), creating=True)
    activity_id = create_activity(conn, **body.model_dump())
    return activity_detail(conn, activity_id)


@router.patch("/{activity_id}")
def edit_activity(activity_id: int, body: ActivityPatch, conn: Conn):
    check_required(body, ("kind", "description"), creating=False)
    update_activity(conn, activity_id, body.model_dump(exclude_unset=True))
    return activity_detail(conn, activity_id)


@router.delete("/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_activity(activity_id: int, conn: Conn):
    delete_activity(conn, activity_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
