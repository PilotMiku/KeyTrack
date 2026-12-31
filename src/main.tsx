import { useEffect, useState, useSyncExternalStore, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Settings,
  CircleHelp,
  GraduationCap,
  History,
  RefreshCw,
  X,
  LibraryBig,
  Music2,
  Piano,
  AudioLines,
  Keyboard,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Metronome,
  Repeat2,
  ListMusic,
  Headphones,
  Hand,
  TimerReset,
  Gamepad2,
  Moon,
  Sun,
  Maximize2,
  Minimize2,
  ChartNoAxesColumnIncreasing,
  Download,
} from 'lucide-react'
import { sceneBackground, songArt } from './art'
import { downloadMidi } from './midi-export'
import { PracticeSession } from './session'
import { Library } from './library'
import { PracticeHistory } from './history'
import { partNames, speeds, type Part } from './practice-data'
import { Tutorial, tutorialSeen, markTutorialSeen } from './tutorial'
import { useRoomTransitions } from './room-transitions'
import { Score, VirtualPiano, Range, SeekBar } from './instruments'
import './styles.css'
import './roll.css'
import './motion.css'
import './panels.css'
import './studio.css'
import './tutorial.css'
import './transitions.css'
import './roll-landscape.css'
import './scroll-speed.css'
import './history.css'

