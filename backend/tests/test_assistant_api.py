from fastapi.testclient import TestClient

from app.assistant.contracts import FactualClaim, Finding
from app.assistant.graph import Assistant, ExecutionLimits
from app.assistant.integrations import (
    AnswerDecision,
    ModelMetadata,
    ModelResult,
    StopDecision,
    ToolCall,
)
from tests.test_batches import upload


class ScriptedModel:
    provider = "fixture"
    request_metadata = ModelMetadata()
    model_id = "gemini-test-scripted"

    def __init__(self, *decisions):
        self.decisions = iter(decisions)
        self.contexts = []

    async def decide(self, context):
        self.contexts.append(context)
        decision = next(self.decisions)
        if callable(decision):
            decision = decision(context)
        return ModelResult(
            decision=decision.model_dump(mode="json")
            if hasattr(decision, "model_dump")
            else decision,
            metadata=self.request_metadata,
        )


def attach_scripted_assistant(client: TestClient, *decisions) -> ScriptedModel:
    model = ScriptedModel(*decisions)
    client.app.state.assistant_model = model
    client.app.state.assistant = Assistant(
        client.app.state.engine,
        model,
        client.app.state.assistant_tool_registry,
        ExecutionLimits(),
    )
    return model


def test_status_unconfigured_by_default(client: TestClient):
    res = client.get("/assistant/status")
    assert res.status_code == 200
    assert res.json() == {"available": False, "model_id": None}


def test_create_turn_returns_503_when_unconfigured(client: TestClient):
    res = client.post("/assistant/turns", json={"question": "What tools were used?"})
    assert res.status_code == 503
    assert res.json()["code"] == "assistant_unavailable"


def test_status_available_when_configured(client: TestClient):
    attach_scripted_assistant(client)
    res = client.get("/assistant/status")
    assert res.status_code == 200
    assert res.json() == {"available": True, "model_id": "gemini-test-scripted"}


def test_create_turn_requires_successful_runs(client: TestClient):
    attach_scripted_assistant(client)
    res = client.post("/assistant/turns", json={"question": "What tools were used?"})
    assert res.status_code == 409
    assert res.json()["code"] == "no_successful_runs"


def test_create_turn_grounded_answer_and_trace_inspection(client: TestClient):
    batch = upload(client).json()
    run_id = batch["latest_run"]["run_id"]

    def answer_from_describe(context):
        sources = context.observations[-1].outcome.evidence
        return AnswerDecision(
            findings=(
                Finding(
                    facts=(
                        FactualClaim(
                            text="Dataset activity was summarized.",
                            evidence_ids=(sources[0].evidence_id,),
                        ),
                    ),
                    interpretation="This summarizes the uploaded batch.",
                    advisory_next_steps=("Review individual applications.",),
                ),
            )
        )

    attach_scripted_assistant(
        client,
        ToolCall(tool="describe_dataset", arguments={}),
        answer_from_describe,
    )

    res = client.post(
        "/assistant/turns",
        json={
            "question": "Summarize the dataset",
            "scope": {"batch_ids": [batch["batch_id"]]},
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "succeeded"
    assert body["question"] == "Summarize the dataset"
    assert body["model_id"] == "gemini-test-scripted"
    assert body["scope"]["runs"] == [
        {"batch_id": batch["batch_id"], "run_id": run_id}
    ]
    assert body["answer"]["kind"] == "grounded_answer"
    assert len(body["steps"]) == 1
    assert body["steps"][0]["tool"] == "describe_dataset"
    assert len(body["evidence"]) >= 1

    # Turn appears in history and can be re-fetched with steps & evidence.
    listed = client.get("/assistant/turns")
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["turn_id"] == body["turn_id"]

    fetched = client.get(f"/assistant/turns/{body['turn_id']}")
    assert fetched.status_code == 200
    assert fetched.json()["turn_id"] == body["turn_id"]
    assert len(fetched.json()["steps"]) == 1
    assert len(fetched.json()["evidence"]) == len(body["evidence"])


def test_create_turn_limited_response(client: TestClient):
    upload(client)
    attach_scripted_assistant(
        client,
        StopDecision(
            reason="clarification_required",
            message="Please specify which department you want to investigate.",
        ),
    )
    res = client.post("/assistant/turns", json={"question": "Tell me more"})
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "succeeded"
    assert body["answer"]["kind"] == "limited_response"
    assert body["answer"]["reason"] == "clarification_required"


def test_briefing_requires_single_run(client: TestClient):
    upload(client, filename="a.csv")
    upload(
        client,
        filename="b.csv",
        content=(
            b"event_id,timestamp,employee_id,department,application_name,domain\n"
            b"evt-b1,2026-10-01T10:00:00Z,emp-9,Finance,Notion,notion.so\n"
        ),
    )
    attach_scripted_assistant(client)
    res = client.post(
        "/assistant/turns",
        json={"question": "Brief everything", "briefing": True},
    )
    assert res.status_code == 422
    assert res.json()["code"] == "invalid_request"


def test_get_unknown_turn_returns_404(client: TestClient):
    res = client.get("/assistant/turns/turn_missing")
    assert res.status_code == 404
    assert res.json()["code"] == "turn_not_found"


def test_multi_turn_thread_passes_prior_history_to_model(client: TestClient):
    batch = upload(client).json()

    def answer_from_describe(context):
        sources = context.observations[-1].outcome.evidence
        return AnswerDecision(
            findings=(
                Finding(
                    facts=(
                        FactualClaim(
                            text="Three events were observed in the batch.",
                            evidence_ids=(sources[0].evidence_id,),
                        ),
                    ),
                    interpretation="Initial dataset summary.",
                ),
            )
        )

    model = attach_scripted_assistant(
        client,
        ToolCall(tool="describe_dataset", arguments={}),
        answer_from_describe,
        StopDecision(
            reason="clarification_required",
            message="Which department would you like to drill into?",
        ),
    )

    first = client.post(
        "/assistant/turns",
        json={
            "question": "Summarize the batch",
            "scope": {"batch_ids": [batch["batch_id"]]},
        },
    )
    assert first.status_code == 201
    thread_id = first.json()["thread_id"]
    assert thread_id and thread_id.startswith("thread_")
    assert model.contexts[0].history == ()

    second = client.post(
        "/assistant/turns",
        json={
            "question": "Drill into that further",
            "thread_id": thread_id,
        },
    )
    assert second.status_code == 201
    assert second.json()["thread_id"] == thread_id
    # Follow-up model call receives prior turn summary in history.
    assert len(model.contexts[-1].history) == 1
    assert model.contexts[-1].history[0].question == "Summarize the batch"
    assert "Three events were observed" in model.contexts[-1].history[0].summary

    # Listing by thread_id returns both turns chronologically.
    thread_turns = client.get(f"/assistant/turns?thread_id={thread_id}")
    assert thread_turns.status_code == 200
    assert [t["question"] for t in thread_turns.json()["items"]] == [
        "Summarize the batch",
        "Drill into that further",
    ]
