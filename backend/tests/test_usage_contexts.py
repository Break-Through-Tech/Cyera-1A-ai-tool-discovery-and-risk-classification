import csv

from app.ai_determination.cascade import AiDetermination
from app.category.classify import CategoryClassification
from app.config import REPO_DIR, Settings
from app.ingestion.activity import parse_activity
from app.pipeline import Phase, Pipeline
from app.pipeline.identity import (
    CandidateIdentity,
    ToolMetadataSnapshot,
    load_registry,
    load_tool_metadata,
    resolve_identities,
)
from app.pipeline.usage_contexts import assess_usage_contexts, risk_facts
from tests.test_default_pipeline import fixture_client, upload_fixture
from tests.test_identity_fixture import FIXTURE

SCENARIOS = REPO_DIR / "data/synthetic_enterprise_activity/v1/evaluation_only/expected_scenarios.csv"


def load_scenarios():
    with SCENARIOS.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def answer_key_ai(candidates, scenarios):
    """Each candidate's AI status as the scenarios label it, so only the risk step is under test."""
    statuses = []
    for candidate in candidates:
        labels = {
            s["expected_ai_status"]
            for s in scenarios
            if set(s["event_ids"].split("|")) <= set(candidate.event_ids)
        }
        assert len(labels) == 1, candidate.application_names
        statuses.append(AiDetermination(labels.pop(), "answer_key"))
    return statuses


def dummy_categories(candidates):
    return [CategoryClassification("unresolved", reason="test") for _ in candidates]


def test_fixture_usage_contexts_match_the_expected_scenarios(tmp_path):
    settings = Settings(data_dir=tmp_path)
    registry = load_registry(settings.catalog_path, settings.registry_exclusions_path)
    metadata = load_tool_metadata(settings.tool_metadata_path)
    events = parse_activity(FIXTURE.read_bytes())
    candidates = resolve_identities("bat_fixture", events, registry, metadata)
    scenarios = load_scenarios()

    assessed = assess_usage_contexts(
        events,
        candidates,
        answer_key_ai(candidates, scenarios),
        dummy_categories(candidates),
        metadata,
    )

    assert len(assessed) > 0
    assert all(a.rule_version == "owasp-usage-risk-v2.1" for a in assessed)
    assert all(a.explanation for a in assessed)
    # Every scenario event except non-AI usage is covered by a usage context: resolved AI
    # Tools get a tier, and unresolved AI status is recorded as not_assessed.
    covered_events = {eid for a in assessed for eid in a.context.event_ids}
    expected_events = {
        eid
        for s in scenarios
        if s["expected_risk_behavior"] != "not_applicable"
        for eid in s["event_ids"].split("|")
    }
    assert covered_events == expected_events
    tier_by_event = {eid: a.assessment.tier for a in assessed for eid in a.context.event_ids}
    for s in scenarios:
        if s["expected_risk_behavior"] == "not_assessed_ai_unresolved":
            assert {tier_by_event[eid] for eid in s["event_ids"].split("|")} == {"not_assessed"}


def test_contexts_keep_their_period_facts_and_rule_version(tmp_path):
    settings = Settings(data_dir=tmp_path)
    metadata = load_tool_metadata(settings.tool_metadata_path)
    events = parse_activity(FIXTURE.read_bytes())
    candidates = resolve_identities(
        "bat_fixture",
        events,
        load_registry(settings.catalog_path, settings.registry_exclusions_path),
        metadata,
    )

    assessed = assess_usage_contexts(
        events,
        candidates,
        answer_key_ai(candidates, load_scenarios()),
        dummy_categories(candidates),
        metadata,
    )

    cursor = next(a for a in assessed if a.metadata_id == "meta_02")
    assert cursor.context.department == "Engineering"
    assert cursor.context.first_observed_at <= cursor.context.last_observed_at
    assert cursor.facts.policy_status == "unapproved"
    assert "unapproved_tool" in cursor.assessment.flag_reasons
    assert cursor.rule_version == "owasp-usage-risk-v2.1"


def candidate(event_ids, outcome="observed_tool", name="Tool", domain="tool.example"):
    return CandidateIdentity(domain, (name,), event_ids, outcome, tool_id=f"tool:{name}")


def event(event_id, department="Sales", purpose="notes", sensitivity="internal"):
    return {
        "event_id": event_id,
        "occurred_at": f"2026-09-15T0{event_id[-1]}:00:00Z",
        "department": department,
        "usage_purpose": purpose,
        "data_sensitivity_tier": sensitivity,
    }


