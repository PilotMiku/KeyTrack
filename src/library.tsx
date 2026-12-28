import { useEffect, useRef, useState } from 'react'
import { Check, FilePlus2, Search, Trash2, X } from 'lucide-react'
import { sceneBackground, songArt } from './art'
import { songs, type Song } from './music'
import { personalSongs, removeScore } from './personal'
import { ScoreImport } from './score-import'
import type { PracticeSession } from './session'
import './library.css'

const categories = ['全部', '流行', '纯音乐', '经典', '练习', '我的'] as const
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s/g, '')

export function Library({ s, close }: { s: PracticeSession; close: () => void }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('全部')
  const [level, setLevel] = useState('')
  const [personal, setPersonal] = useState(personalSongs)
  const [importing, setImporting] = useState(false)
  const [removing, setRemoving] = useState<Song>()
  const [error, setError] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const term = normalize(query)
  const matches = [...songs, ...personal].filter((song) => {
    const group = song.category ?? '练习'
    if (category !== '全部' && group !== category && song.genre !== category) return false
    if (level && (song.level ?? '入门') !== level) return false
    return normalize(
      [song.title, group, song.genre, song.focus, song.keyName ?? 'C 大调', song.bpm + ' BPM'].join('·'),
    ).includes(term)
  })

  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
    setRemoving(undefined)
    setError('')
  }, [query, category, level])

  useEffect(() => {
    // Wait until the parent dialog is visible before measuring the selected row.
    const frame = requestAnimationFrame(() => {
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [importing])

  function choose(song: Song) {
    s.selectSong(song)
    close()
  }

  function remove(song: Song) {
    try {
      removeScore(song)
      setPersonal(personalSongs())
      if (s.line.song.title === song.title) s.selectSong(songs[0])
      setRemoving(undefined)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  if (importing)
    return (
      <ScoreImport
        initialTitle={matches.length ? '' : query.trim().slice(0, 48)}
        back={() => setImporting(false)}
        choose={choose}
      />
    )

  return (
    <div className="song-library">
      <div className="library-row">
        <div className="library-search">
          <Search size={17} />
          <input
            ref={search}
            aria-label="搜索曲目"
            placeholder="搜索曲名、作者或风格"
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
        <select aria-label="筛选难度" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">全部难度</option>
          <option>入门</option>
          <option>进阶</option>
        </select>
      </div>
      <div className="library-filters" role="group" aria-label="曲目分类">
        {categories.map((name) => (
          <button key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="library-list" ref={list}>
        {matches.map((song) => {
          const selected = s.line.song.title === song.title
          return (
            <div className="library-entry" key={song.title}>
              <button className="choice" aria-pressed={selected} onClick={() => choose(song)}>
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
              {song.category === '我的' && (
                <button
                  className="remove-song"
                  aria-label={'移除 ' + song.title}
                  onClick={() => {
                    setRemoving(song)
                    setError('')
                  }}
                >
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          )
        })}
        {!matches.length && (
          <div className="library-empty">
            {category === '我的' && !personal.length
              ? '导入简谱或 MIDI，收藏到这台设备'
              : '没有找到符合条件的曲目'}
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
      <div className="library-footer">
        {removing ? (
          <>
            <span role="status">{error || '移除《' + removing.title + '》？'}</span>
            <button onClick={() => setRemoving(undefined)}>取消</button>
            <button className="confirm-remove" onClick={() => remove(removing)}>
              确认移除
            </button>
          </>
        ) : (
          <>
            <span>简谱文本或 MIDI 文件</span>
            <button className="add-score" onClick={() => setImporting(true)}>
              <FilePlus2 size={17} />
              导入曲谱
            </button>
          </>
        )}
      </div>
    </div>
  )
}
