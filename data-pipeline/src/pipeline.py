"""Multi-source ETL ingestion, PII masking, normalization, and tumbling-window aggregation."""

from __future__ import annotations

import hashlib
import math
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

SUPPORTED_SOURCES = (
    "application-metrics",
    "user-behavior",
    "business-transactions",
    "external-apis",
    "iot-devices",
    "social-media",
    "market-data",
    "system-logs",
)


def mask_pii(metadata: dict[str, Any] | None) -> dict[str, Any]:
    """Masks sensitive PII fields (email, ip, phone, account_id) before indexing."""
    if not metadata:
        return {}
    sensitive_keys = {"email", "ip", "ip_address", "phone", "account_id", "ssn"}
    sanitized: dict[str, Any] = {}
    for key, val in metadata.items():
        if key.lower() in sensitive_keys and val is not None:
            digest = hashlib.sha256(str(val).encode("utf-8")).hexdigest()[:12]
            sanitized[key] = f"masked:{digest}"
        else:
            sanitized[key] = val
    return sanitized


@dataclass
class MetricEvent:
    id: str
    name: str
    source: str
    value: float
    unit: str = "count"
    region: str = "us-east"
    tags: list[str] = field(default_factory=list)
    timestamp: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "source": self.source,
            "value": self.value,
            "unit": self.unit,
            "region": self.region,
            "tags": self.tags,
            "timestamp": self.timestamp,
            "metadata": self.metadata,
        }


def normalize_raw_event(source: str, payload: dict[str, Any]) -> MetricEvent:
    """Normalizes heterogeneous source payloads into a canonical MetricEvent."""
    if source not in SUPPORTED_SOURCES:
        raise ValueError(f"Unsupported data source: {source}")

    event_id = str(payload.get("id") or uuid.uuid4())
    timestamp = str(payload.get("timestamp") or datetime.now(timezone.utc).isoformat())
    region = str(payload.get("region") or "us-east")
    raw_meta = payload.get("metadata") if isinstance(payload.get("metadata"), dict) else {}

    if source == "user-behavior":
        name = f"clickstream.{payload.get('event_type', 'pageview')}"
        value = float(payload.get("duration_ms", 1.0))
        unit = "ms"
    elif source == "business-transactions":
        name = "transactions.revenue"
        value = float(payload.get("amount", 0.0))
        unit = str(payload.get("currency", "USD"))
    elif source == "iot-devices":
        name = f"iot.{payload.get('sensor_type', 'temperature')}"
        value = float(payload.get("reading", 0.0))
        unit = str(payload.get("unit", "C"))
    elif source == "social-media":
        name = "social.sentiment_score"
        value = float(payload.get("sentiment", 0.0))
        unit = "score"
    elif source == "market-data":
        name = f"market.{payload.get('symbol', 'IDX').lower()}"
        value = float(payload.get("price", 0.0))
        unit = "USD"
    elif source == "system-logs":
        level = str(payload.get("level", "INFO")).lower()
        name = f"logs.{level}"
        value = 1.0
        unit = "count"
    else:
        name = str(payload.get("name", f"{source}.metric"))
        value = float(payload.get("value", 0.0))
        unit = str(payload.get("unit", "unit"))

    tags = list(payload.get("tags") or [source])
    return MetricEvent(
        id=event_id,
        name=name,
        source=source,
        value=round(value, 4),
        unit=unit,
        region=region,
        tags=tags,
        timestamp=timestamp,
        metadata=mask_pii(raw_meta),
    )


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = (len(sorted_vals) - 1) * pct
    low = math.floor(idx)
    high = math.ceil(idx)
    if low == high:
        return sorted_vals[low]
    return sorted_vals[low] * (high - idx) + sorted_vals[high] * (idx - low)


class TumblingWindowAggregator:
    """Aggregates normalized MetricEvents per (source, metricName) window."""

    def aggregate(self, events: list[MetricEvent]) -> list[dict[str, Any]]:
        buckets: dict[tuple[str, str], list[float]] = defaultdict(list)
        for ev in events:
            buckets[(ev.source, ev.name)].append(ev.value)

        summaries: list[dict[str, Any]] = []
        for (source, name), values in sorted(buckets.items()):
            ordered = sorted(values)
            total = sum(ordered)
            summaries.append(
                {
                    "source": source,
                    "name": name,
                    "count": len(ordered),
                    "sum": round(total, 4),
                    "min": round(ordered[0], 4),
                    "max": round(ordered[-1], 4),
                    "avg": round(total / len(ordered), 4),
                    "p95": round(_percentile(ordered, 0.95), 4),
                }
            )
        return summaries
