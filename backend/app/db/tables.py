from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Column,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Table,
    Text,
    UniqueConstraint,
    text,
)

metadata = MetaData()

# Timestamps are stored as UTC text in the uploaded `YYYY-MM-DDTHH:MM:SSZ` form so
# they sort lexicographically in SQLite.

batches = Table(
    "batches",
    metadata,
    Column("batch_id", String, primary_key=True),
    Column("original_filename", String, nullable=False),
    Column("raw_artifact_path", String, nullable=False),
    Column("sha256", String(64), nullable=False, unique=True),
    Column("schema_version", String, nullable=False),
    Column("uploaded_at", String, nullable=False),
    Column("activity_start", String, nullable=False),
    Column("activity_end", String, nullable=False),
    Column("event_count", Integer, nullable=False),
)

activity_events = Table(
    "activity_events",
    metadata,
    Column("batch_id", String, ForeignKey("batches.batch_id"), primary_key=True),
    Column("event_id", String, primary_key=True),
    Column("occurred_at", String, nullable=False),
    Column("employee_id", String, nullable=False),
    Column("department", String, nullable=False),
    Column("job_role", String),
    Column("application_name", String, nullable=False),
    Column("domain", String, nullable=False),
    Column("event_type", String),
    Column("usage_purpose", String),
    Column("data_sensitivity_tier", String),
    Index("ix_activity_events_batch_time", "batch_id", "occurred_at"),
)

analysis_runs = Table(
    "analysis_runs",
    metadata,
    Column("run_id", String, primary_key=True),
    Column("batch_id", String, ForeignKey("batches.batch_id"), nullable=False),
    Column("attempt_number", Integer, nullable=False),
    Column("status", String, nullable=False),
    Column("started_at", String, nullable=False),
    Column("completed_at", String),
    Column("versions", JSON, nullable=False),
    Column("code_commit", String),
    Column("failure_summary", String),
    Column("failure_phase", String),
    CheckConstraint(
        "status IN ('running', 'succeeded', 'failed')", name="ck_analysis_runs_status"
    ),
    UniqueConstraint("batch_id", "attempt_number"),
    # At most one running Run per Batch; a second start fails on insert.
    Index(
        "ux_analysis_runs_one_running_per_batch",
        "batch_id",
        unique=True,
        sqlite_where=text("status = 'running'"),
    ),
)

# Jev answers keyed by a hash of the full request body; a changed question, model or
# page text is a different key.
jev_responses = Table(
    "jev_responses",
    metadata,
    Column("request_hash", String(64), primary_key=True),
    Column("model", String, nullable=False),
    Column("response", JSON, nullable=False),
    Column("created_at", String, nullable=False),
)

# One row per Usage Context assessed in a succeeded Run; written with the Run's success so a
# failed Run leaves none.
usage_context_assessments = Table(
    "usage_context_assessments",
    metadata,
    Column("run_id", String, ForeignKey("analysis_runs.run_id"), primary_key=True),
    Column("context_number", Integer, primary_key=True),
    Column("tool_id", String, nullable=False),
    Column("application_name", String, nullable=False),
    Column("domain", String, nullable=False),
    Column("category", String),
    Column("department", String, nullable=False),
    Column("usage_purpose", String, nullable=False),
    Column("data_sensitivity_tier", String, nullable=False),
    Column("event_ids", JSON, nullable=False),
    Column("event_count", Integer, nullable=False),
    Column("first_observed_at", String, nullable=False),
    Column("last_observed_at", String, nullable=False),
    Column("metadata_id", String),
    Column("facts", JSON, nullable=False),
    Column("tier", String, nullable=False),
    Column("reason_codes", JSON, nullable=False),
    Column("unknown_facts", JSON, nullable=False),
    Column("investigation_flag", Boolean, nullable=False),
    Column("flag_reasons", JSON, nullable=False),
    Column("rule_version", String, nullable=False),
    Column("category_method", String),
    Column("interaction_class", String),
    Column("event_types", JSON),
    Column("distinct_employee_count", Integer),
    Column("governance_level", String),
    Column("exposure_level", String),
    Column("sensitivity_assumed", Boolean),
    Column("base_tier", String),
    Column("escalation", String),
    Column("escalation_reason", String),
    Column("tier_raised", Boolean),
    Column("escalation_event_ids", JSON),
    Column("purpose_class", String),
    Column("concern_tags", JSON),
    Column("fact_scope", String),
    Column("framework_refs", JSON),
    Column("explanation", Text),
    Column("explanation_parts", JSON),
    CheckConstraint(
        "tier IN ('High', 'Medium', 'Low', 'unresolved', 'not_assessed')",
        name="ck_usage_context_assessments_tier",
    ),
    Index("ix_usage_context_assessments_run_tier", "run_id", "tier"),
)

