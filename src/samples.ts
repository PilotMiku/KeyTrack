// Alexander Holm, Salamander Grand Piano V3 (CC BY 3.0). See public/credits.txt.
export interface Sample {
  buffer: AudioBuffer
  start: number
  rms: number
}
type Strike = Sample & { root: number; layer: number }

const roots = [60, 66, 63, 69, 72, 57, 54, 75, 51, 78, 48, 81, 84]
const anchors = new Set(roots.map((root) => root + 'v11'))
export const rootFor = (midi: number) => Math.max(21, Math.min(108, Math.round(midi / 3) * 3))
export const layerFor = (velocity: number) => Math.max(1, Math.min(16, Math.round(velocity / 8)))

function analyze(buffer: AudioBuffer): Sample {
  // Locate the hammer transient independently of the MP3 decoder's priming delay.
  const n = Math.min(buffer.length, Math.round(buffer.sampleRate / 2))
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(buffer.numberOfChannels - 1)
  let energy = 0
  let peak = 0
  for (let i = 0; i < n; i++) {
    energy += left[i] ** 2 + right[i] ** 2
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  }
  let first = 0
  while (first < n && Math.max(Math.abs(left[first]), Math.abs(right[first])) < peak * 0.022) first++
  return {
    buffer,
    start: Math.max(0, first / buffer.sampleRate - 0.002),
    rms: Math.sqrt(energy / (2 * n)),
  }
}

export class SampleBank {
  private decoder?: OfflineAudioContext
  private cache = new Map<string, Sample>()
  private requests = new Map<string, Promise<Sample | undefined>>()
  private failures = new Map<string, number>()
  private bytes = 0
  private readonly budget =
    (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches ? 118 : 205) * 1024 ** 2
  private generation = 0
  private static size(sample: Sample) {
    return sample.buffer.length * sample.buffer.numberOfChannels * 4
  }

  load(name: string): Promise<Sample | undefined> {
    const cached = this.cache.get(name)
    if (cached) return Promise.resolve(cached)
    const pending = this.requests.get(name)
    if (pending) return pending
    if ((this.failures.get(name) ?? 0) > performance.now()) return Promise.resolve(undefined)
    const generation = this.generation
    const task = this.decode(name)
      .then((sample) => {
        if (generation !== this.generation) return
        this.cache.set(name, sample)
        this.bytes += SampleBank.size(sample)
        // Keep middle-range strikes resident; evict cold dynamic layers first.
        for (const [key, other] of this.cache) {
          if (this.bytes <= this.budget) break
          if (anchors.has(key)) continue
          this.cache.delete(key)
          this.bytes -= SampleBank.size(other)
        }
        return sample
      })
      .catch(() => {
        if (generation === this.generation) this.failures.set(name, performance.now() + 10_000)
        return undefined
      })
      .finally(() => {
        if (generation === this.generation) this.requests.delete(name)
      })
    this.requests.set(name, task)
    return task
  }

  private async decode(name: string) {
    this.decoder ??= new OfflineAudioContext(2, 1, 44100)
    const response = await fetch(import.meta.env.BASE_URL + 'salamander-v3/' + name + '.mp3')
    if (!response.ok) throw Error('采样加载失败')
    return analyze(await this.decoder.decodeAudioData(await response.arrayBuffer()))
  }

  async warm(names: string[]) {
    const generation = this.generation
    const next = names.values()
    const worker = async () => {
      for (const name of next) {
        if (generation !== this.generation) return
        await this.load(name)
      }
    }
    await Promise.all([worker(), worker(), worker()])
  }

  async preload() {
    await this.warm([...anchors])
    return this.cache.has('60v11')
  }

  prepareMidi() {
    void this.warm(
      [24, 36, 42, 90, 96, 108]
        .map((p) => p + 'v11')
        .concat([5, 14].flatMap((layer) => [60, 66, 72, 54, 48, 78].map((p) => p + 'v' + layer))),
    )
  }

  prepareTouch(velocity: number) {
    void this.warm(roots.map((p) => p + 'v' + layerFor(velocity)))
  }

  get(name: string) {
    const sample = this.cache.get(name)
    if (!sample) void this.load(name)
    else {
      this.cache.delete(name)
      this.cache.set(name, sample)
    }
    return sample
  }

  strike(midi: number, velocity: number): Strike | undefined {
    const root = rootFor(midi)
    const layer = layerFor(velocity)
    const sample = this.get(root + 'v' + layer)
    if (sample) return { ...sample, root, layer }
    // A cold key sounds immediately from the nearest decoded recording.
    // Never schedule a second, late attack when the exact layer arrives.
    let best: Strike | undefined
    let distance = Infinity
    for (const [name, value] of this.cache) {
      const match = /^(\d+)v(\d+)$/.exec(name)
      if (!match) continue
      const pitch = Number(match[1]),
        level = Number(match[2])
      const d = Math.abs(pitch - midi) + 0.55 * Math.abs(level - layer)
      if (d < distance) {
        distance = d
        best = { ...value, root: pitch, layer: level }
      }
    }
    return best
  }

  clear() {
    this.generation++
    this.cache.clear()
    this.failures.clear()
    this.requests.clear()
    this.bytes = 0
    this.decoder = undefined
  }
}
