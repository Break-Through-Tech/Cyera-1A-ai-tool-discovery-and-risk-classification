"""Index and search retained evidence for observed applications in successful Runs."""

import hashlib
import json
from dataclasses import dataclass
from threading import Lock
from typing import Sequence

import numpy as np
from sqlalchemy import Connection, Engine, and_, select, update
from sqlalchemy.dialects.sqlite import insert

from app.assistant.contracts import PinnedScope, RecordEvidence, RunReference
from app.assistant.tools import RetrieveContextArgs
from app.category.embedder import Embed, FastembedEmbedder
from app.config import Settings
from app.db.tables import (
    activity_events,
    ai_determinations,
    analysis_runs,
    application_retrieval_records as records,
    application_retrieval_status as readiness,
    tool_candidates,
    website_captures,
)
from app.pipeline.identity import ToolMetadataSnapshot, normalize_name
from app.pipeline.metadata import load_run_metadata
from app.runs import get_run
from app.scope import (
    CATEGORIES,
    CATEGORY_OUTCOMES,
    Filters,
    event_time_bound,
    resolve_scope,
    scoped_events,
)

# Conservative byte budget below BGE's 512-token input limit.
TEXT_BYTES = 480
DESCRIPTION = "description"


class RetrievalQueryError(ValueError):
    """Valid tool arguments that cannot be used for this search."""


@dataclass(frozen=True)
class RetrievalHit:
    run: RunReference
    candidate_number: int
    application_name: str
    domain: str
    similarity: float
    index_record_id: int
    search_text: str
    source: dict
    evidence: tuple[RecordEvidence, ...]


@dataclass(frozen=True)
class SearchResult:
    hits: tuple[RetrievalHit, ...]
    eligible_candidates: int
    searchable_candidates: int
    truncated: bool


def _bounded(text: str) -> str:
    return " ".join(text.split()).encode()[:TEXT_BYTES].decode(errors="ignore").strip()


