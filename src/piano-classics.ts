// Ludwig van Beethoven, Für Elise, WoO 59. Breitkopf & Härtel, 1888,
// Ludwig van Beethovens Werke, series 25, no. 298, p. 354, plate B.298.
// https://ks15.imslp.org/files/imglnks/usimg/0/04/IMSLP318757-PMLP14377-Beethoven,_Ludwig_van-Werke_Breitkopf_Kalmus_Band_32_B298_WoO_59_scan.pdf#page=1
// Right hand through the first return, one octave down to fit C3–B5.
// Double all written values (3/8 to 3/4). Pad the pickup, skip repeats
// and close on the A of the first ending instead of starting the next section.
const refrain = [
  '3:0.5 ♯2:0.5 3:0.5 7-:0.5 2:0.5 1:0.5',
  '6- 0:0.5 1-:0.5 3-:0.5 6-:0.5',
  '7- 0:0.5 3-:0.5 ♯5-:0.5 7-:0.5',
  '1 0:0.5 3-:0.5 3:0.5 ♯2:0.5',
  '3:0.5 ♯2:0.5 3:0.5 7-:0.5 2:0.5 1:0.5',
  '6- 0:0.5 1-:0.5 3-:0.5 6-:0.5',
  '7- 0:0.5 3-:0.5 1:0.5 7-:0.5',
]

export const pianoClassics: {
  title: string
  bpm: number
  beats: number
  bars: string[]
  focus: string
  keyName: string
  level: '入门' | '进阶'
}[] = [
  {
    title: '致爱丽丝',
    bpm: 120,
    beats: 3,
    focus: '贝多芬 · 回旋主题',
    keyName: 'A 小调',
    level: '进阶',
    bars: [
      '0:2 3:0.5 ♯2:0.5',
      ...refrain,
      '6- 0:0.5 7-:0.5 1:0.5 2:0.5',
      '3:1.5 5-:0.5 4:0.5 3:0.5',
      '2:1.5 4-:0.5 3:0.5 2:0.5',
      '1:1.5 3-:0.5 2:0.5 1:0.5',
      '7- 0:0.5 3-:0.5 3:0.5 0:0.5',
      '0:0.5 3:0.5 3+:0.5 0 ♯2:0.5',
      '3 0:0.5 ♯2:0.5 3:0.5 ♯2:0.5',
      ...refrain,
      '6-:2 0',
    ],
  },
  // Johannes Brahms, Wiegenlied, Op. 49 no. 4. Sämtliche Werke, vol. 24,
  // ed. Eusebius Mandyczewski, Breitkopf & Härtel, 1926–27, p. 73, plate J.B. 148.
  // https://ks15.imslp.org/files/imglnks/usimg/a/a0/IMSLP81910-PMLP22223-Brahms_Werke_Band_24_Breitkopf_JB_148_Op_49_filter.pdf#page=10
  // Vocal line once, E-flat major to C major. Keep the pickup and omit
  // the piano introduction, accompaniment and grace notes. Pad the final rest.
  {
    title: '摇篮曲',
    bpm: 80,
    beats: 3,
    focus: '勃拉姆斯 · 弱起与附点',
    keyName: 'C 大调',
    level: '入门',
    bars: [
      '0:2 3:0.5 3:0.5',
      '5:1.5 3:0.5 3',
      '5 0 3:0.5 5:0.5',
      '1+ 7:1.5 6:0.5',
      '6 5 2:0.5 3:0.5',
      '4 2 2:0.5 3:0.5',
      '4 0 2:0.5 4:0.5',
      '7:0.5 6:0.5 5 7',
      '1+ 0 1:0.5 1:0.5',
      '1+:2 6:0.5 4:0.5',
      '5:2 3:0.5 1:0.5',
      '4 5 6',
      '5:2 1:0.5 1:0.5',
      '1+:2 6:0.5 4:0.5',
      '5:2 3:0.5 1:0.5',
      '4 3 2',
      '1:2 0',
    ],
  },
]
