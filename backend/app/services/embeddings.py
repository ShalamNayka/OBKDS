"""Step 3 of the pipeline: turn sentences into vectors ("embeddings").

An embedding is a list of 384 numbers that represents the *meaning* of a
sentence. Sentences with similar meaning get vectors that point in similar
directions, so we can measure similarity with cosine similarity:

    cos(a, b) = (a . b) / (|a| * |b|)     -> 1.0 = same meaning, ~0 = unrelated

We use the open-source Hugging Face model `sentence-transformers/all-MiniLM-L6-v2`.
If the model cannot be downloaded (e.g. no internet) we fall back to a simple
"hashing" embedder so the system still works, just with lower accuracy.
"""
from __future__ import annotations

import hashlib
import logging
import re
import threading
from typing import Protocol

import numpy as np

from ..config import get_settings

logger = logging.getLogger(__name__)
DIM = get_settings().embedding_dim


class Embedder(Protocol):
    name: str

    def encode(self, texts: list[str]) -> np.ndarray: ...


class HashingEmbedder:
    """Offline fallback: bag of words + word pairs hashed into a fixed-size vector."""

    name = "hashing-fallback"
    _token = re.compile(r"[a-z0-9]+")

    def encode(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), DIM), dtype=np.float32)
        for i, text in enumerate(texts):
            words = self._token.findall(text.lower())
            features = words + [f"{a}_{b}" for a, b in zip(words, words[1:])]
            for feat in features:
                h = int(hashlib.md5(feat.encode()).hexdigest(), 16)
                out[i, h % DIM] += 1.0 if (h >> 8) % 2 == 0 else -1.0
        return _normalize(out)


class SentenceTransformerEmbedder:
    def __init__(self, model_name: str) -> None:
        from sentence_transformers import SentenceTransformer

        self.model = SentenceTransformer(model_name, device="cpu")
        self.name = model_name

    def encode(self, texts: list[str]) -> np.ndarray:
        vectors = self.model.encode(texts, batch_size=32, show_progress_bar=False, convert_to_numpy=True)
        return _normalize(vectors.astype(np.float32))


def _normalize(vectors: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return vectors / norms


_embedder: Embedder | None = None
_lock = threading.Lock()


def get_embedder() -> Embedder:
    """Load the model once (it takes a few seconds) and reuse it."""
    global _embedder
    if _embedder is None:
        with _lock:
            if _embedder is None:
                model_name = get_settings().embedding_model
                if model_name == "hashing":
                    _embedder = HashingEmbedder()
                else:
                    try:
                        _embedder = SentenceTransformerEmbedder(model_name)
                        logger.info("Loaded embedding model %s", model_name)
                    except Exception as exc:  # noqa: BLE001
                        logger.warning("Falling back to hashing embedder: %s", exc)
                        _embedder = HashingEmbedder()
    return _embedder


def embed(texts: list[str]) -> np.ndarray:
    if not texts:
        return np.zeros((0, DIM), dtype=np.float32)
    return get_embedder().encode(texts)


def cosine_matrix(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Cosine similarity between every row of a and every row of b (vectors are normalised)."""
    if a.size == 0 or b.size == 0:
        return np.zeros((a.shape[0], b.shape[0]), dtype=np.float32)
    return a @ b.T


# ------------------------------------------------------------------ reranker
#
# The embedding model compares a question and a sentence *separately* (each gets
# its own vector). A cross-encoder reads the question and the sentence *together*
# and outputs one relevance score, which is much more accurate. It is too slow to
# run on every sentence, so we only use it to re-order the top ~30 search results.

class CrossEncoderReranker:
    def __init__(self, model_name: str) -> None:
        from sentence_transformers import CrossEncoder

        self.model = CrossEncoder(model_name, device="cpu")
        self.name = model_name

    def score(self, query: str, passages: list[str]) -> np.ndarray:
        """Relevance of each passage to the query, as a probability between 0 and 1."""
        if not passages:
            return np.zeros(0, dtype=np.float32)
        logits = np.asarray(self.model.predict([(query, p) for p in passages], show_progress_bar=False), dtype=np.float32)
        return 1.0 / (1.0 + np.exp(-logits))


_reranker: CrossEncoderReranker | None = None
_reranker_loaded = False


def get_reranker() -> CrossEncoderReranker | None:
    """Load the reranker once. Returns None if disabled or unavailable (offline)."""
    global _reranker, _reranker_loaded
    if not _reranker_loaded:
        with _lock:
            if not _reranker_loaded:
                model_name = get_settings().reranker_model
                if model_name.lower() not in ("", "none") and get_settings().embedding_model != "hashing":
                    try:
                        _reranker = CrossEncoderReranker(model_name)
                        logger.info("Loaded reranker %s", model_name)
                    except Exception as exc:  # noqa: BLE001
                        logger.warning("Reranker unavailable, continuing without it: %s", exc)
                _reranker_loaded = True
    return _reranker
