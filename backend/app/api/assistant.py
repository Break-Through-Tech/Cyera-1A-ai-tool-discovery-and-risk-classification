from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Request, status
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from app.api.pagination import Page, PageParams
from app.api.scope import CategoryValue, NonEmpty, RiskTier
from app.assistant import store
from app.assistant.contracts import (
    AssistantResponse,
    EventTimeRange,
    Evidence,
    ExecutionStep,
    PinnedScope,
    RunReference,
    ScopeFilters,
    Text,
    ToolFailure,
)
from app.errors import AppError
from app.scope import Filters, event_time_bound, observe_activity, resolve_scope

router = APIRouter(prefix="/assistant", tags=["assistant"])

AiStatus = Literal["ai", "non_ai", "unresolved"]
QuestionText = Annotated[Text, Field(max_length=2000)]


class AssistantStatusOut(BaseModel):
    available: bool
    model_id: str | None


class TurnScopeIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    batch_ids: list[NonEmpty] = []
    run_ids: list[NonEmpty] = []
    departments: list[NonEmpty] = []
    categories: list[CategoryValue] = []
    ai_statuses: list[AiStatus] = []
    risk_tiers: list[RiskTier] = []
    flagged: bool | None = None
    start: AwareDatetime | None = None
    end: AwareDatetime | None = None


class CreateTurnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: QuestionText
    scope: TurnScopeIn = Field(default_factory=TurnScopeIn)
    briefing: bool = False


class TurnSummaryOut(BaseModel):
    turn_id: str
    question: str
    scope: PinnedScope
    model_id: str
    prompt_version: str
    status: Literal["running", "succeeded", "failed"]
    started_at: AwareDatetime
    completed_at: AwareDatetime | None
    answer: AssistantResponse | None
    failure: ToolFailure | None

    @classmethod
    def of(cls, turn: store.StoredTurn) -> "TurnSummaryOut":
        return cls(
            turn_id=turn.turn_id,
            question=turn.question,
            scope=turn.scope,
            model_id=turn.model_id,
            prompt_version=turn.prompt_version,
            status=turn.status,
            started_at=turn.started_at,
            completed_at=turn.completed_at,
            answer=turn.answer,
            failure=turn.failure,
        )


class TurnDetailOut(TurnSummaryOut):
    steps: list[ExecutionStep]
    evidence: list[Evidence]


@router.get("/status")
def read_assistant_status(request: Request) -> AssistantStatusOut:
    assistant = request.app.state.assistant
    return AssistantStatusOut(
        available=assistant is not None,
        model_id=assistant.model.model_id if assistant is not None else None,
    )


@router.post("/turns", status_code=status.HTTP_201_CREATED)
async def create_turn(request: Request, body: CreateTurnRequest) -> TurnDetailOut:
    assistant = request.app.state.assistant
    if assistant is None:
        raise AppError(
            503,
            "assistant_unavailable",
            "The assistant is not configured. Set GEMINI_API_KEY and GEMINI_MODEL to enable it.",
        )

    pinned = _pin_scope(request, body.scope, briefing=body.briefing)
    turn = await assistant.run_turn(
        question=body.question,
        scope=pinned,
        briefing=body.briefing,
    )
    return _load_detail(request, turn)


@router.get("/turns")
def read_turns(request: Request, page: PageParams) -> Page[TurnSummaryOut]:
    limit = min(page.limit, 100)
    turns, total = store.list_turns(
        request.app.state.engine, limit=limit, offset=page.offset
    )
    return Page(
        items=[TurnSummaryOut.of(turn) for turn in turns],
        total=total,
        limit=limit,
        offset=page.offset,
    )


@router.get("/turns/{turn_id}")
def read_turn(request: Request, turn_id: str) -> TurnDetailOut:
    try:
        turn = store.get_turn(request.app.state.engine, turn_id)
    except LookupError:
        raise AppError(404, "turn_not_found", "Assistant turn not found.") from None
    return _load_detail(request, turn)


def _load_detail(request: Request, turn: store.StoredTurn) -> TurnDetailOut:
    engine = request.app.state.engine
    steps, _ = store.list_steps(engine, turn.turn_id, limit=100, offset=0)
    stored_evidence = store.list_evidence(engine, turn.turn_id)
    return TurnDetailOut(
        **TurnSummaryOut.of(turn).model_dump(),
        steps=list(steps),
        evidence=[item.source for item in stored_evidence],
    )


def _pin_scope(
    request: Request, requested: TurnScopeIn, *, briefing: bool
) -> PinnedScope:
    errors = [
        {"location": ["body", "scope", name], "problem": "not_utc"}
        for name, value in (("start", requested.start), ("end", requested.end))
        if value is not None and value.utcoffset() != timedelta(0)
    ]
    if (
        not errors
        and requested.start is not None
        and requested.end is not None
        and requested.start >= requested.end
    ):
        errors.append(
            {"location": ["body", "scope", "end"], "problem": "not_after_start"}
        )
    if errors:
        raise AppError(
            422, "invalid_request", "The request is invalid.", {"errors": errors}
        )

    filters = Filters(
        batch_ids=tuple(requested.batch_ids),
        run_ids=tuple(requested.run_ids),
        departments=tuple(requested.departments),
        categories=tuple(requested.categories),
        risk_tiers=tuple(requested.risk_tiers),
        flagged=requested.flagged,
        start=None if requested.start is None else event_time_bound(requested.start),
        end=None if requested.end is None else event_time_bound(requested.end),
    )

    with request.app.state.engine.connect() as connection:
        scope = resolve_scope(connection, filters)
        observed = observe_activity(connection, scope)

    if not scope.selections:
        raise AppError(
            409,
            "no_successful_runs",
            "At least one succeeded Analysis Run is required before asking the assistant.",
        )
    if briefing and len(scope.selections) != 1:
        raise AppError(
            422,
            "invalid_request",
            "A dataset briefing requires exactly one Batch or Analysis Run in scope.",
            {"errors": [{"location": ["body", "briefing"], "problem": "requires_single_run"}]},
        )

    selected_batches = [b.batch for b in scope.batches if b.selected_run is not None]
    start = requested.start or min(
        datetime.fromisoformat(b.activity_start) for b in selected_batches
    )
    end = requested.end or (
        max(datetime.fromisoformat(b.activity_end) for b in selected_batches)
        + timedelta(seconds=1)
    )
    if start >= end:
        raise AppError(
            422,
            "invalid_request",
            "The requested event-time window does not overlap the selected datasets.",
            {"errors": [{"location": ["body", "scope", "end"], "problem": "not_after_start"}]},
        )

    qualifications = tuple(
        dict.fromkeys(w.message for w in (*scope.warnings, *observed.warnings))
    )
    return PinnedScope(
        runs=tuple(
            RunReference(batch_id=s.batch_id, run_id=s.run_id)
            for s in scope.selections
        ),
        event_time=EventTimeRange(start=start, end=end),
        filters=ScopeFilters(
            departments=tuple(requested.departments),
            categories=tuple(requested.categories),
            ai_statuses=tuple(requested.ai_statuses),
            risk_tiers=tuple(requested.risk_tiers),
            flagged=requested.flagged,
        ),
        qualifications=qualifications,
    )
