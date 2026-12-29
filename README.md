# KeyTrack 钢琴练习室

基于 React、TypeScript、Vite 和原生 Web Audio / Web MIDI 的单页应用。无需服务端、账号或远程音源。曲库提供原创练习和经典主题单声部谱，支持按曲名、练习重点、类型和难度查找。

## GitHub Pages

[打开在线练习室](https://pilotmiku.github.io/KeyTrack/) · [查看部署记录](https://github.com/PilotMiku/KeyTrack/actions/workflows/pages.yml)

推送到 `main` 会触发 [Pages 工作流](.github/workflows/pages.yml)。工作流先运行单元测试，按 Pages 返回的站点路径构建，再发布 `dist/`。也可以在 Actions 中选择「Deploy KeyTrack to GitHub Pages」并点击「Run workflow」。仓库的 Settings → Pages → Source 需选择 GitHub Actions。

本地验证项目子路径时，运行 `npm run build -- --base=/KeyTrack/` 和 `npm run preview -- --base=/KeyTrack/`，然后打开预览地址下的 `/KeyTrack/`。

[曲库选曲建议、导入简谱与 MIDI、查阅新增曲谱来源](REPERTOIRE.md)

## 启动和检查

使用 Node.js 22.12+ 或 24，项目已提供 npm 锁文件。

```sh
npm ci
npm run dev
```

打开终端显示的本地地址，通常是 http://localhost:5173/ 。首次点击播放、连接 MIDI 或按键时启用音频。开发服务只在本机使用即可。

- `npm run build` 执行 TypeScript 检查并构建静态目录 `dist/`。可用 `npm run preview` 本地查看构建结果。
- `npm test` 测试按键、端口、音高、曲谱和时间轴。
- `npm run test:browser` 自动开启临时开发服务，在本机 Chrome 中运行 Playwright 集成测试，MIDI 端口使用模拟数据。已安装 Edge 时也可用 `PLAYWRIGHT_CHANNEL=msedge npm run test:browser`。测试截图保存在 `test-results/`。

## 原声钢琴

默认使用 Alexander Holm 的 [Salamander Grand Piano V3](https://sfzinstruments.github.io/pianos/salamander/)（Yamaha C5，CC BY 3.0）。[MP3 采样包](https://github.com/darosh/samples-piano-mp3)由 npm 安装，Vite 启动和构建时自动整理为本地文件。完整音源约 90 MB，部署时需包含 `dist/salamander-v3/` 和 [采样署名](public/credits.txt)。

页面先解码常用音区。其他音区、力度层和机械声按需加载，有内存上限。MIDI 力度映射到 16 层录音，相邻采样根音间隔三个半音。精确采样未就绪时，使用已解码的邻近录音并调整音高、音量与高频。还没有任何可用录音时，使用合成音保障即时响应。

点右上角设置，可以调整电脑与屏幕的触键力度和琴房混响。MIDI 保留设备的实际力度。延音踏板带动共鸣与踏板机械声。建议使用有线耳机或监听音箱，以减少蓝牙延迟。

## 演奏

初次练习可以点顶栏的「新手教程」（手机上显示「教程」），或从「使用帮助」打开。先听《春日小径》的第一小节，再用电脑键盘、屏幕琴键或已连接的 MIDI 键盘跟弹，最后试一次下落判定。可以随时退出或重看。教程不计入练习成绩。打开教程时下落挑战会暂停，返回后点「继续挑战」即可。

顶栏的月亮和太阳按钮切换日夜主题，浏览器会记住配色。选择「专注练习」收起插画，放大横向谱与琴键。再次点按或按 Esc 返回，切换时保留当前进度和循环范围。小屏上显示展开或收起图标。

播放条按小节分段，悬停或拖动时显示第几小节、第几拍，启用循环后上方括线标出范围。横向谱标题旁的圆点随拍位移动，窄屏优先保留视图切换和时长反馈。

点击曲名或「曲库」切换曲目。横向谱随播放进度连续滚动，点击音符或左右拖动都可以定位。拖动中暂停走谱，松手后恢复原播放状态。系统开启「减少动态效果」时采用分组翻页。色块宽度与拍长成正比。空格键切换播放和暂停。速度随倍率实时变化。A–B 循环包含首尾小节，跳到区间外会退出循环。

|电脑按键|音高范围|简谱|
|---|---|---|
|Z X C V B N M|C3–B3|下点 1–7|
|A S D F G H J|C4–B4|1–7|
|Q W E R T Y U|C5–B5|上点 1–7|

按 Shift 加黑键左侧的白键弹升音，例如 Shift+A 对应 C♯4。也可以直接按屏幕琴键。窄屏可左右滑动琴键区。

- **示范播放** 跟随谱面发声，进度条显示当前音符或休止符已走过的秒数和总秒数。
- **等待跟弹** 进入时自动等待。每个目标音需一次新的正确按下，休止符自动推进。提前松键仍会继续计时。点右上角设置可在严格八度和仅核对音级间选择，也可将外部 MIDI 输入升降最多 12 个半音。
- **自由弹奏** 停止走谱，保留曲谱参考和独立节拍器。所有模式均可在虚拟钢琴区查看最近输入的音名、力度和实际按住秒数。踏板延音不计入物理按住时间。

## 下落挑战

选择「下落挑战」，点「开始挑战」或按空格。预备两拍后，音符下沿抵达亮线时按下对应琴键。色块长度提示时值，虚线区域为休止。键盘、屏幕触控和 MIDI 使用相同判定。挑战中旋律由你弹奏，漏音后曲谱继续下落。也可在示范播放或等待跟弹时点「下落谱」，用同一视图慢练。

- **Perfect** 提前或延后不超过 80 毫秒，得 100 分。**Good** 偏差超过 80 毫秒且不超过 160 毫秒，得 65 分。两者都会增加连击。
- **Miss** 超过时限仍未按对，得 0 分并中断连击。按错可以补按，松键时间不影响得分。曲终显示总分、最高连击和三档判定统计。
- Perfect 命中时，琴键上方会亮起金色星芒和光环。系统开启「减少动态效果」后，会保留判定文字和颜色，关闭粒子、浮字和页面过渡。
- 暂停和变速保留成绩。直接跳转、切歌、重新开始或调整循环区间会重置成绩。A–B 每次自动循环都会继续累计分数。
- `src/roll.ts` 将循环小节展开成连续拍位，`src/roll-view.tsx` 将音符对齐琴键，`src/judge.ts` 处理落键判定。

## MIDI 排查

1. 用可传数据的 USB 线接好并打开电钢琴，确认系统能识别 MIDI 输入。蓝牙设备请先在系统中完成 MIDI 配对。
2. 建议使用桌面 Chrome 或 Edge，通过 localhost 或 HTTPS 访问。点顶部 MIDI 连接按钮，首次允许访问。刷新按钮可重新请求和扫描端口。
3. 显示「未支持」时检查浏览器和安全上下文。显示「未授权」时在站点权限中允许 MIDI，再重连。显示「未连接」时检查设备的 MIDI 输出模式、端口、线缆、驱动或是否被其他音序器占用。
4. 显示已连接后，按键查看最近输入。多设备合并监听，各通道独立处理 CC64 踏板。如果有输入记录但没声音，检查音量、标签页静音和系统输出，点击一次播放解锁音频。如果跟弹不前进，核对八度和 MIDI 移调。
5. 未接硬件也能完整使用电脑键盘、屏幕琴键和示范。Web Audio 使用交互式延迟提示，实际延迟取决于浏览器、声卡缓冲和耳机设备。

## 经典曲谱来源

- 《欢乐颂》取自 George Grove, [Beethoven’s Ninth Symphony](https://s9.imslp.org/files/imglnks/usimg/a/ad/IMSLP93498-PMLP192828-Beethoven_s_ninth_symphony_choral.pdf#page=44)，1882，页 44 第 35 例。低音弦乐主题移至 C 大调，省略反复。
- 《小星星》取自 Mozart, [K. 265 主题](https://vmirror.imslp.org/files/imglnks/usimg/b/b3/IMSLP56885-PMLP55775-Mozart_Werke_Breitkopf_Serie_21_KV265.pdf#page=1)，Breitkopf & Härtel，1878 年版。省略装饰音和伴奏。
- 《咩咩黑绵羊》和《扬基歌》参考 Alfred Moffat 编订的 [Our Old Nursery Rhymes](https://www.gutenberg.org/cache/epub/61009/pg61009-images.html)，1911 年 Augener 版，第 29、45 页。《扬基歌》副歌节奏简化为均分八分音符。详见 `src/classics.ts`。

## 新增曲谱

在 `src/music.ts` 的 `songs` 数组中添加一项。例如下面是两个小节的音阶练习。

```ts
defineSong('音阶练习', 80, [4,4], [
  '1 2:0.5 3:0.5 4 5',
  '6 7 1+ 0',
]),
```

每个字符串为一小节。音符间用空格分隔，默认 1 拍，`:0.5` 为半拍，`:2` 为两拍。支持 0.5 拍的整数倍。用 `0` 表示休止，`1+` 表示高音 1，`5-` 表示低音 5，`♯1` 表示升 1。简谱采用单声部，1 = C，四分音符为一拍，音域 C3–B5。每小节总拍数必须匹配拍号，不能省略休止。

`defineSong` 自动推导下列数据，避免音高、键位、简谱和时间轴不一致。

```ts
type Song = {
  title: string
  bpm: number
  timeSignature: [number, number]
  notes: {
    pitch: number       // MIDI 音高，休止为 -1
    jianpu: string      // 含高低音点
    key: string         // 电脑键位
    startBeat: number   // 从 0 起算
    durationBeat: number
    isRest: boolean
  }[]
}
```

## 代码结构

- `src/input.ts` 中的 KeyboardInputAdapter 和 MidiInputAdapter 实现 InputAdapter，与屏幕琴键共用 InputBus。总线分开维护每个来源的按压记录和按 MIDI 音高汇总的 activeNotes，保留 startTime、source 和 velocity。
- `src/session.ts` 协调音符事件、音频和练习反馈。音符到达时直接触发发声，React 订阅变化。示范与节拍由单调时钟驱动，页面隐藏时暂停。
- `src/audio.ts` 和 `src/samples.ts` 管理采样加载、力度、释音、踏板、室内混响和节拍器。
- `src/timeline.ts` 管理拍位置、等待判音、变速、休止和循环。
- `src/music.ts` 定义曲库和音高转换。`src/main.tsx` 管理播放控制、显示偏好和对话框，`src/instruments.tsx` 渲染进度条、曲谱和虚拟钢琴。
- `src/styles.css` 负责主题变量和基础布局，`src/studio.css` 负责练习室显示模式和响应式布局，`src/art.ts` 按曲名选择插画，新曲默认使用草地场景。
