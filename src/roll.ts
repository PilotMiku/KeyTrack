import type { ScoreNote } from './music'
import type { Timeline } from './timeline'

// Project the score onto one continuous lane, including previews across A–B.
// The visualizer and judge use the same startBeat for each occurrence.
export function notesBetween(line: Timeline, from: number, to: number) {
  const { start, end, loop } = line
  const length = end - start
  const first = loop ? Math.max(0, Math.floor((from - start) / length)) : 0
  const last = loop ? Math.floor((to - start) / length) : 0
  const visible: ScoreNote[] = []
  for (let pass = first; pass <= last; pass++) {
    const offset = pass * length
    for (const note of line.song.notes) {
      if (note.startBeat >= end || note.startBeat + offset >= to) break
      if (note.startBeat < start || note.startBeat + offset + note.durationBeat <= from) continue
      visible.push(offset ? { ...note, startBeat: note.startBeat + offset } : note)
    }
  }
  return visible
}
