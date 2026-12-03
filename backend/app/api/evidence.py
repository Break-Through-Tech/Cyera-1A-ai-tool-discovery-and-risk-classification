from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict

from app.evidence import EvidenceReference, ResolvedEvidence, resolve_evidence

router = APIRouter(tags=["evidence"])


class ResolveRequest(BaseModel):
    """One typed reference; aggregate references are rejected toward their listing operation."""

    model_config = ConfigDict(extra="forbid")
    reference: EvidenceReference


@router.post("/evidence/resolve")
def resolve(request: Request, body: ResolveRequest) -> ResolvedEvidence:
    """Read-only despite POST: open the stored source behind one Evidence reference."""
    with request.app.state.engine.connect() as connection:
        return resolve_evidence(
            connection, body.reference, request.app.state.evidence_sources
        )
