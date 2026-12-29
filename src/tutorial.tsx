import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Play, RotateCcw, Square } from 'lucide-react'
import { sceneBackground } from './art'
import { RhythmJudge, type Feedback } from './judge'
import { grades, Impact } from './roll-view'
import { codeToMidi, hasBlack, midiToKeyLabel, songs, whitePitches } from './music'
import type { PracticeSession } from './session'

const seenKey = 'keytrack.tutorial.v1'
export function tutorialSeen() {
  try {
    return localStorage.getItem(seenKey) === 'seen'
  } catch {
    return false
  }
}
export function markTutorialSeen() {
  try {
    localStorage.setItem(seenKey, 'seen')
  } catch {
    // The lesson still works when browser storage is disabled.
  }
}

type Props = { s: PracticeSession }
const example = songs[0]
const phrase = example.notes.filter((n) => n.startBeat < example.timeSignature[0])
const octave = whitePitches.filter((p) => p >= 60 && p < 72)
const beatMs = 60000 / example.bpm

// Tutorial voices have their own source and never advance the user's score.
function useTone({ audio }: PracticeSession) {
  const voice = useRef<{ midi: number; timer: number } | null>(null)
  function stop() {
    if (!voice.current) return
    window.clearTimeout(voice.current.timer)
    audio.noteOff(voice.current.midi, 'tutorial')
    voice.current = null
  }
  useEffect(() => stop, [audio])
  function play(midi: number, duration = 320) {
    stop()
    audio.noteOn(midi, 85, 'tutorial')
    voice.current = { midi, timer: window.setTimeout(stop, duration) }
  }
  return { play, stop }
}

function useLessonKeys(s: PracticeSession, accept: (midi: number) => void) {
  const { play } = useTone(s)
  function press(midi: number) {
    accept(midi)
    play(midi)
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      const pitch = codeToMidi(e.code, e.shiftKey)
      if (pitch !== undefined) {
        e.preventDefault()
        press(pitch)
      }
    }
    window.addEventListener('keydown', keydown)
    let last = s.last
    const unsubscribe = s.subscribe(() => {
      if (s.last === last) return
      last = s.last
      if (last?.source.startsWith('midi:')) accept(last.midi)
    })
    return () => {
      unsubscribe()
      window.removeEventListener('keydown', keydown)
    }
  })
  return press
}

function Bar({ index }: { index: number }) {
  return (
    <div className="lesson-bar">
      {phrase.map((note, i) => (
        <div
          key={note.startBeat}
          className={index === i ? 'current' : index > i ? 'done' : ''}
          style={{ flex: note.durationBeat }}
          aria-current={index === i ? 'step' : undefined}
        >
          <strong>{note.jianpu}</strong>
          <kbd>{note.key}</kbd>
          <small>{note.durationBeat} 拍</small>
        </div>
      ))}
    </div>
  )
}

