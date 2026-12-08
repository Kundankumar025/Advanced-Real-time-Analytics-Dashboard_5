"""K-Means behavioral segmentation and lexicon-based sentiment scoring."""

from __future__ import annotations

import numpy as np
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler


POSITIVE_WORDS = {"fast", "great", "smooth", "love", "reliable", "improved", "surge", "growth"}
NEGATIVE_WORDS = {"slow", "error", "crash", "outage", "broken", "latency", "fail", "drop"}


def segment_entities(feature_rows: list[list[float]], k: int = 3) -> dict:
    if not feature_rows:
        return {"labels": [], "clusterCount": 0}
    n_samples = len(feature_rows)
    effective_k = min(k, n_samples)
    X = np.asarray(feature_rows, dtype=float)
    scaled = StandardScaler().fit_transform(X)
    model = KMeans(n_clusters=effective_k, n_init=10, random_state=42)
    labels = model.fit_predict(scaled)
    return {
        "labels": [int(x) for x in labels],
        "clusterCount": effective_k,
    }


def analyze_sentiment(text: str) -> dict:
    tokens = {tok.strip(".,!?").lower() for tok in text.split()}
    pos = len(tokens & POSITIVE_WORDS)
    neg = len(tokens & NEGATIVE_WORDS)
    score = (pos - neg) / max(1, pos + neg)
    label = "POSITIVE" if score > 0.1 else ("NEGATIVE" if score < -0.1 else "NEUTRAL")
    return {"label": label, "score": round(score, 4)}
