import test from 'node:test';
import assert from 'node:assert/strict';
import { getTheme } from '../src/theme/theme.mjs';
import {
  OfflineMetricsCache,
  computeMobileStats,
  formatMetricsCsv,
} from '../src/services/offlineCache.mjs';

function createMemoryStorage() {
  const store = new Map();
  return {
    async getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async setItem(k, v) {
      store.set(k, v);
    },
  };
}

test('OfflineMetricsCache persists bounded metrics and custom dashboard widgets', async () => {
  const cache = new OfflineMetricsCache(createMemoryStorage());
  const sample = Array.from({ length: 65 }, (_, i) => ({
    id: String(i),
    name: 'latency',
    source: 'app',
    value: i + 1,
    timestamp: '2026-12-07T09:00:00Z',
  }));

  await cache.saveMetrics(sample);
  const loaded = await cache.loadMetrics();
  assert.equal(loaded.metrics.length, 50);
  assert.ok(loaded.savedAt);

  await cache.saveDashboardWidgets(['line-chart', 'alerts']);
  assert.deepEqual(await cache.loadDashboardWidgets(), ['line-chart', 'alerts']);
});

test('computeMobileStats, formatMetricsCsv, and theme selection work accurately', () => {
  const stats = computeMobileStats([{ value: 10 }, { value: 20 }, { value: 30 }]);
  assert.deepEqual(stats, { current: 10, average: 20, max: 30 });

  const csv = formatMetricsCsv([
    { id: '1', name: 'cpu.load', source: 'iot', value: 72.5, timestamp: '2026-12-07T09:00:00Z' },
  ]);
  assert.match(csv, /^id,name,source,value,timestamp/);
  assert.match(csv, /"1","cpu\.load","iot","72\.5","2026-12-07T09:00:00Z"/);

  assert.equal(getTheme('dark').background, '#0f172a');
  assert.equal(getTheme('light').background, '#f5f5f5');
});
