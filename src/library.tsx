import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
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
  const [categoryIndex, setCategoryIndex] = useState(0)
  const category = categories[categoryIndex]
  const [level, setLevel] = useState('')
  const [personal, setPersonal] = useState(personalSongs)
  const [screen, setScreen] = useState<'browse' | 'import' | 'return'>('browse')
  const savedScroll = useRef(0)
  const importButton = useRef<HTMLButtonElement>(null)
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

  useLayoutEffect(() => {
    if (screen !== 'return') return
    if (list.current) list.current.scrollTop = savedScroll.current
    importButton.current?.focus({ preventScroll: true })
  }, [screen])

  useEffect(() => {
    if (screen !== 'browse') return
    // Wait until the parent dialog is visible before measuring the selected row.
    const frame = requestAnimationFrame(() => {
      list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [screen])

  function openImport() {
    savedScroll.current = list.current?.scrollTop ?? 0
    setScreen('import')
  }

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

  if (screen === 'import')
    return (
      <ScoreImport
        initialTitle={matches.length ? '' : query.trim().slice(0, 48)}
        back={() => setScreen('return')}
        choose={choose}
      />
    )

  return (
    <div className="song-library" data-screen={screen}>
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
      <div
        className="library-filters"
        role="group"
        aria-label="曲目分类"
        style={{ '--count': categories.length, '--index': categoryIndex } as CSSProperties}
      >
        {categories.map((name, index) => (
          <button key={name} aria-pressed={category === name} onClick={() => setCategoryIndex(index)}>
            {name}
          </button>
        ))}
      </div>
      {/* Replay the list entrance on filter changes, never on search keystrokes. */}
      <div className="library-list" ref={list} key={category + level}>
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
                setCategoryIndex(0)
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
            <button className="add-score" ref={importButton} onClick={openImport}>
              <FilePlus2 size={17} />
              导入曲谱
            </button>
          </>
        )}
      </div>
    </div>
  )
}
