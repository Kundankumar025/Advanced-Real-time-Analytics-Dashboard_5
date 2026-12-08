# Analysis Questions & Architectural Answers

## 1. How does reactive programming improve real-time data processing?
Traditional servlet architectures (e.g., Spring MVC on Tomcat) allocate one OS thread per incoming request or open connection. With 2,500+ concurrent WebSockets/SSE streams and slow downstream APIs, threads block waiting on I/O, exhausting thread pools and causing high context-switching overhead and memory consumption (~1 MB stack per thread).

**Reactive programming (Spring WebFlux + Project Reactor)** solves this via:
- **Event-loop non-blocking I/O**: A small number of Netty event-loop threads (typically matching CPU cores) multiplex thousands of concurrent streams asynchronously.
- **End-to-end backpressure**: Consumers explicitly signal how many items they can process (`request(n)`), preventing fast producers (Kafka/IoT) from overwhelming slow mobile clients or databases.
- **Composable stream operators**: `Flux.merge`, `bufferTimeout`, `sample`, `retryWhen`, and `onErrorResume` declaratively coordinate multi-source streams without callback hell or manual lock management.

---

## 2. What are the challenges of integrating multiple data sources?
Integrating 8 sources (Prometheus, clickstream, SQL transactions, external APIs, IoT, social media, market feeds, system logs) introduces:
1. **Schema Heterogeneity**: Structured relational rows vs. semi-structured JSON payloads vs. unstructured log lines. *Solution*: Normalize everything into a canonical `MetricEvent` schema at ingestion.
2. **Velocity & Timing Skew**: IoT devices emit every second while batch external APIs poll every minute, and mobile devices experience network delays (out-of-order timestamps). *Solution*: Event-time vs. processing-time watermarking and tumbling-window aggregation.
3. **Partial Failures & Rate Limits**: Third-party APIs throttle or fail independently. *Solution*: Per-source Resilience4j circuit breakers, exponential backoff retries, and fallback to cached Redis values so one failing source never stalls the merged dashboard stream.
4. **Consistency Across Polyglot Stores**: Keeping MongoDB, PostgreSQL, Redis, and Elasticsearch synchronized. *Solution*: Event-driven Kafka fan-out with idempotent event IDs and bulk-index retries.

---

## 3. How can machine learning enhance analytics dashboards?
Static dashboards only describe *what already happened*. Embedding ML transforms the dashboard into a **proactive decision system**:
- **Time-Series Forecasting**: Predicts traffic surges or revenue dips hours ahead so infrastructure can pre-scale.
- **Unsupervised Anomaly Detection**: Catches subtle multivariate shifts (e.g., CPU normal, latency climbing, error rate flat) using Z-score + Isolation Forest before static thresholds trip.
- **Predictive Alerting**: Triggers warnings when forecasted trajectories intersect SLA limits, giving SREs lead time to mitigate.
- **Automated Segmentation & Sentiment**: K-Means clustering groups user cohorts automatically, while NLP sentiment tracks customer reaction to releases in real time.

---

## 4. What architectural patterns support real-time updates at scale?
1. **CQRS (Command Query Responsibility Segregation)**: High-throughput writes flow through Kafka into MongoDB/Elasticsearch, while low-latency reads hit pre-aggregated Redis views.
2. **Pub/Sub Backplane for Horizontal Scaling**: WebFlux pods remain stateless; a Redis Pub/Sub or Kafka broadcast channel pushes updates to every pod holding active WebSocket/SSE connections.
3. **Windowed Micro-Batching (`bufferTimeout`)**: Coalesces rapid bursts into bounded frames (e.g., 1s UI cadence) to prevent browser/mobile rendering bottlenecks.
4. **Graceful Protocol Degradation**: WebSocket primary transport with automatic SSE fallback and per-message compression.
5. **Ring-Buffer / Bounded Sliding Windows**: Clients retain fixed-size arrays (e.g., latest 50–200 points) to guarantee $O(1)$ memory growth during 24/7 dashboard sessions.

---

## 5. How does mobile compatibility affect dashboard design?
Mobile devices impose strict constraints compared to desktop monitors:
- **Screen Real Estate**: Multi-column dense grids must collapse into prioritized single-column KPI cards and swipeable chart views with larger touch targets ($\ge 44\text{px}$).
- **Network Volatility & Battery Drain**: Continuous 1-second polling drains battery and fails in tunnels. Mobile clients use a single multiplexed WebSocket when foregrounded, pause/throttle when backgrounded, and fall back to cached `AsyncStorage` snapshots offline.
- **Payload Efficiency**: Mobile APIs return compact DTOs and downsampled series (last 50 points instead of 10,000 raw points) to minimize cellular bandwidth and JS-thread JSON parsing overhead.
- **Mobile-Native Capabilities**: Adds biometric unlock (`FaceID`/`TouchID`), OS push notifications for critical alerts, pull-to-refresh gestures, and native file/CSV sharing.
