import numpy as np
from fastapi.testclient import TestClient

from app.config import Settings
from app.retrieval.corpus import CORPUS_VERSION, GovernanceCorpus


def test_built_governance_corpus_loads_all_three_frameworks():
    settings = Settings.from_env()
    corpus = GovernanceCorpus.from_settings(settings)
    assert corpus is not None
    assert corpus.corpus_version == CORPUS_VERSION
    assert len(corpus.passages) > 300
    doc_ids = {p.document_id for p in corpus.passages}
    assert doc_ids == {
        "nist-ai-rmf",
        "owasp-llm-governance-checklist",
        "owasp-top-10-llm",
    }


def test_resolve_passage_via_evidence_api(client: TestClient):
    corpus = client.app.state.governance_corpus
    assert corpus is not None
    sample = corpus.passages[0]

    res = client.post(
        "/evidence/resolve",
        json={
            "reference": {
                "kind": "passage",
                "corpus_version": sample.corpus_version,
                "document_id": sample.document_id,
                "document_version": sample.document_version,
                "passage_id": sample.passage_id,
            }
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["role"] == "governance_guidance"
    assert body["source"]["type"] == "governance_passage"
    assert body["record"]["excerpt"] == sample.text
    assert body["record"]["title"] == sample.title


def test_resolve_unknown_passage_version_returns_404(client: TestClient):
    res = client.post(
        "/evidence/resolve",
        json={
            "reference": {
                "kind": "passage",
                "corpus_version": "governance-corpus-v999",
                "document_id": "nist-ai-rmf",
                "document_version": "1.0",
                "passage_id": "nist_0001",
            }
        },
    )
    assert res.status_code == 404
    assert res.json()["code"] == "source_version_unavailable"


def test_governance_corpus_cosine_search_ranks_best_match():
    settings = Settings.from_env()
    corpus = GovernanceCorpus.from_settings(settings)
    assert corpus is not None
    target_idx = 0
    target_vec = corpus._embeddings[target_idx]
    fake_corpus = GovernanceCorpus(
        corpus_version=corpus.corpus_version,
        passages=corpus.passages[:10],
        embeddings=corpus._embeddings[:10],
        embed=lambda texts: np.array([target_vec], dtype=np.float32),
    )
    hits = fake_corpus.search("test query", limit=3, min_similarity=0.5)
    assert len(hits) >= 1
    assert hits[0].passage.passage_id == corpus.passages[0].passage_id
    assert hits[0].similarity >= 0.99
