import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  const $ = (selector) => page.locator(selector)
  const tap = (name) => page.getByRole('button', { name, exact: true }).tap()
  // Emulate both a system lock and a browser that leaves the viewport in portrait.
  await page.addInitScript(() => {
    let fullscreen = null
    window.calls = []
    Object.defineProperty(document, 'fullscreenEnabled', { value: true })
    Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreen })
    Element.prototype.requestFullscreen = async function () {
      window.calls.push('enter')
      if (window.deny) throw new Error('No fullscreen')
      fullscreen = this
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    document.exitFullscreen = async () => {
      window.calls.push('exit')
      fullscreen = null
      document.dispatchEvent(new Event('fullscreenchange'))
    }
    screen.orientation.lock = async (mode) => {
      window.calls.push(mode)
      if (window.deny) throw new Error('No orientation lock')
    }
    screen.orientation.unlock = () => window.calls.push('unlock')
  })
  const start = Date.now()
  await page.clock.install({ time: new Date(start) })
  await page.goto(server.resolvedUrls.local[0])
  await $('.note.current').waitFor()
  await page.clock.pauseAt(new Date(start + 60_000))
  const calls = () => page.evaluate(() => window.calls.splice(0))
  const score = () => $('.rhythm-score strong').innerText()
  const position = () => $('.scrub input').inputValue()
  const paintedEdges = () => $('.fall-field canvas.edge-fx').evaluateAll((canvases) =>
    canvases.filter((canvas) => {
      const { width, height } = canvas
      return width && height && canvas.getContext('2d').getImageData(0, 0, width, height).data.some(Boolean)
    }).length,
  )
  async function checkLayout(width, height, pitch) {
    await page.setViewportSize({ width, height })
    await page.clock.runFor(32)
    const portrait = width < height
    const key = await $('.key[data-pitch="' + pitch + '"]').boundingBox()
    const note = await $('.fall-note[data-midi="' + pitch + '"]').first().boundingBox()
    const field = await $('.fall-field').boundingBox()
    const center = (rect) => portrait ? rect.y + rect.height / 2 : rect.x + rect.width / 2
    assert.ok(Math.abs(center(key) - center(note)) < 2)
    assert.ok(portrait ? field.height > field.width : field.width > field.height)
    for (const rect of [key, note, await $('.keys').boundingBox(), await $('.roll-header').boundingBox()]) {
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height)
    }
    assert.ok(await $('.roll-header').evaluate((el) => el.scrollWidth <= el.clientWidth))
    return key
  }

  await tap('下落挑战')
  assert.deepEqual(await calls(), ['enter', 'landscape'])
  await checkLayout(844, 390, 60)
  await page.screenshot({ path: 'test-results/landscape.png' })
  await tap('开始挑战')
  await page.clock.runFor(1380)
  const key = await $('.key[data-pitch="60"]').boundingBox()
  await page.touchscreen.tap(key.x + key.width / 2, key.y + key.height * 0.8)
  assert.equal(await score(), '100')
  await page.clock.runFor(160)
  assert.equal(await paintedEdges(), 0, 'reduced motion keeps the grade without edge animation')
  assert.match(await $('.cue').innerText(), /Perfect/)
  await tap('暂停')
  const paused = await position()
  await tap('退出横屏')
  assert.deepEqual(await calls(), ['unlock', 'exit'])
  assert.equal(await position(), paused)
  assert.equal(await score(), '100')
  await tap('进入横屏')
  await page.evaluate(() => document.exitFullscreen())
  await $('html.roll-landscape').waitFor({ state: 'detached' })
  assert.deepEqual(await calls(), ['enter', 'landscape', 'exit', 'unlock'])
  assert.equal(await score(), '100')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => { window.deny = true })
  await tap('等待跟弹')
  await tap('下落谱')
  assert.deepEqual(await calls(), ['enter', 'landscape'])
  await tap('调整下落流速')
  const flow = page.getByRole('slider', { name: '下落流速' })
  const rail = await flow.boundingBox()
  await page.touchscreen.tap(rail.x + rail.width / 2, rail.y + rail.height * 0.75)
  assert.ok(Number(await flow.inputValue()) > 2.75, 'the rotated slider follows the finger')
  await tap('2×')
  assert.equal(await flow.inputValue(), '2')
  await page.screenshot({ path: 'test-results/scroll-rotated.png' })
  await tap('调整下落流速')
  const rotated = await checkLayout(390, 844, 60)
  await page.touchscreen.tap(rotated.x + rotated.width * 0.2, rotated.y + rotated.height / 2)
  await page.clock.runFor(750)
  assert.equal(await position(), '1')
  await checkLayout(667, 375, 64)
  assert.equal(await position(), '1')
  await tap('调整下落流速')
  await tap('重置流速')
  assert.equal(await flow.inputValue(), '1')
  await tap('退出横屏')
  assert.equal(await flow.count(), 0, 'tapping outside dismisses the panel')
  assert.deepEqual(await calls(), [])
  await tap('横向谱')
  await tap('示范播放')
  await tap('曲库')
  await tap('导入曲谱')
  await $('.score-fields input').first().fill('高音区测试')
  await $('.notation-field textarea').fill('#1+:4')
  await tap('保存并打开')
  await tap('下落谱')
  await checkLayout(568, 320, 73)
  await checkLayout(320, 568, 73)
  await tap('退出横屏')
  await tap('横向谱')
  assert.ok(await $('.note.current').isVisible())
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await tap('下落挑战')
  await tap('开始挑战')
  await page.clock.runFor(1380)
  await $('.key[data-pitch="73"]').tap()
  await page.clock.runFor(160)
  assert.equal(await score(), '100')
  assert.equal(await paintedEdges(), 2, 'rotated touch input lights both edges')
  await page.screenshot({ path: 'test-results/edge-mobile.png' })
  assert.deepEqual(errors, [])
  console.log('PASS · 手机默认横屏、旋转触键、黑键对齐、两侧特效、减少动态、退出保分和方向锁降级')
} finally {
  await browser?.close()
  await server.close()
}
