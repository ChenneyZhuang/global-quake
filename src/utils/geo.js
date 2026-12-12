/**
 * Pure display/geometry helpers.
 *
 * These were previously private functions inside the App.vue component, which
 * meant they could only be exercised by running the whole app. Extracting them
 * makes the colour scales, intensity mapping and distance maths directly
 * testable (see tests/geo.test.mjs).
 *
 * Everything here is side-effect free and has no DOM or Vue dependency.
 */

/**
 * Marker fill colour by magnitude.
 * @param {number|null} mag
 * @returns {string} CSS colour
 */
export function magColor(mag) {
  if (mag == null || mag < 0 || Number.isNaN(Number(mag))) return '#666'
  if (mag >= 8) return '#cc00cc'
  if (mag >= 7) return '#ff2222'
  if (mag >= 6) return '#ff6600'
  if (mag >= 5) return '#ff8800'
  if (mag >= 4) return '#ffcc00'
  if (mag >= 3) return '#aacc00'
  if (mag >= 2) return '#44bb44'
  return '#66ccff'
}

/**
 * Accessible foreground text colour paired with magColor(mag) backgrounds.
 * Keeps badge text >= 4.5:1 across all magnitude tiers.
 * @param {number|null} mag
 * @returns {string} CSS colour
 */
export function magTextColor(mag) {
  if (mag == null || mag < 0 || Number.isNaN(Number(mag))) return '#ffffff'
  if (mag >= 8) return '#ffffff'
  return '#0b1220'
}

/**
 * Classify focal depth (km) into seismological depth bands.
 * @param {number|null} depth
 * @returns {'shallow'|'intermediate'|'deep'|'unknown'}
 */
export function depthBand(depth) {
  if (depth == null || depth === '' || Number.isNaN(Number(depth))) return 'unknown'
  const d = Number(depth)
  if (!Number.isFinite(d) || d < 0) return 'unknown'
  if (d <= 70) return 'shallow'
  if (d <= 300) return 'intermediate'
  return 'deep'
}

/**
 * Human-readable depth band label.
 * @param {number|null} depth
 * @returns {string}
 */
export function depthLabel(depth) {
  return {
    shallow: 'Shallow',
    intermediate: 'Intermediate',
    deep: 'Deep',
    unknown: 'Unknown',
  }[depthBand(depth)]
}

/**
 * Format decimal coordinates cleanly as N/S, E/W string.
 * @param {number|null} lat
 * @param {number|null} lng
 * @returns {string}
 */
export function formatCoords(lat, lng) {
  if (lat == null || lng == null || lat === '' || lng === '') return '—'
  const la = Number(lat)
  const ln = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return '—'
  const ns = la >= 0 ? 'N' : 'S'
  const ew = ln >= 0 ? 'E' : 'W'
  return `${Math.abs(la).toFixed(2)}°${ns}, ${Math.abs(ln).toFixed(2)}°${ew}`
}

/**
 * Colour by Modified Mercalli Intensity.
 * @param {number|null} mmi
 * @returns {string} CSS colour
 */
export function mmiColor(mmi) {
  if (mmi == null) return '#666'
  if (mmi >= 9) return '#cc00cc'
  if (mmi >= 8) return '#ff0000'
  if (mmi >= 7) return '#ff6600'
  if (mmi >= 6) return '#ffaa00'
  if (mmi >= 5) return '#ffdd00'
  if (mmi >= 4) return '#ccff00'
  if (mmi >= 3) return '#88cc00'
  if (mmi >= 2) return '#44aa44'
  return '#2288cc'
}

/**
 * Colour for the plain 1-10 intensity scale used by the broadcast panel.
 * @param {number|null} intensity
 * @returns {string} CSS colour
 */