# Per-stage results of a succeeded Run, written in the same transaction as its
# assessments. `candidate_number` is the Tool Candidate's 1-based position in the
# Run's identity output; it identifies unresolved candidates, which have no Tool ID.
tool_candidates = Table(
    "tool_candidates",
    metadata,
    Column("run_id", String, ForeignKey("analysis_runs.run_id"), primary_key=True),
    Column("candidate_number", Integer, primary_key=True),
    Column("domain", String, nullable=False),
    Column("application_names", JSON, nullable=False),
    Column("event_ids", JSON, nullable=False),
    Column("event_count", Integer, nullable=False),
    Column("outcome", String, nullable=False),
    Column("tool_id", String),
    Column("basis", String),
    Column("reason", String),
    Column("catalog_tool_ids", JSON, nullable=False),
    Column("metadata_id", String),
    Index("ix_tool_candidates_run_tool", "run_id", "tool_id"),
)

ai_determinations = Table(
    "ai_determinations",
    metadata,
    Column("run_id", String, primary_key=True),
    Column("candidate_number", Integer, primary_key=True),
    Column("determination", String, nullable=False),
    Column("stage", String, nullable=False),
    Column("reason", String),
    Column("model", String),
    Column("probabilities", JSON(none_as_null=True)),
    Column("evidence", JSON, nullable=False),
    Column("needs_review", Boolean, nullable=False),
    Column("source", JSON(none_as_null=True)),
    Column("text_supplied", Boolean),
    ForeignKeyConstraint(
        ["run_id", "candidate_number"],
        ["tool_candidates.run_id", "tool_candidates.candidate_number"],
    ),
)

category_classifications = Table(
    "category_classifications",
    metadata,
    Column("run_id", String, primary_key=True),
    Column("candidate_number", Integer, primary_key=True),
    Column("outcome", String, nullable=False),
    Column("method", String),
    Column("category", String),
    Column("reason", String),
    Column("share", Float),
    Column("neighbors", JSON, nullable=False),
    Column("source", JSON(none_as_null=True)),
    ForeignKeyConstraint(
        ["run_id", "candidate_number"],
        ["tool_candidates.run_id", "tool_candidates.candidate_number"],
    ),
)

website_captures = Table(
    "website_captures",
    metadata,
    Column("run_id", String, ForeignKey("analysis_runs.run_id"), primary_key=True),
    Column("domain", String, primary_key=True),
    Column("requested_url", String, nullable=False),
    Column("captured_at", String, nullable=False),
    Column("outcome", String, nullable=False),
    Column("detail", String),
    Column("final_url", String),
    Column("title", String),
    Column("page_metadata", JSON, nullable=False),
    Column("headings", JSON, nullable=False),
    Column("main_text", String, nullable=False),
)

run_metadata_snapshots = Table(
    "run_metadata_snapshots",
    metadata,
    Column("run_id", String, ForeignKey("analysis_runs.run_id"), primary_key=True),
    Column("source_version", String, nullable=False),
    Column("sha256", String(64)),
    Column("content", LargeBinary),
    CheckConstraint("(content IS NULL) = (sha256 IS NULL)"),
)

application_retrieval_status = Table(
    "application_retrieval_status",
    metadata,
    Column("run_id", String, ForeignKey("analysis_runs.run_id"), primary_key=True),
    Column("index_version", String, primary_key=True),
    Column("status", String, nullable=False),
    CheckConstraint("status IN ('ready', 'failed')"),
)


