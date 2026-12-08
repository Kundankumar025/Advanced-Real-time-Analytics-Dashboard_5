const OPERATORS = {
  GT: (a, b) => a > b,
  GTE: (a, b) => a >= b,
  LT: (a, b) => a < b,
  LTE: (a, b) => a <= b,
  EQ: (a, b) => a === b,
};

export class AlertEngine {
  constructor({ rules = [], silenceWindows = [], notifiers = [] } = {}) {
    this.rules = rules;
    this.silenceWindows = silenceWindows;
    this.activeIncidents = new Map();
    this.history = [];
    this.patternCounters = new Map();
    this.notifiers = notifiers;
  }

  addRule(rule) {
    this.rules.push(rule);
  }

  addSilenceWindow({ ruleId = '*', startMs, endMs }) {
    this.silenceWindows.push({ ruleId, startMs, endMs });
  }

  isSilenced(ruleId, nowMs) {
    return this.silenceWindows.some(
      (w) => (w.ruleId === '*' || w.ruleId === ruleId) && nowMs >= w.startMs && nowMs <= w.endMs
    );
  }

  evaluateMetric(metric, nowMs = Date.now()) {
    const triggered = [];
    for (const rule of this.rules) {
      if (rule.metricName && rule.metricName !== metric.name) continue;
      if (this.isSilenced(rule.id, nowMs)) continue;

      const fp = `${rule.id}:${metric.source || 'global'}:${metric.name}`;
      let breached = false;

      if (rule.type === 'threshold') {
        const cmp = OPERATORS[rule.operator || 'GT'];
        breached = Boolean(cmp && cmp(metric.value, rule.threshold));
      } else if (rule.type === 'pattern') {
        const cmp = OPERATORS[rule.operator || 'GT'];
        const hit = Boolean(cmp && cmp(metric.value, rule.threshold));
        const streak = hit ? (this.patternCounters.get(fp) || 0) + 1 : 0;
        this.patternCounters.set(fp, streak);
        breached = streak >= (rule.consecutiveCount || 3);
      } else if (rule.type === 'predictive') {
        const upper = Array.isArray(metric.predictedUpper) ? metric.predictedUpper : [];
        const cmp = OPERATORS[rule.operator || 'GT'];
        breached = upper.some((v) => cmp(v, rule.threshold));
      }

      if (!breached) continue;

      const existing = this.activeIncidents.get(fp);
      if (existing && !existing.acknowledged) {
        existing.occurrences += 1;
        existing.lastSeenMs = nowMs;
        existing.latestValue = metric.value;
        triggered.push({ ...existing, deduplicated: true });
      } else {
        const incident = {
          fingerprint: fp,
          ruleId: rule.id,
          severity: rule.severity || 'WARNING',
          metricName: metric.name,
          source: metric.source || 'global',
          latestValue: metric.value,
          occurrences: 1,
          firstSeenMs: nowMs,
          lastSeenMs: nowMs,
          acknowledged: false,
          escalationLevel: 0,
          channels: rule.channels || ['push'],
          deduplicated: false,
        };
        this.activeIncidents.set(fp, incident);
        this.history.push(incident);
        this._dispatch(incident, incident.channels);
        triggered.push(incident);
      }
    }
    return triggered;
  }

  acknowledge(fingerprint) {
    const incident = this.activeIncidents.get(fingerprint);
    if (!incident) return false;
    incident.acknowledged = true;
    return true;
  }

  checkEscalations(nowMs = Date.now(), escalationMinutes = [5, 15]) {
    const escalated = [];
    for (const incident of this.activeIncidents.values()) {
      if (incident.acknowledged || incident.severity !== 'CRITICAL') continue;
      const elapsedMin = (nowMs - incident.firstSeenMs) / 60000;
      const targetLevel = escalationMinutes.filter((m) => elapsedMin >= m).length;
      if (targetLevel > incident.escalationLevel) {
        incident.escalationLevel = targetLevel;
        const channels = targetLevel === 1 ? ['email'] : ['sms', 'pager'];
        this._dispatch(incident, channels);
        escalated.push({ fingerprint: incident.fingerprint, level: targetLevel, channels });
      }
    }
    return escalated;
  }

  groupActiveBySeverity() {
    const groups = {};
    for (const inc of this.activeIncidents.values()) {
      groups[inc.severity] = (groups[inc.severity] || 0) + 1;
    }
    return groups;
  }

  _dispatch(incident, channels) {
    for (const notifier of this.notifiers) {
      notifier({ incident, channels });
    }
  }
}