def _fingerprint(text: str, source: dict) -> str:
    payload = json.dumps([text, source], sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(payload.encode()).hexdigest()


def _description(candidate, capture, ai, metadata: ToolMetadataSnapshot | None):
    name = candidate["application_names"][0]
    row = metadata.find(candidate["domain"], normalize_name(name)) if metadata else None
    supplied = (row or {}).get("functionality_text", "").strip()
    if supplied:
        return supplied, {
            "kind": "supplied_description",
            "metadata_id": row["metadata_id"],
            "snapshot_version": metadata.version,
            "snapshot_sha256": metadata.sha256,
            "role": row.get("functionality_source_role"),
            "url": row.get("functionality_source_url"),
        }
    if capture and capture["outcome"] == "extracted":
        page_metadata = capture["page_metadata"]
        summary = page_metadata.get("description") or page_metadata.get("og:description")
        excerpt = " ".join(
            piece for piece in (summary, capture["main_text"], *capture["headings"]) if piece
        ).strip()
        if excerpt:
            return excerpt, {
                "kind": "website_capture",
                "record_id": candidate["domain"],
                "url": capture["final_url"] or capture["requested_url"],
                "captured_at": capture["captured_at"],
            }
    if ai:
        for number, sentence in enumerate(ai["evidence"], start=1):
            if sentence["sentence"].strip():
                return sentence["sentence"], {
                    "kind": "ai_evidence_sentence",
                    "record_id": f"{candidate['candidate_number']}:{number}",
                    "origin": ai["source"],
                }
    return None


def _documents(connection: Connection, run_id: str, metadata: ToolMetadataSnapshot | None):
    batch_id = analysis_runs.c.batch_id
    run_batch = select(batch_id).where(analysis_runs.c.run_id == run_id).scalar_subquery()
    candidates = tool_candidates
    captures = website_captures
    ai = ai_determinations
    tables = candidates.outerjoin(
        captures, and_(captures.c.run_id == candidates.c.run_id, captures.c.domain == candidates.c.domain)
    ).outerjoin(
        ai, and_(ai.c.run_id == candidates.c.run_id, ai.c.candidate_number == candidates.c.candidate_number)
    )
    purpose_by_event = dict(connection.execute(
        select(activity_events.c.event_id, activity_events.c.usage_purpose)
        .where(activity_events.c.batch_id == run_batch)
    ).all())
    for row in connection.execute(select(candidates, captures, ai).select_from(tables)
                                  .where(candidates.c.run_id == run_id)).mappings():
        candidate = {column.name: row[column] for column in candidates.c}
        capture = {column.name: row[column] for column in captures.c} if row[captures.c.run_id] else None
        determination = {column.name: row[column] for column in ai.c} if row[ai.c.run_id] else None
        number = candidate["candidate_number"]
        name = normalize_name(candidate["application_names"][0])
        description = _description(candidate, capture, determination, metadata)
        if description:
            excerpt, source = description
            source["name_basis"] = "normalized"
            source["content_sha256"] = hashlib.sha256(excerpt.encode()).hexdigest()
            yield number, DESCRIPTION, _bounded(f"{name}. {excerpt}"), source
        purposes = {purpose_by_event.get(event_id) for event_id in candidate["event_ids"]}
        for purpose in sorted(value for value in purposes if value and value.casefold() != "unknown"):
            text = _bounded(f"{name}. Supplied usage purpose: {purpose.replace('_', ' ')}")
            yield number, f"purpose:{purpose}", text, {
                "kind": "usage_purpose", "purpose": purpose, "name_basis": "normalized",
            }


class ApplicationRetrieval:
    def __init__(
        self, engine: Engine, embed: Embed, *, index_version: str, dimensions: int,
        min_similarity: float = 0.65, min_seed_similarity: float = 0.74,
    ):
        if (dimensions < 1 or not 0 <= min_similarity <= 1
                or not 0 <= min_seed_similarity <= 1 or not index_version.strip()):
            raise ValueError("Invalid retrieval index configuration.")
        self.engine = engine
        self.embed = embed
        self.index_version = index_version
        self.dimensions = dimensions
        self.min_similarity = min_similarity
        self.min_seed_similarity = min_seed_similarity
        self._model_lock = Lock()
        self._index_lock = Lock()
        self.search_slot = Lock()

    @classmethod
    def from_settings(cls, engine: Engine, settings: Settings, *, min_similarity: float = 0.65):
        # Read the model pin only. The category catalog and neighbor vectors are unused.
        manifest = json.loads((settings.neighbor_index_path / "manifest.json").read_text(encoding="utf-8"))
        model = manifest["model"]
        runtime = manifest["runtime"]
        index_version = (
            f"application-v2/{model['repo']}@{model['revision']}"
            f"/{model['pooling']}-normalized/fastembed-{runtime['fastembed']}"
            f"/onnxruntime-{runtime['onnxruntime']}/unprefixed/f32le"
        )
        return cls(
            engine, FastembedEmbedder(model, settings.models_dir),
            index_version=index_version, dimensions=model["dim"], min_similarity=min_similarity,
        )

    def _validated(self, vectors, count: int) -> np.ndarray:
        raw = np.asarray(vectors)
        if raw.dtype.kind not in "fiu":
            raise ValueError("Invalid embedding values; expected real numbers.")
        with np.errstate(over="ignore", invalid="ignore"):
            matrix = raw.astype("<f4", copy=False)
        if matrix.shape != (count, self.dimensions) or not np.isfinite(matrix).all():
            raise ValueError("Invalid embedding dimensions or values.")
        if not np.allclose(np.linalg.norm(matrix, axis=1), 1, rtol=0, atol=1e-4):
            raise ValueError("Embeddings must have unit norm.")
        return matrix

    def index_run(self, run_id: str, *, metadata: ToolMetadataSnapshot | None = None) -> int:
        """Index a successful Run using its committed inputs; return new vector rows."""
        with self._index_lock:
            with self.engine.connect() as connection:
                run = get_run(connection, run_id)
                if run is None or run.status != "succeeded":
                    raise ValueError("Indexing requires an existing successful Analysis Run.")
            try:
                with self.engine.connect() as connection:
                    snapshot = load_run_metadata(connection, run_id)
                if metadata is not None and (
                    snapshot is None or snapshot.sha256 is None or metadata.sha256 != snapshot.sha256
                ):
                    raise ValueError("The supplied metadata differs from the Run's retained snapshot.")
                return self._index_run(run_id, snapshot)
            except Exception:
                with self.engine.begin() as connection:
                    self._set_status(connection, run_id, "failed")
                raise

    def _index_run(self, run_id: str, metadata: ToolMetadataSnapshot | None) -> int:
        with self.engine.connect() as connection:
            documents = list(_documents(connection, run_id, metadata))
            previous = connection.execute(select(
                records.c.candidate_number, records.c.slot, records.c.source_hash,
                records.c.active,
            ).where(self._partition(run_id))).mappings().all()
        wanted = {
            (number, slot, _fingerprint(text, source)): (text, source)
            for number, slot, text, source in documents
        }
        active = {(r["candidate_number"], r["slot"], r["source_hash"]) for r in previous if r["active"]}
        if wanted.keys() == active:
            with self.engine.begin() as connection:
                self._set_status(connection, run_id, "ready")
            return 0
        saved = {(r["candidate_number"], r["slot"], r["source_hash"]) for r in previous}
        missing = [key for key in wanted if key not in saved]
        # A provenance-only change can reuse a vector for the exact same text and model.
        texts = list(dict.fromkeys(wanted[key][0] for key in missing))
        cached = self._cached_vectors(texts)
        generated = [text for text in texts if text not in cached]
        if generated:
            matrix = self._embed(generated)
            cached.update(zip(generated, (vector.tobytes() for vector in matrix), strict=True))
        inserted = 0
        with self.engine.begin() as connection:
            # Acquire SQLite's writer lock before flipping active revisions.
            connection.execute(update(records).where(self._partition(run_id), records.c.active)
                               .values(active=False))
            for number, slot, source_hash in wanted:
                text, source = wanted[number, slot, source_hash]
                key = (
                    self._partition(run_id), records.c.candidate_number == number,
                    records.c.slot == slot, records.c.source_hash == source_hash,
                )
                if (number, slot, source_hash) in missing:
                    inserted += connection.execute(insert(records).values(
                        run_id=run_id, candidate_number=number, slot=slot,
                        index_version=self.index_version, source_hash=source_hash,
                        search_text=text, source=source, dimensions=self.dimensions,
                        embedding=cached[text], active=False,
                    ).on_conflict_do_nothing()).rowcount
                connection.execute(update(records).where(*key).values(active=True))
            self._set_status(connection, run_id, "ready")
        return inserted

    def _set_status(self, connection: Connection, run_id: str, status: str) -> None:
        statement = insert(readiness).values(
            run_id=run_id, index_version=self.index_version, status=status,
        )
        connection.execute(statement.on_conflict_do_update(
            index_elements=(readiness.c.run_id, readiness.c.index_version),
            set_={"status": status},
            where=(readiness.c.status != "ready") if status == "failed" else None,
        ))

    def run_statuses(self, connection: Connection, run_ids: Sequence[str]) -> dict[str, str]:
        """Missing rows are pending/unindexed, including interrupted initial materialization."""
        return dict(connection.execute(select(readiness.c.run_id, readiness.c.status).where(
            readiness.c.index_version == self.index_version, readiness.c.run_id.in_(run_ids),
        )).all())

    def _embed(self, texts: Sequence[str]) -> np.ndarray:
        with self._model_lock:
            return self._validated(self.embed(texts), len(texts))

    def _partition(self, run_id: str):
        return and_(records.c.run_id == run_id, records.c.index_version == self.index_version)

    def _cached_vectors(self, texts: Sequence[str]) -> dict[str, bytes]:
        vectors = {}
        with self.engine.connect() as connection:
            for offset in range(0, len(texts), 200):
                rows = connection.execute(
                    select(records.c.search_text, records.c.embedding, records.c.dimensions)
                    .where(records.c.index_version == self.index_version,
                           records.c.search_text.in_(texts[offset:offset + 200]))
                    .order_by(records.c.record_id)
                )
                for text, blob, dimensions in rows:
                    if text not in vectors:
                        self._decode(blob, dimensions)
                        vectors[text] = blob
        return vectors

    def _decode(self, blob: bytes, dimensions: int) -> np.ndarray:
        if dimensions != self.dimensions or len(blob) != dimensions * 4:
            raise ValueError("Stored embedding is incompatible with the retrieval model.")
        return self._validated(np.frombuffer(blob, dtype="<f4").reshape(1, -1), 1)[0]

    def search(
        self, scope: PinnedScope, query: str, *, limit: int = 5, similar_to: str | None = None,
    ) -> SearchResult:
        """Rank descriptions or eligible supplied purposes within an authorized pinned scope."""
        args = RetrieveContextArgs(query=query, limit=limit)
        formatted = " ".join(args.query.split())
        if len(formatted.encode()) > TEXT_BYTES:
            raise RetrievalQueryError(f"Search queries must fit within {TEXT_BYTES} UTF-8 bytes.")
        with self.engine.connect() as connection:
            candidates, documents, events = _eligible(connection, scope, self.index_version)
        if similar_to is not None:
            normalized = normalize_name(similar_to)
            seeds = [key for key, row in candidates.items()
                     if normalized in {normalize_name(row["domain"]), *map(normalize_name, row["application_names"])}]
            if len(seeds) != 1:
                raise RetrievalQueryError("Specify a uniquely identified application in the pinned scope.")
            seed = next((row for row in documents if _key(row) == seeds[0] and row["slot"] == DESCRIPTION), None)
            if seed is None:
                raise RetrievalQueryError("The selected application has no indexed description.")
            query_vector = self._decode(seed["embedding"], seed["dimensions"])
            documents = [row for row in documents if _key(row) != seeds[0] and row["slot"] == DESCRIPTION]
        elif documents:
            # The pinned BGE model supports unprefixed queries. On the approved fixture
            # this surfaced the coding and image matches missed by the default prefix.
            query_vector = self._embed([formatted])[0]
        else:
            return SearchResult((), len(candidates), 0, False)
        if not documents:
            return SearchResult((), len(candidates), 0, False)
        matrix = np.stack([self._decode(row["embedding"], row["dimensions"]) for row in documents])
        similarities = np.clip(matrix @ query_vector, -1, 1)
        ranked = sorted(zip(similarities, documents, strict=True),
                        key=lambda item: (-item[0], *_key(item[1]), item[1]["slot"]))
        matches = {}
        minimum = self.min_seed_similarity if similar_to is not None else self.min_similarity
        for score, row in ranked:
            key = _key(row)
            if score >= minimum and key not in matches:
                matches[key] = _hit(row, candidates[key], events[key], float(score))
        return SearchResult(
            tuple(list(matches.values())[:args.limit]), len(candidates),
            len({_key(row) for row in documents}), len(matches) > args.limit,
        )


def _key(row) -> tuple[str, int]:
    return row["run_id"], row["candidate_number"]


def _eligible(connection: Connection, pinned: PinnedScope, index_version: str):
    filters = pinned.filters
    if set(filters.categories) - (set(CATEGORIES) | set(CATEGORY_OUTCOMES)):
        raise ValueError("Unsupported Category filter.")
    scope = resolve_scope(connection, Filters(
        batch_ids=tuple(run.batch_id for run in pinned.runs),
        run_ids=tuple(run.run_id for run in pinned.runs),
        start=event_time_bound(pinned.event_time.start),
        end=event_time_bound(pinned.event_time.end),
        departments=filters.departments, categories=filters.categories,
        risk_tiers=filters.risk_tiers, flagged=filters.flagged,
    ))
    if {(item.batch_id, item.run_id) for item in scope.selections} != {
        (item.batch_id, item.run_id) for item in pinned.runs
    }:
        raise ValueError("The pinned Batch and Run pairs do not match.")
    events = scoped_events(scope)
    select_events = select(
        events.c.run_id, events.c.candidate_number, events.c.batch_id,
        events.c.event_id, events.c.usage_purpose, events.c.application_name,
    )
    if filters.ai_statuses:
        select_events = select_events.where(events.c.ai_determination.in_(filters.ai_statuses))
    eligible = select_events.cte("retrieval_events")
    keys = select(eligible.c.run_id, eligible.c.candidate_number).distinct().cte()
    candidate_join = and_(keys.c.run_id == tool_candidates.c.run_id,
                          keys.c.candidate_number == tool_candidates.c.candidate_number)
    candidates = {_key(row): row for row in connection.execute(
        select(tool_candidates).join(keys, candidate_join)
    ).mappings()}
    documents = connection.execute(select(records).join(keys, and_(
        keys.c.run_id == records.c.run_id, keys.c.candidate_number == records.c.candidate_number,
    )).where(
        records.c.active, records.c.index_version == index_version,
        records.c.source["name_basis"].as_string() == "normalized",
        (records.c.source["kind"].as_string() != "supplied_description")
        | records.c.source["snapshot_sha256"].as_string().is_not(None),
        (records.c.slot == DESCRIPTION) | select(1).where(
            eligible.c.run_id == records.c.run_id,
            eligible.c.candidate_number == records.c.candidate_number,
            eligible.c.usage_purpose == records.c.source["purpose"].as_string(),
        ).exists(),
    )).mappings().all()
    by_candidate = {}
    for row in connection.execute(select(eligible).order_by(eligible.c.event_id)).mappings():
        by_candidate.setdefault(_key(row), []).append(row)
    return candidates, documents, by_candidate


def _hit(row, candidate, events, score: float) -> RetrievalHit:
    source = row["source"]
    kind = source["kind"]
    event = next(event for event in events if kind != "usage_purpose"
                 or event["usage_purpose"] == source["purpose"])
    run = RunReference(batch_id=event["batch_id"], run_id=row["run_id"])
    evidence = [RecordEvidence(
        evidence_id=f"activity_event:{run.run_id}:{event['event_id']}", run=run,
        record_type="activity_event", record_id=event["event_id"],
    )]
    if kind in {"ai_evidence_sentence", "website_capture"}:
        evidence.append(RecordEvidence(
            evidence_id=f"{kind}:{run.run_id}:{source['record_id']}", run=run,
            record_type=kind, record_id=source["record_id"],
        ))
    evidence.append(RecordEvidence(
        evidence_id=f"application_retrieval:{run.run_id}:{row['record_id']}", run=run,
        record_type="application_retrieval", record_id=str(row["record_id"]),
    ))
    return RetrievalHit(
        run, row["candidate_number"], event["application_name"], candidate["domain"],
        score, row["record_id"], row["search_text"], source, tuple(evidence),
    )
