import React, { useEffect, useMemo, useState } from 'react';
import { ChartsPanel } from './components/ChartsPanel.jsx';
import { RealtimeMetricsClient } from './services/realtimeClient.mjs';
import { appendMetricWindow, computeKpiSummary } from './state/dashboardStore.mjs';

export default function App() {
  const [metrics, setMetrics] = useState([]);
  const [transport, setTransport] = useState('connecting');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [prediction, setPrediction] = useState(null);
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    fetch('/api/analytics/metrics')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setMetrics(data);
      })
      .catch(() => {});

    const client = new RealtimeMetricsClient({
      wsUrl: `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws/analytics`,
      sseUrl: '/api/analytics/metrics/stream',
    });

    const unsub = client.subscribe((evt) => {
      if (evt.type === 'status') {
        setTransport(evt.transport);
      } else if (evt.type === 'metric') {
        setMetrics((prev) => appendMetricWindow(prev, evt.data, 60));
      }
    });

    setTransport(client.connect());
    return () => {
      unsub();
      client.disconnect();
    };
  }, []);

  const kpi = useMemo(() => computeKpiSummary(metrics), [metrics]);

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    try {
      const res = await fetch(`/api/analytics/search?query=${encodeURIComponent(query)}&page=0`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.items || []);
      }
    } catch {
      setSearchResults([]);
    }
  }

  async function handlePredict() {
    if (metrics.length < 3) return;
    const history = [...metrics].reverse().map((m) => m.value);
    try {
      const res = await fetch('/api/analytics/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metricName: metrics[0]?.name || 'throughput', history, horizon: 6 }),
      });
      if (res.ok) {
        setPrediction(await res.json());
      }
    } catch {
      // ignore offline forecast error
    }
  }

  return (
    <div className={`dashboard-shell theme-${theme}`}>
      <header className="topbar">
        <div>
          <h1>Advanced Real-Time Analytics Dashboard</h1>
          <span className="badge">Stream: {transport.toUpperCase()}</span>
        </div>
        <div className="actions">
          <form onSubmit={handleSearch} className="search-form">
            <input
              type="search"
              placeholder="Search metrics (Elasticsearch)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit">Search</button>
          </form>
          <button type="button" onClick={handlePredict}>
            Run ML Forecast
          </button>
          <button type="button" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>
      </header>

      <section className="kpi-grid">
        <div className="kpi-card">
          <span>Current</span>
          <strong>{kpi.current}</strong>
        </div>
        <div className="kpi-card">
          <span>Window Avg</span>
          <strong>{kpi.avg}</strong>
        </div>
        <div className="kpi-card">
          <span>Peak Max</span>
          <strong>{kpi.max}</strong>
        </div>
        <div className="kpi-card">
          <span>Delta %</span>
          <strong>{kpi.deltaPct}%</strong>
        </div>
      </section>

      <ChartsPanel metrics={metrics} prediction={prediction} />

      {searchResults.length > 0 && (
        <section className="card">
          <h3>Elasticsearch Results ({searchResults.length})</h3>
          <ul className="search-list">
            {searchResults.map((item) => (
              <li key={item.id}>
                <strong>{item.name}</strong> ({item.source}) — {item.value}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
