import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  InputBus,
  KeyboardInputAdapter,
  MidiInputAdapter,
  type ActiveNote,
  type NoteOff,
} from '../src/input'

function fixture() {
  const ons: ActiveNote[] = []
  const offs: NoteOff[] = []
  const pedals: [string, boolean][] = []
  const bus = new InputBus({
    noteOn: (note) => ons.push(note),
    noteOff: (note) => offs.push(note),
    pedal: (source, down) => pedals.push([source, down]),
  })
  return { bus, ons, offs, pedals }
}

function fakeGlobal(t: TestContext, name: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { configurable: true, value })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous)
    else Reflect.deleteProperty(globalThis, name)
  })
}

test('two inputs on one pitch preserve the original press time on release', () => {
  const { bus, ons, offs } = fixture()
  bus.noteOn({ midi: 60, velocity: 80, source: 'keyboard' })
  bus.noteOn({ midi: 60, velocity: 110, source: 'pointer' })
  assert.equal(bus.activeNotes.get(60), ons[1])
  bus.noteOff({ midi: 60, source: 'pointer' })
  assert.equal(bus.activeNotes.get(60), ons[0])
  bus.clear()
  bus.clear()
  assert.equal(offs.length, 2)
  assert.equal(bus.activeNotes.size, 0)
})

test('keyboard consumes mapped keys and Space only, ignores repeats, releases on blur', (t) => {
  const target = Object.assign(new EventTarget(), {
    dataset: { pitch: '' },
    closest: (selector: string) => selector.startsWith('button'),
  })
  fakeGlobal(t, 'window', target)
  const { bus, ons, offs } = fixture()
  let toggles = 0
  const keys = new KeyboardInputAdapter(bus, () => toggles++)
  keys.start()
  const send = (type: string, code: string, extra = {}) => {
    const e = Object.assign(new Event(type, { cancelable: true }), { code, ...extra })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  assert.equal(send('keydown', 'Space'), true)
  send('keydown', 'Space', { repeat: true })
  assert.equal(toggles, 1)
  send('keydown', 'Tab')
  assert.equal(send('keydown', 'Space'), false)
  target.dispatchEvent(new Event('pointerdown'))
  assert.equal(send('keydown', 'Space'), true)
  assert.equal(toggles, 2)
  assert.equal(send('keydown', 'KeyA', { metaKey: true }), false)
  assert.equal(send('keydown', 'KeyA'), true)
  send('keydown', 'KeyA', { repeat: true })
  assert.equal(ons.length, 1)
  assert.equal(ons[0].midi, 60)
  send('keyup', 'KeyA', { ctrlKey: true })
  send('keydown', 'KeyA')
  target.dispatchEvent(new Event('blur'))
  assert.equal(offs.length, 2)
  send('keydown', 'KeyA', { shiftKey: true })
  send('keyup', 'ShiftLeft')
  send('keyup', 'KeyA', { shiftKey: false })
  assert.equal(ons[2].midi, 61)
  assert.equal(offs[2].midi, 61)
  target.dataset.pitch = '65'
  send('keydown', 'Enter')
  assert.equal(ons[3].midi, 65)
  send('keyup', 'Enter')
  assert.equal(offs[3].midi, 65)
  assert.equal(bus.activeNotes.size, 0)
  keys.stop()
  assert.equal(send('keydown', 'KeyA'), false)
})

class Port extends EventTarget {
  id: string
  name: string
  state = 'connected'
  constructor(id: string) {
    super()
    this.id = this.name = id
  }
  send(...bytes: number[]) {
    this.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(bytes) }))
  }
}

test('MIDI merges devices, parses channels and pedal, cleans up on unplug and remap', async (t) => {
  const a = new Port('A')
  const b = new Port('B')
  const access = Object.assign(new EventTarget(), { inputs: new Map([[a.id, a]]) })
  fakeGlobal(t, 'navigator', { requestMIDIAccess: async () => access })
  const { bus, ons, offs, pedals } = fixture()
  const adapter = new MidiInputAdapter(bus, () => {})
  adapter.start()
  await adapter.connect()
  await adapter.connect()
  access.inputs.set(b.id, b)
  access.dispatchEvent(new Event('statechange'))
  assert.deepEqual(adapter.status.names, ['A', 'B'])
  a.send(0x9f, 60, 84)
  a.send(0xbf, 64, 64)
  b.send(0x91, 60, 99)
  b.send(0xe0, 40, 40)
  b.send(0x91, 61)
  assert.deepEqual(
    ons.map((n) => n.velocity),
    [84, 99],
  )
  b.send(0x91, 60, 0)
  assert.equal(bus.activeNotes.get(60)?.velocity, 84)
  a.state = 'disconnected'
  access.dispatchEvent(new Event('statechange'))
  assert.deepEqual(pedals, [
    ['midi:A:15', true],
    ['midi:A:15', false],
  ])
  assert.equal(offs.length, 2)
  a.send(0x90, 60, 96)
  assert.equal(bus.activeNotes.size, 0)
  adapter.setTranspose(12)
  b.send(0x91, 60, 45)
  assert.equal(bus.activeNotes.get(72)?.velocity, 45)
  b.send(0x81, 60, 56)
  assert.equal(bus.activeNotes.size, 0)
  b.send(0x90, 61, 64)
  adapter.setTranspose(-2)
  assert.equal(bus.activeNotes.size, 0)
  adapter.stop()
  b.send(0x90, 64, 110)
  assert.equal(bus.activeNotes.size, 0)
})

test('MIDI unsupported or denied preserves keyboard input', async (t) => {
  const { bus } = fixture()
  const api = {}
  fakeGlobal(t, 'navigator', api)
  const adapter = new MidiInputAdapter(bus, () => {})
  bus.noteOn({ midi: 60, velocity: 72, source: 'keyboard' })
  await adapter.connect()
  assert.equal(adapter.status.state, 'unsupported')
  Object.assign(api, {
    requestMIDIAccess: async () => {
      throw new DOMException('Denied', 'SecurityError')
    },
  })
  await adapter.connect()
  assert.equal(adapter.status.state, 'denied')
  assert.equal(bus.activeNotes.get(60)?.velocity, 72)
})
