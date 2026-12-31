import { useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, FileMusic, Upload } from 'lucide-react'
import {
  arrangeMidi,
  initialSelection,
  parseMidi,
  type MidiFile,
  type MidiMode,
  type MidiSelection,
} from './midi-file'
import { saveScore, type Draft } from './personal'
import type { Song } from './music'

type Props = { back: () => void; choose: (song: Song) => void; initialTitle: string }
const errorText = (e: unknown) => (e instanceof Error ? e.message : '无法读取曲谱，请检查文件')

type MidiDraft = { file: MidiFile; selection: MidiSelection }

function MidiFields({
  file,
  selection,
  select,
}: MidiDraft & { select: (next: MidiSelection) => void }) {
  function trackField(key: 'track' | 'left' | 'right', label: string) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={selection[key] ?? ''}
          onChange={(e) => {
            const id = e.target.value === '' ? undefined : Number(e.target.value)
            const next = { ...selection, [key]: id }
            // Selecting the opposite hand's track swaps the two assignments.
            if (key !== 'track' && id !== undefined) {
              const other = key === 'left' ? 'right' : 'left'
              if (selection[other] === id) next[other] = selection[key]
            }
            select(next)
          }}
        >
          <option value="">{key === 'track' ? '全部音轨' : '不导入'}</option>
          {file.tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.id + 1} · {track.name || track.notes.size + ' 个音'}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="midi-fields">
      <label>
        MIDI 导入方式
        <select
          aria-label="MIDI 导入方式"
          value={selection.mode}
          onChange={(e) => select(initialSelection(file, e.target.value as MidiMode))}
        >
          <option value="melody">单声部</option>
          <option value="chords">保留和弦</option>
          <option value="hands">左右手分轨</option>
        </select>
      </label>
      {selection.mode === 'hands' ? (
        <>
          {trackField('left', '左手音轨')}
          {trackField('right', '右手音轨')}
        </>
      ) : (
        trackField('track', 'MIDI 音轨')
      )}
    </div>
  )
}

export function ScoreImport({ back, choose, initialTitle }: Props) {
  const [draft, setDraft] = useState<Draft>({ title: initialTitle, bpm: 88, beats: 4, text: '' })
  const [midi, setMidi] = useState<MidiDraft>()
  const fileTitle = useRef('')
  const [pending, setPending] = useState(false)
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  function change(fields: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...fields }))
    setError('')
  }

  function selectTracks(file: MidiFile, selection: MidiSelection) {
    setMidi({ file, selection })
    try {
      const { bars, info } = arrangeMidi(file, selection)
      change({ text: bars.join('\n') })
      setInfo('已读取 ' + bars.length + ' 小节。' + info)
    } catch (err) {
      // Keep the selectors active even when the combined range is too wide.
      change({ text: '' })
      setInfo('')
      setError(errorText(err))
    }
  }

  async function read(file: File) {
    setPending(true)
    setInfo('')
    setError('')
    try {
      const suggested = file.name.replace(/\.[^.]+$/, '').slice(0, 48)
      const current = draft.title.trim()
      const title = current && current !== fileTitle.current ? current : suggested
      if (/\.midi?$/i.test(file.name)) {
        if (file.size > 2 * 1024 * 1024) throw new Error('MIDI 文件不能超过 2 MB')
        const source = parseMidi(new Uint8Array(await file.arrayBuffer()))
        change({ title, beats: source.beats, bpm: Math.min(240, Math.max(30, source.tempo)) })
        selectTracks(source, initialSelection(source))
      } else if (/\.txt$/i.test(file.name)) {
        if (file.size > 128 * 1024) throw new Error('文本过长，请分段导入')
        change({ title, text: await file.text() })
        setMidi(undefined)
        setInfo('已读取文本，请确认拍号和速度。')
      } else throw new Error('请选择 .mid、.midi 或 .txt 文件')
      fileTitle.current = suggested
    } catch (err) {
      setError(errorText(err))
    } finally {
      setPending(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    try {
      choose(saveScore(draft))
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <form className="score-import" onSubmit={save}>
      <div className="import-top">
        <button type="button" onClick={back}>
          <ArrowLeft size={16} />
          返回曲库
        </button>
        <span>只存于当前浏览器</span>
      </div>
      <input
        type="file"
        ref={input}
        accept=".mid,.midi,.txt"
        aria-label="曲谱文件"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void read(file)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="file-picker"
        disabled={pending}
        onClick={() => input.current?.click()}
      >
        <FileMusic size={23} />
        <span>
          {pending ? '正在读取…' : '选择 MIDI 或简谱文件'}
          <small>.mid · .midi · .txt</small>
        </span>
        <Upload size={17} />
      </button>
      <div className="score-fields">
        <label>
          曲名
          <input
            autoFocus
            value={draft.title}
            placeholder="输入曲名"
            maxLength={48}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <label>
          速度 BPM
          <input
            type="number"
            min="30"
            max="240"
            value={draft.bpm || ''}
            onChange={(e) => change({ bpm: Number(e.target.value) })}
          />
        </label>
        <label>
          拍号
          <select value={draft.beats} onChange={(e) => change({ beats: +e.target.value })}>
            {[2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}/4
              </option>
            ))}
          </select>
        </label>
      </div>
      {midi && <MidiFields {...midi} select={(next) => selectTracks(midi.file, next)} />}
      <label className="notation-field">
        简谱
        <textarea
          value={draft.text}
          onChange={(e) => {
            change({ text: e.target.value })
            if (midi) setInfo('已手动编辑。更改 MIDI 导入方式或音轨会重新生成简谱。')
          }}
          spellCheck={false}
          placeholder={'可直接粘贴简谱，每小节一行，或用 | 分隔。\n例如 1 2:0.5 3:0.5 5 0 | 6 5 1+:2'}
        />
      </label>
      <p className="notation-tip">
        1 = C，空格分隔。1+ 高八度，5- 低八度，#4 升音，0 休止。默认 1 拍，:0.5 半拍。
        [1,3,5]:2 表示和弦弹两拍。[L1-,R3,R5] 中 L 为左手，R 为右手。
      </p>
      <div className="import-result" role="status">
        {error ? <strong>{error}</strong> : info || 'MIDI 支持单声部、和弦和左右手分轨。最多 256 小节。'}
      </div>
      <button type="submit" className="primary" disabled={pending}>
        保存并打开
      </button>
    </form>
  )
}
