"""Exercise published Runs, retrieval readiness and the existing agent together."""

import asyncio
import csv
import io
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
from threading import Barrier, Event
from unittest.mock import Mock

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, insert, select

from app.assistant.adapters import build_tool_registry
from app.assistant.contracts import (
    EventTimeRange,
    FactualClaim, Finding, GroundedAnswer, PinnedScope, RunReference, ScopeFilters,
    ToolLimitation, validate_answer_references,
)
from app.assistant.graph import Assistant, ExecutionLimits
from app.assistant.integrations import AnswerDecision, ToolCall
from app.assistant.store import list_steps
from app.assistant.tools import bounded_json
from app.config import Settings
from app.db.engine import open_database
from app.db.tables import analysis_runs, application_retrieval_records, run_metadata_snapshots
from app.main import create_app
from app.pipeline import Phase
from app.pipeline.default import default_pipeline
from app.retrieval.service import ApplicationRetrieval
from tests.test_application_retrieval import FakeEmbedding, WINDOW, service
from tests.test_assistant_adapters import invoke
from tests.test_assistant_graph import ScriptedModel
from tests.test_identity_fixture import FIXTURE
from tests.test_default_pipeline import (
    EverythingNotFound, FakeJev, catalog_vector_embed, public_dns, upload_fixture,
)


def local_app(settings, retrieval, transform=lambda pipeline: pipeline, category_embed=None):
    pipeline = default_pipeline(
        settings, EverythingNotFound(), public_dns(), FakeJev(), category_embed or catalog_vector_embed(),
    )
    return TestClient(create_app(settings, transform(pipeline), retrieval=retrieval))


def uploaded_scope(client):
    response = upload_fixture(client)
    assert response.status_code == 201, response.json()
    batch = response.json()
    run = batch["latest_run"]
    return run, PinnedScope(
        runs=(RunReference(batch_id=batch["batch_id"], run_id=run["run_id"]),),
        event_time=WINDOW,
    )


@pytest.fixture
def indexed(data_dir):
    settings = Settings(data_dir=data_dir)
    retrieval = service(settings, FakeEmbedding())
    client = local_app(settings, retrieval)
    run, scope = uploaded_scope(client)
    assert run["status"] == "succeeded"
    return settings, retrieval, client, scope


def test_publication_precedes_indexing_and_retry_preserves_success(data_dir):
    settings = Settings(data_dir=data_dir)
    fake = FakeEmbedding()
    retrieval = service(settings, fake)

    def index_after_commit(run_id):
        with retrieval.engine.connect() as connection:
            assert connection.scalar(select(run_metadata_snapshots.c.sha256)
                                     .where(run_metadata_snapshots.c.run_id == run_id))
        return index(run_id)

    index = retrieval.index_run
    retrieval.index_run = Mock(side_effect=index_after_commit)
    retrieval.embed = Mock(side_effect=RuntimeError("mock embedding failure"))
    client = local_app(settings, retrieval)
    run, scope = uploaded_scope(client)
    registry = client.app.state.assistant_tool_registry
    assert run["status"] == "succeeded"
    assert retrieval.index_run.call_count == 1
    issue = invoke(registry, scope, "retrieve_context", query="generate images")
    assert issue.status == "limited" and "indexing failed" in issue.message

    retrieval.embed = fake
    assert retrieval.index_run(run["run_id"]) > 0
    assert retrieval.index_run(run["run_id"]) == 0
    assert len(fake.calls) == 1
    result = invoke(registry, scope, "retrieve_context", query="generate images")
    assert result.data["hits"][0]["application_name"] == "Open Canvas AI"
    retrieval.embed = Mock(side_effect=RuntimeError("mock query failure"))
    failed = invoke(registry, scope, "retrieve_context", query="generate images")
    assert failed.status == "failed" and failed.code == "retrieval_failed"


def test_failed_analysis_never_publishes_snapshot_or_indexes(data_dir):
    settings = Settings(data_dir=data_dir)
    retrieval = service(settings, FakeEmbedding())
    retrieval.index_run = Mock(wraps=retrieval.index_run)

    def fail(_):
        raise RuntimeError("mock analysis failure")

    client = local_app(settings, retrieval, lambda pipeline: replace(
        pipeline, phases=(Phase("test_failure", fail),),
    ))
    run, _ = uploaded_scope(client)
    assert run["status"] == "failed"
    retrieval.index_run.assert_not_called()
    with retrieval.engine.connect() as connection:
        assert connection.scalar(select(run_metadata_snapshots.c.run_id)) is None
        assert retrieval.run_statuses(connection, [run["run_id"]]) == {}