function Listen({ s }: Props) {
  const [index, setIndex] = useState(-1)
  const { play, stop } = useTone(s)
  const timer = useRef<number>(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  function playFrom(i: number) {
    setIndex(i)
    const note = phrase[i]
    if (!note) return
    const length = beatMs * note.durationBeat
    play(note.pitch, length)
    timer.current = window.setTimeout(() => playFrom(i + 1), length)
  }
  const playing = index >= 0 && index < phrase.length
  return (
    <>
      <h3>先听一小节</h3>
      <p>数字是简谱，字母是电脑键位。色块越宽，音就越长。听听最后一个音持续了几拍。</p>
      <div className="lesson-scene">
        <div
          className="lesson-art"
          style={{
            backgroundImage:
              'linear-gradient(to left, transparent 110px, #e9f7f1 205px), ' +
              sceneBackground('meadow'),
          }}
        >
          <strong>{example.title}</strong>
          <small>第 1 小节 · {example.bpm} BPM</small>
        </div>
        <Bar index={index} />
        <button
          className="lesson-control"
          onClick={() => {
            if (!playing) return playFrom(0)
            window.clearTimeout(timer.current)
            stop()
            setIndex(-1)
          }}
        >
          {playing ? (
            <Square size={14} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
          {playing ? '停止试听' : index < 0 ? '播放这一小节' : '再听一次'}
        </button>
      </div>
      <p className="lesson-tip">
        回到练习室，点「曲库」选曲。在「示范播放」中按空格播放或暂停，点 1.0× 可以调速。
      </p>
    </>
  )
}

function Follow({ s }: Props) {
  const [index, setIndex] = useState(0)
  const [wrong, setWrong] = useState(false)
  const target = phrase[index]
  const press = useLessonKeys(s, (midi) => {
    if (!target) return
    const match = midi === target.pitch
    setWrong(!match)
    if (match) setIndex(index + 1)
  })
  return (
    <>
      <h3>试着弹出三个音</h3>
      <p>
        依次按 {phrase.map((n) => n.key).join('、')}
        ，也可以直接点下面的琴键。按对一个音，下一个就会亮起。
      </p>
      <div className="lesson-scene">
        <Bar index={index} />
        <div className="lesson-keyboard">
          {octave.map((midi) => (
            <button
              key={midi}
              className={hasBlack(midi) ? 'with-sharp' : ''}
              aria-pressed={target?.pitch === midi}
              onClick={() => press(midi)}
            >
              {midiToKeyLabel(midi)}
            </button>
          ))}
        </div>
        <div className="lesson-response" role="status">
          {target ? (
            wrong ? (
              '再试一次，按 ' + target.key
            ) : (
              '请按 ' + target.key + ' · ' + index + ' / ' + phrase.length
            )
          ) : (
            <>
              <Check size={16} />
              全部弹对了
              <button onClick={() => setIndex(0)}>
                <RotateCcw size={14} />
                再弹一次
              </button>
            </>
          )}
        </div>
      </div>
      <p className="lesson-tip">
        选「等待跟弹」，谱子就会等你按对再走。遇到难弹的段落，可以打开 A-B 循环反复练。
      </p>
    </>
  )
}

const flightMs = 1800

function Strike({ s }: Props) {
  const flight = useRef<HTMLDivElement>(null)
  const run = useRef<{ judge: RhythmJudge; due: number } | null>(null)
  const [cue, setCue] = useState('准备好了吗？')
  const [result, setResult] = useState<Feedback | null>(null)
  const [running, setRunning] = useState(false)
  const target = phrase[0]

  function finish(hit: Feedback) {
    run.current = null
    setRunning(false)
    setResult(hit)
  }
  function start() {
    run.current = { judge: new RhythmJudge(), due: performance.now() + flightMs }
    setResult(null)
    setRunning(true)
    setCue('准备')
  }
  const press = useLessonKeys(s, (midi) => {
    const turn = run.current
    if (!turn) return
    const offset = performance.now() - turn.due
    const hit = turn.judge.press(
      { midi, velocity: 85, source: 'keyboard' },
      offset / beatMs,
      example.bpm,
      [target],
    )
    if (hit) finish(hit)
    else setCue(midi === target.pitch ? '再等一下' : '请按 ' + target.key)
  })

  useEffect(() => {
    if (!running) return
    let frame: number
    let prompted = false
    let approaching = false
    function draw() {
      const turn = run.current
      if (!turn || !flight.current) return
      const offset = performance.now() - turn.due
      const missed = turn.judge.tick(offset / beatMs, example.bpm, [target])
      if (missed) return finish(missed)
      flight.current.style.transform = 'translateY(' + (100 + (76 * offset) / flightMs) + '%)'
      if (offset >= -100 && !prompted) {
        prompted = true
        setCue('现在按！')
      } else if (offset >= -650 && !approaching && !prompted) {
        approaching = true
        setCue('快到线了')
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [running, target])

  return (
    <>
      <h3>对准亮线，按下 {target.key}</h3>
      <p>点「开始试弹」，在音符下沿碰到亮线时按 {target.key}，或点下方的琴键。松开早晚都不扣分。</p>
      <div className="lesson-scene strike-scene">
        <div className="lesson-field">
          {result ? (
            <i className={'spark ' + result.kind} aria-hidden="true">
              <Impact perfect={result.kind === 'perfect'} />
            </i>
          ) : (
            <div className="lesson-flight" ref={flight}>
              <b>{target.key}</b>
            </div>
          )}
          <span role="status" className={result?.kind}>
            {result ? grades[result.kind] : cue}
          </span>
          {result && result.kind !== 'miss' && (
            <small>
              {result.offsetMs > 0 ? '晚 ' : result.offsetMs < 0 ? '早 ' : ''}
              {Math.abs(result.offsetMs)} ms
            </small>
          )}
        </div>
        <button
          className="strike-key"
          disabled={!running}
          onPointerDown={(e) => {
            if (e.button === 0) press(target.pitch)
          }}
          onClick={(e) => {
            if (!e.detail) press(target.pitch)
          }}
        >
          {target.key}
        </button>
        <button className="lesson-control" onClick={start} disabled={running}>
          {result ? <RotateCcw size={15} /> : <Play size={15} />}
          {running ? '等待落键' : result ? '再试一次' : '开始试弹'}
        </button>
      </div>
      <p className="lesson-tip">
        「下落挑战」中，偏差不超过 80 毫秒是 Perfect，超过 80 到 160 毫秒是 Good。漏音才算 Miss。
      </p>
    </>
  )
}

const steps = [Listen, Follow, Strike]
export function Tutorial({ s, close }: Props & { close: () => void }) {
  const [step, setStep] = useState(0)
  const [back, setBack] = useState(false)
  const Lesson = steps[step]
  const last = step === steps.length - 1
  function go(delta: number) {
    setBack(delta < 0)
    setStep(step + delta)
  }
  return (
    <div className="tutorial">
      <div className="lesson-progress" aria-label={'第 ' + (step + 1) + ' 步，共 3 步'}>
        {['听示范', '跟着弹', '找节拍'].map((name, i) => (
          <span
            key={name}
            aria-current={step === i ? 'step' : undefined}
            className={i < step ? 'done' : ''}
          >
            {i < step ? <Check size={14} /> : i + 1} {name}
          </span>
        ))}
      </div>
      <div className={'lesson-body' + (back ? ' back' : '')} key={step}>
        <Lesson s={s} />
      </div>
      <div className="lesson-nav">
        {step === 0 ? (
          <button onClick={close}>跳过教程</button>
        ) : (
          <button onClick={() => go(-1)}>
            <ArrowLeft size={16} />
            上一步
          </button>
        )}
        <button className="primary" onClick={last ? close : () => go(1)}>
          {last ? '完成教程' : '下一步'} {last ? <Check size={17} /> : <ArrowRight size={17} />}
        </button>
      </div>
    </div>
  )
}
