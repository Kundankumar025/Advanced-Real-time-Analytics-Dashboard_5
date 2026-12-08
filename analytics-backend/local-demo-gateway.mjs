import http from 'node:http';
import { LocalSearchEngine } from '../search-service/src/searchEngine.mjs';
import { AlertEngine } from '../alerting-service/src/alertEngine.mjs';

const PORT = Number(process.env.DEMO_BACKEND_PORT || 8080);
const ML_URL = process.env.ML_FUNCTION_URL || 'http://127.0.0.1:5001/predict';

const SOURCES = ['application-metrics', 'user-behavior', 'business-transactions', 'iot-devices', 'external-apis'];
const REGIONS = ['us-east', 'eu-west', 'ap-south'];

const seedMetrics = Array.from({ length: 24 }, (_, idx) => {
  const i = 24 - idx;
  return {
    id: `seed-${i}`,
    name: idx % 2 === 0 ? 'api.response_time.p95' : 'checkout.revenue.total',
    description: idx % 2 === 0 ? '95th percentile checkout latency' : 'Real-time gross revenue per minute',
    source: SOURCES[idx % SOURCES.length],
    region: REGIONS[idx % REGIONS.length],
    tags: idx % 2 === 0 ? ['api', 'latency', 'sla'] : ['revenue', 'commerce'],
    value: Number((100 + Math.sin(i / 3) * 35 + (idx % 5) * 4).toFixed(2)),
    timestamp: new Date(Date.now() - idx * 5000).toISOString(),
  };
});

const searchEngine = new LocalSearchEngine(seedMetrics);
const alertEngine = new AlertEngine({
  rules: [
    {
      id: 'high-latency',
      type: 'threshold',
      metricName: 'api.response_time.p95',
      operator: 'GT',
      threshold: 145,
      severity: 'CRITICAL',
      channels: ['push'],
    },
  ],
});

const recentMetrics = [...seedMetrics];
const sseClients = new Set();

setInterval(() => {
  const nextVal = Number((110 + Math.sin(Date.now() / 4000) * 38 + Math.random() * 14).toFixed(2));
  const metric = {
    id: `live-${Date.now()}`,
    name: Math.random() > 0.4 ? 'api.response_time.p95' : 'checkout.revenue.total',
    description: 'Live simulated telemetry event',
    source: SOURCES[Math.floor(Math.random() * SOURCES.length)],
    region: REGIONS[Math.floor(Math.random() * REGIONS.length)],
    tags: ['realtime', 'stream'],
    value: nextVal,
    timestamp: new Date().toISOString(),
  };

  recentMetrics.unshift(metric);
  if (recentMetrics.length > 60) recentMetrics.pop();
  searchEngine.index(metric);
  alertEngine.evaluateMetric(metric);

  const payload = `id: ${metric.id}\nevent: message\ndata: ${JSON.stringify(metric)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}, 1500);

async function handlePredict(bodyText) {
  const reqBody = JSON.parse(bodyText || '{}');
  try {
    const mlRes = await fetch(ML_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
    });
    if (mlRes.ok) {
      return await mlRes.json();
    }
  } catch {
    // Fall back to linear forecast if Flask ML server is not running
  }
  const history = Array.isArray(reqBody.history) ? reqBody.history.map(Number) : [100];
  const horizon = Number(reqBody.horizon || 6);
  const last = history[history.length - 1] || 0;
  const slope = history.length > 1 ? (last - history[0]) / (history.length - 1) : 0;
  const predictions = Array.from({ length: horizon }, (_, i) => Number((last + slope * (i + 1)).toFixed(2)));
  return {
    metricName: reqBody.metricName || 'metric',
    trend: slope > 0.05 ? 'UP' : slope < -0.05 ? 'DOWN' : 'STABLE',
    predictions,
    lowerBound: predictions.map((p) => Number((p * 0.95).toFixed(2))),
    upperBound: predictions.map((p) => Number((p * 1.05).toFixed(2))),
    confidence: 0.78,
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (url.pathname === '/api/analytics/metrics' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(recentMetrics));
    return;
  }

  if (url.pathname === '/api/analytics/metrics/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (url.pathname === '/api/analytics/search') {
    const query = url.searchParams.get('query') || '';
    const page = Number(url.searchParams.get('page') || 0);
    const result = searchEngine.search({ query, page, size: 20 });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  if (url.pathname === '/api/analytics/predict' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => {
      body += c;
    });
    req.on('end', async () => {
      const prediction = await handlePredict(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(prediction));
    });
    return;
  }

  if (url.pathname === '/api/analytics/alerts') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(Array.from(alertEngine.activeIncidents.values())));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Local analytics demo gateway listening on http://127.0.0.1:${PORT}`);
});
