// With Playwright on NODE_PATH and Google Chrome installed, run:
// QUAKE_URL=http://127.0.0.1:<preview-port>/ node tests/replay.browser.mjs
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  for (const width of [1280, 390]) {
    const mobile = width === 390
    const page = await browser.newPage({
      serviceWorkers: 'block',
      permissions: ['geolocation'],
      geolocation: { latitude: 20, longitude: 110 },
      viewport: { width, height: mobile ? 844 : 800 },
      isMobile: mobile,
      hasTouch: mobile,
    })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const now = Date.UTC(2026, 11, 13, 3)
    await page.clock.install({ time: now })
    const features = ['Chile', 'Fiji North', 'Fiji South', 'Tokyo'].map((place, i) => ({
      id: 'fixed' + i, geometry: { coordinates: [120 + i, 10, 25] },
      properties: { detail: 'https://earthquake.usgs.gov/detail', felt: i === 0 ? 0 : null,
        cdi: i === 0 ? 0 : null, mag: 3 + i / 10, place, time: now - (5 - i) * 3600000 },
    }))
    let socket
    let failGeoNet = false
    let sensors = 0
    const secondProbe = Promise.withResolvers()
    await page.routeWebSocket(/wss:/, ws => { socket = ws })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.hostname === '127.0.0.1') return route.continue()
      if (url.hostname.includes('kmoni')) {
        // Hold probes open so a second poll would overlap the timeout retry.
        if (++sensors === 2) secondProbe.resolve()
        return
      }
      if (url.hostname.includes('geonet')) {
        if (failGeoNet) return route.fulfill({ status: 400 })
        // A duplicate with unknown observations exercises merging through export.
        const { geometry, properties } = features[1]
        return route.fulfill({ json: { features: [{
          id: 'duplicate', geometry,
          properties: { locality: properties.place, magnitude: properties.mag, time: properties.time },
        }] } })
      }
      if (url.hostname === 'earthquake.usgs.gov') return route.fulfill({ json: { features } })
      if (route.request().resourceType() === 'image') return route.abort()
      return route.fulfill({ json: { features: [] } })
    })
    await page.goto(process.env.QUAKE_URL || 'http://127.0.0.1:53871/')
    const open = async () => { if (mobile) await page.locator('.hamburger').tap() }
    await open()
    if (!mobile) await page.getByLabel('Expand event list').click()
    await page.locator('[data-eq-id="fixed3"]').waitFor()
    await page.fill('#region-search', 'Fiji')
    await page.getByText('Replay', { exact: true }).click()
    if (mobile) await page.getByLabel('Close earthquake drawer').click()
    const count = () => page.locator('.replay-count').innerText()
    await page.locator('.replay-slider').press('End')
    assert.equal(await count(), '2 / 2')
    await open()
    await page.click('.search-clear')
    console.log(width, 'Fiji 2 / 2 ->', await count())
    assert.equal(await count(), '4 / 4')
    await page.fill('#region-search', 'no matches')
    assert.equal(await count(), '0 / 0')
    assert.doesNotMatch(await page.innerText('.replay-hud-times'), /1970/)
    await page.click('.search-clear')
    assert.equal(await count(), '4 / 4')
    if (mobile) await page.getByLabel('Close earthquake drawer').click()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

    const slider = page.locator('.replay-slider')
    const clickText = text => page.getByText(text, { exact: true }).click()
    if (!mobile) {
      await clickText('Filters')
      for (const type of ['GeoJSON', 'CSV']) {
        const pending = page.waitForEvent('download')
        await clickText(type)
        const content = await readFile(await (await pending).path(), 'utf8')
        if (type === 'GeoJSON') {
          for (const { id, properties } of JSON.parse(content).features) {
            assert.equal(properties.felt, id === 'fixed0' ? 0 : null)
            assert.equal(properties.cdi, properties.felt)
          }
        } else {
          const [headers, ...rows] = content.split('\n').map(row => row.split(','))
          for (const row of rows) {
            for (const key of ['felt', 'cdi']) assert.equal(row[headers.indexOf(key)], row[0] === 'fixed0' ? '0' : '')
          }
        }
      }
      await clickText('Wave ETA')
      await clickText('Filters')
      await page.click('[data-eq-id="fixed3"]')
      await page.waitForSelector('.wave-panel')
      await clickText('MMI ShakeMap')
      await page.waitForSelector('.shakemap-panel')
      await slider.press('Home')
      assert.equal(await page.locator('.wave-panel,.detail-panel,.shakemap-panel').count(), 0)
      await slider.press('End')
      await page.waitForSelector('.wave-panel')
      await page.keyboard.press('Escape')
      await clickText('Filters')
    }
    await page.clock.pauseAt(now + 30000)
    for (const speed of [1, 2, 4, 8]) {
      await slider.press('End')
      await page.click('.replay-ctrl-btn.primary')
      await page.clock.fastForward(1200)
      await page.click('.replay-ctrl-btn.primary')
      assert.equal(Number(await slider.inputValue()), speed * 4)
      await page.click('.replay-ctrl-btn.speed')
    }
    console.log(width, '1.2 s at 1/2/4/8×: 4/8/16/32%')
    await slider.press('End')
    if (!mobile) {
      const stamp = () => page.innerText('.stat-time')
      const initial = await stamp()
      const end = () => page.innerText('.replay-current-time')
      const locked = await end()
      failGeoNet = true
      features.push({ ...features[0], id: 'later', properties: { mag: 3, time: now - 3000000, place: 'Later' } })
      await page.clock.fastForward(125000)
      await page.waitForSelector('.source-error')
      assert.equal(await stamp(), initial)
      assert.equal(await end(), locked)
      assert.equal(await count(), '4 / 5')
      const send = magnitude => socket.send(JSON.stringify({ code: 551, id: 'test',
        earthquake: { time: new Date(now - 1800000).toISOString(),
          hypocenter: { latitude: '35', longitude: '140', magnitude, name: 'Japan test' } } }))
      send('-1')
      send('3.2')
      await page.getByText('4 / 6', { exact: true }).waitFor()
      assert.equal(await stamp(), initial)
      assert.doesNotMatch(await page.getAttribute('.stat-time', 'title'), /Last partial refresh: —/)
      const jma = page.locator('.source-toggle').filter({ hasText: 'JMA' })
      await jma.click()
      assert.equal(await count(), '5 / 5')
      await jma.click()
      assert.equal(await count(), '6 / 6')
      assert.match(await page.innerText('[data-eq-id="p2p-test"]'), /3\.2/)
      await page.selectOption('#feed-filter', 'all_hour')
      await page.getByText('2 / 2', { exact: true }).waitFor()
      await page.selectOption('#feed-filter', 'all_day')
      await page.getByText('6 / 6', { exact: true }).waitFor()
      assert.equal(await stamp(), initial)
      failGeoNet = false
      await page.clock.fastForward(125000)
      await page.locator('.source-error').waitFor({ state: 'detached' })
      assert.notEqual(await stamp(), initial)
      await clickText('JP sensors')
      await page.waitForSelector('.strong-motion-close')
      await page.clock.runFor(4200)
      await Promise.race([secondProbe.promise, page.waitForTimeout(2000)])
      assert.equal(sensors, 2)
      await page.click('.strong-motion-close')
      await page.clock.runFor(9000)
      assert.equal(sensors, 2)
      const released = await page.evaluate(() => {
        const container = document.querySelector('.leaflet-container')
        const id = container._leaflet_id
        document.querySelector('#app').__vue_app__.unmount()
        return Boolean(id) && !container._leaflet_id
      })
      assert.equal(released, true)
      await page.clock.runFor(5000)
      assert.equal(await page.locator('.leaflet-container').count(), 0)
      console.log('exports, panels, partial refresh, live message, source changes, sensors and unmount passed')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
