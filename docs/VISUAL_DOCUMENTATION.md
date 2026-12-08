# Visual Documentation & UI Architecture

This document illustrates the layout, interactive flows, and visualization components implemented in `analytics-frontend/` and `analytics-mobile/`.

## 1. Web Dashboard Layout (`analytics-frontend/`)

```text
+----------------------------------------------------------------------------------+
| [LIVE: WS CONNECTED]  Advanced Real-Time Analytics   [Search...]  [Theme] [Alerts] |
+----------------------------------------------------------------------------------+
| KPI: Throughput      | KPI: P95 Latency     | KPI: Error Rate    | KPI: ML Trend |
| 104,250 evt/s (+6%)  | 118 ms (-12%)        | 0.14% (HEALTHY)    | +8.4% (UP)    |
+------------------------------------------+---------------------------------------+
| Live Time-Series Line Chart (WS/SSE)     | Source Breakdown Bar Chart            |
|  /\    /\      /\                        |  App Metrics  [=================]     |
| /  \__/  \____/  \___                    |  Clickstream  [==============]        |
|                                          |  IoT Sensors  [=========]             |
+----------------------+-------------------+-------------------+-------------------+
| Pie Chart (Share)    | Activity Heatmap  | KPI Gauge (SLA)   | Geo / Scatter     |
+----------------------+-------------------+-------------------+-------------------+
| Elasticsearch Faceted Search Results & Anomaly/Alert Feed                        |
| [CRITICAL] latency_p95 > 250ms (us-east) - Escalated | [ACK] [SILENCE 30m]       |
+----------------------------------------------------------------------------------+
```

## 2. Mobile Dashboard Screen Flow (`analytics-mobile/`)

```text
+-------------------------------+       +-------------------------------+
|  Biometric Gate (FaceID/Pin)  | ----> |  Analytics Dashboard          |
|  [Authenticate to Unlock]     |       |  [LIVE WS]  [Dark/Light] [Exp]|
+-------------------------------+       |  ---------------------------  |
                                        |  Line Chart (Last 50 pts)     |
                                        |  Current | Avg | Max          |
                                        |  ---------------------------  |
                                        |  Bar Chart (By Source)        |
                                        |  Active Alerts (Push Banner)  |
                                        |  [Offline Cache: Synced 1s]   |
                                        +-------------------------------+
```

## 3. Visualization Catalog (`analytics-frontend/src/components/ChartsPanel.jsx`)

| Visualization | Purpose | Data Mapping |
|---|---|---|
| **Line Chart** | Real-time metric trends + ML forecast overlay | `timestamp` vs `value` + `predictedUpper/Lower` |
| **Bar Chart** | Cross-source volume comparison | `source` vs aggregated `sum` / `avg` |
| **Pie / Donut Chart** | Traffic & revenue share | `category` proportion of total |
| **Heatmap** | Hourly/daily event density matrix | `(dayOfWeek, hour)` intensity |
| **Scatter Plot** | Latency vs throughput correlation | `(throughput, latencyMs)` |
| **Gauge** | SLA uptime & CPU utilization KPI | `0..100%` arc threshold bands |
| **Geo Map** | Regional event distribution | `(lat, lon, count)` bubble overlay |
| **Sankey Flow** | Data pipeline stage conversion | `source -> kafka -> sink` flow weights |
