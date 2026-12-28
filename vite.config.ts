import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig } from 'vite'

// Expose the same unmodified recordings locally in dev and production.
// A numeric root avoids treating the # in a sharp note as a URL fragment.
function preparePiano() {
  const output = 'public/salamander-v3'
  mkdirSync(output, { recursive: true })
  const packages = 'node_modules/@audio-samples'
  for (const name of readdirSync(packages)) {
    if (!name.startsWith('piano-mp3-')) continue
    const dir = join(packages, name, 'audio')
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.mp3')) continue
      const normalized = file.replace(/(A|C|D#|F#)(\d)/, (_, note, octave) => {
        const semitones = { C: 0, 'D#': 3, 'F#': 6, A: 9 }
        return String((Number(octave) + 1) * 12 + semitones[note as keyof typeof semitones])
      })
      const target = join(output, normalized)
      if (!existsSync(target)) copyFileSync(join(dir, file), target)
    }
  }
}
preparePiano()
export default defineConfig({})
