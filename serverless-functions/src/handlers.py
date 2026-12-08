"""Google Cloud Functions & AWS Lambda handlers for ML inference, ETL transform, reporting, and cache warming."""

from __future__ import annotations

import json
import statistics
from datetime import datetime, timezone
from typing import Any


def predict_trend_handler(request_json: dict[str, Any]) -> dict[str, Any]:
    """GCP Cloud Function / AWS Lambda style ML trend inference handler."""
    metric_name = request_json.get("metricName", "unknown")
    history = [float(x) for x in request_json.get("history", [])]
    horizon = int(request_json.get("horizon", 5))

    if not history:
        return {"statusCode": 400, "error": "history array is required"}

    n = len(history)
    if n == 1:
        slope = 0.0
    else:
        x_mean = (n - 1) / 2.0
        y_mean = sum(history) / n
        num = sum((i - x_mean) * (y - y_mean) for i, y in enumerate(history))
        den = sum((i - x_mean) ** 2 for i in range(n)) or 1.0
        slope = num / den

    last = history[-1]
    preds = [round(last + slope * (step + 1), 4) for step in range(horizon)]
    spread = max(statistics.pstdev(history) if n > 1 else abs(last) * 0.05, 0.5)
    trend = "UP" if slope > 0.05 else ("DOWN" if slope < -0.05 else "STABLE")

    return {
        "statusCode": 200,
        "body": {
            "metricName": metric_name,
            "trend": trend,
            "predictions": preds,
            "lowerBound": [round(p - 1.96 * spread, 4) for p in preds],
            "upperBound": [round(p + 1.96 * spread, 4) for p in preds],
            "confidence": 0.86,
        },
    }


def aws_lambda_event_processor(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """AWS Lambda handler transforming Kinesis/API Gateway metric batches and computing cache warmup keys."""
    records = event.get("Records", [])
    transformed = []
    cache_keys = {}

    for rec in records:
        body = rec.get("body")
        payload = json.loads(body) if isinstance(body, str) else (body or {})
        name = payload.get("name", "unnamed.metric")
        val = float(payload.get("value", 0.0))
        transformed.append({
            "name": name,
            "value": val,
            "processedAt": datetime.now(timezone.utc).isoformat(),
            "status": "ANOMALY" if val > 500 else "NORMAL",
        })
        cache_keys[f"metric:latest:{name}"] = val

    return {
        "statusCode": 200,
        "processedCount": len(transformed),
        "transformed": transformed,
        "cacheWarmup": cache_keys,
    }


def scheduled_report_handler(metrics: list[dict[str, Any]]) -> dict[str, Any]:
    """Scheduled serverless reporter generating executive KPI digests."""
    if not metrics:
        return {"generatedAt": datetime.now(timezone.utc).isoformat(), "count": 0, "avg": 0.0, "max": 0.0}
    vals = [float(m.get("value", 0.0)) for m in metrics]
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "count": len(vals),
        "avg": round(sum(vals) / len(vals), 4),
        "min": round(min(vals), 4),
        "max": round(max(vals), 4),
    }
