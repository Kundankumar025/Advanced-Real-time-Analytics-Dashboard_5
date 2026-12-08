# Advanced Real-Time Analytics Dashboard

An enterprise-grade, reactive real-time analytics platform built to ingest, process, search, visualize, and predict high-velocity business metrics, user clickstream behavior, IoT telemetry, and system health signals across web and mobile clients.

---

## Project Overview

Modern analytics systems must handle bursty, concurrent event streams without blocking threads, unify heterogeneous storage engines, provide sub-second full-text and faceted search, detect anomalies before outages occur, and deliver live telemetry to both desktop browsers and mobile devices.

This repository implements **Option 3: Enterprise Analytics** with:
- **Reactive Backend (`analytics-backend/`)**: Non-blocking Spring WebFlux REST + Server-Sent Events (SSE) + WebSocket server combining MongoDB, PostgreSQL (R2DBC), Redis, Kafka, Resilience4j circuit breakers, and OAuth2/JWT security.
- **Web Dashboard (`analytics-frontend/`)**: React 18 real-time dashboard with live WebSocket/SSE streaming, automatic fallback, interactive Chart.js/D3-style SVG visualizations (Line, Bar, Pie, Heatmap, Gauge, Scatter, Geo, Sankey), search, ML forecasting, and alert management.
- **Mobile App (`analytics-mobile/`)**: React Native cross-platform app with live WebSocket telemetry, pull-to-refresh, offline caching (`AsyncStorage`), biometric lock gating, dark/light theming, CSV/JSON export, and push alert notifications.
- **Data Pipeline (`data-pipeline/`)**: Multi-source ETL & Kafka stream processor aggregating Application Metrics, Clickstream events, Business Transactions, External APIs, IoT Sensors, Social Listening, Market Data, and System Logs.
- **Search Service (`search-service/`)**: Elasticsearch index mappings, fuzzy/synonym/autocomplete/geo-spatial/faceted query builders, and reactive search adapter.
- **ML Models (`ml-models/`)**: Time-series forecasting (Holt-Winters / ridge regression), Z-score & Isolation Forest anomaly detection, K-Means customer/metric clustering, classification, and sentiment scoring using `scikit-learn` & `numpy`.
- **Serverless Functions (`serverless-functions/`)**: AWS Lambda & Google Cloud Functions handlers for ML trend inference, event transformation, scheduled reporting, alert dispatching, and cache warming.
- **Alerting Service (`alerting-service/`)**: Threshold, pattern, and predictive alerting engine with deduplication, grouping, silence windows, escalation policies, and multi-channel notifications (Email, SMS, Push, Webhook).
- **Infrastructure (`infrastructure/`)**: Docker Compose stack, Kubernetes Deployments/HPAs/Ingress, and Terraform IaC modules.
- **Monitoring (`monitoring/`)**: Prometheus scrape configs, alert rules, OpenTelemetry collector config, and Grafana dashboard definitions.
- **Performance (`performance/`)**: Load-testing harness, benchmark runner, and recorded benchmark results.
- **Documentation (`docs/`)**: Deep-dive architecture, data pipeline, ML integration, real-time protocols, security, setup guide, and analysis answers.

---

## Repository Structure

```text
Developer_Arena_5/
├── README.md
├── analytics-backend/       # Spring WebFlux reactive API, SSE, WebSockets, R2DBC/Mongo/Redis
├── analytics-frontend/      # React real-time dashboard + visualizations + state store
├── analytics-mobile/        # React Native mobile application (iOS/Android)
├── data-pipeline/           # Multi-source Kafka ingestion & ETL window aggregator
├── ml-models/               # Time-series forecasting, anomaly detection, clustering
├── search-service/          # Elasticsearch templates, query DSL builders, synonyms/geo/facets
├── alerting-service/        # Rule evaluation, deduplication, escalation, notifications
├── serverless-functions/    # AWS Lambda & GCP Cloud Functions (Python/Node)
├── infrastructure/          # Docker Compose, Kubernetes manifests, Terraform IaC
├── monitoring/              # Prometheus, Alertmanager, Grafana dashboards
├── performance/             # Automated HTTP/SSE load generator & benchmark report
└── docs/                    # Architecture, setup guide, visual guide, analysis Q&A
```

---

## Architecture Overview

```mermaid
flowchart LR
    Sources["Data Sources\n(Clickstream, IoT, DBs, APIs, Logs)"] --> Kafka["Kafka / Ingestion\n(data-pipeline)"]
    Kafka --> Stream["Reactive Stream Processor\n(Spring WebFlux + Reactor)"]
    Stream --> Mongo["MongoDB\n(Raw Events / Metrics)"]
    Stream --> Postgres["PostgreSQL R2DBC\n(Transactions / Audit)"]
    Stream --> Redis["Redis\n(Hot Cache / PubSub)"]
    Stream --> ES["Elasticsearch\n(search-service)"]
    Stream --> ML["ML Inference\n(ml-models / Serverless)"]
    Stream --> Alert["Alerting Engine\n(alerting-service)"]
    Stream -->|SSE / WebSocket| Web["React Web Dashboard\n(analytics-frontend)"]
    Stream -->|WebSocket + Push| Mobile["React Native App\n(analytics-mobile)"]
    Prom["Prometheus + Grafana\n(monitoring)"] --> Stream
```

---

## Quick Setup & Verification

See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for full instructions covering Docker Compose, Kubernetes, Spring WebFlux, React, React Native, Python ML services, and Node.js services.

### Run Local Automated Test Suites

The repository includes executable unit and integration tests for the Python and Node.js services plus a local load-test benchmark:

1. **ML Models & Serverless Functions (Python `unittest`)**:
   ```bash
   python -m unittest discover -s ml-models/tests -p "test_*.py" -v
   python -m unittest discover -s data-pipeline/tests -p "test_*.py" -v
   python -m unittest discover -s serverless-functions/tests -p "test_*.py" -v
   ```
2. **Search, Alerting, Frontend Store, Mobile Store (Node.js `node --test`)**:
   ```bash
   node --test search-service/tests/*.test.mjs alerting-service/tests/*.test.mjs analytics-frontend/tests/*.test.mjs analytics-mobile/tests/*.test.mjs
   ```
3. **Run Local Performance Benchmark**:
   ```bash
   node performance/run_benchmark.mjs
   ```

---

## Documentation Index

- [Architecture & Technical Design](docs/ARCHITECTURE.md)
- [Step-by-Step Setup & Installation Guide](docs/SETUP_GUIDE.md)
- [Data Pipeline, Search & ML Integration](docs/DATA_PIPELINE_AND_ML.md)
- [Real-Time Protocols, Mobile & Alerting](docs/REALTIME_MOBILE_ALERTING.md)
- [Visual Documentation & UI Walkthrough](docs/VISUAL_DOCUMENTATION.md)
- [Analysis Questions & Answers](docs/ANALYSIS_QUESTIONS.md)
- [Week-by-Week Implementation Roadmap](docs/ROADMAP.md)
