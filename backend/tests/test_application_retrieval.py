import os
from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest
from sqlalchemy import func, select, update

from app.assistant.contracts import EventTimeRange, PinnedScope, RunReference, ScopeFilters
from app.config import Settings
from app.db.engine import open_database
from app.db.tables import analysis_runs, application_retrieval_records as records, run_metadata_snapshots
from app.errors import AppError
from app.pipeline.identity import load_tool_metadata
from app.retrieval.service import ApplicationRetrieval
from tests.test_default_pipeline import ServesOnlyMeetOscar, fixture_client, upload_fixture
from tests.test_identity_fixture import FIXTURE

WINDOW = EventTimeRange(start="2026-09-01T00:00:00Z", end="2026-11-01T00:00:00Z")


class FakeEmbedding:
    def __init__(self):
        self.calls = []

    def __call__(self, texts):
        self.calls.append(list(texts))
        return np.array([self._vector(text.lower()) for text in texts])

    @staticmethod
    def _vector(text):
        if any(word in text for word in ("software development", "code assistance")):
            return [1, 0, 0, 0]
        if "imag" in text:
            return [0, 1, 0, 0]
        if any(word in text for word in ("messaging", "team chat")):
            return [0, 0, 1, 0]
        if text == "generate music":
            return [-1, 0, 0, 0]
        return [0, 0, 0, 1]


@pytest.fixture
def analyzed(data_dir):
    client = fixture_client(data_dir, http=ServesOnlyMeetOscar())
    response = upload_fixture(client)
    assert response.status_code == 201
    batch = response.json()
    assert batch["latest_run"]["status"] == "succeeded"
    settings = Settings(data_dir=data_dir)
    scope = PinnedScope(
        runs=(RunReference(batch_id=batch["batch_id"], run_id=batch["latest_run"]["run_id"]),),
        event_time=WINDOW,
    )
    return client, settings, scope


def service(settings, embed):
    return ApplicationRetrieval(
        open_database(settings.database_path), embed, index_version="test-v1", dimensions=4,
    )


def test_index_reopen_idempotence_ranking_and_sources(analyzed):
    _, settings, scope = analyzed
    embed = FakeEmbedding()
    retrieval = service(settings, embed)
    run_id = scope.runs[0].run_id
    snapshot = load_tool_metadata(settings.tool_metadata_path)
    empty = retrieval.search(scope, "generate images")
    assert not empty.hits and empty.eligible_candidates == 10 and empty.searchable_candidates == 0
    assert not embed.calls

    count = retrieval.index_run(run_id, metadata=snapshot)
    assert count > 10
    assert retrieval.index_run(run_id, metadata=snapshot) == 0
    assert retrieval.index_run(run_id) == 0
    assert len(embed.calls) == 1

    retrieval.engine.dispose()
    reopened = service(settings, embed)
    image = reopened.search(scope, "generate images")
    assert image.eligible_candidates == 10 and image.searchable_candidates == 9
    assert [hit.application_name for hit in image.hits] == ["Open Canvas AI"]
    assert image.hits[0].source["kind"] == "supplied_description"
    assert image.hits[0].evidence[0].record_type == "activity_event"
    assert image.hits[0].similarity == pytest.approx(1)
    coding = reopened.search(scope, "software development", limit=1)
    assert coding.truncated and coding.hits[0].source["kind"] == "usage_purpose"
    assert set(hit.application_name for hit in reopened.search(scope, "software development").hits) == {
        "ChatGPT", "Cursor",
    }
    assert embed.calls[-1] == ["software development"]
    assert not reopened.search(scope, "generate music").hits

    similar = reopened.search(scope, "find similar tools", similar_to="Slack")
    assert similar.hits[0].application_name == "Mattermost"
    assert all(hit.application_name != "Slack" for hit in similar.hits)
    with pytest.raises(ValueError, match="no indexed description"):
        reopened.search(scope, "similar", similar_to="Workbench")


def test_changed_metadata_cannot_replace_a_runs_snapshot(analyzed):
    _, settings, scope = analyzed
    embed = FakeEmbedding()
    retrieval = service(settings, embed)
    run_id = scope.runs[0].run_id
    snapshot = load_tool_metadata(settings.tool_metadata_path)
    retrieval.index_run(run_id, metadata=snapshot)
    original = retrieval.search(scope, "generate images").hits[0]
    from app.pipeline.identity import ToolMetadataSnapshot

    modified = ToolMetadataSnapshot.from_content(
        snapshot.content.replace(b"generates text images", b"manages team channels"),
        snapshot.version,
    )
    with pytest.raises(ValueError, match="retained snapshot"):
        retrieval.index_run(run_id, metadata=modified)
    assert retrieval.index_run(run_id) == 0
    assert len(embed.calls) == 2
    assert retrieval.search(scope, "generate images").hits[0].index_record_id == original.index_record_id


def test_retained_capture_and_event_purpose_use_their_own_sources(analyzed):
    _, settings, scope = analyzed
    retrieval = service(settings, FakeEmbedding())
    run = scope.runs[0]
    # A pre-migration Run has stored captures but no recoverable Dataset B snapshot.
    with retrieval.engine.begin() as connection:
        connection.execute(run_metadata_snapshots.delete().where(run_metadata_snapshots.c.run_id == run.run_id))
    retrieval.index_run(run.run_id)
    with retrieval.engine.connect() as connection:
        capture = connection.execute(
            select(records.c.source, records.c.search_text)
            .where(records.c.source["kind"].as_string() == "website_capture")
        ).one()
    assert capture.source["record_id"] == "meetoscar.com"
    assert "AI that summarizes meeting notes" in capture.search_text

    finance = scope.model_copy(update={"filters": ScopeFilters(departments=("Finance",))})
    result = retrieval.search(finance, "software development")
    assert result.searchable_candidates > 0
    assert not result.hits