export function intensityColor(intensity) {
  if (intensity == null) return '#667085'
  if (intensity >= 7) return '#b000b8'
  if (intensity >= 6) return '#e51b23'
  if (intensity >= 5) return '#ff7a00'
  if (intensity >= 4) return '#ffd23f'
  if (intensity >= 3) return '#51c878'
  if (intensity >= 2) return '#35a9d8'
  return '#8a95a6'
}

/**
 * Best-available intensity for an event: reported MMI when the catalogue has
 * it, otherwise a crude magnitude-derived estimate.
 * @param {Object} eq
 * @returns {number|null} 1-10, or null when magnitude is unusable
 */
export function estimatedIntensity(eq) {
  if (eq?.mmi != null && Number.isFinite(Number(eq.mmi))) return Math.max(1, Math.min(10, Math.round(eq.mmi)))
  const mag = Number(eq?.mag)
  if (!Number.isFinite(mag)) return null
  if (mag >= 7.5) return 7
  if (mag >= 7) return 6
  if (mag >= 6.5) return 5
  if (mag >= 6) return 4
  if (mag >= 5.5) return 3
  if (mag >= 5) return 2
  return 1
}

/**
 * Roman numeral for an MMI value.
 * @param {number} mmi
 * @returns {string}
 */
export function romanMmi(mmi) {
  const romans = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
  return romans[Math.round(mmi)] || mmi
}

/**
 * Escape text before interpolating it into an HTML string.
 * Data-source text flows into Leaflet popups/tooltips, so this is a security
 * boundary, not just formatting.
 * @param {*} value
 * @returns {string}
 */
export function safeText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * Great-circle distance in km (haversine, mean Earth radius).
 * @returns {number} km, or NaN when any input is not a finite number
 */
export function greatCircleKm(lat1, lng1, lat2, lng2) {
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return NaN
  const R = 6371
  const toRad = deg => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/**
 * Shortest angular distance between two longitudes, signed, in [-180, 180].
 *
 * A plain `a - b` reports 359.8 for 179.9 vs -179.9, so anything near the
 * antimeridian (Fiji, Kermadec, Tonga) failed every proximity test.
 * Note that exactly antipodal meridians come back as -180 (not +180); both are
 * the same great circle, and only |d| matters to callers.
 * @returns {number} degrees
 */
export function lngDelta(a, b) {
  let d = a - b
  while (d > 180) d -= 360
  while (d < -180) d += 360
  return d
}

// --- Earthquake de-duplication ---

// Match tolerances; the spatial cell size mirrors the match radius.
export const DEDUPE_CELL_DEG = 0.45
export const DEDUPE_TIME_MS = 3 * 60 * 1000
export const DEDUPE_MAG = 0.5

/**
 * Do two records describe the same physical earthquake?
 * @returns {boolean}
 */
export function isSameEarthquake(a, b) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return false
  const closeInTime = Math.abs(a.time - b.time) < DEDUPE_TIME_MS
  const closeInSpace = Math.abs(a.lat - b.lat) < DEDUPE_CELL_DEG
    && Math.abs(lngDelta(a.lng, b.lng)) < DEDUPE_CELL_DEG
  const closeInMag = a.mag == null || b.mag == null || Math.abs(a.mag - b.mag) < DEDUPE_MAG
  return closeInTime && closeInSpace && closeInMag
}

/**
 * Combine two source labels into "A + B".
 * @returns {string}
 */
export function mergeSourceLabel(a, b) {
  return [...new Set(String(a).split(' + ').concat(String(b).split(' + ')).filter(Boolean))].join(' + ')
}

const ALERT_RANK = { green: 1, yellow: 2, orange: 3, red: 4 }
const GENERIC_PLACES = new Set(['', 'unknown location', 'gfz event', 'japan region', 'new zealand region'])

function isGenericPlace(place) {
  return GENERIC_PLACES.has(String(place || '').trim().toLowerCase())
}

function isFdsnQueryUrl(url) {
  return /\/fdsnws\/event\/1\/query\b/i.test(String(url || ''))
}