def test_incomplete_run_and_concurrent_indexers(indexed):
    settings, current, _, scope = indexed
    run = scope.runs[0]
    with current.engine.begin() as connection:
        connection.execute(insert(analysis_runs).values(
            run_id="run_incomplete", batch_id=run.batch_id, attempt_number=2,
            status="running", started_at="2026-10-01T00:00:00Z", versions={},
        ))
    with pytest.raises(ValueError, match="successful Analysis Run"):
        current.index_run("run_incomplete")

    gate = Barrier(2)

    def synchronized_embed(texts):
        gate.wait(timeout=3)
        return FakeEmbedding()(texts)

    def index():
        retrieval = ApplicationRetrieval(
            open_database(settings.database_path), synchronized_embed,
            dimensions=4, index_version="concurrent",
        )
        return retrieval.index_run(run.run_id)

    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(index), pool.submit(index)]
        inserted = sorted(job.result(timeout=5) for job in jobs)
    with current.engine.connect() as connection:
        table = application_retrieval_records
        count = connection.scalar(select(func.count()).select_from(table).where(
            table.c.run_id == run.run_id, table.c.index_version == "concurrent", table.c.active,
        ))
    assert inserted == [0, count] and count > 0


def test_same_path_metadata_changes_only_affect_new_runs(data_dir):
    data_dir.mkdir()
    path = data_dir / "metadata.csv"
    source = Settings(data_dir=data_dir).tool_metadata_path.read_bytes()
    path.write_bytes(source)
    settings = Settings(data_dir=data_dir, tool_metadata_path=path)
    fake = FakeEmbedding()
    retrieval = service(settings, fake)
    first = local_app(settings, retrieval)
    old, old_scope = uploaded_scope(first)
    old_hit = retrieval.search(old_scope, "generate images").hits[0]

    path.write_bytes(source.replace(b"generates text images", b"manages team channels"))
    second = local_app(settings, retrieval)
    response = second.post(f"/batches/{old_scope.runs[0].batch_id}/runs")
    assert response.status_code == 201
    new = response.json()
    assert new["versions"]["tool_metadata_snapshot"] == old["versions"]["tool_metadata_snapshot"]
    new_scope = old_scope.model_copy(update={"runs": (RunReference(
        batch_id=old_scope.runs[0].batch_id, run_id=new["run_id"],
    ),)})
    assert fake.calls[-1] == [
        "open canvas ai. Fictional AI workspace that manages team channels and analytic suggestions across several business tasks"
    ]
    assert not retrieval.search(new_scope, "generate images").hits
    assert retrieval.index_run(old["run_id"]) == 0

    newer_index = ApplicationRetrieval(
        retrieval.engine, fake, index_version="test-v2", dimensions=4,
    )
    assert newer_index.index_run(old["run_id"]) > 0
    assert newer_index.search(old_scope, "generate images").hits[0].index_record_id != old_hit.index_record_id
    reference = {"kind": "application_retrieval", "run": old_hit.run.model_dump(),
                 "record_id": old_hit.index_record_id}
    reopened = second.post("/evidence/resolve", json={"reference": reference})
    assert reopened.status_code == 200
    record = reopened.json()
    assert record["role"] == "supplied_functionality"
    assert "generates text images" in record["record"]["excerpt"]
    assert record["record"]["provenance"]["snapshot_sha256"]
    reference["run"]["run_id"] = new["run_id"]
    assert second.post("/evidence/resolve", json={"reference": reference}).status_code == 404


def test_ready_empty_index_is_distinct_from_missing_metadata_or_pending(data_dir):
    settings = Settings(data_dir=data_dir, tool_metadata_path=data_dir / "missing.csv")
    retrieval = service(settings, FakeEmbedding())
    client = local_app(settings, retrieval)
    run, scope = uploaded_scope(client)
    with retrieval.engine.connect() as connection:
        row = connection.execute(select(run_metadata_snapshots)).one()
        assert row.source_version == "missing" and row.sha256 is None and row.content is None
        assert retrieval.run_statuses(connection, [run["run_id"]]) == {run["run_id"]: "ready"}
    filtered = scope.model_copy(update={"filters": ScopeFilters(departments=("No Such Department",))})
    outcome = invoke(client.app.state.assistant_tool_registry, filtered, "retrieve_context",
                     query="generate images")
    assert outcome.outcome == "no_matches" and outcome.data["eligible_candidates"] == 0


