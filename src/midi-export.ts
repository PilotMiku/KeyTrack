import type { Song } from './music'

export const MIDI_PPQ = 480

function vlq(value: number) {
  const bytes = [value & 0x7f]
  for (let rest = value >> 7; rest > 0; rest >>= 7) bytes.unshift((rest & 0x7f) | 0x80)
  return bytes
}

function be32(value: number) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]
}

// Standard MIDI File format 0: one track with the title, tempo, time signature,
// an acoustic grand piano program and the monophonic melody at the score's tempo.
export function encodeMidi(song: Song): Uint8Array<ArrayBuffer> {
  const events: number[] = []
  let tick = 0
  const emit = (at: number, ...bytes: number[]) => {
    events.push(...vlq(at - tick), ...bytes)
    tick = at
  }
  const title = Array.from(new TextEncoder().encode(song.title))
  emit(0, 0xff, 0x03, ...vlq(title.length), ...title)
  const tempo = Math.round(60_000_000 / song.bpm)
  emit(0, 0xff, 0x51, 0x03, (tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff)
  // Denominator 4 is two negative powers of two; 24 clocks and 8 thirty-seconds per quarter.
  emit(
    0,
    0xff,
    0x58,
    0x04,
    song.timeSignature[0],
    Math.round(Math.log2(song.timeSignature[1])),
    24,
    8,
  )
  emit(0, 0xc0, 0x00)
  let end = 0
  for (const note of song.notes) {
    const start = Math.round(note.startBeat * MIDI_PPQ)
    end = Math.round((note.startBeat + note.durationBeat) * MIDI_PPQ)
    if (note.isRest) continue
    emit(start, 0x90, note.pitch, 92)
    emit(end, 0x80, note.pitch, 0)
  }
  emit(end, 0xff, 0x2f, 0x00)
  return new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, MIDI_PPQ >> 8, MIDI_PPQ & 0xff,
    0x4d, 0x54, 0x72, 0x6b, ...be32(events.length), ...events,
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
