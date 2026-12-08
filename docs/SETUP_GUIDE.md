# Step-by-Step Setup & Installation Guide

## Prerequisites

- **Java**: JDK 21+ (verified with JDK 24) and Maven 3.9+ (for building `analytics-backend`)
- **Node.js**: v20+ (verified with Node v24.4.1 & npm 11.4.2)
- **Python**: 3.11+ (verified with Python 3.13.5) with `numpy`, `pandas`, `scikit-learn`, `scipy`, `Flask`
- **Container Runtime (for full distributed stack)**: Docker & Docker Compose v2+, or Kubernetes (`kubectl` + Helm)

---

## 1. Local Infrastructure Stack (Docker Compose)

Start MongoDB, PostgreSQL, Redis, Elasticsearch, Kafka, Prometheus, and Grafana:

```bash
cd infrastructure
docker compose up -d
```

Verify containers are healthy:

```bash
docker compose ps
```

Initialize Elasticsearch index template (`metrics-v1`):

```bash
curl -X PUT "http://localhost:9200/_index_template/analytics-metrics-template" \
  -H "Content-Type: application/json" \
  -d @../search-service/mappings/metrics-index-template.json
```

---

## 2. Backend (`analytics-backend/`)

```bash
cd analytics-backend
mvn clean spring-boot:run
```

Key endpoints exposed on `http://localhost:8080`:
- `GET  /api/analytics/metrics` — Latest aggregated metrics
- `GET  /api/analytics/metrics/stream` — Server-Sent Events (`text/event-stream`)
- `WS   /ws/analytics` — Bi-directional WebSocket telemetry stream
- `GET  /api/analytics/search?query=...&page=0` — Elasticsearch search
- `POST /api/analytics/predict` — ML trend prediction (delegates to serverless/ML service)
- `GET  /actuator/prometheus` — Prometheus metrics

Run backend unit & reactive `StepVerifier` tests:

```bash
mvn test
```

---

## 3. Data Pipeline, ML Models & Serverless Functions (Python)

Install Python dependencies if not already present:

```bash
pip install -r ml-models/requirements.txt
```

Run the unit tests (no external services required):

```bash
python -m unittest discover -s ml-models/tests -p "test_*.py" -v
python -m unittest discover -s data-pipeline/tests -p "test_*.py" -v
python -m unittest discover -s serverless-functions/tests -p "test_*.py" -v
```

Start the local ML prediction microservice (optional Flask endpoint on port `5001`):

```bash
python ml-models/src/server.py
```

---

## 4. Search & Alerting Modules (Node.js)

Run unit tests for Elasticsearch query builders, synonym/autocomplete engine, and alerting deduplication/escalation engine:

```bash
node --test search-service/tests/*.test.mjs alerting-service/tests/*.test.mjs
```

---

## 5. React Web Dashboard (`analytics-frontend/`)

```bash
cd analytics-frontend
npm install
npm run dev
```

Run dashboard state/stream store tests without needing a browser:

```bash
node --test analytics-frontend/tests/*.test.mjs
```

---

## 6. React Native Mobile App (`analytics-mobile/`)

```bash
cd analytics-mobile
npm install
npx expo start
```

Run mobile offline-cache, statistics, and alert store tests:

```bash
node --test analytics-mobile/tests/*.test.mjs
```

---

## 7. Performance Benchmark (`performance/`)

Run the automated HTTP + SSE load test harness against the built-in benchmark server:

```bash
node performance/run_benchmark.mjs
```

Results are printed to stdout and written to `performance/benchmark-results.json`.