NO_METADATA = ToolMetadataSnapshot(rows=())


def test_a_tool_without_dataset_b_facts_is_unresolved_not_medium():
    cands = [candidate(("e1",))]
    assessed = assess_usage_contexts(
        [event("e1")],
        cands,
        [AiDetermination("ai", "test")],
        dummy_categories(cands),
        NO_METADATA,
    )

    assert [a.assessment.tier for a in assessed] == ["unresolved"]
    assert assessed[0].metadata_id is None
    assert "insufficient_evidence_for_tier" in assessed[0].assessment.flag_reasons


def test_non_ai_gets_no_context_and_unresolved_usage_is_not_assessed():
    candidates = [
        candidate(("e1",), name="A"),
        candidate(("e2",), name="B"),
        candidate(("e3",), outcome="unresolved_candidate", name="C"),
    ]
    ai = [
        AiDetermination("non_ai", "test"),
        AiDetermination("unresolved", "test"),
        AiDetermination("ai", "test"),
    ]

    assessed = assess_usage_contexts(
        [event("e1"), event("e2"), event("e3")],
        candidates,
        ai,
        dummy_categories(candidates),
        NO_METADATA,
    )

    by_name = {a.context.application_name: a for a in assessed}
    assert set(by_name) == {"B", "C"}  # non-AI "A" gets no context
    unresolved_ai, unresolved_identity = by_name["B"], by_name["C"]
    for a in (unresolved_ai, unresolved_identity):
        assert a.assessment.tier == "not_assessed"
        assert a.assessment.investigation_flag
        assert "tool_not_assessed" in a.assessment.flag_reasons
        assert "Not assessed because" in a.explanation
    assert "ai_status_unresolved" in unresolved_ai.assessment.reason_codes
    assert "identity_unresolved" not in unresolved_ai.assessment.reason_codes
    assert unresolved_identity.assessment.reason_codes[0] == "identity_unresolved"


def test_one_tool_splits_by_department_purpose_and_sensitivity_with_blanks_unknown():
    events = [
        event("e1"),
        event("e2"),
        event("e3", department="Finance"),
        event("e4", purpose=None, sensitivity=""),
    ]
    cands = [candidate(("e1", "e2", "e3", "e4"))]

    assessed = assess_usage_contexts(
        events,
        cands,
        [AiDetermination("ai", "test")],
        dummy_categories(cands),
        NO_METADATA,
    )

    contexts = {
        (a.context.department, a.context.usage_purpose, a.context.data_sensitivity_tier): (
            a.context.event_ids,
            a.context.first_observed_at,
            a.context.last_observed_at,
        )
        for a in assessed
    }
    assert contexts == {
        ("Sales", "notes", "internal"): (("e1", "e2"), "2026-09-15T01:00:00Z", "2026-09-15T02:00:00Z"),
        ("Finance", "notes", "internal"): (("e3",), "2026-09-15T03:00:00Z", "2026-09-15T03:00:00Z"),
        ("Sales", "unknown", "unknown"): (("e4",), "2026-09-15T04:00:00Z", "2026-09-15T04:00:00Z"),
    }


def test_default_pipeline_runs_risk_assessment_last_and_pins_the_rule_version(data_dir):
    captured = {}
    client = fixture_client(data_dir)
    pipeline = client.app.state.pipeline
    client.app.state.pipeline = Pipeline(
        phases=(*pipeline.phases, Phase("capture", lambda context: captured.update(context.results))),
        versions=pipeline.versions,
    )

    run = upload_fixture(client).json()["latest_run"]

    assert run["status"] == "succeeded"
    assert pipeline.phases[-1].name == "risk_assessment"
    assert run["versions"]["risk_assessment"] == "owasp-usage-risk-v2.1"
    assessed = captured["risk_assessments"]
    assert assessed
    pairs = list(zip(captured["identities"], captured["ai_determinations"], strict=True))
    resolved_ai = {
        c.tool_id for c, ai in pairs if ai.determination == "ai" and c.outcome != "unresolved_candidate"
    }
    tiered = {a.context.tool_id for a in assessed if a.assessment.tier != "not_assessed"}
    assert tiered == resolved_ai
    not_assessed = {a.context.tool_id for a in assessed if a.assessment.tier == "not_assessed"}
    expected_not_assessed = {
        c.tool_id or f"unresolved:{c.domain}"
        for c, ai in pairs
        if ai.determination != "non_ai" and (ai.determination != "ai" or c.outcome == "unresolved_candidate")
    }
    assert not_assessed == expected_not_assessed
