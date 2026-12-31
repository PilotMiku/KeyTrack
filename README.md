# KeyTrack 钢琴练习室

基于 React、TypeScript、Vite 和原生 Web Audio / Web MIDI 的单页应用。无需服务端、账号或远程音源。曲库包含双手和弦练习、原创小品与公版经典曲目，支持按曲名、作者、风格、类型和难度查找。也可以导入自己的简谱或 MIDI 文件，分手练习、回看错音，并把任意曲谱下载为标准 MIDI。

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
- `npm test` 测试按键、端口、音高、曲谱、MIDI 导入导出、时间轴、变速判分、分手练习和本地记录。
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

## 双手与和弦

打开「曲库 → 练习 → 双手和弦练习」。点曲名旁的「双手」可单练左手或右手。左手为蓝色，右手为紫色。单练时另一只手的独奏位置变为等长休止，拍位和小节编号保持不变。切换声部会从曲首或循环起点重新练习。

第一组和弦用左手按 Z，右手按 D 和 G。「等待跟弹」允许按任意顺序把三个音按齐，已按对的音会标出。按齐后才开始走拍。「下落挑战」按每个音的落键时间分别判分，漏掉一个音也能拿到其余音的分数。

## 下落挑战

选择「下落挑战」，点「开始挑战」或按空格。预备两拍后，音符下沿抵达亮线时按下对应琴键。色块长度提示时值，虚线区域为休止。键盘、屏幕触控和 MIDI 使用相同判定。挑战中旋律由你弹奏，漏音后曲谱继续下落。也可在示范播放或等待跟弹时点「下落谱」，用同一视图慢练。

手机打开「下落挑战」或「下落谱」时默认横屏。浏览器允许时会进入全屏并锁定横向，否则在竖屏页面内旋转练习区。点左上角的收起图标可退出横屏，保留当前模式、进度和成绩。要再次横屏，点下落谱标题旁的展开图标。

点下落谱上方的「流速」，用滑杆或加减按钮在 0.5× 到 4.0× 之间调节，步长为 0.1×。电脑键盘按 `[` 减速、`]` 加速。默认 1.0× 时一屏显示 6 拍，2.0× 时显示 3 拍。调高流速会拉开音符间距，落键时刻、曲速、分数与连击保持不变。示范播放、等待跟弹和下落挑战共用同一流速，浏览器会记住上次的选择。

- **Perfect** 提前或延后不超过 80 毫秒，得 100 分。**Good** 偏差超过 80 毫秒且不超过 160 毫秒，得 65 分。两者都会增加连击。
- **Miss** 超过时限仍未按对，得 0 分并中断连击。按错可以补按，松键时间不影响得分。曲终显示总分、最高连击和三档判定统计。
- Perfect 命中时，琴键上方会亮起金色星芒，谱面两侧升起金色星轨。Good 命中时，两侧展开蓝色涟漪，琴键上方浮起气泡。顶部判定同时标出早晚和毫秒数。Miss 保留红色提示。
- 「练习设置 → 下落谱特效」可选「星光与涟漪」或「仅琴键」，浏览器会记住选择。系统开启「减少动态效果」后，会保留判定文字和颜色，关闭两侧特效、粒子、浮字和页面过渡。
- 暂停、变速和切换横向谱或下落谱都保留进度、分数和连击。跨越变速点时按各段实际经过的毫秒数判分。直接跳转、切歌、切换声部、重新开始或调整循环区间会重置成绩。A–B 每次自动循环都会继续累计分数。
- `src/roll.ts` 将循环小节展开成连续拍位，`src/roll-view.tsx` 将音符对齐琴键，`src/judge.ts` 处理落键判定。`src/roll-effects.tsx` 使用播放时钟在两侧绘制命中特效。

## 练习记录与错音复练

点顶栏「练习记录」（小屏显示「记录」）查看最近 50 次等待跟弹和下落挑战。选择「只看当前曲目」可筛选记录。示范、自由弹奏和新手教程不计成绩。

- **跟弹准确率** 为正确按键次数除以正确和错误按键的总次数。同一组和弦中，已完成的音重复按下不会重复得分。
- **挑战命中率** 为 Perfect 和 Good 占所有已判定音符的比例。判定窗口内按错后及时补按，仍可命中。
- **个人最佳** 按曲目、声部和模式分别保存。只计算从头到尾完成的整曲，展示挑战最高分及该次命中率、跟弹最高准确率。片段和循环保留练习记录。
- **错音复练** 在练习记录或曲终结果中打开。小节按错音和漏音总数排序，每小节展示最近一次出错的拍位、目标音和实际按键或漏音。点「循环练习」沿用该次的模式、声部和起始速度。

