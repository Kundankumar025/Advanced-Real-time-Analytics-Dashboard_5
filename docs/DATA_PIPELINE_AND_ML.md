# Data Pipeline, Search & Machine Learning Integration

## 1. Multi-Source Data Pipeline (`data-pipeline/`)

The platform integrates **8 heterogeneous telemetry sources** through a unified canonical `MetricEvent` envelope:

1. **Application Metrics** (Prometheus scrape / OTLP)
2. **User Behavior** (Web/Mobile clickstream events)
3. **Business Transactions** (PostgreSQL CDC / order events)
4. **External APIs** (Third-party SaaS & partner webhooks)
5. **IoT Devices** (MQTT/HTTP sensor telemetry)
6. **Social Media** (Social listening brand mentions)
7. **Market Data** (Financial ticker feeds)
8. **Log Files** (Structured JSON system logs)

### Pipeline Stages
1. **Validation & Normalization**: Enforces required fields (`id`, `source`, `name`, `value`, `timestamp`), assigns deterministic IDs if missing, and masks PII (`email`, `ip`).
2. **Enrichment**: Attaches geo-coordinates (`lat`, `lon`, `region`), category tags, and environment metadata.
3. **Windowed Aggregation**: Computes tumbling-window rollups (`count`, `sum`, `min`, `max`, `avg`, `p95`) per `(source, metricName)` every 5 seconds.
4. **Multi-Sink Routing**:
   - Hot metrics -> Redis + WebFlux live stream
   - Raw documents -> MongoDB
   - Search documents -> Elasticsearch bulk index
   - Anomaly check -> ML Inference & Alerting Engine

---

## 2. Elasticsearch Search Implementation (`search-service/`)

### Index Design (`metrics-index-template.json`)
- **Custom Analyzers**:
  - `metric_autocomplete`: `edge_ngram` tokenizer (min 2, max 15) for instant prefix suggestions.
  - `metric_synonym_analyzer`: expands domain synonyms (`cpu` <-> `processor`, `latency` <-> `response_time`, `revenue` <-> `sales`, `error` <-> `failure`).
- **Field Types**:
  - `name` (`text` + `keyword` + `autocomplete` subfield)
  - `description` (`text` with synonym analyzer)
  - `tags` (`keyword`)
  - `source`, `region`, `severity` (`keyword` for faceted aggregations)
  - `location` (`geo_point` for bounding-box / distance geo-spatial search)
  - `timestamp` (`date` for range & `date_histogram` aggregations)

### Supported Query Modes
- **Multi-match full-text search** across `name^3`, `tags^2`, `description` with `fuzziness: "AUTO"` for typo tolerance.
- **Faceted filtering** by `source`, `tags`, `region`, and time range with `terms` aggregations.
- **Autocomplete suggestions** via `match_phrase_prefix` / completion field.
- **Geo-spatial search** using `geo_distance` filter (`lat`, `lon`, `radiusKm`).

---

## 3. Machine Learning Models (`ml-models/`)

### Trend Forecasting (`forecaster.py`)
- Combines **linear trend + Ridge-regularized lag/seasonal features** and **exponential smoothing** (`scikit-learn` `Ridge` + `numpy`) to predict the next $N$ steps with 95% confidence intervals ($\hat{y} \pm 1.96 \cdot \sigma_{\text{resid}}$) and trend direction (`UP`, `DOWN`, `STABLE`).

### Anomaly Detection (`anomaly_detector.py`)
- **Dual-stage detector**:
  1. Rolling **Z-score** ($|z| > 3.0$) for fast point spikes in sub-millisecond time.
  2. **`IsolationForest`** (`scikit-learn`) trained on multi-dimensional features (`value`, `rate_of_change`, `rolling_std`, `hour_of_day`) for multivariate behavioral anomalies.

### Clustering & Segmentation (`segmentation.py`)
- **`KMeans`** clustering over normalized user/metric behavior vectors (`frequency`, `avg_value`, `volatility`) to segment entities into actionable cohorts (e.g., *High-Value Steady*, *Bursty Spike*, *Low-Activity*).
- **Rule + Lexicon Sentiment Analyzer** for social listening stream scoring (`POSITIVE`, `NEUTRAL`, `NEGATIVE`).
