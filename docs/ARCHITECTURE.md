# Architecture & Technical Design

## 1. Reactive System Architecture (Spring WebFlux)

The backend (`analytics-backend/`) is built on **Spring WebFlux** and **Project Reactor** (`Mono<T>` and `Flux<T>`) running on **Netty**'s event-loop model instead of a blocking thread-per-request servlet container.

### Key Reactive Patterns Used
1. **Non-Blocking End-to-End I/O**:
   - `ReactiveMongoTemplate` for time-series and raw event storage in MongoDB.
   - Spring Data **R2DBC** (`DatabaseClient` / `ReactiveCrudRepository`) for ACID business transactions and audit records in PostgreSQL.
   - `ReactiveRedisTemplate` for low-latency KPI caching and Pub/Sub fan-out across horizontally scaled backend replicas.
   - `WebClient` for non-blocking outbound calls to external APIs and serverless ML inference endpoints.
2. **Backpressure Management**:
   - Stream consumers regulate demand via Reactor `request(n)` signaling.
   - `Flux.onBackpressureBuffer(1024, BufferOverflowStrategy.DROP_OLDEST)` protects slow WebSocket/SSE clients without causing `OutOfMemoryError`.
   - Time-windowed batching (`bufferTimeout(100, Duration.ofSeconds(5))`) reduces database write amplification during traffic spikes.
3. **Resilience & Fault Isolation**:
   - **Exponential Backoff Retries**: `Retry.backoff(3, Duration.ofSeconds(1)).maxBackoff(Duration.ofSeconds(10))` on transient API/ML failures.
   - **Circuit Breakers**: Resilience4j reactive operator (`CircuitBreakerOperator`) wraps external APIs and Elasticsearch calls, falling back to cached Redis metrics when downstream systems degrade.
4. **Blocking Boundary Isolation**:
   - Any synchronous SDK call is offloaded onto `Schedulers.boundedElastic()` so Netty event-loop threads never block.

```mermaid
flowchart TB
    Client["Web / Mobile Clients"] -->|HTTPS / WSS / SSE| Gateway["API Gateway / Ingress\n(TLS 1.3 + Rate Limiting)"]
    Gateway --> WebFlux["Spring WebFlux (Netty Event Loop)"]
    WebFlux -->|JWT / OAuth2| Auth["Security Filter Chain"]
    WebFlux -->|Reactive Stream| Sinks["Reactor Sinks.Many (Multicast)"]
    WebFlux -->|R2DBC| PG[("PostgreSQL")]
    WebFlux -->|Reactive Driver| Mongo[("MongoDB")]
    WebFlux -->|Reactive Lettuce| Redis[("Redis Cache & Pub/Sub")]
    WebFlux -->|WebClient + CircuitBreaker| ES[("Elasticsearch")]
    WebFlux -->|WebClient + Retry| Serverless["Serverless ML / Functions"]
```

---

## 2. Multi-Database Polyglot Persistence Strategy

| Store | Role | Why Chosen | Retention |
|---|---|---|---|
| **MongoDB** | High-volume clickstream, IoT, and metric documents | Flexible schema for heterogeneous telemetry payloads; horizontal sharding | 30 days hot |
| **PostgreSQL (R2DBC)** | Business transactions, alert rules, audit logs, user permissions | Strict ACID guarantees, relational integrity, SQL analytical joins | 1 year+ |
| **Redis** | Sub-millisecond KPI snapshots, rate-limit counters, WebSocket Pub/Sub | In-memory O(1) reads and cross-pod broadcast | Ephemeral / TTL |
| **Elasticsearch** | Full-text search, faceted filtering, autocomplete, geo-queries | Inverted index + columnar doc values for sub-200ms aggregations | 30 days hot |
| **Object Storage (S3/GCS)** | Cold archival Parquet/JSONL snapshots | Cost-effective compliance & historical ML training sets | 1 year+ cold |

---

## 3. Security & Compliance Architecture

- **Authentication**: OAuth2 Resource Server validating RS256 **JWT** tokens (`SecurityWebFilterChain` in WebFlux).
- **Authorization**: Role- and scope-based reactive method security (`ROLE_ADMIN`, `ROLE_ANALYST`, `ROLE_VIEWER`).
- **Transport & Storage Encryption**: TLS 1.3 in transit; AES-256 encryption at rest for MongoDB, PostgreSQL, and S3/GCS archives.
- **Rate Limiting**: Reactive Redis token-bucket rate limiter keyed by user ID and client IP.
- **Data Masking & Audit Logging**: PII fields (`email`, `ip`, `accountId`) masked before indexing into Elasticsearch/logs; every search and export records an immutable PostgreSQL audit entry (supporting GDPR, CCPA, and HIPAA controls).

---

## 4. Scalability & High-Availability Design

- **Stateless WebFlux Pods**: Horizontal Pod Autoscaler (HPA) scales between 3 and 20 replicas on CPU (>65%) and custom Prometheus WebSocket/RPS metrics.
- **Cross-Pod Real-Time Fan-Out**: Kafka consumer groups ingest partitioned telemetry; Redis Pub/Sub synchronizes live broadcast frames across all WebFlux instances so any client connected to any pod receives updates.
- **Partitioned Ingestion**: Kafka topics partitioned by `tenantId` / `sourceType` guarantee ordered per-entity processing while enabling parallel consumption.