浏览器会记住上次的曲目、位置、循环、模式、声部、谱面、速度、音量和练习设置。刷新后保持暂停，等待跟弹和挑战回到当前音的起点，完成整曲后回到曲首。刷新前的成绩留在记录中，继续练习会重新计分。记录和偏好只保存在当前浏览器，清除站点数据会一并清除。

## MIDI 排查

1. 用可传数据的 USB 线接好并打开电钢琴，确认系统能识别 MIDI 输入。蓝牙设备请先在系统中完成 MIDI 配对。
2. 建议使用桌面 Chrome 或 Edge，通过 localhost 或 HTTPS 访问。点顶部 MIDI 连接按钮，首次允许访问。刷新按钮可重新请求和扫描端口。
3. 显示「未支持」时检查浏览器和安全上下文。显示「未授权」时在站点权限中允许 MIDI，再重连。显示「未连接」时检查设备的 MIDI 输出模式、端口、线缆、驱动或是否被其他音序器占用。
4. 显示已连接后，按键查看最近输入。多设备合并监听，各通道独立处理 CC64 踏板。如果有输入记录但没声音，检查音量、标签页静音和系统输出，点击一次播放解锁音频。如果跟弹不前进，核对八度和 MIDI 移调。
5. 未接硬件也能完整使用电脑键盘、屏幕琴键和示范。Web Audio 使用交互式延迟提示，实际延迟取决于浏览器、声卡缓冲和耳机设备。

## 曲库

| 分类 | 内容 |
|---|---|
| 流行 | 5 首原创流行小品（`src/originals.ts`），以及公版歌曲《送别（原曲）》 |
| 纯音乐 | 2 首原创器乐小品，以及 4 首公版器乐曲；后两类同时归入「经典」 |
| 经典 | 公版钢琴曲、器乐曲与古典主题单声部谱，来源见下节 |
| 练习 | 双手和弦练习、原创练习与音阶型小曲 |
| 我的 | 在本机导入并保存的曲谱，只存在当前浏览器 |

原创曲目（《等邮差的窗台》《柠檬汽水摊》《左转第三道灯》《山坳里的白石桥》《彩排的星期四》《钟楼背面的夜》《云梯尽头的岛》）的曲名和旋律均为本项目原创，不是任何已发行歌曲的转写或改编。仍在版权保护期内的流行歌曲不收入曲库；如需练习，请用下方导入功能载入自己合法持有的乐谱。

## 导入自己的曲谱

