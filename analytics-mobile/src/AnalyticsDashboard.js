import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Share,
  Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { LineChart, BarChart } from 'react-native-chart-kit';
import { getTheme } from './theme/theme.mjs';
import {
  OfflineMetricsCache,
  computeMobileStats,
  formatMetricsCsv,
} from './services/offlineCache.mjs';

const API_BASE = 'http://localhost:8080';
const WS_URL = 'ws://localhost:8080/ws/analytics';

export default function AnalyticsDashboard() {
  const [metrics, setMetrics] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [themeMode, setThemeMode] = useState('dark');
  const [unlocked, setUnlocked] = useState(false);
  const [offlineSavedAt, setOfflineSavedAt] = useState(null);
  const [widgets, setWidgets] = useState(['line-chart', 'kpi-stats', 'bar-chart']);
  const [alertBanner, setAlertBanner] = useState(null);

  const cache = useMemo(() => new OfflineMetricsCache(AsyncStorage), []);
  const theme = getTheme(themeMode);
  const stats = useMemo(() => computeMobileStats(metrics), [metrics]);

  useEffect(() => {
    authenticateBiometrics();
    loadCachedData();
    fetchAnalyticsData();

    const ws = new WebSocket(WS_URL);
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setMetrics((prev) => {
          const next = [data, ...prev.slice(0, 49)];
          cache.saveMetrics(next);
          return next;
        });
        if (data.value > 250) {
          setAlertBanner(`Threshold Alert: ${data.name} reached ${data.value}`);
        }
      } catch {
        // ignore malformed WebSocket frame
      }
    };

    return () => ws.close();
  }, []);

  async function authenticateBiometrics() {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        setUnlocked(true);
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Real-Time Analytics',
      });
      setUnlocked(res.success);
    } catch {
      setUnlocked(true);
    }
  }

  async function loadCachedData() {
    const cached = await cache.loadMetrics();
    if (cached.metrics.length > 0) {
      setMetrics(cached.metrics);
      setOfflineSavedAt(cached.savedAt);
    }
    const savedWidgets = await cache.loadDashboardWidgets();
    setWidgets(savedWidgets);
  }

  async function fetchAnalyticsData() {
    try {
      const response = await fetch(`${API_BASE}/api/analytics/metrics`);
      if (!response.ok) return;
      const data = await response.json();
      setMetrics(data.slice(0, 50));
      const saved = await cache.saveMetrics(data);
      setOfflineSavedAt(saved.savedAt);
    } catch {
      // Offline fallback remains active from cache
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await fetchAnalyticsData();
    setRefreshing(false);
  }

  async function handleExportCsv() {
    const csv = formatMetricsCsv(metrics);
    await Share.share({ message: csv, title: 'Analytics Export (CSV)' });
  }

  async function toggleWidget(widgetName) {
    const updated = widgets.includes(widgetName)
      ? widgets.filter((w) => w !== widgetName)
      : [...widgets, widgetName];
    setWidgets(updated);
    await cache.saveDashboardWidgets(updated);
  }

  if (!unlocked) {
    return (
      <View style={[styles.lockContainer, { backgroundColor: theme.background }]}>
        <Text style={[styles.title, { color: theme.text }]}>Biometric Lock Active</Text>
        <TouchableOpacity style={styles.button} onPress={authenticateBiometrics}>
          <Text style={styles.buttonText}>Authenticate</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const chartWidth = Math.max(300, Dimensions.get('window').width - 40);

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.container}>
        <Text style={[styles.title, { color: theme.text }]}>Real-Time Analytics</Text>
        {offlineSavedAt && (
          <Text style={{ color: theme.muted, marginBottom: 10 }}>
            Last Synced: {offlineSavedAt}
          </Text>
        )}

        {alertBanner && (
          <View style={[styles.alertCard, { backgroundColor: theme.alertBg }]}>
            <Text style={{ color: theme.text, fontWeight: '600' }}>{alertBanner}</Text>
          </View>
        )}

        <View style={styles.toolbar}>
          <TouchableOpacity
            style={styles.button}
            onPress={() => setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'))}
          >
            <Text style={styles.buttonText}>Theme: {themeMode}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={handleExportCsv}>
            <Text style={styles.buttonText}>Export CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.button} onPress={() => toggleWidget('bar-chart')}>
            <Text style={styles.buttonText}>Toggle Bar</Text>
          </TouchableOpacity>
        </View>

        {metrics.length > 0 && widgets.includes('line-chart') && (
          <LineChart
            data={{
              labels: metrics.slice(0, 8).map((_, i) => String(i + 1)),
              datasets: [{ data: metrics.slice(0, 8).map((m) => Number(m.value) || 0) }],
            }}
            width={chartWidth}
            height={210}
            chartConfig={{
              backgroundColor: theme.card,
              backgroundGradientFrom: theme.card,
              backgroundGradientTo: theme.card,
              decimalPlaces: 2,
              color: () => theme.accent,
              labelColor: () => theme.muted,
            }}
            style={styles.chart}
          />
        )}

        {widgets.includes('kpi-stats') && (
          <View style={[styles.statsContainer, { backgroundColor: theme.card }]}>
            <Text style={[styles.stat, { color: theme.text }]}>Current: {stats.current}</Text>
            <Text style={[styles.stat, { color: theme.text }]}>Avg: {stats.average}</Text>
            <Text style={[styles.stat, { color: theme.text }]}>Max: {stats.max}</Text>
          </View>
        )}

        {metrics.length > 0 && widgets.includes('bar-chart') && (
          <BarChart
            data={{
              labels: metrics.slice(0, 5).map((m) => (m.source || 'src').slice(0, 6)),
              datasets: [{ data: metrics.slice(0, 5).map((m) => Number(m.value) || 0) }],
            }}
            width={chartWidth}
            height={200}
            chartConfig={{
              backgroundColor: theme.card,
              backgroundGradientFrom: theme.card,
              backgroundGradientTo: theme.card,
              decimalPlaces: 1,
              color: () => '#34d399',
              labelColor: () => theme.muted,
            }}
            style={styles.chart}
          />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  lockContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  toolbar: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  button: { backgroundColor: '#0284c7', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  buttonText: { color: '#ffffff', fontWeight: '600' },
  chart: { borderRadius: 12, marginVertical: 10 },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 12,
    marginVertical: 10,
  },
  stat: { fontSize: 15, fontWeight: '600' },
  alertCard: { padding: 12, borderRadius: 10, marginBottom: 12 },
});
