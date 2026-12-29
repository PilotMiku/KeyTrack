import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  await page.addInitScript(() => {
    window.voices = 0
    const port = Object.assign(new EventTarget(), { id: 'piano', state: 'connected', name: 'Studio' })
    const access = Object.assign(new EventTarget(), { inputs: new Map([['piano', port]]) })
    Object.defineProperty(navigator, 'requestMIDIAccess', { value: async () => access })
    window.midi = (...bytes) =>
      port.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(bytes) }))
    window.AudioContext = class extends AudioContext {
      createBufferSource() {
        window.voices++
        return super.createBufferSource()
      }
    }
  })
  // Advance the same performance.now() and animation frames used for input and judging.
  const start = Date.now()
  await page.clock.install({ time: new Date(start) })
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.note.current').waitFor()
  await page.clock.pauseAt(new Date(start + 60_000))
  const $ = (selector) => page.locator(selector)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const title = (name) => $('button[title="' + name + '"]')
  const beat = Math.round(60_000 / 88) // 春日小径
  const position = async () => Number(await $('.scrub input').inputValue())
  const number = async (selector) => Number((await $(selector).innerText()).replaceAll(',', ''))
  const combo = () => number('.combo strong')
  const score = () => number('.rhythm-score strong')
  const first = $('.fall-note[data-beat="0"]')
  const space = () => page.keyboard.press('Space')
  // The test clock ticks every 16 ms. Track a single element while the
  // visible note window is replaced at a beat or measure boundary.
  async function checkMotion(marker, axis, expectedStep) {
    let previous = (await marker.boundingBox())[axis]
    for (let i = 0; i < 10; i++) {
      await page.clock.runFor(16)
      const current = (await marker.boundingBox())[axis]
      assert.ok(Math.abs(current - previous - expectedStep) < 0.1, 'continuous motion on ' + axis)
      previous = current
    }
  }

  await button('下落挑战').click()
  await $('.connection').click()
  await title('播放').waitFor()
  assert.match(await first.textContent(), /A/)
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    await page.clock.runFor(80)
    const note = await first.boundingBox()
    const key = await $('.keys [data-pitch="60"]').boundingBox()
    const hit = await $('.hit-line').boundingBox()
    const keys = await $('.keys').boundingBox()
    const center = (rect) => rect.x + rect.width / 2
    assert.ok(Math.abs(center(note) - center(key)) < 2, 'C4 column at ' + width)
    assert.ok(center(note) > 0 && center(note) < width, 'C4 visible at ' + width)
    assert.ok(Math.abs(hit.y + hit.height - keys.y) < 8, 'strike line at ' + width)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: 'test-results/rhythm-' + width + '.png', fullPage: true })
  }

  const top = (await first.boundingBox()).y
  await space()
  await page.clock.runFor(beat - 80)
  const field = await $('.fall-field').boundingBox()
  await checkMotion(first, 'y', (field.height * 16) / (6 * beat))
  assert.equal(await position(), 0)
  assert.ok((await first.boundingBox()).y > top, 'the first note falls during count-in')
  await page.clock.runFor(beat - 80 + 25)
  assert.equal(await page.evaluate(() => window.voices), 0, 'challenge must not play the melody')
  await page.keyboard.down('a')
  assert.equal(await combo(), 1)
  assert.equal(await score(), 100)
  assert.match(await $('.cue').innerText(), /Perfect/)
  assert.equal(await $('.spark.perfect .ripple').count(), 1)
  assert.equal(await $('.spark.perfect .perfect-star').count(), 1)
  assert.equal(await $('.perfect-label').innerText(), 'Perfect')
  await space()
  await space()
  assert.equal(await $('.perfect-burst, .perfect-label').count(), 0, 'resume must not replay a hit')
  await page.clock.runFor(beat)
  await page.keyboard.up('a')
  const second = $('.keys [data-pitch="64"]')
  await second.scrollIntoViewIfNeeded()
  const key = await second.boundingBox()
  await page.mouse.move(key.x + key.width / 2, key.y + key.height * 0.8)
  await page.mouse.down()
  assert.equal(await combo(), 2)
  await page.clock.runFor(beat)
  await page.mouse.up()
  assert.equal(await score(), 200, 'two on-time attacks')
  await page.clock.runFor(180)
  assert.equal(await $('.cue').innerText(), 'Miss')
  assert.equal(await $('.spark.miss').count(), 1)
  assert.equal(await $('.perfect-burst, .perfect-label').count(), 0)
  await page.clock.runFor(beat - 180)
  assert.ok((await position()) > 2.9, 'missing the third note must not stop playback')
  assert.equal(await combo(), 0)

  await space()
  const paused = await position()
  await page.clock.runFor(beat)
  assert.equal(await position(), paused)
  await title('下一小节').click()
  assert.equal(await position(), 4)
  assert.equal(await score(), 0)
  await space()
  await page.clock.runFor(beat)
  assert.equal(await position(), 4, 'seeking restarts the count-in')
  await page.clock.runFor(beat * 2)
  assert.ok((await position()) > 4)
  await title('重新开始').click()
  assert.equal(await position(), 0)
  if (await title('播放').isVisible()) await space()
  await page.clock.fastForward(beat * 51)
  await $('.result-summary').waitFor()
  assert.equal(await $('.result-grades span').count(), 3)
  assert.equal(await number('.result-grades .perfect b'), 0)
  assert.equal(await number('.result-grades .good b'), 0)
  assert.ok((await number('.result-grades .miss b')) > 0)
  await button('再来一次').click()
  assert.equal(await $('.result-summary').count(), 0)
  assert.equal(await score(), 0)
  assert.equal(await position(), 0)
  await page.clock.runFor(beat * 2 + 30)
  await page.evaluate(() => window.midi(0x93, 60, 85))
  assert.equal(await combo(), 1)
  await page.clock.runFor(beat / 2)
  await page.screenshot({ path: 'test-results/rhythm-held.png' })
  await page.evaluate(() => window.midi(0x93, 60, 0))
  assert.equal(await combo(), 1, 'early release retains credit')
  assert.equal(await score(), 100)
  assert.match(await $('.cue').innerText(), /Perfect/)
  await page.clock.runFor(beat / 2 + 80)
  await page.keyboard.press('s')
  assert.equal(await combo(), 1, 'a stray press can be corrected')
  await page.keyboard.press('d')
  assert.equal(await score(), 165)
  assert.equal(await combo(), 2)
  assert.match(await $('.cue').innerText(), /Good.*晚/s)
  assert.equal(await $('.spark.good .particles').count(), 1)
  assert.equal(await $('.perfect-burst, .perfect-label').count(), 0)
  await page.clock.fastForward(beat * 51)
  assert.equal(await number('.result-grades .perfect b'), 1)
  assert.equal(await number('.result-grades .good b'), 1)

  await title('切换到横向谱').click()
  await $('.note.current').waitFor()
  assert.equal(await button('示范播放').getAttribute('aria-pressed'), 'true')
  await button('下落谱').click()
  await first.waitFor()
  const voices = await page.evaluate(() => window.voices)
  await space()
  await page.clock.runFor(beat * 3)
  assert.ok((await position()) > 0)
  assert.ok(await page.evaluate((before) => window.voices > before, voices))
  await button('等待跟弹').click()
  await button('下落谱').click()
  await first.waitFor()
  await page.keyboard.press('s')
  await page.clock.runFor(beat)
  assert.equal(await position(), 0)
  await page.keyboard.press('a')
  await page.clock.runFor(beat * 2)
  assert.equal(await position(), 1, 'wait mode stops at the next unplayed note')

  await button('示范播放').click()
  await title('下一页').click()
  await space()
  await page.clock.runFor(beat * 4 - 80)
  const bar = $('.measure[data-bar="5"]')
  const cursor = $('.score-cursor')
  const anchor = (await cursor.boundingBox()).x
  await checkMotion(bar, 'x', (-16 * (await bar.boundingBox()).width) / (4 * beat))
  assert.ok(Math.abs((await cursor.boundingBox()).x - anchor) < 0.1, 'stable cursor across bars')
  assert.deepEqual(errors, [])
  console.log('PASS · 下落对齐、倒数、键鼠判定、时值、漏键、暂停、跳转、结算、重试、示范与等待')
} finally {
  await browser?.close()
  await server.close()
}
