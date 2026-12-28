import { farewell } from './ballads'
import { classics } from './classics'
import { miniatures } from './miniatures'
import { originals } from './originals'
import { pianoClassics } from './piano-classics'
import { scottish } from './scottish'
import { studies } from './studies'
export type ScoreNote = {
  pitch: number
  jianpu: string
  key: string
  startBeat: number
  durationBeat: number
  isRest: boolean
}

export type Song = {
  title: string
  bpm: number
  timeSignature: [number, number]
  notes: ScoreNote[]
  category?: '流行' | '纯音乐' | '经典' | '练习' | '我的'
  scene?: 'moonlight' | 'autumn' | 'meadow'
  genre?: '流行' | '纯音乐'
  focus?: string
  level?: '入门' | '进阶'
  keyName?: string
}

const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const degrees = ['1', '♯1', '2', '♯2', '3', '4', '♯4', '5', '♯5', '6', '♯6', '7']
const whites = [0, 2, 4, 5, 7, 9, 11]
const keys = 'ZXCVBNMASDFGHJQWERTYU'
export const whitePitches = [...keys].map((_, i) => 48 + Math.floor(i / 7) * 12 + whites[i % 7])
export const hasBlack = (pitch: number) => ![4, 11].includes(pitch % 12)
export const pitchName = (pitch: number) => names[pitch % 12] + (Math.floor(pitch / 12) - 1)

export function codeToMidi(code: string, shift = false) {
  if (!/^Key[A-Z]$/.test(code)) return undefined
  const base = whitePitches[keys.indexOf(code[3])]
  if (base === undefined) return undefined
  return shift && hasBlack(base) ? base + 1 : base
}

export function midiToKeyLabel(midi: number) {
  const black = names[midi % 12]?.includes('♯')
  const letter = keys[whitePitches.indexOf(black ? midi - 1 : midi)]
  return letter ? (black ? '⇧' : '') + letter : '—'
}

export function midiToJianpu(midi: number) {
  if (midi < 0) return '0'
  const octave = Math.floor(midi / 12) - 5
  return degrees[midi % 12] + (octave < 0 ? '\u0323' : '\u0307').repeat(Math.abs(octave))
}

// Each string is one measure. Suffix + / - changes octave, :n sets duration in beats.
export function defineSong(
  title: string,
  bpm: number,
  timeSignature: [number, 4],
  bars: readonly string[],
): Song {
  if (
    !Number.isFinite(bpm) ||
    bpm <= 0 ||
    !bars.length ||
    !Number.isInteger(timeSignature[0]) ||
    timeSignature[0] < 1
  )
    throw new Error('请检查曲谱速度、拍号和小节数')
  const notes: ScoreNote[] = []
  let startBeat = 0
  for (const [i, bar] of bars.entries()) {
    for (const token of bar.trim().split(/\s+/)) {
      const match = /^(♯?[1-7]|0)([+-]?)(?::(\d+(?:\.\d+)?))?$/.exec(token)
      if (!match) throw new Error('第 ' + (i + 1) + ' 小节无法识别「' + token.slice(0, 15) + '」')
      const [, degree, register, length] = match
      const durationBeat = Number(length ?? 1)
      const isRest = degree === '0'
      const pitch = isRest
        ? -1
        : 60 + degrees.indexOf(degree) + (register === '+' ? 12 : register === '-' ? -12 : 0)
      if (
        (!isRest && !degrees.includes(degree)) ||
        (isRest && register) ||
        !Number.isFinite(durationBeat) ||
        durationBeat < 0.5 ||
        durationBeat % 0.5
      )
        throw new Error('第 ' + (i + 1) + ' 小节的音符或时值无效「' + token.slice(0, 15) + '」')
      notes.push({
        pitch,
        jianpu: midiToJianpu(pitch),
        key: midiToKeyLabel(pitch),
        startBeat,
        durationBeat,
        isRest,
      })
      startBeat += durationBeat
    }
    if (startBeat !== (i + 1) * timeSignature[0])
      throw new Error(
        '第 ' +
          (i + 1) +
          ' 小节有 ' +
          (startBeat - i * timeSignature[0]) +
          ' 拍，应为 ' +
          timeSignature[0] +
          ' 拍',
      )
  }
  return { title, bpm, timeSignature, notes }
}

const skills = ['五指练习', '长音控制', '分解和弦', '八分音符', '附点与弱起', '黑键练习']
export const songs: Song[] = [
  defineSong(
    '春日小径',
    88,
    [4, 4],
    [
      '1 3 5:2',
      '6 5 3 2',
      '4 6 5:2',
      '3 2 1 0',
      '3 5 6:1.5 5:0.5',
      '4 3 2:2',
      '2 4 5 7',
      '1+:2 0 5',
      '6 1+ 7:0.5 6:0.5 5',
      '3 6 4:2',
      '2 5- 7- 2',
      '1:3 0',
    ],
  ),
  defineSong(
    '月光摇篮',
    72,
    [3, 4],
    ['5- 1 3', '2:2 7-', '1 3 6', '5:2 0', '4:1.5 3:0.5 2', '3 5- 1', '7- 2 5-', '1:3'],
  ),
  ...[farewell, scottish].map(
    ({ title, bpm, beats, bars, ...meta }): Song => ({
      ...defineSong(title, bpm, [beats, 4], bars),
      ...meta,
      category: '经典',
      genre: '流行',
    }),
  ),
  ...[...pianoClassics, ...miniatures].map(
    ({ title, bpm, beats, bars, ...meta }): Song => ({
      ...defineSong(title, bpm, [beats, 4], bars),
      ...meta,
      category: '经典',
      genre: '纯音乐',
    }),
  ),
  ...originals.map(
    ({ title, bpm, beats, bars, ...meta }): Song => ({
      ...defineSong(title, bpm, [beats, 4], bars),
      ...meta,
    }),
  ),
  ...classics.map(
    (args, i): Song => ({
      ...defineSong(...args),
      category: '经典',
      level: i === 2 ? '进阶' : '入门',
      focus: ['莫扎特 · 跳进', '高音与同音反复', '连续八分音符'][i],
    }),
  ),
  // George Grove, Beethoven's Ninth Symphony (Boston, 1882), p.44, no.35.
  // Cello/bass theme transposed from D to C major, without the repeat.
  {
    ...defineSong(
      '欢乐颂',
      96,
      [4, 4],
      [
        '3:2 4 5',
        '5 4 3 2',
        '1:2 2 3',
        '3:1.5 2:0.5 2:2',
        '3:2 4 5',
        '5 4 3 2',
        '1:2 2 3',
        '2:1.5 1:0.5 1:2',
        '2:2 3 1',
        '2 3:0.5 4:0.5 3 1',
        '2 3:0.5 4:0.5 3 2',
        '1 2 5- 3',
        '3 3 4 5',
        '5 4 3 2',
        '1:2 2 3',
        '2:1.5 1:0.5 1:2',
      ],
    ),
    category: '经典',
    focus: '贝多芬 · 附点节奏',
  },
  ...studies.map(
    (args, i): Song => ({
      ...defineSong(...args),
      level: i < 3 ? '入门' : '进阶',
      focus: skills[i],
      keyName: args[0] === '雨巷灯影' ? 'A 小调' : 'C 大调',
    }),
  ),
]
