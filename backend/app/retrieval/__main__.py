"""Index or search an existing local Analysis Run."""

import argparse
import json
from dataclasses import asdict
from pathlib import Path

from app.assistant.contracts import EventTimeRange, PinnedScope, RunReference
from app.config import Settings
from app.db.engine import migrate, open_database
from app.pipeline.identity import load_tool_metadata
from app.retrieval.service import ApplicationRetrieval
from app.runs import get_run


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, required=True)
    commands = parser.add_subparsers(dest="command", required=True)
    index = commands.add_parser("index")
    index.add_argument("run_id")
    index.add_argument("--metadata", type=Path, help="Verify this file matches the retained Dataset B snapshot")
    status = commands.add_parser("status")
    status.add_argument("run_id")
    search = commands.add_parser("search")
    search.add_argument("run_id")
    search.add_argument("query")
    search.add_argument("--limit", type=int, default=5)
    search.add_argument("--similar-to")
    search.add_argument("--start", default="0001-01-01T00:00:00Z")
    search.add_argument("--end", default="9999-12-31T23:59:59Z")
    args = parser.parse_args()

    settings = Settings(data_dir=args.data_dir)
    if not settings.database_path.is_file():
        parser.error("No local database found in --data-dir.")
    engine = open_database(settings.database_path)
    migrate(engine)
    service = ApplicationRetrieval.from_settings(engine, settings)
    if args.command == "index":
        snapshot = load_tool_metadata(args.metadata) if args.metadata else None
        print(json.dumps({"new_vectors": service.index_run(args.run_id, metadata=snapshot)}))
        return

    with engine.connect() as connection:
        run = get_run(connection, args.run_id)
        state = service.run_statuses(connection, (args.run_id,)).get(args.run_id, "unindexed")
    if args.command == "status":
        if run is None:
            parser.error("Analysis Run not found.")
        print(json.dumps({"analysis_status": run.status, "index_status": state}))
        return
    if run is None or run.status != "succeeded":
        parser.error("Search requires an existing successful Analysis Run.")
    if state != "ready":
        parser.error(f"Application index is {state}; run the index command.")
    scope = PinnedScope(
        runs=(RunReference(batch_id=run.batch_id, run_id=run.run_id),),
        event_time=EventTimeRange(start=args.start, end=args.end),
    )
    result = service.search(scope, args.query, limit=args.limit, similar_to=args.similar_to)
    payload = asdict(result)
    payload["hits"] = [
        {**asdict(hit), "run": hit.run.model_dump(), "evidence": [ref.model_dump() for ref in hit.evidence]}
        for hit in result.hits
    ]
    print(json.dumps(payload, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
