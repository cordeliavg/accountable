"""The signed-in person (R48, R50)."""

from fastapi import APIRouter

from accountable.auth.person import CurrentPerson

router = APIRouter(prefix="/api/me", tags=["people"])


@router.get("")
def read_me(person: CurrentPerson):
    return {"id": person.id, "email": person.email, "display_name": person.display_name}
