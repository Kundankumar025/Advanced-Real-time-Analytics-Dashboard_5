# Real-Time Communication, Mobile App & Alerting

## 1. Real-Time Communication Protocols

### WebSocket vs. Server-Sent Events (SSE)
| Capability | WebSocket (`/ws/analytics`) | SSE (`/api/analytics/metrics/stream`) |
|---|---|---|
| Direction | Full-duplex (subscribe, filter, ping/pong) | Server-to-client unidirectional stream |
| Transport | `ws://` / `wss://` upgrade over HTTP/1.1 | Standard HTTP/1.1 or HTTP/2 chunked stream |
| Proxy Compatibility | May require upgrade headers | Passes standard corporate HTTP proxies |
| Auto-Reconnect | Client-managed exponential backoff | Built-in `EventSource` `Last-Event-ID` |
| Compression | `permessage-deflate` extension | HTTP gzip/brotli |

**Automatic Fallback Strategy**:
The React client (`analytics-frontend/src/services/realtimeClient.js`) attempts WebSocket first; if the connection fails or closes abnormally 3 consecutive times, it seamlessly downgrades to SSE (`EventSource`) while preserving the same subscriber API.

---

## 2. React Native Mobile App (`analytics-mobile/`)

Designed specifically for constrained mobile screens, intermittent networks, and battery efficiency:
- **Live Telemetry**: Connects via `WebSocket` to receive 1-second metric updates, keeping a bounded ring buffer of the latest 50 points.
- **Offline Data Caching**: Persists the last fetched snapshot and custom dashboard layout locally via an `AsyncStorage`-compatible cache adapter (`offlineCache.js`) with staleness metadata.
- **Biometric Authentication**: Guards sensitive financial/operational dashboards behind FaceID / TouchID (`LocalAuthentication` adapter).
- **Dark / Light Theme**: Tokenized theme system (`theme.js`) honoring OS preference or manual toggle.
- **Push Notifications**: Registers device tokens and displays threshold/predictive alert banners.
- **Data Export**: Formats cached metrics into RFC 4180 CSV or JSON for sharing via mobile OS share sheets.
- **Custom Dashboards**: Users can pin/unpin KPI widgets and reorder cards persistently.

---

## 3. Alerting & Notification System (`alerting-service/`)

### Alert Evaluation Engine
1. **Threshold Rules**: `GT`, `GTE`, `LT`, `LTE`, `EQ` against metric values (e.g., `error_rate > 5%`).
2. **Pattern Rules**: Sustained breach over $K$ consecutive samples or sudden step-change ($\Delta\% > \text{threshold}$).
3. **Predictive Rules**: Fires proactively when the ML forecast upper/lower bound crosses an SLA threshold within the next horizon window.

### Noise Reduction & Reliability
- **Deduplication**: Fingerprints alerts by `(ruleId, source, metricName)` so repeated breaches update the active incident rather than spamming users.
- **Alert Grouping**: Aggregates correlated alerts within a configurable grouping window.
- **Silence Windows**: Supports scheduled maintenance silences (e.g., nightly backup windows).
- **Escalation Policies**: Unacknowledged `CRITICAL` alerts escalate from Slack/Push (T+0m) -> Email (T+5m) -> SMS/Pager (T+15m).