def test_scope_isolation_and_unsupported_filters(analyzed):
    client, settings, scope = analyzed
    retrieval = service(settings, FakeEmbedding())
    run = scope.runs[0]
    retrieval.index_run(run.run_id, metadata=load_tool_metadata(settings.tool_metadata_path))
    explicit = scope.model_copy(update={"filters": ScopeFilters(categories=("unresolved",))})
    assert all(hit.run == run for hit in retrieval.search(explicit, "generate images").hits)
    outside_time = scope.model_copy(update={
        "event_time": EventTimeRange(start="2026-11-01T00:00:00Z", end="2026-11-02T00:00:00Z"),
    })
    assert retrieval.search(outside_time, "generate images").eligible_candidates == 0
    departments = scope.model_copy(update={"filters": ScopeFilters(departments=("No Such Department",))})
    assert not retrieval.search(departments, "software development").hits
    unsupported = scope.model_copy(update={"filters": ScopeFilters(categories=("Unrecognized",))})
    with pytest.raises(ValueError, match="Unsupported Category"):
        retrieval.search(unsupported, "generate images")

    rerun = client.post(f"/batches/{run.batch_id}/runs").json()
    assert rerun["status"] == "succeeded"
    newer = scope.model_copy(update={"runs": (RunReference(batch_id=run.batch_id, run_id=rerun["run_id"]),)})
    assert not retrieval.search(newer, "generate images").hits
    with retrieval.engine.begin() as connection:
        connection.execute(update(analysis_runs).where(analysis_runs.c.run_id == rerun["run_id"])
                           .values(status="failed", failure_summary="Test failure", failure_phase="test"))
    with pytest.raises(ValueError, match="successful Analysis Run"):
        retrieval.index_run(rerun["run_id"])
    with pytest.raises(AppError):
        retrieval.search(newer, "generate images")

    # A line-ending change preserves data while creating a distinct Batch.
    original = FIXTURE.read_bytes()
    different = original.replace(b"\r\n", b"\n")
    if different == original:
        different = different.replace(b"\n", b"\r\n")
    second = client.post("/batches", files={"file": ("second.csv", different, "text/csv")}).json()
    assert second["batch_id"] != run.batch_id
    second_scope = scope.model_copy(update={
        "runs": (RunReference(batch_id=second["batch_id"], run_id=second["latest_run"]["run_id"]),),
    })
    assert not retrieval.search(second_scope, "generate images").hits
    mismatched = scope.model_copy(update={
        "runs": (RunReference(batch_id=second["batch_id"], run_id=run.run_id),),
    })
    with pytest.raises((AppError, ValueError)):
        retrieval.search(mismatched, "generate images")


@pytest.mark.parametrize("value", [[1, 0], [float("nan"), 0, 0, 1], [1j, 0, 0, 1], [0, 0, 0, 2]])
def test_bad_embeddings_rollback(analyzed, value):
    _, settings, scope = analyzed
    retrieval = service(settings, lambda texts: [value] * len(texts))
    with pytest.raises(ValueError, match="[Ee]mbedding"):
        retrieval.index_run(scope.runs[0].run_id)
    with retrieval.engine.connect() as connection:
        assert connection.scalar(select(func.count()).select_from(records)) == 0


def test_incompatible_persisted_vectors_and_invalid_query(analyzed):
    _, settings, scope = analyzed
    retrieval = service(settings, FakeEmbedding())
    retrieval.index_run(scope.runs[0].run_id)
    with pytest.raises(ValueError):
        retrieval.search(scope, "  ")
    with pytest.raises(ValueError):
        retrieval.search(scope, "a valid query", limit=11)
    with pytest.raises(ValueError, match="UTF-8 bytes"):
        retrieval.search(scope, "word " * 100)
    with retrieval.engine.begin() as connection:
        connection.execute(update(records).values(dimensions=3, embedding=bytes(12)))
    with pytest.raises(ValueError, match="incompatible"):
        retrieval.search(scope, "software development")


@pytest.mark.skipif(os.environ.get("RETRIEVAL_REAL_MODEL") != "1", reason="requires pinned ONNX model")
def test_real_model_demo(analyzed):
    _, settings, scope = analyzed
    cache = Path(os.environ["RETRIEVAL_MODEL_DATA_DIR"]) if "RETRIEVAL_MODEL_DATA_DIR" in os.environ else settings.data_dir
    engine = open_database(settings.database_path)
    retrieval = ApplicationRetrieval.from_settings(engine, replace(settings, data_dir=cache))
    count = retrieval.index_run(scope.runs[0].run_id, metadata=load_tool_metadata(settings.tool_metadata_path))
    assert count > 0
    for query, expected in (
        ("Which applications can assist with software development?", ("Cursor",)),
        ("Which applications can generate music?", ()),
        ("Which applications can generate images?", ("Open Canvas AI",)),
        ("Where are the rings of Saturn?", ()),
        ("Which applications can analyze financial documents?", ()),
        ("Find tools capable of automating repetitive business tasks.", None),
    ):
        result = retrieval.search(scope, query)
        print(f"{query} {[(hit.application_name, round(hit.similarity, 3)) for hit in result.hits]}")
        if expected is not None:
            assert tuple(hit.application_name for hit in result.hits) == expected
    result = retrieval.search(scope, "similar to Slack", similar_to="Slack")
    print(f"Similar to Slack: {[(hit.application_name, round(hit.similarity, 3)) for hit in result.hits]}")
    assert result.hits[0].application_name == "Mattermost"