function collectSourceLinks(event) {
  if (Array.isArray(event.sourceLinks) && event.sourceLinks.length) return event.sourceLinks
  if (event.url) return [{ source: event.source || 'Source', url: event.url }]
  return []
}

function mergeEventMetadata(target, incoming) {
  target.source = mergeSourceLabel(target.source, incoming.source)
  if ((incoming.updated || 0) > (target.updated || 0)) target.updated = incoming.updated
  if (!target.detail && incoming.detail) target.detail = incoming.detail

  const links = [...collectSourceLinks(target), ...collectSourceLinks(incoming)]
  const seenUrls = new Set()
  const uniqueLinks = []
  for (const link of links) {
    if (!link?.url || seenUrls.has(link.url)) continue
    seenUrls.add(link.url)
    uniqueLinks.push(link)
  }
  if (uniqueLinks.length) target.sourceLinks = uniqueLinks

  if (!target.url && incoming.url) {
    target.url = incoming.url
  } else if (target.url && incoming.url && isFdsnQueryUrl(target.url) && !isFdsnQueryUrl(incoming.url)) {
    target.url = incoming.url
  }

  const incomingMmi = Number(incoming.mmi)
  const targetMmi = Number(target.mmi)
  if (Number.isFinite(incomingMmi) && incomingMmi >= 1) {
    target.mmi = Number.isFinite(targetMmi) && targetMmi >= 1 ? Math.max(targetMmi, incomingMmi) : incomingMmi
  }

  for (const field of ['felt', 'cdi']) {
    const incVal = Number(incoming[field])
    const tgtVal = Number(target[field])
    if (Number.isFinite(incVal)) {
      target[field] = Number.isFinite(tgtVal) ? Math.max(tgtVal, incVal) : incVal
    }
  }

  const incRank = ALERT_RANK[String(incoming.alert || '').toLowerCase()] || 0
  const tgtRank = ALERT_RANK[String(target.alert || '').toLowerCase()] || 0
  if (incRank > tgtRank) target.alert = incoming.alert

  if (!target.tsunami && incoming.tsunami) {
    target.tsunami = incoming.tsunami
  } else if (typeof target.tsunami === 'number' && typeof incoming.tsunami === 'string' && incoming.tsunami) {
    target.tsunami = incoming.tsunami
  }

  if (!target.intensityLabel && incoming.intensityLabel) target.intensityLabel = incoming.intensityLabel
  if (target.depth == null && incoming.depth != null) target.depth = incoming.depth
  if (target.mag == null && incoming.mag != null) target.mag = incoming.mag
  if (isGenericPlace(target.place) && incoming.place && !isGenericPlace(incoming.place)) {
    target.place = incoming.place
  }
}

/**
 * Merge the same earthquake reported by several catalogues.
 *
 * Uses a spatial grid keyed by the match radius: the naive all-pairs scan is
 * O(n²) (~4M comparisons / ~25 ms for a 7-day load) and runs on every poll.
 * Output is identical to the naive version — covered by tests.
 *
 * @param {Array<Object>} items
 * @returns {Array<Object>} de-duplicated, newest-first
 */
