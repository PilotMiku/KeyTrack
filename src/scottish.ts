// Auld Lang Syne, J. T. Surenne, The Songs of Scotland, vol. II,
// Wood & Co., pp. 36–37, National Library of Scotland copy.
// https://s9.imslp.org/files/imglnks/usimg/7/7b/IMSLP319200-PMLP202395-songsofscotlanv21849ingl_bw.pdf#page=48
// Verse and refrain, vocal line only. Transpose F to C, double the written
// values (2/4 to 4/4) and pad the pickup with three beats of silence.
export const scottish = {
  title: '友谊地久天长',
  focus: '苏格兰民歌 · 弱起',
  scene: 'meadow',
  bpm: 96,
  beats: 4,
  level: '入门',
  keyName: 'C 大调',
  bars: [
    '0:3 5-',
    '1:1.5 1:0.5 1 3',
    '2:1.5 1:0.5 2 3',
    '1:1.5 1:0.5 3 5',
    '6:3 1+',
    '5:1.5 3:0.5 3 1',
    '2:1.5 1:0.5 2 3',
    '1:1.5 6-:0.5 6- 5-',
    '1:3 6',
    '5:0.5 3:1.5 3 1',
    '2:1.5 1:0.5 2 3',
    '5:0.5 3:1.5 3 5',
    '6:3 1+',
    '5:1.5 3:0.5 3 1',
    '2:1.5 1:0.5 2 3',
    '1:0.5 6-:1.5 6- 5-',
    '1:3 0',
  ],
} as const
