"""Time-series trend forecasting with scikit-learn Ridge regression and confidence intervals."""

from __future__ import annotations

import numpy as np
from sklearn.linear_model import Ridge


def forecast_trend(metric_name: str, history: list[float], horizon: int = 5) -> dict:
    if not history:
        raise ValueError("history must contain at least one numeric observation")
    if horizon < 1 or horizon > 60:
        raise ValueError("horizon must be between 1 and 60")

    series = np.asarray(history, dtype=float)
    n = len(series)

    if n < 3:
        last_val = float(series[-1])
        preds = [round(last_val, 4)] * horizon
        return {
            "metricName": metric_name,
            "trend": "STABLE",
            "predictions": preds,
            "lowerBound": [round(p * 0.95, 4) for p in preds],
            "upperBound": [round(p * 1.05, 4) for p in preds],
            "confidence": 0.65,
        }

    t = np.arange(n, dtype=float)
    # Trend + harmonic seasonal features
    X = np.column_stack([t, np.sin(2 * np.pi * t / max(n, 4)), np.cos(2 * np.pi * t / max(n, 4))])
    model = Ridge(alpha=1.0)
    model.fit(X, series)

    fitted = model.predict(X)
    residuals = series - fitted
    sigma = float(np.std(residuals)) if n > 2 else 0.0
    margin = max(1.96 * sigma, abs(float(np.mean(series))) * 0.02)

    future_t = np.arange(n, n + horizon, dtype=float)
    X_future = np.column_stack([
        future_t,
        np.sin(2 * np.pi * future_t / max(n, 4)),
        np.cos(2 * np.pi * future_t / max(n, 4)),
    ])
    future_preds = model.predict(X_future)

    slope = float(model.coef_[0])
    if slope > 0.05:
        trend = "UP"
    elif slope < -0.05:
        trend = "DOWN"
    else:
        trend = "STABLE"

    r2 = float(model.score(X, series))
    confidence = round(min(0.99, max(0.55, 0.7 + 0.25 * max(0.0, r2))), 4)

    preds_list = [round(float(p), 4) for p in future_preds]
    return {
        "metricName": metric_name,
        "trend": trend,
        "predictions": preds_list,
        "lowerBound": [round(float(p - margin), 4) for p in future_preds],
        "upperBound": [round(float(p + margin), 4) for p in future_preds],
        "confidence": confidence,
    }
