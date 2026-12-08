import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMetricSearchQuery,
  buildAutocompleteQuery,
  expandSynonyms,
  LocalSearchEngine,
} from '../src/searchEngine.mjs';

const SAMPLE_DOCS = [
  {
    id: '1',
    name: 'api.response_time.p95',
    description: '95th percentile checkout latency in milliseconds',
    source: 'app-metrics',
    region: 'us-east',
    tags: ['api', 'checkout', 'sla'],
    value: 118.5,
    location: { lat: 39.04, lon: -77.48 },
    timestamp: '2026-12-07T09:00:00Z',
  },
  {
    id: '2',
    name: 'checkout.revenue.total',
    description: 'Real-time gross revenue per minute',
    source: 'business-transactions',
    region: 'eu-west',
    tags: ['revenue', 'commerce'],
    value: 4520.0,
    location: { lat: 53.35, lon: -6.26 },
    timestamp: '2026-12-07T09:05:00Z',
  },
  {
    id: '3',
    name: 'iot.sensor.cpu_temp',
    description: 'Edge gateway processor temperature',
    source: 'iot-devices',
    region: 'us-east',
    tags: ['hardware', 'edge'],
    value: 61.2,
    location: { lat: 40.71, lon: -74.0 },
    timestamp: '2026-12-07T09:10:00Z',
  },
];

test('buildMetricSearchQuery constructs Elasticsearch DSL with facets and geo filter', () => {
  const dsl = buildMetricSearchQuery({
    query: 'latency',
    sources: ['app-metrics'],
    geo: { lat: 39.0, lon: -77.5, radiusKm: 100 },
    page: 1,
    size: 10,
  });

  assert.equal(dsl.from, 10);
  assert.equal(dsl.size, 10);
  assert.equal(dsl.query.bool.must[0].multi_match.fuzziness, 'AUTO');
  assert.equal(dsl.query.bool.filter.length, 2);
  assert.ok(dsl.aggs.by_source);
});

test('buildAutocompleteQuery creates prefix query', () => {
  const q = buildAutocompleteQuery('api.resp', 5);
  assert.equal(q.size, 5);
  assert.equal(q.query.match_phrase_prefix['name.autocomplete'].query, 'api.resp');
});

test('LocalSearchEngine supports synonyms, fuzzy typos, geo-spatial, and facets', () => {
  const engine = new LocalSearchEngine(SAMPLE_DOCS);

  // Synonym: 'sales' matches 'revenue'
  const salesRes = engine.search({ query: 'sales' });
  assert.equal(salesRes.totalHits, 1);
  assert.equal(salesRes.items[0].id, '2');

  // Fuzzy typo: 'checkot' matches 'checkout'
  const fuzzyRes = engine.search({ query: 'checkot', sources: ['app-metrics'] });
  assert.equal(fuzzyRes.totalHits, 1);
  assert.equal(fuzzyRes.items[0].id, '1');

  // Geo-spatial within 250km of Ashburn VA (excludes Dublin, includes NYC & Ashburn)
  const geoRes = engine.search({ geo: { lat: 39.04, lon: -77.48, radiusKm: 400 } });
  assert.equal(geoRes.totalHits, 2);
  assert.equal(geoRes.facets.regions['us-east'], 2);

  // Autocomplete
  assert.deepEqual(engine.autocomplete('api.'), ['api.response_time.p95']);
  assert.ok(expandSynonyms('cpu').includes('processor'));
});
