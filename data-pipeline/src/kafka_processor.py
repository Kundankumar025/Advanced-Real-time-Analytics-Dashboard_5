"""Kafka stream processor configuration & batch runner for data-pipeline."""

import json
import os
from typing import Iterable

from src.pipeline import MetricEvent, TumblingWindowAggregator, normalize_raw_event


KAFKA_TOPICS = {
    "raw": os.getenv("KAFKA_RAW_TOPIC", "analytics.raw.events"),
    "aggregated": os.getenv("KAFKA_AGG_TOPIC", "analytics.aggregated.metrics"),
    "dlq": os.getenv("KAFKA_DLQ_TOPIC", "analytics.dlq.events"),
}


def process_stream_batch(raw_records: Iterable[tuple[str, str]]) -> dict[str, list[dict]]:
    """
    Processes an iterable of (source, json_payload) pairs, routing invalid payloads
    to the dead-letter list and returning normalized events + window summaries.
    """
    normalized: list[MetricEvent] = []
    dlq: list[dict] = []

    for source, raw_json in raw_records:
        try:
            payload = json.loads(raw_json)
            normalized.append(normalize_raw_event(source, payload))
        except Exception as exc:
            dlq.append({"source": source, "raw": raw_json, "error": str(exc)})

    aggregator = TumblingWindowAggregator()
    summaries = aggregator.aggregate(normalized)

    return {
        "normalized": [e.to_dict() for e in normalized],
        "aggregated": summaries,
        "dlq": dlq,
    }
