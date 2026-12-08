import json
import unittest

from src.kafka_processor import process_stream_batch
from src.pipeline import TumblingWindowAggregator, mask_pii, normalize_raw_event


class DataPipelineTests(unittest.TestCase):
    def test_mask_pii_hashes_sensitive_fields(self):
        masked = mask_pii({"email": "alice@example.com", "ip": "10.0.0.5", "region": "us-east"})
        self.assertTrue(masked["email"].startswith("masked:"))
        self.assertTrue(masked["ip"].startswith("masked:"))
        self.assertEqual(masked["region"], "us-east")

    def test_normalize_all_sources_and_aggregate(self):
        events = [
            normalize_raw_event("application-metrics", {"name": "api.latency", "value": 100}),
            normalize_raw_event("application-metrics", {"name": "api.latency", "value": 200}),
            normalize_raw_event("user-behavior", {"event_type": "checkout", "duration_ms": 420}),
            normalize_raw_event("business-transactions", {"amount": 99.5, "currency": "USD"}),
            normalize_raw_event("iot-devices", {"sensor_type": "temp", "reading": 44.2}),
            normalize_raw_event("social-media", {"sentiment": 0.85}),
            normalize_raw_event("market-data", {"symbol": "ACME", "price": 152.3}),
            normalize_raw_event("system-logs", {"level": "ERROR"}),
            normalize_raw_event("external-apis", {"name": "stripe.latency", "value": 88.0}),
        ]
        summaries = TumblingWindowAggregator().aggregate(events)
        app_summary = next(s for s in summaries if s["source"] == "application-metrics")
        self.assertEqual(app_summary["count"], 2)
        self.assertEqual(app_summary["avg"], 150.0)
        self.assertEqual(app_summary["p95"], 195.0)

    def test_stream_batch_routes_malformed_json_to_dlq(self):
        result = process_stream_batch([
            ("iot-devices", json.dumps({"sensor_type": "humidity", "reading": 55.0})),
            ("iot-devices", "{bad-json"),
        ])
        self.assertEqual(len(result["normalized"]), 1)
        self.assertEqual(len(result["dlq"]), 1)
        self.assertEqual(len(result["aggregated"]), 1)


if __name__ == "__main__":
    unittest.main()
