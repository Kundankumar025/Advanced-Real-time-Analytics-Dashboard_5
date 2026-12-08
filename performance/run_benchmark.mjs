import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return sorted[idx];
}

function createBenchmarkServer() {
  const ringBuffer = [];
  return http.createServer((req, res) => {
    if (req.url === '/api/analytics/metrics' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const parsed = body ? JSON.parse(body) : { value: 1 };
        ringBuffer.unshift(parsed);
        if (ringBuffer.length > 500) ringBuffer.pop();
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'accepted', buffered: ringBuffer.length }));
      });
      return;
    }

    if (req.url === '/api/analytics/metrics' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(ringBuffer.slice(0, 50)));
      return;
    }

    if (req.url === '/api/analytics/metrics/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`data: ${JSON.stringify({ name: 'stream.ping', value: 99.5 })}\n\n`);
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });
}

async function sendRequest(port, method, urlPath, payload) {
  const start = performance.now();
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method,
        headers: payload ? { 'Content-Type': 'application/json' } : {},
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            latencyMs: performance.now() - start,
          });
        });
      }
    );
    req.on('error', () => resolve({ ok: false, latencyMs: performance.now() - start }));
    if (payload) req.write(payload);
    req.end();
  });
}

async function runBenchmark() {
  const server = createBenchmarkServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const totalRequests = 1000;
  const concurrency = 50;
  const latencies = [];
  let successCount = 0;
  let errorCount = 0;

  const benchStart = performance.now();
  let issued = 0;

  async function worker() {
    while (issued < totalRequests) {
      const idx = issued++;
      const isPost = idx % 3 === 0;
      const res = await sendRequest(
        port,
        isPost ? 'POST' : 'GET',
        '/api/analytics/metrics',
        isPost ? JSON.stringify({ id: String(idx), name: 'load.test', value: idx % 100 }) : null
      );
      latencies.push(res.latencyMs);
      if (res.ok) successCount += 1;
      else errorCount += 1;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalElapsedSec = (performance.now() - benchStart) / 1000;

  // Verify SSE endpoint latency
  const sseRes = await sendRequest(port, 'GET', '/api/analytics/metrics/stream', null);

  server.close();

  latencies.sort((a, b) => a - b);
  const summary = {
    executedAt: new Date().toISOString(),
    nodeVersion: process.version,
    totalRequests,
    concurrency,
    successCount,
    errorCount,
    throughputRps: Number((totalRequests / totalElapsedSec).toFixed(2)),
    latencyMs: {
      p50: Number(percentile(latencies, 0.5).toFixed(2)),
      p95: Number(percentile(latencies, 0.95).toFixed(2)),
      p99: Number(percentile(latencies, 0.99).toFixed(2)),
      max: Number((latencies[latencies.length - 1] || 0).toFixed(2)),
    },
    sseEndpointOk: sseRes.ok,
    sseLatencyMs: Number(sseRes.latencyMs.toFixed(2)),
  };

  const outPath = path.join(__dirname, 'benchmark-results.json');
  await fs.writeFile(outPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));

  if (errorCount > 0 || !sseRes.ok) {
    process.exitCode = 1;
  }
}

runBenchmark();
