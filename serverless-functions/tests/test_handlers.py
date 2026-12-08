import json
import unittest

from src.handlers import (
    aws_lambda_event_processor,
    predict_trend_handler,
    scheduled_report_handler,
)


class ServerlessFunctionsTests(unittest.TestCase):
    def test_predict_trend_handler_returns_forecast(self):
        resp = predict_trend_handler({
            "metricName": "orders.per_min",
            "history": [10, 12, 14, 16, 18],
            "horizon": 3,
        })
        self.assertEqual(resp["statusCode"], 200)
        self.assertEqual(resp["body"]["trend"], "UP")
        self.assertEqual(resp["body"]["predictions"], [20.0, 22.0, 24.0])

    def test_aws_lambda_event_processor_transforms_and_warms_cache(self):
        event = {
            "Records": [
                {"body": json.dumps({"name": "api.latency", "value": 120})},
                {"body": json.dumps({"name": "api.latency", "value": 640})},
            ]
        }
        out = aws_lambda_event_processor(event)
        self.assertEqual(out["processedCount"], 2)
        self.assertEqual(out["transformed"][1]["status"], "ANOMALY")
        self.assertEqual(out["cacheWarmup"]["metric:latest:api.latency"], 640.0)

    def test_scheduled_report_handler(self):
        digest = scheduled_report_handler([{"value": 10}, {"value": 30}])
        self.assertEqual(digest["count"], 2)
        self.assertEqual(digest["avg"], 20.0)
        self.assertEqual(digest["max"], 30.0)


if __name__ == "__main__":
    unittest.main()
