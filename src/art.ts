import type { Song } from './music'

type Scene = 'moonlight' | 'autumn' | 'meadow'

export function songArt(song: Song): Scene {
  if (song.scene) return song.scene
  if (['月光摇篮', '小星星', '雨巷灯影', '湖面来信', '摇篮曲'].includes(song.title)) return 'moonlight'
  if (['欢乐颂', '木偶点头', '风铃圆舞曲', '橘猫踩黑键', '致爱丽丝'].includes(song.title))
    return 'autumn'
  return 'meadow'
}

export function sceneBackground(scene: Scene) {
  return `url("${import.meta.env.BASE_URL}${scene}.webp")`
}
