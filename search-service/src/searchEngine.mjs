export const SYNONYM_GROUPS = [
  ['cpu', 'processor', 'compute'],
  ['latency', 'response_time', 'delay'],
  ['revenue', 'sales', 'income'],
  ['error', 'failure', 'fault', 'exception'],
  ['user', 'customer', 'visitor'],
];

const SYNONYM_LOOKUP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    SYNONYM_LOOKUP.set(term, group);
  }
}

export function expandSynonyms(term) {
  const normalized = String(term || '').trim().toLowerCase();
  if (!normalized) return [];
  return SYNONYM_LOOKUP.get(normalized) ?? [normalized];
}

/**
 * Builds an Elasticsearch Query DSL payload supporting full-text fuzzy matching,
 * faceted filters, geo-spatial distance, time range, and term aggregations.
 */
export function buildMetricSearchQuery({
  query = '',
  sources = [],
  tags = [],
  regions = [],
  fromTime = null,
  toTime = null,
  geo = null,
  page = 0,
  size = 20,
} = {}) {
  const must = [];
  const filter = [];

  if (query && query.trim()) {
    must.push({
      multi_match: {
        query: query.trim(),
        fields: ['name^3', 'tags^2', 'description'],
        fuzziness: 'AUTO',
        operator: 'or',
      },
    });
  } else {
    must.push({ match_all: {} });
  }

  if (sources.length > 0) filter.push({ terms: { source: sources } });
  if (tags.length > 0) filter.push({ terms: { tags } });
  if (regions.length > 0) filter.push({ terms: { region: regions } });

  if (fromTime || toTime) {
    const range = {};
    if (fromTime) range.gte = fromTime;
    if (toTime) range.lte = toTime;
    filter.push({ range: { timestamp: range } });
  }

  if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lon) && geo.radiusKm > 0) {
    filter.push({
      geo_distance: {
        distance: `${geo.radiusKm}km`,
        location: { lat: geo.lat, lon: geo.lon },
      },
    });
  }

  return {
    from: page * size,
    size,
    query: {
      bool: { must, filter },
    },
    sort: [{ timestamp: { order: 'desc' } }],
    aggs: {
      by_source: { terms: { field: 'source', size: 15 } },
      by_region: { terms: { field: 'region', size: 15 } },
      by_tag: { terms: { field: 'tags', size: 25 } },
      avg_value: { avg: { field: 'value' } },
    },
  };
}

export function buildAutocompleteQuery(prefix, limit = 8) {
  return {
    size: limit,
    query: {
      match_phrase_prefix: {
        'name.autocomplete': {
          query: String(prefix || '').trim(),
          max_expansions: 25,
        },
      },
    },
    _source: ['name', 'source', 'tags'],
  };
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * In-memory search engine mirroring Elasticsearch capabilities (fuzzy, synonyms,
 * facets, geo-distance, time filtering, and autocomplete) for local tests & offline fallback.
 */
export class LocalSearchEngine {
  constructor(documents = []) {
    this.documents = [...documents];
  }

  index(doc) {
    this.documents.push(doc);
  }

  autocomplete(prefix, limit = 8) {
    const clean = String(prefix || '').trim().toLowerCase();
    if (!clean) return [];
    const seen = new Set();
    const suggestions = [];
    for (const doc of this.documents) {
      const name = String(doc.name || '');
      if (name.toLowerCase().includes(clean) && !seen.has(name)) {
        seen.add(name);
        suggestions.push(name);
        if (suggestions.length >= limit) break;
      }
    }
    return suggestions;
  }

  search({
    query = '',
    sources = [],
    tags = [],
    regions = [],
    fromTime = null,
    toTime = null,
    geo = null,
    page = 0,
    size = 20,
  } = {}) {
    const tokens = String(query || '')
      .toLowerCase()
      .split(/[\s._-]+/)
      .filter(Boolean);

    const matched = this.documents.filter((doc) => {
      if (sources.length > 0 && !sources.includes(doc.source)) return false;
      if (regions.length > 0 && !regions.includes(doc.region)) return false;
      if (tags.length > 0 && !(doc.tags || []).some((t) => tags.includes(t))) return false;

      if (fromTime && new Date(doc.timestamp) < new Date(fromTime)) return false;
      if (toTime && new Date(doc.timestamp) > new Date(toTime)) return false;

      if (geo && doc.location) {
        const dist = haversineKm(geo.lat, geo.lon, doc.location.lat, doc.location.lon);
        if (dist > geo.radiusKm) return false;
      } else if (geo && !doc.location) {
        return false;
      }

      if (tokens.length === 0) return true;

      const haystackWords = `${doc.name || ''} ${doc.description || ''} ${(doc.tags || []).join(' ')}`
        .toLowerCase()
        .split(/[\s._,-]+/)
        .filter(Boolean);

      return tokens.every((tok) => {
        const candidates = expandSynonyms(tok);
        return candidates.some((cand) =>
          haystackWords.some((word) => word.includes(cand) || (cand.length >= 4 && levenshtein(word, cand) <= 1))
        );
      });
    });

    const facets = { sources: {}, regions: {}, tags: {} };
    for (const doc of matched) {
      facets.sources[doc.source] = (facets.sources[doc.source] || 0) + 1;
      if (doc.region) facets.regions[doc.region] = (facets.regions[doc.region] || 0) + 1;
      for (const tag of doc.tags || []) {
        facets.tags[tag] = (facets.tags[tag] || 0) + 1;
      }
    }

    const start = page * size;
    return {
      totalHits: matched.length,
      items: matched.slice(start, start + size),
      facets,
    };
  }
}
