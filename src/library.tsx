import { useEffect, useRef, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import { sceneBackground, songArt } from './art'
import { songs } from './music'
import type { PracticeSession } from './session'
import './library.css'

const categories = ['全部', '经典', '练习'] as const
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '')

export function Library({ s, close }: { s: PracticeSession; close: () => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [level, setLevel] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const term = normalize(query)
  const matches = songs.filter((song) => {
    if (category !== '全部' && (song.category ?? '练习') !== category) return false
    if (level && (song.level ?? '入门') !== level) return false
    return normalize(
      [song.title, song.focus, song.keyName ?? 'C 大调', song.bpm + ' BPM'].join('·'),
    ).includes(term)
  })

  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [query, category, level])

  useEffect(() => {
    // Wait until the parent dialog is visible before measuring the selected row.
    const frame = requestAnimationFrame(() => {
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  function choose(song: (typeof songs)[number]) {
    s.selectSong(song)
    close()
  }

  return (
    <div className="song-library">
      <div className="library-search">
        <Search size={17} />
        <input
          ref={search}
          aria-label="搜索曲目"
          placeholder="搜索曲名或练习重点"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button
            aria-label="清空搜索"
            onClick={() => {
              setQuery('')
              search.current?.focus()
            }}
          >
            <X size={16} />
          </button>
        )}
        <span role="status">{matches.length} 首</span>
      </div>
      <div className="library-filters">
        <div role="group" aria-label="曲目分类">
          {categories.map((name) => (
            <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
              {name}
            </button>
          ))}
        </div>
        <select aria-label="筛选难度" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">全部难度</option>
          <option>入门</option>
          <option>进阶</option>
        </select>
      </div>
      <div className="library-list" ref={list}>
        {matches.map((song) => {
          const selected = s.line.song === song
          return (
            <button
              key={song.title}
              className="choice"
              aria-pressed={selected}
              onClick={() => choose(song)}
            >
              <span
                aria-hidden="true"
                className="library-icon"
                style={{ backgroundImage: sceneBackground(songArt(song)) }}
              />
              <span className="library-details">
                <strong>
                  {song.title}
                  <span>{song.level ?? '入门'}</span>
                </strong>
                <small>
                  {song.keyName ?? 'C 大调'} · {song.timeSignature.join('/')} 拍 · {song.bpm} BPM
                  {song.focus && <span>{song.focus}</span>}
                </small>
              </span>
              {selected && <Check className="library-selected" size={21} />}
            </button>
          )
        })}
        {!matches.length && (
          <div className="library-empty">
            没有找到符合条件的曲目
            <button
              onClick={() => {
                setQuery('')
                setCategory('全部')
                setLevel('')
              }}
            >
              查看全部曲目
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
