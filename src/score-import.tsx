import { useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, FileMusic, Upload } from 'lucide-react'
import { readMidi } from './midi-file'
import { saveScore, type Draft } from './personal'
import type { Song } from './music'

type Props = { back: () => void; choose: (song: Song) => void; initialTitle: string }
const errorText = (e: unknown) => (e instanceof Error ? e.message : '无法读取曲谱，请检查文件')

export function ScoreImport({ back, choose, initialTitle }: Props) {
  const [draft, setDraft] = useState<Draft>({ title: initialTitle, bpm: 88, beats: 4, text: '' })
  const [pending, setPending] = useState(false)
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  function change(fields: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...fields }))
    setError('')
  }

  async function read(file: File) {
    setPending(true)
    setInfo('')
    setError('')
    try {
      const title = draft.title.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 48)
      if (/\.midi?$/i.test(file.name)) {
        if (file.size > 2 * 1024 * 1024) throw new Error('MIDI 文件不能超过 2 MB')
        const { bars, beats, bpm, info } = readMidi(new Uint8Array(await file.arrayBuffer()))
        change({ title, bpm, beats, text: bars.join('\n') })
        setInfo('已读取 ' + bars.length + ' 小节。' + info)
      } else if (/\.txt$/i.test(file.name)) {
        if (file.size > 128 * 1024) throw new Error('文本过长，请分段导入')
        change({ title, text: await file.text() })
        setInfo('已读取文本，请确认拍号和速度。')
      } else throw new Error('请选择 .mid、.midi 或 .txt 文件')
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
      <label className="notation-field">
        简谱
        <textarea
          value={draft.text}
          onChange={(e) => change({ text: e.target.value })}
          spellCheck={false}
          placeholder={'可直接粘贴简谱，每小节一行，或用 | 分隔。\n例如 1 2:0.5 3:0.5 5 0 | 6 5 1+:2'}
        />
      </label>
      <p className="notation-tip">
        1 = C，音符用空格分隔。1+ 高八度，5- 低八度，#4 升音，0 休止。默认 1 拍，:0.5 半拍，:2 两拍。
      </p>
      <div className="import-result" role="status">
        {error ? <strong>{error}</strong> : info || 'MIDI 适合单旋律，按半拍简化。最多 256 小节。'}
      </div>
      <button type="submit" className="primary" disabled={pending}>
        保存并打开
      </button>
    </form>
  )
}
