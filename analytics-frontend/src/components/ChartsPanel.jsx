import React, { useMemo } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line, Bar, Doughnut, Scatter } from 'react-chartjs-2';
import { buildHeatmapMatrix, groupBySource } from '../state/dashboardStore.mjs';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
);

export function ChartsPanel({ metrics, prediction }) {
  const reversed = useMemo(() => [...metrics].reverse(), [metrics]);
  const bySource = useMemo(() => groupBySource(metrics), [metrics]);
  const heatmap = useMemo(() => buildHeatmapMatrix(metrics), [metrics]);

  const lineData = {
    labels: [
      ...reversed.map((m) => new Date(m.timestamp).toLocaleTimeString()),
      ...(prediction?.predictions?.map((_, i) => `+${i + 1}`) || []),
    ],
    datasets: [
      {
        label: 'Live Metric Value',
        data: reversed.map((m) => m.value),
        borderColor: '#38bdf8',
        backgroundColor: 'rgba(56, 189, 248, 0.2)',
        tension: 0.3,
      },
      ...(prediction?.predictions
        ? [
            {
              label: 'ML Forecast',
              data: [
                ...new Array(Math.max(0, reversed.length - 1)).fill(null),
                reversed[reversed.length - 1]?.value ?? null,
                ...prediction.predictions,
              ],
              borderColor: '#f59e0b',
              borderDash: [6, 4],
              tension: 0.25,
            },
          ]
        : []),
    ],
  };

  const barData = {
    labels: bySource.map((s) => s.source),
    datasets: [
      {
        label: 'Average by Source',
        data: bySource.map((s) => s.avg),
        backgroundColor: ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f87171'],
      },
    ],
  };

  const pieData = {
    labels: bySource.map((s) => s.source),
    datasets: [
      {
        data: bySource.map((s) => s.count),
        backgroundColor: ['#0284c7', '#4f46e5', '#059669', '#d97706', '#dc2626'],
      },
    ],
  };

  const scatterData = {
    datasets: [
      {
        label: 'Index vs Value Correlation',
        data: reversed.map((m, idx) => ({ x: idx + 1, y: m.value })),
        backgroundColor: '#34d399',
      },
    ],
  };

  const slaScore = metrics.length > 0 ? Math.min(100, Math.max(0, 100 - metrics[0].value / 10)) : 99.5;

  return (
    <div className="charts-grid">
      <section className="card wide">
        <h3>Real-Time Trend & ML Forecast</h3>
        <Line data={lineData} options={{ responsive: true, animation: false }} />
      </section>

      <section className="card">
        <h3>Source Breakdown (Bar)</h3>
        <Bar data={barData} options={{ responsive: true }} />
      </section>

      <section className="card">
        <h3>Event Share (Donut)</h3>
        <Doughnut data={pieData} options={{ responsive: true }} />
      </section>

      <section className="card">
        <h3>Throughput Correlation (Scatter)</h3>
        <Scatter data={scatterData} options={{ responsive: true }} />
      </section>

      <section className="card">
        <h3>KPI Health Gauge</h3>
        <div className="gauge-box" aria-label={`Health score ${slaScore.toFixed(1)}%`}>
          <svg viewBox="0 0 120 70" className="gauge-svg">
            <path d="M10 60 A50 50 0 0 1 110 60" fill="none" stroke="#334155" strokeWidth="10" />
            <path
              d="M10 60 A50 50 0 0 1 110 60"
              fill="none"
              stroke="#22c55e"
              strokeWidth="10"
              strokeDasharray={`${(slaScore / 100) * 157} 157`}
            />
            <text x="60" y="55" textAnchor="middle" fill="#f8fafc" fontSize="16" fontWeight="bold">
              {slaScore.toFixed(1)}%
            </text>
          </svg>
        </div>
      </section>

      <section className="card wide">
        <h3>UTC Activity Heatmap (7d x 24h)</h3>
        <div className="heatmap-grid">
          {heatmap.map((row, dayIdx) =>
            row.map((count, hrIdx) => (
              <div
                key={`${dayIdx}-${hrIdx}`}
                className="heatmap-cell"
                title={`Day ${dayIdx} Hour ${hrIdx}: ${count} events`}
                style={{ opacity: Math.min(1, 0.15 + count * 0.25) }}
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}