export function dedupeEvents(items) {
  const sorted = [...items].filter(Boolean).map(item => ({ ...item })).sort((a, b) => b.time - a.time)
  const deduped = []
  const grid = new Map()
  const lngCells = Math.round(360 / DEDUPE_CELL_DEG)

  const lngCellOf = (lng) => {
    let idx = Math.floor(lng / DEDUPE_CELL_DEG) % lngCells
    if (idx < 0) idx += lngCells
    return idx
  }
  const latCellOf = (lat) => Math.floor(lat / DEDUPE_CELL_DEG)

  for (const event of sorted) {
    let match = null

    if (event.lat != null && event.lng != null) {
      const latIdx = latCellOf(event.lat)
      const lngIdx = lngCellOf(event.lng)
      // A point less than one cell away is always within the 3x3 neighbourhood.
      const candidates = []
      for (let dLat = -1; dLat <= 1; dLat++) {
        for (let dLng = -1; dLng <= 1; dLng++) {
          let nj = (lngIdx + dLng) % lngCells
          if (nj < 0) nj += lngCells
          const bucket = grid.get(`${latIdx + dLat}:${nj}`)
          if (bucket) candidates.push(...bucket)
        }
      }
      let best = -Infinity
      for (const existing of candidates) {
        if (existing.time > best && isSameEarthquake(existing, event)) {
          best = existing.time
          match = existing
        }
      }
    }

    if (match) {
      mergeEventMetadata(match, event)
      continue
    }

    deduped.push(event)
    if (event.lat != null && event.lng != null) {
      const key = `${latCellOf(event.lat)}:${lngCellOf(event.lng)}`
      const bucket = grid.get(key)
      if (bucket) bucket.push(event)
      else grid.set(key, [event])
    }
  }
  return deduped
}

/**
 * Reference implementation of {@link dedupeEvents} using an all-pairs scan.
 * Kept so tests can assert the fast path stays behaviourally identical.
 * @param {Array<Object>} items
 * @returns {Array<Object>}
 */
export function dedupeEventsNaive(items) {
  const sorted = [...items].filter(Boolean).map(item => ({ ...item })).sort((a, b) => b.time - a.time)
  const out = []
  for (const event of sorted) {
    const match = out.find(existing => isSameEarthquake(existing, event))
    if (match) {
      mergeEventMetadata(match, event)
      continue
    }
    out.push(event)
  }
  return out
}

/**
 * P/S wave arrival estimate for a user location.
 *
 * Uniform wave speeds that ignore crustal structure — an estimate, not an
 * early-warning service.
 *
 * @param {Object} eq
 * @param {{lat:number,lng:number}|null} userLocation
 * @param {number} [now]
 * @param {number} [pSpeed] km/s
 * @param {number} [sSpeed] km/s
 * @returns {Object|null}
 */
export function computeWaveStatus(eq, userLocation, now = Date.now(), pSpeed = 6.0, sSpeed = 3.5) {
  if (!eq || !userLocation) return null
  if (!Number.isFinite(eq.time) || eq.time > now + 60_000) return null
  const distanceKm = greatCircleKm(userLocation.lat, userLocation.lng, eq.lat, eq.lng)
  if (!Number.isFinite(distanceKm)) return null

  const elapsedSec = Math.max(0, (now - eq.time) / 1000)
  const pSec = distanceKm / pSpeed
  const sSec = distanceKm / sSpeed
  const pReached = elapsedSec >= pSec
  const sReached = elapsedSec >= sSec

  let note
  if (elapsedSec < pSec) note = `P wave arriving in ${Math.ceil(pSec - elapsedSec)}s`
  else if (elapsedSec < sSec) note = `P wave passed; S wave in ${Math.ceil(sSec - elapsedSec)}s`
  else note = `Both waves passed ~${Math.floor((elapsedSec - sSec) / 60)}m ago`

  return {
    status: sReached ? 'passed' : pReached ? 's-wave' : 'p-wave',
    note,
    pSec,
    sSec,
    distanceKm,
    pReached,
    sReached,
    elapsedSec,
  }
}

// Apply the same time and magnitude cutoffs to fresh, cached and live events.
export function inCatalogWindow(event, since, minimumMagnitude) {
  return Number.isFinite(event.time) && event.time >= since &&
    (minimumMagnitude == null || (Number.isFinite(event.mag) && event.mag >= minimumMagnitude))
}

const SOURCE_TOKEN_MAP = {
  usgs: 'usgs',
  emsc: 'emsc',
  gfz: 'gfz',
  geonet: 'geonet',
  jma: 'jma',
}

