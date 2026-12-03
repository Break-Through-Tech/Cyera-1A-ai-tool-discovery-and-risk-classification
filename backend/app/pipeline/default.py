from concurrent.futures import ThreadPoolExecutor
from importlib.metadata import version

from sqlalchemy import Connection, select

from app.ai_determination.cascade import configuration_version, determine_ai
from app.ai_determination.jev import CachedJudge, JevClient, Judge
from app.category.classify import classify_category
from app.category.classify import configuration_version as category_version
from app.category.embedder import Embed, FastembedEmbedder
from app.category.neighbors import load_neighbor_index
from app.config import Settings
from app.db.tables import activity_events
from app.enrichment.destinations import Resolver, system_resolver
from app.enrichment.fetch import HttpClient, fetch_homepages
from app.enrichment.http import CurlHttpClient
from app.pipeline import Phase, Pipeline, RunContext
from app.pipeline.identity import (
    ToolMetadataSnapshot,
    load_registry,
    load_tool_metadata,
    resolve_identities,
)
from app.pipeline.metadata import save_run_metadata
from app.pipeline.risk import RISK_RULE_VERSION
from app.pipeline.usage_contexts import RESOLVED_OUTCOMES, assess_usage_contexts
from app.results import save_assessments, save_stage_results

WEBSITE_ENRICHMENT_VERSION = (
    f"homepage-v1;curl_cffi={version('curl_cffi')};"
    f"beautifulsoup4={version('beautifulsoup4')};trafilatura={version('trafilatura')}"
)
JUDGE_WORKERS = 4


def default_pipeline(
    settings: Settings,
    http: HttpClient | None = None,
    resolve: Resolver | None = None,
    jev: Judge | None = None,
    embed: Embed | None = None,
) -> Pipeline:
    """The application's analysis pipeline, with its versioned inputs loaded once at startup."""
    registry = load_registry(settings.catalog_path, settings.registry_exclusions_path)
    metadata = (
        load_tool_metadata(settings.tool_metadata_path) if settings.tool_metadata_path.is_file()
        else ToolMetadataSnapshot((), "missing")
    )
    index = load_neighbor_index(settings.neighbor_index_path)
    http = http or CurlHttpClient()
    resolve = resolve or system_resolver
    jev = jev or JevClient(settings.typesafe_api_key)
    embed = embed or FastembedEmbedder(index.model, settings.models_dir)
    prefer_supplied = settings.prefer_supplied_description

    def resolve_identity(context: RunContext) -> None:
        with context.engine.connect() as connection:
            events = connection.execute(
                select(
                    activity_events.c.event_id,
                    activity_events.c.application_name,
                    activity_events.c.domain,
                )
                .where(activity_events.c.batch_id == context.batch_id)
                .order_by(activity_events.c.occurred_at, activity_events.c.event_id)
            ).mappings().all()
        context.results["identities"] = resolve_identities(
            context.batch_id, events, registry, metadata
        )

    def fetch_websites(context: RunContext) -> None:
        domains = {candidate.domain for candidate in context.results["identities"]}
        context.results["captures_by_domain"] = fetch_homepages(domains, http, resolve)

    def ai_determination(context: RunContext) -> None:
        judge = CachedJudge(context.engine, jev)
        captures = context.results["captures_by_domain"]
        with ThreadPoolExecutor(max_workers=JUDGE_WORKERS) as pool:
            context.results["ai_determinations"] = list(
                pool.map(
                    lambda candidate: determine_ai(
                        candidate, captures, metadata, judge, prefer_supplied
                    ),
                    context.results["identities"],
                )
            )

    def category_classification(context: RunContext) -> None:
        context.results["category_classifications"] = [
            classify_category(candidate, ai, registry, index, embed)
            for candidate, ai in zip(
                context.results["identities"], context.results["ai_determinations"], strict=True
            )
        ]

    def risk_assessment(context: RunContext) -> None:
        with context.engine.connect() as connection:
            events = connection.execute(
                select(
                    activity_events.c.event_id,
                    activity_events.c.occurred_at,
                    activity_events.c.employee_id,
                    activity_events.c.department,
                    activity_events.c.event_type,
                    activity_events.c.usage_purpose,
                    activity_events.c.data_sensitivity_tier,
                ).where(activity_events.c.batch_id == context.batch_id)
            ).mappings().all()
        context.results["risk_assessments"] = assess_usage_contexts(
            events,
            context.results["identities"],
            context.results["ai_determinations"],
            context.results["category_classifications"],
            metadata,
        )

    def save(connection: Connection, context: RunContext) -> None:
        save_run_metadata(connection, context.run_id, metadata)
        save_stage_results(
            connection,
            context.run_id,
            context.results["identities"],
            context.results["ai_determinations"],
            context.results["category_classifications"],
            context.results["captures_by_domain"],
        )
        # A Tool's contexts come only from its resolved, AI-positive candidates; the first of
        # them speaks for the Tool, as in the application inventory.
        categories: dict[str, str | None] = {}
        for candidate, ai, classification in zip(
            context.results["identities"],
            context.results["ai_determinations"],
            context.results["category_classifications"],
            strict=True,
        ):
            if candidate.outcome in RESOLVED_OUTCOMES and ai.determination == "ai":
                categories.setdefault(candidate.tool_id, classification.category)
        save_assessments(
            connection, context.run_id, context.results["risk_assessments"], categories
        )

    return Pipeline(
        phases=(
            Phase("resolve_identity", resolve_identity),
            Phase("fetch_websites", fetch_websites),
            Phase("ai_determination", ai_determination),
            Phase("category_classification", category_classification),
            Phase("risk_assessment", risk_assessment),
        ),
        versions={
            "known_tool_registry": registry.version,
            "tool_metadata_snapshot": metadata.version,
            "website_enrichment": WEBSITE_ENRICHMENT_VERSION,
            "ai_determination": configuration_version(prefer_supplied),
            "category_classification": category_version(index, prefer_supplied),
            "risk_assessment": RISK_RULE_VERSION,
        },
        save=save,
    )
