import type { ScoreNote } from './music'
import type { Timeline } from './timeline'

export const scrollSpeedRange = { min: 0.5, max: 4, step: 0.1 }

// One screen spans six beats at 1×. Only the vertical scale changes.
export const visibleBeats = (speed: number) => 6 / speed

// Project the score onto one continuous lane, including previews across A–B.
// The visualizer and judge use the same startBeat for each occurrence.
export function notesBetween(line: Timeline, from: number, to: number) {
  const { start, end, loop } = line
  const { notes } = line.song
  const length = end - start
  const first = loop ? Math.max(0, Math.floor((from - start) / length)) : 0
  const last = loop ? Math.floor((to - start) / length) : 0
  const visible: ScoreNote[] = []
  for (let pass = first; pass <= last; pass++) {
    const offset = pass * length
    // Jump to the first unfinished note instead of scanning the played part
    // of a long import on every judge tick.
    let low = 0
    let high = notes.length
    const left = Math.max(start, from - offset)
    while (low < high) {
      const mid = (low + high) >>> 1
      const note = notes[mid]
      if (note.startBeat + note.durationBeat <= left) low = mid + 1
      else high = mid
    }
    for (let i = low; i < notes.length; i++) {
      const note = notes[i]
      if (note.startBeat >= end || note.startBeat + offset >= to) break
      if (note.startBeat < start) continue
      visible.push(offset ? { ...note, startBeat: note.startBeat + offset } : note)
    }
  }
  return visible
}
