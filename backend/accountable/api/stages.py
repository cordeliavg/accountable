"""The stages, with their default probabilities (Risk 2)."""

from fastapi import APIRouter

from accountable.rules.stages import STAGES

router = APIRouter(prefix="/api/stages", tags=["stages"])


@router.get("")
def list_stages():
    return [{"key": s.key, "name": s.name, "probability": s.probability, "closed": s.closed} for s in STAGES]
