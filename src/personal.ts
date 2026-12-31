import { defineSong, songs, type Song } from './music'

export interface Draft {
  title: string
  importId?: string
  bpm: number
  beats: number
  text: string
}

const prefix = 'keytrack.score.v1.'
const canonical = (title: string) => title.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
const key = (title: string) => prefix + canonical(title)

export function parseScore(draft: Draft): Song {
  const { bpm, beats, text } = draft
  const title = draft.title.trim()
  if (!title || title.length > 48) throw new Error('请填写 1–48 个字符的曲名')
  if (!Number.isInteger(bpm) || bpm < 30 || bpm > 240) throw new Error('速度应为 30–240 之间的整数')
  if (![2, 3, 4].includes(beats)) throw new Error('请选择 2/4、3/4 或 4/4 拍')
  // A 256-bar score may contain a ten-note chord on every half beat.
  if (text.length > 128 * 1024) throw new Error('简谱过长，请分段导入')
  const bars = text
    .normalize('NFKC')
    .replaceAll('#', '♯')
    .split(/[|\r\n]/)
    .map((bar) => bar.trim())
    .filter(Boolean)
  if (!bars.length || bars.length > 256) throw new Error('请输入 1–256 小节，每小节一行或用 | 分隔')
  const score = defineSong(title, bpm, [beats, 4], bars)
  if (!score.notes.some((n) => !n.isRest)) throw new Error('曲谱至少需要一个可弹奏的音符')
  const chords = score.notes.some((n) => n.pitches)
  const advanced = chords || score.notes.some((n) => n.durationBeat < 1 || n.key.startsWith('⇧'))
  return {
    ...score,
    importId: typeof draft.importId === 'string' ? draft.importId : undefined,
    category: '我的',
    scene: 'moonlight',
    level: advanced ? '进阶' : '入门',
    keyName: '1 = C',
    focus: '本地 · ' + bars.length + ' 小节' + (chords ? ' · 和弦' : ''),
  }
}

// Each entry is independent. A corrupt draft or a second tab cannot replace the library.
export function personalSongs(): Song[] {
  const list: Song[] = []
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i)
      if (!name?.startsWith(prefix)) continue
      try {
        const draft: Draft = JSON.parse(localStorage.getItem(name) ?? 'null')
        const song = parseScore(draft)
        if (name === key(song.title)) list.push(song)
      } catch {
        // Ignore malformed entries without deleting the stored text.
      }
    }
  } catch {
    // Storage access can be disabled in private windows.
  }
  return list.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
}

export function saveScore(draft: Draft) {
  // A title can be reused after deletion. Keep older attempts tied to their original score.
  const entry = { ...draft, importId: crypto.randomUUID?.() ?? Date.now().toString() }
  const song = parseScore(entry)
  const name = key(song.title)
  const duplicate = new Error('曲库中已有同名曲谱，请换一个曲名')
  if (songs.some((s) => key(s.title) === name)) throw duplicate
  try {
    if (localStorage.getItem(name) !== null) throw duplicate
    localStorage.setItem(name, JSON.stringify(entry))
  } catch (error) {
    if (error === duplicate) throw error
    throw new Error('保存失败，请检查浏览器的本地存储权限和剩余空间')
  }
  return song
}

export function removeScore(song: Song) {
  if (song.category !== '我的') return
  try {
    localStorage.removeItem(key(song.title))
  } catch {
    throw new Error('无法移除曲谱，请检查浏览器的存储权限')
  }
}