application_retrieval_records = Table(
    "application_retrieval_records",
    metadata,
    Column("record_id", Integer, primary_key=True),
    Column("run_id", String, nullable=False),
    Column("candidate_number", Integer, nullable=False),
    Column("slot", String, nullable=False),
    Column("index_version", String, nullable=False),
    Column("source_hash", String(64), nullable=False),
    Column("search_text", Text, nullable=False),
    Column("source", JSON, nullable=False),
    Column("dimensions", Integer, nullable=False),
    Column("embedding", LargeBinary, nullable=False),
    Column("active", Boolean, nullable=False),
    ForeignKeyConstraint(
        ["run_id", "candidate_number"],
        ["tool_candidates.run_id", "tool_candidates.candidate_number"],
    ),
    UniqueConstraint("run_id", "candidate_number", "slot", "index_version", "source_hash"),
    CheckConstraint("dimensions > 0 AND length(embedding) = dimensions * 4"),
)
Index(
    "uq_application_retrieval_active",
    application_retrieval_records.c.run_id,
    application_retrieval_records.c.candidate_number,
    application_retrieval_records.c.slot,
    application_retrieval_records.c.index_version,
    unique=True,
    sqlite_where=application_retrieval_records.c.active,
)


assistant_turns = Table(
    "assistant_turns",
    metadata,
    Column("turn_id", String, primary_key=True),
    Column("thread_id", String),
    Column("question", String, nullable=False),
    Column("scope", JSON, nullable=False),
    Column("model_id", String, nullable=False),
    Column("prompt_version", String, nullable=False),
    Column("status", String, nullable=False),
    Column("started_at", String, nullable=False),
    Column("completed_at", String),
    Column("answer", JSON(none_as_null=True)),
    Column("failure", JSON(none_as_null=True)),
    Index("ix_assistant_turns_thread_id", "thread_id", "started_at"),
    CheckConstraint(
        "(status = 'running' AND completed_at IS NULL AND answer IS NULL AND failure IS NULL) OR "
        "(status = 'succeeded' AND completed_at IS NOT NULL AND answer IS NOT NULL AND failure IS NULL) OR "
        "(status = 'failed' AND completed_at IS NOT NULL AND answer IS NULL AND failure IS NOT NULL)",
        name="ck_assistant_turns_state",
    ),
)

assistant_steps = Table(
    "assistant_steps",
    metadata,
    Column("turn_id", String, ForeignKey("assistant_turns.turn_id"), primary_key=True),
    Column("step_id", String, primary_key=True),
    Column("sequence", Integer, nullable=False),
    Column("receipt", JSON, nullable=False),
    UniqueConstraint("turn_id", "sequence"),
    CheckConstraint("sequence >= 1", name="ck_assistant_steps_sequence"),
)

assistant_evidence = Table(
    "assistant_evidence",
    metadata,
    Column("turn_id", String, primary_key=True),
    Column("evidence_id", String, primary_key=True),
    Column("step_id", String, nullable=False),
    Column("source", JSON, nullable=False),
    ForeignKeyConstraint(
        ["turn_id", "step_id"],
        ["assistant_steps.turn_id", "assistant_steps.step_id"],
    ),
)

assistant_model_calls = Table(
    "assistant_model_calls",
    metadata,
    Column("turn_id", String, ForeignKey("assistant_turns.turn_id"), primary_key=True),
    Column("sequence", Integer, primary_key=True),
    Column("provider", String, nullable=False),
    Column("requested_model", String, nullable=False),
    Column("context_sha256", String(64), nullable=False),
    Column("started_at", String, nullable=False),
    Column("completed_at", String),
    Column("status", String, nullable=False),
    Column("metadata", JSON, nullable=False),
    Column("failure", JSON(none_as_null=True)),
    CheckConstraint("sequence >= 1", name="ck_assistant_model_calls_sequence"),
    CheckConstraint(
        "length(context_sha256) = 64", name="ck_assistant_model_calls_hash"
    ),
    CheckConstraint(
        "(status = 'running' AND completed_at IS NULL AND failure IS NULL) OR "
        "(status = 'succeeded' AND completed_at IS NOT NULL AND failure IS NULL) OR "
        "(status = 'failed' AND completed_at IS NOT NULL AND failure IS NOT NULL)",
        name="ck_assistant_model_calls_state",
    ),
)
