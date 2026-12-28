import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' })
  const url = server.resolvedUrls.local[0]
  for (const offline of [false, true]) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error))
    // Import only the engine. UI preloading or other voices could mask a failed test.
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
    let blocked = 0
    if (offline) {
      await page.route('**/*.mp3', (route) => {
        blocked++
        return route.abort()
      })
    }
    await page.goto(url)
    const result = await page.evaluate(async (offline) => {
      const { PianoAudio } = await import('/src/audio.ts')
      const audio = new PianoAudio()
      await audio.preload()
      audio.unlock()
      const ctx = audio.context
      await ctx.resume()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 4096
      audio.master.connect(analyser)
      const data = new Float32Array(analyser.fftSize)
      const rmsAfter = async (ms) => {
        // A cold output device can take longer to start than the wall-clock delay.
        const target = ctx.currentTime + ms / 1000
        const deadline = performance.now() + 6000
        while (ctx.currentTime < target) {
          if (performance.now() > deadline) throw new Error('Audio clock stalled')
          await new Promise((resolve) => setTimeout(resolve, 12))
        }
        analyser.getFloatTimeDomainData(data)
        return Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length)
      }
      const started = []
      for (const type of [AudioBufferSourceNode, OscillatorNode]) {
        const start = type.prototype.start
        type.prototype.start = function (...args) {
          const voice = { buffer: this.buffer, ended: false }
          started.push(voice)
          this.addEventListener('ended', () => (voice.ended = true))
          return start.apply(this, args)
        }
      }

      const source = 'midi:test:0'
      async function play(velocity, layer, pedal) {
        started.length = 0
        audio.noteOn(60, velocity, source)
        const attack = await rmsAfter(150)
        const sample = offline ? null : await audio.bank.load(layer)
        const voice = started.find((v) =>
          offline ? v.buffer === undefined : v.buffer === sample?.buffer,
        )
        if (!voice || (!offline && !(voice.buffer instanceof AudioBuffer))) {
          throw new Error('Missing ' + (offline ? 'synth fallback' : layer))
        }
        if (pedal) audio.pedal(true, source)
        audio.noteOff(60, source)
        const sustained = pedal ? await rmsAfter(550) : 0
        if (pedal && voice.ended) throw new Error('Sustain pedal did not hold the voice')
        if (pedal) audio.pedal(false, source)
        const tail = await rmsAfter(1450)
        return { attack, sustained, tail, ended: voice.ended }
      }
      const normal = await play(88, '60v11', true)
      let soft
      if (!offline) {
        await audio.bank.load('60v4')
        soft = await play(32, '60v4', false)
      }
      audio.dispose()
      return { normal, soft, status: audio.status }
    }, offline)
    const { normal, soft } = result
    assert.equal(result.status, offline ? 'fallback' : 'ready')
    assert.ok(normal.attack > 0.001 && normal.sustained > 0.0001, JSON.stringify(normal))
    if (offline) assert.ok(blocked > 0, 'Sample fetch failure was not exercised')
    else assert.ok(soft.attack > 0.0001 && soft.attack < normal.attack, JSON.stringify(result))
    for (const voice of soft ? [normal, soft] : [normal]) {
      assert.ok(voice.ended && voice.tail < voice.attack * 0.01, JSON.stringify(voice))
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('PASS · 钢琴采样解码、力度分层、踏板延音、释音、加载失败时的合成音')
} finally {
  await browser?.close()
  await server.close()
}