type Panel = 'settings' | 'library' | 'help' | 'loop' | 'tutorial' | 'history' | 'review' | null
type Props = { s: PracticeSession; open: (panel: Panel) => void }
type Display = {
  dark: boolean
  focused: boolean
  toggleDark: () => void
  toggleFocus: () => void
}
const stateLabels = {
  unsupported: '未支持',
  disconnected: '未连接',
  connecting: '连接中',
  denied: '未授权',
  error: '连接失败',
  connected: '已连接',
}
function Header({
  s,
  open,
  dark,
  focused,
  toggleDark,
  toggleFocus,
  beginner,
}: Props & Display & { beginner: boolean }) {
  const [hint, setHint] = useState('')
  const { state, names } = s.midi.status
  const connection = 'MIDI ' + stateLabels[state]
  const devices = names.length ? '：' + names.join('、') : ''
  const status = connection + devices
  useEffect(() => {
    if (!hint) return
    const id = setTimeout(() => setHint(''), 4500)
    return () => clearTimeout(id)
  }, [hint])
  async function connect() {
    s.audio.unlock()
    setHint('')
    await s.midi.connect()
    const next = s.midi.status.state
    if (next === 'connected' && matchMedia('(max-width: 690px)').matches)
      setHint('MIDI 已连接：' + s.midi.status.names.join('、'))
    if (next === 'unsupported') setHint('请在 Chrome 或 Edge 中使用 localhost 或 HTTPS。')
    if (next === 'denied') setHint('请在站点设置中允许 MIDI 访问，然后重连。')
    if (next === 'disconnected' || next === 'error')
      setHint('未发现 MIDI 输入，请检查设备电源和数据线后重连。')
  }
  return (
    <header>
      <div className="wrap top">
        <div className="brand" aria-label="KeyTrack">
          <img src={import.meta.env.BASE_URL + 'piano.svg'} alt="" />
          <span>KeyTrack</span>
        </div>
        <nav>
          <span>练习室</span>
          <button onClick={() => open('library')}>
            <LibraryBig size={17} />
            曲库
          </button>
          <button
            className={'tutorial-entry' + (beginner ? ' fresh' : '')}
            aria-label="新手教程"
            title="新手教程"
            onClick={() => open('tutorial')}
          >
            <GraduationCap size={18} />
            <b>新手</b>教程
          </button>
          <button
            className="record-entry"
            aria-label="练习记录"
            title="练习记录"
            onClick={() => open('history')}
          >
            <History size={17} />
            <b>练习</b>记录
          </button>
        </nav>
        <div className="utilities">
          <button
            className={'connection ' + state}
            onClick={connect}
            disabled={state === 'connecting'}
            title={status + ' · 点击连接或刷新'}
            aria-label={'刷新连接 · ' + status}
          >
            <i />
            <span>
              MIDI<span className="connection-state"> {stateLabels[state]}</span>
              <span className="devices">{devices}</span>
            </span>
            <RefreshCw size={15} />
          </button>
          <b className="divider" />
          <button
            className="icon focus-toggle"
            aria-label={focused ? '退出专注' : '专注练习'}
            aria-pressed={focused}
            title={focused ? '退出专注练习 (Esc)' : '专注练习'}
            onClick={toggleFocus}
          >
            {focused ? <Minimize2 /> : <Maximize2 />}
            <span>{focused ? '退出专注' : '专注练习'}</span>
          </button>
          <button
            className="icon"
            aria-pressed={dark}
            title={dark ? '切换到日间模式' : '切换到夜间模式'}
            onClick={toggleDark}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button className="icon" title="使用帮助" onClick={() => open('help')}>
            <CircleHelp />
          </button>
          <button className="icon" title="练习设置" onClick={() => open('settings')}>
            <Settings />
          </button>
          {hint && (
            <div role="status" className="toast">
              {hint}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

const modes = [
  ['demo', '示范播放', Headphones],
  ['wait', '等待跟弹', Hand],
  ['rhythm', '下落挑战', Gamepad2],
  ['free', '自由弹奏', Piano],
] as const
function Player({ s, open, dark }: Props & Pick<Display, 'dark'>) {
  const { line } = s
  const { song, loop } = line
  const free = line.mode === 'free'
  const art = dark ? 'moonlight' : songArt(song)
  const changeBar = (delta: number) => {
    const max = loop?.[1] ?? line.totalMeasures
    const min = loop?.[0] ?? 1
    const bar = s.measure + delta
    s.seek((bar < min ? min - 1 : bar > max ? min - 1 : bar - 1) * s.beatsPerBar)
  }
  return (
    <section className="card player">
      <div className="scene" data-art={art}>
        <div
          key={art}
          aria-hidden="true"
          className="landscape"
          style={{ backgroundImage: sceneBackground(art) }}
        />
        <div className={'song' + (s.parts.length > 1 ? ' split' : '')} key={song.title}>
          <h1>
            <button onClick={() => open('library')} title="切换曲目">
              <span className="song-title" title={song.title}>
                {song.title}
              </span>
              <ChevronDown size={21} />
            </button>
          </h1>
          {s.parts.length > 1 ? (
            <label className={'part-picker ' + s.part}>
              <Hand size={15} />
              {partNames[s.part]}
              <ChevronDown size={14} />
              <select
                aria-label="练习声部"
                value={s.part}
                onChange={(e) => {
                  s.setPart(e.currentTarget.value as Part)
                  e.currentTarget.blur()
                }}
              >
                {s.parts.map((part) => (
                  <option value={part} key={part}>
                    {partNames[part]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="level">
              <ChartNoAxesColumnIncreasing size={14} />
              {song.level ?? '入门'}
            </span>
          )}
        </div>
        <div className="meta">
          <span>{song.keyName ?? 'C 大调'}</span>
          <b />
          {song.timeSignature.join('/')} 拍<b />
          <span>
            <Music2 size={15} fill="currentColor" />
            {Math.round(song.bpm * line.speed)} BPM
          </span>
          <b />
          {line.totalMeasures} 小节
        </div>
        <div className="modes">
          {modes.map(([key, label, Icon]) => (
            <button key={key} aria-pressed={line.mode === key} onClick={() => s.setMode(key)}>
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="controls">
        <div className="transport">
          <button title="上一小节" disabled={free} className="icon" onClick={() => changeBar(-1)}>
            <SkipBack fill="currentColor" />
          </button>
          <button
            className="play"
            title={free ? '自由弹奏中' : line.playing ? '暂停' : '播放'}
            disabled={free}
            onClick={() => s.toggle()}
          >
            {free ? (
              <Keyboard />
            ) : line.playing ? (
              <Pause size={21} fill="currentColor" />
            ) : (
              <Play size={21} fill="currentColor" style={{ marginLeft: 3 }} />
            )}
          </button>
          <button title="下一小节" disabled={free} className="icon" onClick={() => changeBar(1)}>
            <SkipForward fill="currentColor" />
          </button>
        </div>
        {free ? (
          <div className="scrub free">
            <AudioLines />
            按下电脑键盘、琴键或 MIDI 键盘即可弹奏
          </div>
        ) : (
          <SeekBar s={s} />
        )}
        <div className="options">
          <label className="speed">
            <span>{line.speed === 1 ? '1.0' : line.speed}×</span>
            <ChevronDown size={15} />
            <select
              aria-label="播放速度"
              value={line.speed}
              onChange={(e) => {
                s.setSpeed(Number(e.target.value))
                e.target.blur()
              }}
            >
              {speeds.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
          </label>
          <b className="divider" />
          <button
            className={s.metronome && s.pulse % 1 < 0.2 ? 'pulse' : ''}
            aria-pressed={s.metronome}
            onClick={() => s.toggleMetronome()}
          >
            <Metronome size={19} />
            节拍器
          </button>
          <button aria-pressed={!!loop} disabled={free} onClick={() => open('loop')}>
            <Repeat2 size={20} />
            {loop ? loop.join('–') + ' 小节' : 'A-B 循环'}
          </button>
          <b className="divider" />
          <button
            title="下载 MIDI 文件"
            aria-label="下载 MIDI 文件"
            onClick={() => downloadMidi(s.score)}
          >
            <Download size={19} />
            MIDI
          </button>
        </div>
      </div>
    </section>
  )
}

const panels = {
  history: ['练习记录', History],
  review: ['练习记录', History],
  tutorial: ['新手教程', GraduationCap],
  settings: ['练习设置', Settings],
  library: ['曲库', ListMusic],
  help: ['使用帮助', CircleHelp],
  loop: ['A-B 小节循环', Repeat2],
} as const
function Modal({
  panel,
  s,
  close,
  children,
}: {
  panel: NonNullable<Panel>
  s: PracticeSession
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, Icon] = panels[panel]
  function dismiss() {
    const dialog = ref.current!
    if (!dialog.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return close()
    if (dialog.inert) return
    dialog.inert = true
    const exit = dialog.animate(
      [
        { opacity: 1, translate: '0 0' },
        { opacity: 0, translate: '0 10px' },
      ],
      { duration: 140, easing: 'ease-in', fill: 'forwards' },
    )
    exit.onfinish = close
  }
  useEffect(() => {
    const dialog = ref.current!
    const lesson = panel === 'tutorial'
    const history = panel === 'history' || panel === 'review'
    const before = s.line
    const resume = (lesson || history) && !s.challenge && s.line.playing
    const restoreClick = lesson && s.line.mode === 'free' && s.metronome
    if ((s.challenge || lesson || history) && s.line.playing) s.pause()
    if (restoreClick) s.toggleMetronome()
    s.keyboard.stop()
    dialog.showModal()
    return () => {
      dialog.close()
      s.keyboard.start()
      if (resume && s.line === before && !document.hidden) s.toggle()
      if (restoreClick && !document.hidden) s.toggleMetronome()
    }
  }, [s, panel])
  return (
    <dialog
      ref={ref}
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss()
      }}
    >
      <div className="dialog-inner">
        <div className="bar">
          <h2>
            <Icon />
            {name}
          </h2>
          <button className="icon" title="关闭" onClick={dismiss}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Loop({ s, close }: { s: PracticeSession; close: () => void }) {
  const [a, setA] = useState(s.line.loop?.[0] ?? s.measure)
  const [b, setB] = useState(s.line.loop?.[1] ?? Math.min(s.line.totalMeasures, a + 3))
  const options = Array.from({ length: s.line.totalMeasures }, (_, i) => (
    <option value={i + 1} key={i}>
      {i + 1}
    </option>
  ))
  return (
    <>
      <div className="loop-range">
        <label>
          起始小节 A
          <select
            value={a}
            onChange={(e) => {
              const n = +e.target.value
              setA(n)
              setB(Math.max(n, b))
            }}
          >
            {options}
          </select>
        </label>
        <label>
          结束小节 B
          <select
            value={b}
            onChange={(e) => {
              const n = +e.target.value
              setB(n)
              setA(Math.min(n, a))
            }}
          >
            {options}
          </select>
        </label>
      </div>
      <p>
        从第 {a} 小节开始，弹完第 {b} 小节后返回起点。跳到范围外可退出循环。
      </p>
      <div className="actions">
        {s.line.loop && (
          <button
            onClick={() => {
              s.setLoop(null)
              close()
            }}
          >
            关闭循环
          </button>
        )}
        <button
          className="primary"
          onClick={() => {
            s.setLoop([a, b])
            close()
            if (!s.line.playing) s.toggle()
          }}
        >
          开始循环
        </button>
      </div>
    </>
  )
}

function App() {
  const [s] = useState(() => new PracticeSession())
  useSyncExternalStore(s.subscribe, s.snapshot)
  useEffect(s.mount, [s])
  const [panel, setPanel] = useState<Panel>(null)
  const [beginner, setBeginner] = useState(() => !tutorialSeen())
  function open(next: Panel) {
    if (next === 'tutorial') {
      markTutorialSeen()
      setBeginner(false)
    }
    setPanel(next)
  }
  const [focused, setFocused] = useState(false)
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  const room = useRoomTransitions(s, focused)
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = dark ? 'dark' : 'light'
    root.style.colorScheme = root.dataset.theme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#101e27' : '#f5f8f7')
    try {
      localStorage.setItem('keytrack.theme', root.dataset.theme)
    } catch {
      // Private browsing may disable storage. Keep this tab's selection.
    }
  }, [dark])
  useEffect(() => {
    s.keyboard.onEscape = () => setFocused(false)
    s.openReview = () => setPanel('review')
    return () => {
      s.keyboard.onEscape = undefined
      s.openReview = () => {}
    }
  }, [s])
  const close = () => open(null)
  return (
    <>
      <Header
        s={s}
        beginner={beginner}
        open={open}
        dark={dark}
        focused={focused}
        toggleDark={() => setDark(!dark)}
        toggleFocus={() => setFocused(!focused)}
      />
      <main ref={room} className={'wrap' + (s.falling ? ' rolling' : '') + (focused ? ' focused' : '')}>
        <Player s={s} open={open} dark={dark} />
        {!s.falling && <Score s={s} />}
        <VirtualPiano s={s} />
      </main>
      {panel && (
        <Modal panel={panel} key={panel} close={close} s={s}>
          {(panel === 'history' || panel === 'review') && (
            <PracticeHistory s={s} review={panel === 'review'} close={close} />
          )}
          {panel === 'tutorial' && <Tutorial s={s} close={close} />}
          {panel === 'library' && <Library s={s} close={close} />}
          {panel === 'loop' && <Loop s={s} close={close} />}
          {panel === 'settings' && (
            <>
              <label className="setting">
                电脑与屏幕触键
                <select
                  value={s.keyboard.velocity}
                  onChange={(e) => {
                    s.keyboard.velocity = Number(e.target.value)
                    s.audio.bank.prepareTouch(s.keyboard.velocity)
                    s.publish()
                  }}
                >
                  <option value="40">轻柔</option>
                  <option value="90">自然</option>
                  <option value="112">明亮</option>
                </select>
              </label>
              <label className="setting room-setting">
                琴房混响
                <Range
                  label="琴房混响"
                  value={s.audio.ambience}
                  max={0.5}
                  step={0.01}
                  onChange={(value) => {
                    s.audio.setAmbience(value)
                    s.publish()
                  }}
                />
              </label>
              <p className="credits">
                Yamaha C5 · Salamander Grand Piano V3
                <br />
                Alexander Holm ·{' '}
                <a href={import.meta.env.BASE_URL + 'credits.txt'} target="_blank" rel="noreferrer">
                  CC BY 3.0 采样说明
                </a>
              </p>
              <label className="setting">
                下落谱特效
                <select
                  aria-label="下落谱特效"
                  value={s.edgeEffects ? 'full' : 'keys'}
                  onChange={(e) => {
                    s.edgeEffects = e.currentTarget.value === 'full'
                    s.publish()
                  }}
                >
                  <option value="full">星光与涟漪</option>
                  <option value="keys">仅琴键</option>
                </select>
              </label>
              <label className="setting">
                跟弹音高匹配
                <select
                  value={s.line.strict ? 'strict' : 'class'}
                  onChange={(e) => {
                    s.line.strict = e.target.value === 'strict'
                    s.publish()
                  }}
                >
                  <option value="strict">严格八度</option>
                  <option value="class">仅核对音级</option>
                </select>
              </label>
              <label className="setting">
                MIDI 输入移调
                <select value={s.transpose} onChange={(e) => s.setTranspose(+e.target.value)}>
                  {Array.from({ length: 25 }, (_, i) => i - 12).map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? '关闭' : (n > 0 ? '+' : '') + n + ' 半音'}
                    </option>
                  ))}
                </select>
              </label>
              <p>仅核对音级时，可在任意八度弹同名音。移调会同时改变外接键盘的发声和跟弹判定。</p>
              <button className="primary" onClick={close}>
                完成
              </button>
            </>
          )}
          {panel === 'help' && (
            <>
              <button className="open-tutorial" onClick={() => open('tutorial')}>
                <GraduationCap size={20} />
                打开新手教程
                <ChevronDown size={16} />
              </button>
              <div className="guide">
                <h3>
                  <Keyboard />
                  弹奏与看谱
                </h3>
                <p>
                  中音区用 A S D F G H J，低音区用 Z X C V B N M，高音区用 Q W E R T Y U。按住 Shift
                  加左侧白键可弹黑键。空格键播放或暂停。
                </p>
                <p>
                  上点代表高八度，下点代表低八度。色块越宽，按键越久。0
                  表示休止。点击音符可跳转到该拍，左右拖动横向谱可调整播放进度。
                </p>
                <p>
                  悬停或拖动播放条可预览小节和拍位。顶部的月亮或太阳图标切换日夜主题。点击专注按钮放大曲谱和琴键，按
                  Esc 可退出。
                </p>
                <p>
                  播放条右侧的 MIDI 按钮会把当前曲谱下载为标准 MIDI
                  文件，可在音序器、打谱或电钢琴软件中打开。
                </p>
                <h3>
                  <Hand />
                  双手与和弦
                </h3>
                <p>
                  在曲库找「双手和弦练习」。点曲名旁的「双手」可单练左手或右手。蓝色代表左手，紫色代表右手。
                  和弦的各个音要一起弹，等待跟弹允许逐个按齐。下载 MIDI 始终保留完整曲谱。
                </p>
                <h3>
                  <History />
                  练习记录
                </h3>
                <p>
                  跟弹准确率按正确落键占比计算。挑战命中率按 Perfect 和 Good 占全部判定的比例计算。
                  点「错音复练」可循环练习指定小节。刷新后会暂停在上次练习位置，挑战从该处重新计分。
                </p>
                <h3>
                  <TimerReset />
                  等待跟弹
                </h3>
                <p>
                  选择等待跟弹后，按对当前亮起的琴键，按住直到进度条走完。提前松开仍会前进。跟弹时节拍器随谱面停走。
                </p>
                <h3>
                  <Gamepad2 />
                  下落挑战
                </h3>
                <p>手机打开下落谱时默认横屏。点左上角收起图标可退出横屏，进度和成绩都会保留。</p>
                <p>
                  点下落谱上方的「流速」调整音符间距和下落速度。电脑上按 [ 减速、] 加速。流速越快，能提前看到的音符越少，曲速和判定时间不变。
                </p>
                <p>
                  Perfect 会在谱面两侧点亮金色星轨，Good 会激起蓝色涟漪。想让画面更安静，可在「练习设置」里把「下落谱特效」改为「仅琴键」。
                </p>
                <p>
                  按空格或点开始，预备两拍。音符下沿到亮线时按键，色块长度提示时值，虚线区间休止。只看落键时间，松键不扣分。
                </p>
                <p>
                  提前或延后 80 毫秒以内为 Perfect（100 分），超过 80 毫秒、在 160 毫秒以内为 Good（65
                  分）。 按错可以补按，超过时限仍未按对才算 Miss 并中断连击。跳转或更改循环会重新计分。
                </p>
                <h3>
                  <Piano />
                  连接 MIDI
                </h3>
                <p>
                  使用 Chrome 或 Edge 打开 HTTPS 或 localhost 页面。接好电钢琴，点击顶部 MIDI
                  按钮并允许访问。多台设备自动合并，支持延音踏板。未授权时请检查浏览器站点权限。
                </p>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