def test_scripted_agent_searches_opens_evidence_and_counts_events(indexed):
    _, retrieval, client, scope = indexed
    registry = client.app.state.assistant_tool_registry

    def open_excerpt(context):
        hit = context.observations[-1].outcome.data["hits"][0]
        assert hit["application_name"] == "Open Canvas AI"
        return ToolCall(tool="get_evidence", arguments={"references": [hit["source_reference"]]})

    def answer(context):
        _, opened, sql = [step.outcome for step in context.observations]
        assert opened.data["resolved"][0]["role"] == "supplied_functionality"
        assert sql.data["total"] == 265
        return AnswerDecision(findings=(Finding(
            facts=(
                FactualClaim(text="Open Canvas AI’s supplied scenario description mentions generating images.",
                             evidence_ids=(opened.evidence[0].evidence_id,)),
                FactualClaim(text="The pinned Batch contains 265 Activity Events.",
                             evidence_ids=(sql.evidence[0].evidence_id,)),
            ),
            interpretation="The supplied text supports a discovery lead and SQL supplies the event total.",
        ),))

    model = ScriptedModel(
        ToolCall(tool="retrieve_context", arguments={"query": "generate images"}), open_excerpt,
        ToolCall(tool="summarize_usage", arguments={"metric": "event_count"}), answer,
    )
    turn = asyncio.run(Assistant(retrieval.engine, model, registry).run_turn(
        question="Which observed app supports image generation, and how many events are in this Batch?",
        scope=scope,
    ))
    assert turn.status == "succeeded" and isinstance(turn.answer, GroundedAnswer)
    steps, _ = list_steps(retrieval.engine, turn.turn_id)
    assert [step.tool for step in steps] == ["retrieve_context", "get_evidence", "summarize_usage"]
    validate_answer_references(turn.answer, tuple(ref for step in steps for ref in step.outcome.evidence))
    for fact in turn.answer.findings[0].facts:
        print(f"{fact.text} [{fact.evidence_ids[0]}]")


def test_seed_arguments_filter_and_evidence_membership(indexed):
    settings, retrieval, client, scope = indexed
    registry = client.app.state.assistant_tool_registry
    similar = invoke(registry, scope, "retrieve_context", query="similar to Slack", similar_to="Slack")
    assert similar.data["hits"][0]["application_name"] == "Mattermost"
    missing = invoke(registry, scope, "retrieve_context", query="similar", similar_to="Unknown app")
    assert missing.reason == "clarification_required"
    for arguments in ({"employee_id": "emp-1"}, {"similar_to": ""}, {"limit": 11}):
        with pytest.raises(ValueError):
            registry.prepare(ToolCall(tool="retrieve_context", arguments={
                "query": "image generation", **arguments,
            }), scope, 4096)

    eng = scope.model_copy(update={"filters": ScopeFilters(departments=("Engineering",))})
    coding = invoke(registry, eng, "retrieve_context", query="software development")
    ids = {hit["application_name"]: hit["source_reference"] for hit in coding.data["hits"]}
    finance = scope.model_copy(update={"filters": ScopeFilters(departments=("Finance",))})
    outside = invoke(registry, finance, "get_evidence", references=[ids["ChatGPT"]])
    assert outside.status == "limited" and outside.reason == "unsupported"
    too_small = ExecutionLimits(max_tool_result_bytes=750)
    bounded = build_tool_registry(retrieval.engine, settings, limits=too_small, retrieval=retrieval)
    call = ToolCall(tool="retrieve_context", arguments={"query": "software development"})
    result = asyncio.run(bounded.invoke(
        call.tool, eng, bounded.prepare(call, eng, 4096),
        reference_namespace="step_limit", maximum_bytes=750,
    ))
    assert result.truncated and len(result.data["hits"]) < len(ids)
    bounded_json(result, 750)


def test_scoped_event_supplies_both_display_name_and_purpose(data_dir):
    settings = Settings(data_dir=data_dir)
    retrieval = service(settings, FakeEmbedding())
    client = local_app(settings, retrieval)
    rows = list(csv.DictReader(io.StringIO(FIXTURE.read_text())))
    finance = next(row for row in rows if row["application_name"] == "ChatGPT" and row["department"] == "Finance")
    engineering = next(row for row in rows if row["application_name"] == "ChatGPT" and row["department"] == "Engineering")
    finance.update(application_name="CHATGPT", timestamp="2026-10-01T00:00:00Z")
    engineering.update(timestamp="2026-10-02T00:00:00Z")
    upload = io.StringIO()
    writer = csv.DictWriter(upload, fieldnames=list(finance))
    writer.writeheader()
    writer.writerows([finance, engineering])
    batch = client.post("/batches", files={"file": ("aliases.csv", upload.getvalue())}).json()
    run = RunReference(batch_id=batch["batch_id"], run_id=batch["latest_run"]["run_id"])
    scope = PinnedScope(runs=(run,), event_time=WINDOW)
    registry = client.app.state.assistant_tool_registry
    broad = invoke(registry, scope, "retrieve_context", query="software development")
    reference = broad.data["hits"][0]["source_reference"]

    finance_only = scope.model_copy(update={"event_time": EventTimeRange(
        start="2026-10-01T00:00:00Z", end="2026-10-02T00:00:00Z",
    )})
    no_match = invoke(registry, finance_only, "retrieve_context", query="software development")
    assert no_match.outcome == "no_matches"
    assert invoke(registry, finance_only, "get_evidence", references=[reference]).reason == "unsupported"

    engineering_only = scope.model_copy(update={"event_time": EventTimeRange(
        start="2026-10-02T00:00:00Z", end="2026-10-03T00:00:00Z",
    )})
    result = invoke(registry, engineering_only, "retrieve_context", query="software development")
    assert result.data["hits"][0]["application_name"] == "ChatGPT"
    assert result.data["hits"][0]["excerpt"] == "chatgpt. Supplied usage purpose: code assistance"
    assert next(ref for ref in result.evidence if ref.record_type == "activity_event").record_id == engineering["event_id"]