/**
 * Filter events by magnitude, depth band, source/multi-catalog flag, and free-text query.
 * @param {Array<Object>} items
 * @param {Object} [filters]
 * @returns {Array<Object>}
 */
export function filterEvents(items, filters = {}) {
  const minMag = Number(filters.minMag) || 0
  const depthFilter = filters.depthBand || 'all'
  const sourceFilter = filters.sourceFilter || 'all'
  const tokens = String(filters.query || '').trim().toLowerCase().split(/\s+/).filter(Boolean)

  return items.filter((eq) => {
    if (!eq) return false
    if (minMag > 0 && (!Number.isFinite(Number(eq.mag)) || Number(eq.mag) < minMag)) return false
    if (depthFilter !== 'all' && depthBand(eq.depth) !== depthFilter) return false
    if (sourceFilter === 'multi') {
      const count = String(eq.source || '').split(' + ').filter(Boolean).length
      if (count < 2) return false
    } else if (sourceFilter !== 'all' && SOURCE_TOKEN_MAP[sourceFilter]) {
      const token = SOURCE_TOKEN_MAP[sourceFilter]
      if (!String(eq.source || '').toLowerCase().includes(token)) return false
    }
    if (tokens.length) {
      const haystack = `${eq.place || ''} ${eq.source || ''} ${eq.id || ''}`.toLowerCase()
      if (!tokens.every(t => haystack.includes(t))) return false
    }
    return true
  })
}

/**
 * Sort events newest-first ('time') or strongest-first ('mag').
 * @param {Array<Object>} items
 * @param {'time'|'mag'} [sortBy='time']
 * @returns {Array<Object>}
 */
export function sortEvents(items, sortBy = 'time') {
  const list = [...items]
  if (sortBy === 'mag') {
    return list.sort((a, b) => {
      const magDiff = (b.mag ?? -Infinity) - (a.mag ?? -Infinity)
      if (magDiff !== 0) return magDiff
      return (b.time || 0) - (a.time || 0)
    })
  }
  return list.sort((a, b) => (b.time || 0) - (a.time || 0))
}

/**
 * Keep the selected earthquake intact across poll refreshes or cross-source merges.
 * @param {Object|null} previous
 * @param {Array<Object>} nextEvents
 * @param {Object} [opts]
 * @param {boolean} [opts.preserveMissing=true]
 * @returns {Object|null}
 */
export function reconcileSelectedEvent(previous, nextEvents, opts = {}) {
  if (!previous) return null
  const preserveMissing = opts.preserveMissing ?? true
  const exact = nextEvents.find(eq => eq?.id === previous.id)
  if (exact) return exact
  const matched = nextEvents.find(eq => isSameEarthquake(previous, eq))
  if (matched) return matched
  return preserveMissing ? previous : null
}

/**
 * Find the next/previous replay timeline progress percentage (-1 or +1 event step).
 * @param {Array<Object>} items
 * @param {number} currentTime
 * @param {-1|1} direction
 * @param {{start:number,end:number,span:number}} bounds
 * @returns {number} clamped percentage [0, 100]
 */
export function stepReplayTargetProgress(items, currentTime, direction, bounds) {
  if (!items?.length || !bounds || bounds.span <= 0) return direction > 0 ? 100 : 0
  const times = [...new Set(items.map(e => e.time).filter(Number.isFinite))].sort((a, b) => a - b)
  if (!times.length) return 0
  let targetTime = currentTime
  if (direction > 0) {
    const next = times.find(t => t > currentTime + 1)
    targetTime = next !== undefined ? next : bounds.end
  } else {
    let prev
    for (let i = times.length - 1; i >= 0; i--) {
      if (times[i] < currentTime - 1) {
        prev = times[i]
        break
      }
    }
    targetTime = prev !== undefined ? prev : bounds.start
  }
  const pct = ((targetTime - bounds.start) / bounds.span) * 100
  return Math.max(0, Math.min(100, pct))
}
