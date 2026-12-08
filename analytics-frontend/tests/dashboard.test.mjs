import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendMetricWindow,
  computeKpiSummary,
  groupBySource,
  buildHeatmapMatrix,
} from '../src/state/dashboardStore.mjs';
import { RealtimeMetricsClient } from '../src/services/realtimeClient.mjs';

test('appendMetricWindow maintains bounded ring buffer newest-first', () => {
  let list = [];
  for (let i = 1; i <= 5; i++) {
    list = appendMetricWindow(list, { id: String(i), value: i * 10 }, 3);
  }
  assert.deepEqual(
    list.map((m) => m.value),
    [50, 40, 30]
  );
});

test('computeKpiSummary calculates current, avg, min, max, and deltaPct', () => {
  const kpi = computeKpiSummary([{ value: 120 }, { value: 100 }, { value: 80 }]);
  assert.equal(kpi.current, 120);
  assert.equal(kpi.avg, 100);
  assert.equal(kpi.min, 80);
  assert.equal(kpi.max, 120);
  assert.equal(kpi.deltaPct, 20);
});

test('groupBySource and buildHeatmapMatrix aggregate telemetry accurately', () => {
  const metrics = [
    { source: 'app', value: 10, timestamp: '2026-12-07T04:15:00Z' },
    { source: 'app', value: 20, timestamp: '2026-12-07T04:30:00Z' },
    { source: 'iot', value: 50, timestamp: '2026-12-07T05:00:00Z' },
  ];
  const grouped = groupBySource(metrics);
  assert.equal(grouped.find((g) => g.source === 'app').avg, 15);
  assert.equal(grouped.find((g) => g.source === 'iot').count, 1);

  const matrix = buildHeatmapMatrix(metrics);
  const day = new Date('2026-12-07T04:15:00Z').getUTCDay();
  assert.equal(matrix[day][4], 2);
  assert.equal(matrix[day][5], 1);
});

test('RealtimeMetricsClient falls back to SSE after repeated WebSocket failures', () => {
  const events = [];
  class FakeWebSocket {
    constructor() {
      setTimeout(() => {}, 0);
    }
    close() {}
  }
  class FakeEventSource {
    constructor() {}
    close() {}
  }

  const client = new RealtimeMetricsClient({
    maxWsFailures: 2,
    WebSocketImpl: FakeWebSocket,
    EventSourceImpl: FakeEventSource,
  });
  client.subscribe((evt) => events.push(evt));

  assert.equal(client.connect(), 'websocket');
  client.connection.onerror();
  assert.equal(client.transport, 'websocket');
  client.connection.onerror();
  assert.equal(client.transport, 'sse');

  client.connection.onmessage({ data: JSON.stringify({ id: 'm1', value: 42 }) });
  assert.equal(events.length, 1);
  assert.equal(events[0].data.value, 42);
  client.disconnect();
});
