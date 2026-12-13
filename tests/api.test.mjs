/**
 * Unit tests for src/utils/api.js parsing, normalization, and retry resilience.
 */
import assert from 'node:assert/strict'
import { dedupeEvents } from '../src/utils/geo.js'
import { formatMag, normalizeJmaReport, normalizeEvent, parseGfzText, withRetry } from '../src/utils/api.js'

let passed = 0
let failed = 0

async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (err) {
    failed++
    console.log(`  ✗ ${name}\n      ${err.message}`)
  }
}

console.log('parseGfzText')
await test('preserves null depth instead of coercing blank depth to 0 km', () => {
  const text = [
    '#EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName|EventType',
    'gfz1|2026-12-13T00:00:00.00|10.5|-20.5||GFZ|GFZ|GFZ|gfz1|Mw|5.1||Mid-Atlantic Ridge|earthquake',
    'gfz2|2026-12-13T00:10:00.00|11.0|-21.0|0.0|GFZ|GFZ|GFZ|gfz2|Mw|4.2||Shallow Point|earthquake',
  ].join('\n')
  const features = parseGfzText(text)
  assert.equal(features.length, 2)
  assert.equal(features[0].geometry.coordinates[2], null)
  assert.equal(features[1].geometry.coordinates[2], 0)
  const norm0 = normalizeEvent(features[0], 'gfz')
  const norm1 = normalizeEvent(features[1], 'gfz')
  assert.equal(norm0.depth, null)
  assert.equal(norm1.depth, 0)
})

console.log('\nnormalizeEvent')
await test('ignores GeoNet MMI 0 so uncalculated intensity is not shown as MMI 0', () => {
  const geonetFeature = {
    id: '2026p123',
    geometry: { type: 'Point', coordinates: [176.5, -39.5, 12] },
    properties: {
      publicID: '2026p123',
      time: '2026-12-13T00:00:00.000Z',
      depth: 12,
      magnitude: 2.5,
      locality: '70 km north of Collingwood',
      mmi: 0,
    },
  }
  const ev = normalizeEvent(geonetFeature, 'geonet')
  assert.equal(ev.mmi, null)
  assert.equal(ev.sourceLinks[0].url, 'https://www.geonet.org.nz/earthquake/2026p123')
})

console.log('\nwithRetry')
await test('does not retry non-retryable client errors', async () => {
  let calls = 0
  await assert.rejects(() => withRetry(async () => {
    calls++
    const err = new Error('HTTP 400')
    err.retryable = false
    throw err
  }, { attempts: 3, baseDelayMs: 1 }))
  assert.equal(calls, 1)
})

await test('retries transient errors up to configured attempts', async () => {
  let calls = 0
  const result = await withRetry(async () => {
    calls++
    if (calls < 2) throw new Error('Network glitch')
    return 'ok'
  }, { attempts: 2, baseDelayMs: 1 })
  assert.equal(result, 'ok')
  assert.equal(calls, 2)
})

await test('551 validates coordinates, time and magnitude before admission', () => {
  const report = overrides => normalizeJmaReport({ code: 551, earthquake: {
    time: '2026-12-13T01:00:00Z',
    hypocenter: { latitude: '35', longitude: '140', magnitude: '3.4', depth: '-1', ...overrides },
  } })
  for (const bad of [{ latitude: -200 }, { longitude: '-200' }, { latitude: ' ' },
    { magnitude: '-1' }, { magnitude: false }, { magnitude: null }]) assert.equal(report(bad), null)
  assert.equal(report({}).mag, 3.4)
  assert.equal(report({}).lat, 35)
  assert.equal(report({}).depth, null)
  assert.equal(report({ magnitude: 0 }).mag, 0)
  assert.equal(normalizeJmaReport({ time: 'bad', lat: 1, lng: 2, magnitude: 3 }), null)
})

await test('string magnitudes format safely and invalid values stay unknown', () => {
  assert.equal(formatMag('4.58'), '4.6')
  for (const bad of [' ', null, 'Infinity', -1, 'abc']) assert.equal(formatMag(bad), '—')
})

await test('cross-source merge distinguishes unknown observations from measured zero', () => {
  const event = { lat: 35, lng: 140, mag: 4, time: 1760000000000, felt: null, cdi: null }
  for (const value of [null, 0, 3]) {
    const result = dedupeEvents([{ ...event, id: 'a', source: 'USGS' },
      { ...event, id: 'b', source: 'EMSC', felt: value, cdi: value }])
    assert.equal(result.length, 1)
    assert.equal(result[0].felt, value)
    assert.equal(result[0].cdi, value)
  }
})

console.log(`\n${'─'.repeat(50)}`)
console.log(`${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
console.log('All API unit tests passed.')
