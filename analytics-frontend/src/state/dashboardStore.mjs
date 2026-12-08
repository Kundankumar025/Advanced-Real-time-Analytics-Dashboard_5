/**
 * Pure state & transformation utilities for the Real-Time Analytics Dashboard.
 * Kept framework-agnostic so both React components and Node unit tests share one implementation.
 */

export function appendMetricWindow(prevMetrics, nextMetric, maxPoints = 60) {
  if (!nextMetric || typeof nextMetric.value !== 'number') return prevMetrics;
  return [nextMetric, ...prevMetrics].slice(0, maxPoints);
}

export function computeKpiSummary(metrics) {
  if (!Array.isArray(metrics) || metrics.length === 0) {
    return { current: 0, avg: 0, min: 0, max: 0, count: 0, deltaPct: 0 };
  }
  const values = metrics.map((m) => Number(m.value) || 0);
  const sum = values.reduce((acc, v) => acc + v, 0);
  const current = values[0];
  const previous = values.length > 1 ? values[1] : current;
  const deltaPct = previous !== 0 ? ((current - previous) / Math.abs(previous)) * 100 : 0;

  return {
    current: Number(current.toFixed(2)),
    avg: Number((sum / values.length).toFixed(2)),
    min: Number(Math.min(...values).toFixed(2)),
    max: Number(Math.max(...values).toFixed(2)),
    count: values.length,
    deltaPct: Number(deltaPct.toFixed(2)),
  };
}

export function groupBySource(metrics) {
  const buckets = new Map();
  for (const m of metrics || []) {
    const key = m.source || 'unknown';
    const cur = buckets.get(key) || { source: key, count: 0, sum: 0 };
    cur.count += 1;
    cur.sum += Number(m.value) || 0;
    buckets.set(key, cur);
  }
  return Array.from(buckets.values()).map((b) => ({
    source: b.source,
    count: b.count,
    avg: Number((b.sum / b.count).toFixed(2)),
    sum: Number(b.sum.toFixed(2)),
  }));
}

export function buildHeatmapMatrix(metrics) {
  // 7 days x 24 hours matrix initialized to 0
  const matrix = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const m of metrics || []) {
    const d = new Date(m.timestamp || Date.now());
    if (!Number.isNaN(d.getTime())) {
      matrix[d.getUTCDay()][d.getUTCHours()] += 1;
    }
  }
  return matrix;
}
