"""Dual-stage anomaly detection using rolling Z-score and scikit-learn IsolationForest."""

from __future__ import annotations

import numpy as np
from sklearn.ensemble import IsolationForest


def detect_anomalies(values: list[float], z_threshold: float = 2.8) -> dict:
    if len(values) < 5:
        return {"anomalyIndices": [], "scores": [0.0] * len(values), "method": "insufficient-data"}

    arr = np.asarray(values, dtype=float)
    mean = float(np.mean(arr))
    std = float(np.std(arr)) or 1e-6
    z_scores = np.abs((arr - mean) / std)

    diffs = np.diff(arr, prepend=arr[0])
    features = np.column_stack([arr, diffs, z_scores])

    iso = IsolationForest(contamination=0.1, random_state=42)
    iso_preds = iso.fit_predict(features)  # -1 indicates anomaly

    anomaly_indices = [
        int(i)
        for i in range(len(arr))
        if z_scores[i] >= z_threshold or (iso_preds[i] == -1 and z_scores[i] >= 1.8)
    ]

    return {
        "anomalyIndices": anomaly_indices,
        "scores": [round(float(z), 4) for z in z_scores],
        "method": "hybrid-zscore-isolation-forest",
    }
