import { handsOf, pitchesOf, type Hand, type Song } from './music'

export const MIDI_PPQ = 480

function vlq(value: number) {
  const bytes = [value & 0x7f]
  for (let rest = value >> 7; rest > 0; rest >>= 7) bytes.unshift((rest & 0x7f) | 0x80)
  return bytes
}

function be32(value: number) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
}

function encodeTrack(song: Song, part: 'score' | 'conductor' | Hand) {
  const events: number[] = []
  let tick = 0
  const emit = (at: number, ...bytes: number[]) => {
    events.push(...vlq(at - tick), ...bytes)
    tick = at
  }
  const text = (type: number, value: string) => {
    const bytes = new TextEncoder().encode(value)
    emit(0, 0xff, type, ...vlq(bytes.length), ...bytes)
  }
  if (part === 'score' || part === 'conductor') {
    text(0x03, song.title)
    const tempo = Math.round(60_000_000 / song.bpm)
    emit(0, 0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff)
    emit(0, 0xff, 0x58, 0x04, song.timeSignature[0], Math.log2(song.timeSignature[1]), 24, 8)
    // Standard text metadata lets a subsequent import retain the intended voicing.
    if (part === 'conductor') text(0x01, 'KeyTrack hands')
    else if (song.notes.some((n) => n.pitches)) text(0x01, 'KeyTrack chords')
  } else {
    text(0x03, part === 'left' ? 'Left Hand' : 'Right Hand')
  }
  if (part !== 'conductor') {
    const channel = part === 'left' ? 1 : 0
    emit(0, 0xc0 | channel, 0)
    for (const note of song.notes) {
      if (note.isRest) continue
      const start = Math.round(note.startBeat * MIDI_PPQ)
      const end = Math.round((note.startBeat + note.durationBeat) * MIDI_PPQ)
      const pitches = pitchesOf(note)
      const hands = handsOf(note)
      const selected = part === 'score' ? pitches : pitches.filter((_, i) => hands[i] === part)
      for (const pitch of selected) emit(start, 0x90 | channel, pitch, 92)
      for (const pitch of selected) emit(end, 0x80 | channel, pitch, 0)
    }
  }
  const last = song.notes.at(-1)
  const end = last ? Math.round((last.startBeat + last.durationBeat) * MIDI_PPQ) : 0
  emit(end, 0xff, 0x2f, 0x00)
  return [0x4d, 0x54, 0x72, 0x6b, ...be32(events.length), ...events]
}

export function encodeMidi(song: Song): Uint8Array<ArrayBuffer> {
  // Format 1 uses a conductor track and independent hand tracks and channels.
  const split = song.notes.some((n) => n.hands)
  const tracks = split
    ? [encodeTrack(song, 'conductor'), encodeTrack(song, 'right'), encodeTrack(song, 'left')]
    : [encodeTrack(song, 'score')]
  return new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, Number(split), 0, tracks.length,
    MIDI_PPQ >> 8, MIDI_PPQ & 0xff, ...tracks.flat(),
  ])
}

export function midiFileName(song: Pick<Song, 'title'>) {
  return song.title.replace(/[\\/:*?"<>|]/g, '_') + '.mid'
}

export function downloadMidi(song: Song) {
  const url = URL.createObjectURL(new Blob([encodeMidi(song)], { type: 'audio/midi' }))
  const link = document.createElement('a')
  link.href = url
  link.download = midiFileName(song)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