@pytest.mark.parametrize("cancel", [False, True])
def test_async_worker_remains_bounded_after_timeout_or_cancellation(indexed, cancel):
    _, retrieval, client, scope = indexed
    registry = client.app.state.assistant_tool_registry
    entered = Event()
    release = Event()
    original = retrieval.embed

    def block(texts):
        entered.set()
        assert release.wait(5)
        return original(texts)

    retrieval.embed = block
    call = ToolCall(tool="retrieve_context", arguments={"query": "generate images"})

    async def scenario():
        limits = ExecutionLimits(max_turn_seconds=2 if cancel else 0.4)
        assistant = Assistant(retrieval.engine, ScriptedModel(call), registry, limits)
        task = asyncio.create_task(assistant.run_turn(question="Find image apps.", scope=scope))
        try:
            assert await asyncio.to_thread(entered.wait, 2)
            if cancel:
                task.cancel()
                with pytest.raises(asyncio.CancelledError):
                    await task
            else:
                turn = await task
                steps, _ = list_steps(retrieval.engine, turn.turn_id)
                assert steps[0].outcome.code == "tool_timeout"
            busy = await registry.invoke(
                call.tool, scope, registry.prepare(call, scope, 4096),
                reference_namespace="step_busy", maximum_bytes=32768,
            )
            assert isinstance(busy, ToolLimitation) and "busy" in busy.message
        finally:
            release.set()

    asyncio.run(scenario())
    assert invoke(registry, scope, "retrieve_context", query="generate images").outcome == "data"


@pytest.mark.skipif(os.environ.get("RETRIEVAL_REAL_MODEL") != "1", reason="requires pinned ONNX model")
def test_real_cpu_auto_index_and_agent_tools(data_dir):
    settings = Settings(data_dir=data_dir)
    cache = Path(os.environ.get("RETRIEVAL_MODEL_DATA_DIR", data_dir))
    retrieval = ApplicationRetrieval.from_settings(
        open_database(settings.database_path), replace(settings, data_dir=cache),
    )
    # Only retrieval uses the real model. A zero category vote gives the
    # synthetic uncategorized case a controlled unresolved Category.
    client = local_app(
        settings, retrieval, category_embed=lambda texts: np.zeros((len(texts), 384)),
    )
    _, scope = uploaded_scope(client)
    registry = client.app.state.assistant_tool_registry
    uncategorized = scope.model_copy(update={"filters": ScopeFilters(categories=("unresolved",))})
    engineering = scope.model_copy(update={"filters": ScopeFilters(departments=("Engineering",))})
    for label, pinned, arguments, expected in (
        ("Software development", scope, {"query": "Which applications can assist with software development?"}, ("Cursor",)),
        ("Image generation, unresolved Category", uncategorized, {"query": "Which applications can generate images?"}, ("Open Canvas AI",)),
        ("Image generation outside Engineering", engineering, {"query": "Which applications can generate images?"}, ()),
        ("Similar to Slack", scope, {"query": "Find similar applications", "similar_to": "Slack"}, ("Mattermost",)),
        ("Business automation", scope, {"query": "Find tools capable of automating repetitive business tasks."}, None),
        ("Music generation", scope, {"query": "Which applications can generate music?"}, ()),
        ("Unrelated", scope, {"query": "Where are the rings of Saturn?"}, ()),
    ):
        result = invoke(registry, pinned, "retrieve_context", **arguments)
        assert result.status == "succeeded"
        hits = result.data["hits"]
        print(f"{label}: {[(hit['application_name'], round(hit['similarity'], 3)) for hit in hits]}")
        if expected is not None:
            assert tuple(hit["application_name"] for hit in hits) == expected
        else:
            assert any(hit["application_name"] == "MeetOscar" for hit in hits)
