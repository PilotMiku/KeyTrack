import { useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, History, Repeat2, RotateCcw, Trophy } from 'lucide-react'
import { midiToKeyLabel, pitchName, songs } from './music'
import { personalSongs } from './personal'
import { accuracy, availableParts, partNames, sameScore, type Attempt } from './practice-data'
import type { PracticeSession } from './session'

const date = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const count = (a: Attempt) => a.wrong + a.miss
const note = (midi: number) => pitchName(midi) + ' (' + midiToKeyLabel(midi) + ')'
function scope(a: Attempt) {
  if (!a.loop) return a.complete ? '整曲' : '片段'
  const [first, last] = a.loop
  return '循环 ' + (first === last ? first : first + '–' + last) + ' 小节'
}

export function PracticeHistory({
  s,
  review,
  close,
}: {
  s: PracticeSession
  review: boolean
  close: () => void
}) {
  const [selected, setSelected] = useState(review ? s.log.active : undefined)
  const [currentOnly, setCurrentOnly] = useState(false)
  const library = useMemo(() => new Map([...songs, ...personalSongs()].map((v) => [v.title, v])), [])
  const current = selected ?? s.score
  const { title } = current
  const part = selected?.part ?? s.part
  const rhythm = s.log.personalBest(current, part, 'rhythm')
  const wait = s.log.personalBest(current, part, 'wait')
  function lookup(a: Attempt) {
    const song = library.get(a.title)
    return song && sameScore(song, a) ? song : undefined
  }
  const duets = useMemo(
    () =>
      new Set(
        [...library.values()]
          .filter((song) => availableParts(song).length > 1)
          .map((song) => song.title),
      ),
    [library],
  )
  const name = (a: Attempt) =>
    (a.mode === 'wait' ? '等待跟弹' : '下落挑战') +
    (a.part !== 'both' || (lookup(a) && duets.has(a.title)) ? ' · ' + partNames[a.part] : '')
  function repeat(a: Attempt, bar?: number) {
    const song = lookup(a)
    if (!song) return
    s.repeat(song, a, bar)
    close()
  }
  const entries = s.log.entries.filter((a) => !currentOnly || sameScore(a, current))

  return (
    <div className="practice-history">
      {selected && (
        <button className="history-back" onClick={() => setSelected(undefined)}>
          <ArrowLeft size={16} /> 返回记录
        </button>
      )}
      <section className="best">
        <div>
          <Trophy size={17} /> 个人最佳
          <strong>
            {title}
            {duets.has(title) && ' · ' + partNames[part]}
          </strong>
        </div>
        <dl>
          <div>
            <dt>整曲挑战</dt>
            <dd>{rhythm ? rhythm.score + ' 分' : '—'}</dd>
          </div>
          <div>
            <dt>挑战命中率</dt>
            <dd>{rhythm ? accuracy(rhythm) + '%' : '—'}</dd>
          </div>
          <div>
            <dt>跟弹准确率</dt>
            <dd>{wait ? accuracy(wait) + '%' : '—'}</dd>
          </div>
        </dl>
      </section>
      {selected ? (
        <>
          <div className="history-heading">
            <h3>错音复练</h3>
            <span>
              {name(selected)} · {selected.speed}×
            </span>
          </div>
          <div className="history-list" key="review">
            {[...selected.trouble]
              .sort((a, b) => b.wrong + b.miss - (a.wrong + a.miss) || a.bar - b.bar)
              .map((t) => (
                <div className="history-row" key={t.bar}>
                  <div>
                    <strong>第 {t.bar} 小节</strong>
                    <span className="issue-count">
                      错 {t.wrong} · 漏 {t.miss}
                    </span>
                    <small>
                      第 {t.beat} 拍 · {t.actual === undefined ? '漏弹 ' : '应弹 '}
                      {note(t.expected)}
                      {t.actual !== undefined && '，弹成 ' + pitchName(t.actual)}
                    </small>
                  </div>
                  <button
                    className="repeat-bar"
                    onClick={() => repeat(selected, t.bar)}
                    aria-label={'循环练习第 ' + t.bar + ' 小节'}
                    disabled={!lookup(selected)}
                  >
                    <Repeat2 size={15} /> 循环练习
                  </button>
                </div>
              ))}
          </div>
          <small className="history-tip">
            按错误次数排序，每小节展示最近一次错音。循环沿用本次练习的声部和起始速度。
          </small>
        </>
      ) : (
        <>
          <div className="history-heading">
            <h3>近期练习</h3>
            <button aria-pressed={currentOnly} onClick={() => setCurrentOnly(!currentOnly)}>
              只看当前曲目
            </button>
          </div>
          <div className="history-list" key={String(currentOnly)}>
            {!entries.length && (
              <div className="history-empty">
                <History />
                <strong>还没有练习记录</strong>
                试试「等待跟弹」或「下落挑战」，弹奏后会自动记录。
              </div>
            )}
            {entries.map((a, i) => (
              <article className="history-row" key={i}>
                <div>
                  <strong>{a.title}</strong>
                  <small>
                    {date.format(a.time)} · {name(a)}{' '}
                    <span>
                      · {a.speed}× · {scope(a)}
                    </span>
                  </small>
                  <div className="attempt-stats">
                    {a.mode === 'rhythm' && <b>{a.score} 分</b>}
                    {a.mode === 'rhythm' ? '命中率' : '准确率'} {accuracy(a)}%
                    {a.mode === 'rhythm' ? ' · 最高连击 ' + a.maxCombo : ' · 弹对 ' + a.correct + ' 音'}
                  </div>
                </div>
                {!lookup(a) ? (
                  <small>曲谱已移除</small>
                ) : count(a) ? (
                  <button className="review-link" onClick={() => setSelected(a)}>
                    错音复练 {count(a)}
                    <ChevronRight size={14} />
                  </button>
                ) : (
                  <button className="repeat-bar" onClick={() => repeat(a)}>
                    <RotateCcw size={14} /> 再练全曲
                  </button>
                )}
              </article>
            ))}
          </div>
          <small className="history-tip">
            {s.saved
              ? '仅保存在本机，显示最近 50 次练习。个人最佳只统计整曲，循环和片段单独记录。'
              : '本地存储不可用，记录暂存于本次页面中。'}
          </small>
        </>
      )}
    </div>
  )
}
