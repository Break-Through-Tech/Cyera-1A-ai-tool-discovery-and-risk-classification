"""Versioned governance guidance corpus: chunking, embedding, search, and evidence resolution."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import numpy as np
from sqlalchemy import Connection

from app.assistant.contracts import PassageEvidence
from app.category.embedder import Embed, FastembedEmbedder
from app.config import Settings
from app.evidence import (
    Applicability,
    EvidenceError,
    PassageReference,
    ResolvedEvidence,
    SourceIdentity,
)

CORPUS_VERSION = "governance-corpus-v1"
DEFAULT_MIN_SIMILARITY = 0.52
MAX_CHUNK_CHARS = 1000
MIN_CHUNK_CHARS = 180


@dataclass(frozen=True)
class GovernancePassage:
    corpus_version: str
    document_id: str
    document_version: str
    passage_id: str
    title: str
    section: str
    source_role: Literal["project_policy", "general_guidance", "tool_evidence"]
    source_url: str
    text: str

    def to_evidence(self, evidence_id: str | None = None) -> PassageEvidence:
        eid = evidence_id or (
            f"passage:{self.corpus_version}:{self.document_id}:"
            f"{self.document_version}:{self.passage_id}"
        )
        return PassageEvidence(
            evidence_id=eid,
            corpus_version=self.corpus_version,
            document_id=self.document_id,
            document_version=self.document_version,
            passage_id=self.passage_id,
            source_role=self.source_role,
            excerpt=self.text,
        )


@dataclass(frozen=True)
class PassageHit:
    passage: GovernancePassage
    similarity: float


class GovernanceCorpus:
    """In-memory vector index over versioned governance guidance passages."""

    def __init__(
        self,
        corpus_version: str,
        passages: tuple[GovernancePassage, ...],
        embeddings: np.ndarray,
        embed: Embed,
        manifest: dict[str, Any] | None = None,
    ):
        self.corpus_version = corpus_version
        self.passages = passages
        self._embeddings = embeddings.astype(np.float32, copy=False)
        self._embed = embed
        self.manifest = manifest or {}
        self._by_key = {
            (p.corpus_version, p.document_id, p.document_version, p.passage_id): p
            for p in passages
        }

    @classmethod
    def from_directory(
        cls,
        corpus_dir: Path,
        *,
        cache_dir: Path,
        embed: Embed | None = None,
    ) -> GovernanceCorpus | None:
        manifest_path = corpus_dir / "manifest.json"
        passages_path = corpus_dir / "passages.jsonl"
        embeddings_path = corpus_dir / "embeddings.npy"
        if not (
            manifest_path.is_file()
            and passages_path.is_file()
            and embeddings_path.is_file()
        ):
            return None
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        passages = tuple(
            GovernancePassage(**json.loads(line))
            for line in passages_path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        )
        embeddings = np.load(embeddings_path)
        embedder = embed or FastembedEmbedder(manifest["model"], cache_dir)
        return cls(
            corpus_version=manifest["corpus_version"],
            passages=passages,
            embeddings=embeddings,
            embed=embedder,
            manifest=manifest,
        )

    @classmethod
    def from_settings(
        cls, settings: Settings, *, embed: Embed | None = None
    ) -> GovernanceCorpus | None:
        return cls.from_directory(
            settings.governance_corpus_path,
            cache_dir=settings.models_dir,
            embed=embed,
        )

    def search(
        self,
        query: str,
        *,
        limit: int = 5,
        min_similarity: float = DEFAULT_MIN_SIMILARITY,
    ) -> tuple[PassageHit, ...]:
        cleaned = " ".join(query.split()).strip()
        if not cleaned or len(self.passages) == 0:
            return ()
        vector = self._embed([cleaned])[0].astype(np.float32)
        norm = float(np.linalg.norm(vector))
        if norm > 0:
            vector = vector / norm
        scores = self._embeddings @ vector
        order = np.argsort(-scores)
        hits: list[PassageHit] = []
        for idx in order:
            score = float(scores[int(idx)])
            if score < min_similarity:
                break
            hits.append(
                PassageHit(
                    passage=self.passages[int(idx)],
                    similarity=round(score, 4),
                )
            )
            if len(hits) >= limit:
                break
        return tuple(hits)

    def resolve_passage(
        self, _connection: Connection, reference: PassageReference
    ) -> ResolvedEvidence:
        if reference.corpus_version != self.corpus_version:
            raise EvidenceError(
                404,
                "source_version_unavailable",
                f"Governance corpus version '{reference.corpus_version}' is not loaded.",
            )
        key = (
            reference.corpus_version,
            reference.document_id,
            reference.document_version,
            reference.passage_id,
        )
        passage = self._by_key.get(key)
        if passage is None:
            raise EvidenceError(
                404,
                "passage_not_found",
                "Governance passage not found in this corpus version.",
            )
        return ResolvedEvidence(
            reference=reference,
            role="governance_guidance",
            source=SourceIdentity(
                type="governance_passage",
                id=f"{passage.document_id}:{passage.passage_id}",
                url=passage.source_url,
                version=passage.document_version,
            ),
            dates={},
            applicability=Applicability(
                subject_type="passage",
                subject_id=f"{passage.document_id}:{passage.passage_id}",
                statement=(
                    f"Excerpt from {passage.title} ({passage.document_version}), "
                    f"section '{passage.section}'. General framework guidance used to "
                    "inform governance criteria; not observed enterprise activity."
                ),
            ),
            versions={
                "corpus": passage.corpus_version,
                "document": passage.document_version,
            },
            record={
                "title": passage.title,
                "section": passage.section,
                "source_role": passage.source_role,
                "excerpt": passage.text,
            },
        )


# --- Corpus builder -----------------------------------------------------------------------


def _clean_text(raw: str) -> str:
    text = raw.replace("\r\n", "\n").replace("\x0c", "\n\n")
    # Collapse broken hyphenations from PDF extraction.
    text = re.sub(r"([a-z])-\n([a-z])", r"\1\2", text)
    return text


def _chunk_markdown(
    text: str,
    *,
    document_id: str,
    document_version: str,
    title: str,
    source_url: str,
    prefix: str,
) -> list[GovernancePassage]:
    lines = _clean_text(text).splitlines()
    section = title
    buffer: list[str] = []
    sections: list[tuple[str, str]] = []

    for line in lines:
        heading = re.match(r"^#{1,4}\s+(.+?)\s*$", line)
        if heading:
            body = "\n".join(buffer).strip()
            if body:
                sections.append((section, body))
            section = re.sub(r"[`*_]", "", heading.group(1)).strip()
            buffer = []
        else:
            buffer.append(line)
    tail = "\n".join(buffer).strip()
    if tail:
        sections.append((section, tail))

    return _pack_sections(
        sections,
        document_id=document_id,
        document_version=document_version,
        title=title,
        source_url=source_url,
        prefix=prefix,
    )


def _chunk_plain_text(
    text: str,
    *,
    document_id: str,
    document_version: str,
    title: str,
    source_url: str,
    prefix: str,
) -> list[GovernancePassage]:
    cleaned = _clean_text(text)
    paragraphs = [
        " ".join(p.split())
        for p in re.split(r"\n{2,}", cleaned)
        if len(" ".join(p.split())) >= 30
    ]
    sections: list[tuple[str, str]] = []
    current_section = title
    current_paras: list[str] = []

    for para in paragraphs:
        # Detect short uppercase or numbered section headings from PDF text.
        if (
            len(para) <= 90
            and not para.endswith(".")
            and (
                re.match(r"^(Part\s+\d|Section\s+\d|\d+(\.\d+)*\s+[A-Z]|GOVERN|MAP|MEASURE|MANAGE|Appendix)", para)
                or para.isupper()
            )
        ):
            if current_paras:
                sections.append((current_section, "\n\n".join(current_paras)))
                current_paras = []
            current_section = para
        else:
            current_paras.append(para)
    if current_paras:
        sections.append((current_section, "\n\n".join(current_paras)))

    return _pack_sections(
        sections,
        document_id=document_id,
        document_version=document_version,
        title=title,
        source_url=source_url,
        prefix=prefix,
    )


def _pack_sections(
    sections: list[tuple[str, str]],
    *,
    document_id: str,
    document_version: str,
    title: str,
    source_url: str,
    prefix: str,
) -> list[GovernancePassage]:
    passages: list[GovernancePassage] = []
    counter = 0

    for section, body in sections:
        paragraphs = [
            " ".join(p.split())
            for p in re.split(r"\n{2,}", body)
            if p.strip()
        ]
        chunk = ""
        for para in paragraphs:
            if len(para) > MAX_CHUNK_CHARS:
                if chunk and len(chunk) >= MIN_CHUNK_CHARS:
                    counter += 1
                    passages.append(
                        _make_passage(
                            document_id, document_version, title, section, source_url, f"{prefix}_{counter:04d}", chunk
                        )
                    )
                    chunk = ""
                # Split long paragraph on sentence boundaries.
                for piece in _split_sentences(para, MAX_CHUNK_CHARS):
                    if len(piece) >= MIN_CHUNK_CHARS:
                        counter += 1
                        passages.append(
                            _make_passage(
                                document_id, document_version, title, section, source_url, f"{prefix}_{counter:04d}", piece
                            )
                        )
                continue

            candidate = f"{chunk}\n\n{para}".strip() if chunk else para
            if len(candidate) <= MAX_CHUNK_CHARS:
                chunk = candidate
            else:
                if len(chunk) >= MIN_CHUNK_CHARS:
                    counter += 1
                    passages.append(
                        _make_passage(
                            document_id, document_version, title, section, source_url, f"{prefix}_{counter:04d}", chunk
                        )
                    )
                chunk = para
        if len(chunk) >= MIN_CHUNK_CHARS:
            counter += 1
            passages.append(
                _make_passage(
                    document_id, document_version, title, section, source_url, f"{prefix}_{counter:04d}", chunk
                )
            )
    return passages


def _split_sentences(text: str, max_chars: int) -> list[str]:
    sentences = re.split(r"(?<=[.!?])\s+", text)
    chunks: list[str] = []
    buf = ""
    for sentence in sentences:
        candidate = f"{buf} {sentence}".strip() if buf else sentence
        if len(candidate) <= max_chars:
            buf = candidate
        else:
            if buf:
                chunks.append(buf)
            buf = sentence[:max_chars]
    if buf:
        chunks.append(buf)
    return chunks


def _make_passage(
    document_id: str,
    document_version: str,
    title: str,
    section: str,
    source_url: str,
    passage_id: str,
    text: str,
) -> GovernancePassage:
    return GovernancePassage(
        corpus_version=CORPUS_VERSION,
        document_id=document_id,
        document_version=document_version,
        passage_id=passage_id,
        title=title,
        section=section[:160],
        source_role="general_guidance",
        source_url=source_url,
        text=text.strip(),
    )


def build_governance_corpus(
    raw_dir: Path,
    out_dir: Path,
    *,
    model: dict[str, Any],
    cache_dir: Path,
) -> dict[str, Any]:
    passages: list[GovernancePassage] = []
    documents: list[dict[str, Any]] = []

    nist_txt = raw_dir / "nist_ai_rmf_1.0.txt"
    if nist_txt.is_file():
        text = nist_txt.read_text(encoding="utf-8", errors="ignore")
        items = _chunk_plain_text(
            text,
            document_id="nist-ai-rmf",
            document_version="1.0",
            title="NIST AI Risk Management Framework (AI RMF 1.0)",
            source_url="https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf",
            prefix="nist",
        )
        passages.extend(items)
        documents.append(
            {
                "document_id": "nist-ai-rmf",
                "document_version": "1.0",
                "title": "NIST AI Risk Management Framework (AI RMF 1.0)",
                "source_url": "https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf",
                "passages": len(items),
                "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
            }
        )

    checklist_txt = raw_dir / "owasp_llm_governance_checklist_v1.1.txt"
    if checklist_txt.is_file():
        text = checklist_txt.read_text(encoding="utf-8", errors="ignore")
        items = _chunk_plain_text(
            text,
            document_id="owasp-llm-governance-checklist",
            document_version="1.1",
            title="OWASP LLM AI Cybersecurity & Governance Checklist",
            source_url="https://genai.owasp.org/resource/llm-applications-cybersecurity-and-governance-checklist-english/",
            prefix="checklist",
        )
        passages.extend(items)
        documents.append(
            {
                "document_id": "owasp-llm-governance-checklist",
                "document_version": "1.1",
                "title": "OWASP LLM AI Cybersecurity & Governance Checklist",
                "source_url": "https://genai.owasp.org/resource/llm-applications-cybersecurity-and-governance-checklist-english/",
                "passages": len(items),
                "sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
            }
        )

    top10_dir = raw_dir / "owasp_top10_2026"
    if top10_dir.is_dir():
        top10_items: list[GovernancePassage] = []
        hasher = hashlib.sha256()
        for md_file in sorted(top10_dir.glob("*.md")):
            text = md_file.read_text(encoding="utf-8", errors="ignore")
            hasher.update(text.encode("utf-8"))
            stem = re.sub(r"[^a-z0-9]+", "_", md_file.stem.lower()).strip("_")
            top10_items.extend(
                _chunk_markdown(
                    text,
                    document_id="owasp-top-10-llm",
                    document_version="2026",
                    title="OWASP Top 10 for LLM Applications (2026)",
                    source_url="https://genai.owasp.org/llm-top-10/",
                    prefix=stem,
                )
            )
        passages.extend(top10_items)
        documents.append(
            {
                "document_id": "owasp-top-10-llm",
                "document_version": "2026",
                "title": "OWASP Top 10 for LLM Applications (2026)",
                "source_url": "https://genai.owasp.org/llm-top-10/",
                "passages": len(top10_items),
                "sha256": hasher.hexdigest(),
            }
        )

    if not passages:
        raise ValueError(f"No governance documents found under {raw_dir}")

    embedder = FastembedEmbedder(model, cache_dir)
    texts = [f"{p.title} — {p.section}\n{p.text}" for p in passages]
    batches = [
        embedder(texts[i : i + 16]).astype(np.float32)
        for i in range(0, len(texts), 16)
    ]
    vectors = np.vstack(batches)
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms = np.where(norms == 0, 1.0, norms)
    vectors = vectors / norms

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "passages.jsonl").write_text(
        "\n".join(json.dumps(p.__dict__, ensure_ascii=False) for p in passages) + "\n",
        encoding="utf-8",
    )
    np.save(out_dir / "embeddings.npy", vectors)
    manifest = {
        "corpus_version": CORPUS_VERSION,
        "passage_count": len(passages),
        "dim": int(vectors.shape[1]),
        "model": model,
        "documents": documents,
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )
    return manifest
