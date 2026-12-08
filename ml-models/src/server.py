"""Lightweight Flask microservice exposing ML forecasting and anomaly detection."""

from flask import Flask, jsonify, request

from src.anomaly_detector import detect_anomalies
from src.forecaster import forecast_trend
from src.segmentation import analyze_sentiment, segment_entities

app = Flask(__name__)


@app.get("/health")
def health():
    return jsonify({"status": "UP", "service": "ml-models"})


@app.post("/predict")
def predict():
    body = request.get_json(force=True)
    result = forecast_trend(
        metric_name=body.get("metricName", "metric"),
        history=body.get("history", []),
        horizon=int(body.get("horizon", 5)),
    )
    return jsonify(result)


@app.post("/anomalies")
def anomalies():
    body = request.get_json(force=True)
    return jsonify(detect_anomalies(body.get("values", [])))


@app.post("/segment")
def segment():
    body = request.get_json(force=True)
    return jsonify(segment_entities(body.get("features", []), k=int(body.get("k", 3))))


@app.post("/sentiment")
def sentiment():
    body = request.get_json(force=True)
    return jsonify(analyze_sentiment(body.get("text", "")))


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001)
