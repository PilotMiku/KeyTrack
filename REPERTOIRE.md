# 曲库与个人曲谱

点顶部「曲库」选曲。「流行」和「纯音乐」按风格筛选，采用公版乐谱的曲子也能在「经典」中找到。每首曲子只计一次。输入作曲家、曲名、风格、调性或速度均可搜索。

## 练习建议

- 从《柠檬汽水摊》开始练二拍子，或选择《等邮差的窗台》练抒情长句。练切分节奏可以试试《左转第三道灯》。
- 喜欢安静的纯钢琴旋律可以试试《钟楼背面的夜》或《第一号裸体舞曲》。先打开「等待跟弹」，熟悉键位后再用「下落挑战」练节奏。
- 《山坳里的白石桥》《彩排的星期四》《云梯尽头的岛》和前面四首原创曲谱均在 `src/originals.ts` 中。它们使用独立创作的单声部旋律。

## 导入自己的乐谱

打开「曲库 → 导入曲谱」，粘贴数字简谱，或选取 UTF-8 编码的 `.txt` 简谱、`.mid` 或 `.midi` 文件。核对曲名、速度、拍号及简谱后选择「保存并打开」。通过「曲库 → 我的」重新打开或移除。文件在浏览器内处理，曲谱保存在当前站点的本地存储中。清除站点数据会清除这些曲谱，请保留源文件。

每小节写一行或用 `|` 分隔。音符之间用空格，默认 1 拍，时值以半拍为单位。例如一段 4/4 拍的两小节练习如下。

```text
1 2:0.5 3:0.5 5 0 | 6 5 1+:2
```

- 键位始终以 1 = C 为准，0 休止，`1+` 高音，`5-` 低音，`#4` 升音。音域为 C3–B5。
- 最多 256 小节，速度 30–240 BPM，固定 2/4、3/4 或 4/4 拍。
- MIDI 文件最大 2 MiB，支持标准格式 0、1 和 PPQ 时基。导入器合并轨道，忽略打击乐通道，采用第一个速度。每个半拍内起奏的音符保留最高音，重叠处截断，跨小节长音拆为分段按键。必要时整体移八度。多轨伴奏可能会混入旋律，建议使用单旋律文件。

## 下载 MIDI

播放条右侧的「MIDI」按钮会把当前曲谱下载为 `.mid` 文件（标准 MIDI 文件 Format 0，480 PPQ），包含曲名、速度、拍号、钢琴音色与单声部旋律，休止保留为时间间隔。文件可在音序器、打谱或电钢琴软件中打开，也能通过「导入曲谱」再次读回，方便备份「我的」曲谱或换设备使用。

## 新增公版谱源

所有经典曲目均为单声部练习版，只取乐谱中的部分声部或段落。

- 《友谊地久天长》取自 J. T. Surenne 编配的 [《The Songs of Scotland》第二卷，第 36–37 页](https://s9.imslp.org/files/imglnks/usimg/7/7b/IMSLP319200-PMLP202395-songsofscotlanv21849ingl_bw.pdf#page=48)（Wood & Co.，苏格兰国家图书馆藏 19 世纪印本）。取主歌和副歌的声乐旋律，从 F 大调移到 C 大调，将 2/4 等比放大至 4/4，开头留三拍休止。
- 《送别（原曲）》取自约翰斯·霍普金斯大学 [Levy 129.038 馆藏](https://levysheetmusic.mse.jhu.edu/collection/129/038)的 [J. P. Ordway 1868 年原谱](https://levysheetmusic.mse.jhu.edu/sites/default/files/collection-pdfs/levy-129-038.pdf#page=2)第 3–4 页，取一段声乐旋律，从降 E 大调移到 C 大调。[厦门大学介绍了《送别》与该旋律的关系](https://alumni.xmu.edu.cn/xyzh2023/info/1020/3545.htm)。
- 贝多芬《致爱丽丝》取自 [1888 年 Breitkopf & Härtel 版，第 354 页](https://ks15.imslp.org/files/imglnks/usimg/0/04/IMSLP318757-PMLP14377-Beethoven,_Ludwig_van-Werke_Breitkopf_Kalmus_Band_32_B298_WoO_59_scan.pdf#page=1)，右手旋律至首次回归，降八度，3/8 等比放大至 3/4，省略反复。
- 勃拉姆斯《摇篮曲》取自 [1926–27 年《全集》第 24 卷，第 73 页](https://ks15.imslp.org/files/imglnks/usimg/a/a0/IMSLP81910-PMLP22223-Brahms_Werke_Band_24_Breitkopf_JB_148_Op_49_filter.pdf#page=10)，声乐旋律由降 E 大调移至 C 大调，保留弱起，省略伴奏与装饰音。
- 萨蒂《第一号裸体舞曲》取自[法国国家图书馆 1888 年手稿 MS-8537](https://gallica.bnf.fr/ark:/12148/btv1b52000852z)的[扫描件第 9 页](https://ks15.imslp.org/files/imglnks/usimg/9/92/IMSLP02364-TroisGymnopediesMSS.pdf#page=9)。选取开头主题，在引子和延长音期间将伴奏拆成单音，结尾留一个小节休止。
- 佩措尔德《G 大调小步舞曲》取自 [1894 年版，第 26 页](https://commons.wikimedia.org/wiki/File:IMSLP532968-PMLP357193-Pezold-BWV114a.pdf)，取上声部两段，从 G 大调降五度至 C 大调，略去装饰音与反复。
