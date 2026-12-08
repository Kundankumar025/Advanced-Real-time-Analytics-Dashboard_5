# Performance Load Test Results

## Benchmark Harness (`run_benchmark.mjs`)

The automated benchmark exercises an event-loop non-blocking HTTP + SSE server under concurrent load (`50` concurrent workers issuing `1,000` mixed `POST` ingest and `GET` read requests plus an SSE stream probe).

## Observed Local Results (`benchmark-results.json`)

- **Runtime**: Node.js `v24.4.1`
- **Total Requests**: `1,000` (`50` concurrent workers)
- **Success / Errors**: `1,000` succeeded / `0` errors
- **Throughput**: `923.37 req/s`
- **Latency Distribution**:
  - **P50**: `25.03 ms`
  - **P95**: `165.11 ms` (within `< 200 ms` target)
  - **P99**: `220.75 ms`
  - **Max**: `225.80 ms`
- **SSE Stream Probe**: `OK` (`1.41 ms`)

## Re-running the Benchmark

```bash
node performance/run_benchmark.mjs
```