曲库底部的「导入曲谱」支持简谱文本（`.txt`，每小节一行或用 `|` 分隔）和标准 MIDI 文件（`.mid` / `.midi`，格式 0 或 1）。MIDI 可选「单声部」「保留和弦」「左右手分轨」，支持选择音轨。按半拍量化，最多 256 小节，固定 2/4、3/4 或 4/4 拍。导入后的曲谱保存在浏览器 `localStorage`，可在「我的」分类中打开或移除。详见[导入与分轨说明](REPERTOIRE.md#导入自己的乐谱)。

`src/midi-file.ts` 解析并量化 MIDI，`src/personal.ts` 校验与存储曲谱，`src/score-import.tsx` 是导入界面。

## 下载 MIDI

播放条右侧的 MIDI 按钮始终下载完整曲谱，单手练习和循环也一样。文件采用 480 PPQ，包含曲名、原速、拍号、钢琴音色（Program 0）和休止间隔。带明确手别标记的曲谱使用 Format 1，速度与拍号、右手、左手各占一轨。其他曲谱使用 Format 0，保留和弦。可在音序器或打谱软件中打开，也可以通过「导入曲谱」读回。逻辑在 `src/midi-export.ts`。

## 经典曲谱来源

- 《欢乐颂》取自 George Grove, [Beethoven’s Ninth Symphony](https://s9.imslp.org/files/imglnks/usimg/a/ad/IMSLP93498-PMLP192828-Beethoven_s_ninth_symphony_choral.pdf#page=44)，1882，页 44 第 35 例。低音弦乐主题移至 C 大调，省略反复。
- 《小星星》取自 Mozart, [K. 265 主题](https://vmirror.imslp.org/files/imglnks/usimg/b/b3/IMSLP56885-PMLP55775-Mozart_Werke_Breitkopf_Serie_21_KV265.pdf#page=1)，Breitkopf & Härtel，1878 年版。省略装饰音和伴奏。
- 《咩咩黑绵羊》和《扬基歌》参考 Alfred Moffat 编订的 [Our Old Nursery Rhymes](https://www.gutenberg.org/cache/epub/61009/pg61009-images.html)，1911 年 Augener 版，第 29、45 页。《扬基歌》副歌节奏简化为均分八分音符。详见 `src/classics.ts`。
- 《致爱丽丝》取自 Beethoven, [Für Elise, WoO 59](https://ks15.imslp.org/files/imglnks/usimg/0/04/IMSLP318757-PMLP14377-Beethoven,_Ludwig_van-Werke_Breitkopf_Kalmus_Band_32_B298_WoO_59_scan.pdf#page=1)，Breitkopf & Härtel，1888，Werke 第 25 辑第 298 号，页 354。取右手旋律至首次回归，整体降八度，3/8 改写为 3/4，省略反复。
- 《摇篮曲》取自 Brahms, [Wiegenlied, Op. 49 No. 4](https://ks15.imslp.org/files/imglnks/usimg/a/a0/IMSLP81910-PMLP22223-Brahms_Werke_Band_24_Breitkopf_JB_148_Op_49_filter.pdf#page=10)，Breitkopf & Härtel，1926–27，Werke 第 24 卷第 73 页。取人声旋律一遍，降 E 大调移至 C 大调，省略钢琴前奏、伴奏与装饰音。详见 `src/piano-classics.ts`。
- 《第一号裸体舞曲》取自 Satie, Gymnopédie No. 1，1888 年手稿（BnF MS-8537 (1)）开头主题，将伴奏拆成单线条。
- 《G 大调小步舞曲》取自 Bach-Gesellschaft XLIII/2，1894，页 26（原谱归于 Petzold，BWV Anh. 114），上声部降五度，取两段，省略反复、装饰音与末和弦低音。详见 `src/miniatures.ts`。
- 《送别（原曲）》取自 John P. Ordway, [Dreaming of Home & Mother](https://levysheetmusic.mse.jhu.edu/collection/129/038)，1868，人声部第 3–4 页（李叔同《送别》即依此曲填词）。取主歌一遍，降 E 大调移至 C 大调，省略钢琴前奏与合唱再现。详见 `src/ballads.ts`。

## 新增曲谱

在 `src/music.ts` 的 `songs` 数组中添加一项。例如下面是两个小节的音阶练习。

```ts
defineSong('音阶练习', 80, [4,4], [
  '1 2:0.5 3:0.5 4 5',
  '6 7 1+ 0',
]),
```

每个字符串为一小节。音符间用空格分隔，默认 1 拍，`:0.5` 为半拍，`:2` 为两拍。支持 0.5 拍的整数倍。用 `0` 表示休止，`1+` 表示高音 1，`5-` 表示低音 5，`♯1` 表示升 1。`[L1-,R3,R5]:2` 表示左手一个低音和右手两个音同时弹两拍。1 = C，四分音符为一拍，音域 C3–B5。每小节总拍数必须匹配拍号，不能省略休止。

`defineSong` 自动推导下列数据，避免音高、键位、简谱和时间轴不一致。

```ts
type Song = {
  title: string
  bpm: number
  timeSignature: [number, number]
  notes: {
    pitch: number       // MIDI 音高，和弦取最高音，休止为 -1
    pitches?: number[]  // 和弦的全部音高，按升序排列
    hands?: Hand[]      // 与音高一一对应的左右手标记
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
- `src/practice-data.ts` 负责声部筛选、偏好、练习记录与个人最佳。`src/history.tsx` 展示记录与错音复练。
- `src/audio.ts` 和 `src/samples.ts` 管理采样加载、力度、释音、踏板、室内混响和节拍器。
- `src/timeline.ts` 管理拍位置、等待判音、变速、休止和循环。
- `src/music.ts` 定义曲库和音高转换，曲谱数据来自 `src/originals.ts`、`src/piano-classics.ts`、`src/miniatures.ts`、`src/ballads.ts`、`src/classics.ts` 和 `src/studies.ts`。`src/main.tsx` 管理播放控制、显示偏好和对话框，`src/instruments.tsx` 渲染进度条、曲谱和虚拟钢琴，`src/library.tsx` 与 `src/score-import.tsx` 组成曲库和导入界面。
- `src/midi-export.ts` 导出标准 MIDI 文件，`src/midi-file.ts` 读取并量化 MIDI，`src/personal.ts` 把导入的曲谱保存到浏览器本地存储。
- `src/styles.css` 负责主题变量和基础布局，`src/studio.css` 负责练习室显示模式和响应式布局，`src/library.css` 负责曲库和导入界面，`src/art.ts` 按曲谱的 `scene` 或曲名选择插画，新曲默认使用草地场景。
