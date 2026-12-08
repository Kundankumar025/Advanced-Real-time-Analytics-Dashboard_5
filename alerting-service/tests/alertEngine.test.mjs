import test from 'node:test';
import assert from 'node:assert/strict';
import { AlertEngine } from '../src/alertEngine.mjs';

test('AlertEngine deduplicates repeated threshold breaches and escalates CRITICAL alerts', () => {
  const dispatched = [];
  const engine = new AlertEngine({
    rules: [
      {
        id: 'high-latency',
        type: 'threshold',
        metricName: 'api.latency',
        operator: 'GT',
        threshold: 200,
        severity: 'CRITICAL',
        channels: ['push'],
      },
    ],
    notifiers: [(evt) => dispatched.push(evt)],
  });

  const t0 = 1_700_000_000_000;
  const first = engine.evaluateMetric({ name: 'api.latency', source: 'app', value: 260 }, t0);
  const second = engine.evaluateMetric({ name: 'api.latency', source: 'app', value: 280 }, t0 + 1000);

  assert.equal(first[0].deduplicated, false);
  assert.equal(second[0].deduplicated, true);
  assert.equal(second[0].occurrences, 2);
  assert.equal(dispatched.length, 1); // deduplicated, not re-dispatched

  // Escalate after 6 minutes -> email; after 16 minutes -> sms/pager
  const esc1 = engine.checkEscalations(t0 + 6 * 60_000);
  assert.equal(esc1[0].level, 1);
  assert.deepEqual(esc1[0].channels, ['email']);

  const esc2 = engine.checkEscalations(t0 + 16 * 60_000);
  assert.equal(esc2[0].level, 2);
  assert.deepEqual(esc2[0].channels, ['sms', 'pager']);
});

test('AlertEngine evaluates pattern streaks, predictive rules, and silence windows', () => {
  const engine = new AlertEngine({
    rules: [
      {
        id: 'sustained-cpu',
        type: 'pattern',
        metricName: 'cpu.util',
        operator: 'GTE',
        threshold: 90,
        consecutiveCount: 3,
        severity: 'WARNING',
      },
      {
        id: 'predictive-sla',
        type: 'predictive',
        metricName: 'queue.depth',
        operator: 'GT',
        threshold: 1000,
        severity: 'WARNING',
      },
    ],
  });

  const base = 1_700_000_000_000;
  assert.equal(engine.evaluateMetric({ name: 'cpu.util', value: 92 }, base).length, 0);
  assert.equal(engine.evaluateMetric({ name: 'cpu.util', value: 94 }, base + 1000).length, 0);
  assert.equal(engine.evaluateMetric({ name: 'cpu.util', value: 95 }, base + 2000).length, 1);

  // Silence window suppresses predictive rule
  engine.addSilenceWindow({ ruleId: 'predictive-sla', startMs: base, endMs: base + 10_000 });
  assert.equal(
    engine.evaluateMetric({ name: 'queue.depth', value: 400, predictedUpper: [1200] }, base + 3000).length,
    0
  );
  // Outside silence window it fires
  assert.equal(
    engine.evaluateMetric({ name: 'queue.depth', value: 400, predictedUpper: [1200] }, base + 20_000).length,
    1
  );
  assert.equal(engine.groupActiveBySeverity().WARNING, 2);
});
