from contextlib import asynccontextmanager
from dataclasses import replace

from fastapi import Depends, FastAPI

from app.api import batches, runs
from app.api import applications
from app.api import assistant
from app.api import overview
from app.api import contexts, events
from app.api import evidence
from app.api.query import reject_unknown_query_parameters
from app.assistant.adapters import build_tool_registry
from app.assistant.graph import Assistant, ExecutionLimits
from app.assistant.model import GeminiModel
from app.assistant.store import fail_interrupted_turns
from app.config import Settings
from app.db.engine import migrate, open_database
from app.errors import register_error_handlers
from app.evidence import EvidenceSources
from app.pipeline import Pipeline
from app.pipeline.default import default_pipeline
from app.retrieval.corpus import GovernanceCorpus
from app.retrieval.service import ApplicationRetrieval
from app.runs import fail_interrupted_runs
from app.versioning import current_code_commit


def create_app(
    settings: Settings | None = None, pipeline: Pipeline | None = None,
    *, retrieval: ApplicationRetrieval | None = None
) -> FastAPI:
    settings = settings or Settings.from_env()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    engine = open_database(settings.database_path)
    migrate(engine)
    fail_interrupted_runs(engine)
    fail_interrupted_turns(engine)

    limits = ExecutionLimits()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        model = GeminiModel.from_settings(settings)
        app.state.assistant_model = model
        try:
            app.state.assistant = (
                Assistant(engine, model, app.state.assistant_tool_registry, limits)
                if model is not None else None
            )
            yield
        finally:
            try:
                if model is not None:
                    await model.aclose()
            finally:
                app.state.assistant_model = None
                app.state.assistant = None

    app = FastAPI(
        lifespan=lifespan,
        title="AI Tool Governance API",
        dependencies=[Depends(reject_unknown_query_parameters)],
    )
    app.state.assistant_model = None
    app.state.assistant = None
    app.state.settings = settings
    app.state.engine = engine
    automatic = pipeline is None or retrieval is not None
    pipeline = pipeline or default_pipeline(settings)
    retrieval = retrieval or ApplicationRetrieval.from_settings(engine, settings)
    if automatic and pipeline.after_success is None:
        pipeline = replace(pipeline, after_success=retrieval.index_run)
    app.state.pipeline = pipeline
    app.state.application_retrieval = retrieval
    corpus = GovernanceCorpus.from_settings(settings)
    app.state.governance_corpus = corpus
    evidence_sources = EvidenceSources(
        passages=corpus.resolve_passage if corpus is not None else None,
    )
    app.state.evidence_sources = evidence_sources
    app.state.assistant_tool_registry = build_tool_registry(
        engine,
        settings,
        limits=limits,
        sources=evidence_sources,
        retrieval=retrieval,
        corpus=corpus,
    )
    app.state.code_commit = current_code_commit()
    register_error_handlers(app)
    app.include_router(batches.router)
    app.include_router(runs.router)
    app.include_router(applications.router)
    app.include_router(overview.router)
    app.include_router(contexts.router)
    app.include_router(events.router)
    app.include_router(evidence.router)
    app.include_router(assistant.router)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app
