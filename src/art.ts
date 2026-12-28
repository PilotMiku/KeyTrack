import type { Song } from './music'

export function songArt(song: Song) {
  if (['月光摇篮', '小星星', '雨巷灯影', '湖面来信'].includes(song.title)) return '/moonlight.webp'
  if (['欢乐颂', '木偶点头', '风铃圆舞曲', '橘猫踩黑键'].includes(song.title)) return '/autumn.webp'
  return '/meadow.webp'
}
