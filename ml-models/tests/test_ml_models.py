import unittest

from src.anomaly_detector import detect_anomalies
from src.forecaster import forecast_trend
from src.segmentation import analyze_sentiment, segment_entities


class MlModelsTests(unittest.TestCase):
    def test_forecast_trend_upward_series(self):
        history = [100.0, 105.0, 110.0, 115.0, 120.0, 125.0]
        res = forecast_trend("revenue", history, horizon=3)
        self.assertEqual(res["trend"], "UP")
        self.assertEqual(len(res["predictions"]), 3)
        self.assertGreater(res["predictions"][-1], history[-1])
        for low, pred, high in zip(res["lowerBound"], res["predictions"], res["upperBound"]):
            self.assertLessEqual(low, pred)
            self.assertLessEqual(pred, high)

    def test_anomaly_detector_identifies_spike(self):
        series = [50.0, 51.0, 49.5, 50.2, 50.8, 49.9, 50.1, 240.0, 50.4, 49.7]
        res = detect_anomalies(series)
        self.assertIn(7, res["anomalyIndices"])

    def test_segmentation_and_sentiment(self):
        clusters = segment_entities([[1, 10], [1.2, 11], [10, 100], [10.5, 98], [50, 500]], k=3)
        self.assertEqual(clusters["clusterCount"], 3)
        self.assertEqual(len(clusters["labels"]), 5)

        pos = analyze_sentiment("Great growth and reliable performance")
        neg = analyze_sentiment("Frequent outage and slow latency crash")
        self.assertEqual(pos["label"], "POSITIVE")
        self.assertEqual(neg["label"], "NEGATIVE")


if __name__ == "__main__":
    unittest.main()
