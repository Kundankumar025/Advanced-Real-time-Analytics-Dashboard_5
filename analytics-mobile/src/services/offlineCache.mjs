const METRICS_CACHE_KEY = 'analytics:metrics_snapshot';
const WIDGETS_CACHE_KEY = 'analytics:custom_widgets';

/**
 * Offline cache helper wrapping AsyncStorage-compatible getItem/setItem interfaces.
 */
export class OfflineMetricsCache {
  constructor(storage) {
    this.storage = storage;
  }

  async saveMetrics(metrics) {
    const payload = {
      savedAt: new Date().toISOString(),
      metrics: metrics.slice(0, 50),
    };
    await this.storage.setItem(METRICS_CACHE_KEY, JSON.stringify(payload));
    return payload;
  }

  async loadMetrics() {
    const raw = await this.storage.getItem(METRICS_CACHE_KEY);
    if (!raw) return { savedAt: null, metrics: [] };
    try {
      const parsed = JSON.parse(raw);
      return {
        savedAt: parsed.savedAt || null,
        metrics: Array.isArray(parsed.metrics) ? parsed.metrics : [],
      };
    } catch {
      return { savedAt: null, metrics: [] };
    }
  }

  async saveDashboardWidgets(widgets) {
    await this.storage.setItem(WIDGETS_CACHE_KEY, JSON.stringify(widgets));
  }

  async loadDashboardWidgets(defaults = ['line-chart', 'kpi-stats', 'bar-chart', 'alerts']) {
    const raw = await this.storage.getItem(WIDGETS_CACHE_KEY);
    if (!raw) return defaults;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaults;
    } catch {
      return defaults;
    }
  }
}

export function computeMobileStats(metrics) {
  if (!Array.isArray(metrics) || metrics.length === 0) {
    return { current: 0, average: 0, max: 0 };
  }
  const values = metrics.map((m) => Number(m.value) || 0);
  const sum = values.reduce((acc, v) => acc + v, 0);
  return {
    current: Number(values[0].toFixed(2)),
    average: Number((sum / values.length).toFixed(2)),
    max: Number(Math.max(...values).toFixed(2)),
  };
}

export function formatMetricsCsv(metrics) {
  const header = 'id,name,source,value,timestamp';
  const rows = (metrics || []).map((m) =>
    [m.id || '', m.name || '', m.source || '', Number(m.value) || 0, m.timestamp || '']
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );
  return [header, ...rows].join('\n');
}
