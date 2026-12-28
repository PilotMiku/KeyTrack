// Single-voice piano reductions from the public-domain scans linked in README.md.
export const miniatures = [
  {
    title: '第一号裸体舞曲',
    focus: '萨蒂 · Gymnopédie No. 1',
    scene: 'moonlight',
    bpm: 68,
    beats: 3,
    level: '进阶',
    keyName: 'D 大调',
    // 1888 manuscript, BnF MS-8537 (1), opening theme. Break the accompaniment
    // into a single line in the introduction and under the long held F-sharp.
    bars: [
      '5- 2 ♯4', '2- 6- ♯4', '5- 2 ♯4', '2- 6- ♯4',
      '0 ♯4+ 6+', '5+ ♯4+ ♯1+', '7 ♯1+ 2+', '6:3',
      '♯4:3', '2- 6- ♯4', '5- 2 ♯4', '2- 6- ♯4',
      '0 ♯4+ 6+', '5+ ♯4+ ♯1+', '7 ♯1+ 2+', '6:3',
      '♯1+:3', '♯4+:3', '3:3', '0:3',
    ],
  },
  {
    title: 'G 大调小步舞曲',
    focus: '佩措尔德 · BWV Anh. 114',
    scene: 'meadow',
    bpm: 92,
    beats: 3,
    level: '进阶',
    keyName: 'C 大调',
    // Bach-Gesellschaft XLIII/2, 1894, p.26. Upper line transposed down a fifth.
    // Both sections, without the repeats, ornaments or lower notes of the final chord.
    bars: [
      '5 1:0.5 2:0.5 3:0.5 4:0.5', '5 1 1',
      '6 4:0.5 5:0.5 6:0.5 7:0.5', '1+ 1 1',
      '4 5:0.5 4:0.5 3:0.5 2:0.5', '3 4:0.5 3:0.5 2:0.5 1:0.5',
      '7- 1:0.5 2:0.5 3:0.5 1:0.5', '2:3',
      '5 1:0.5 2:0.5 3:0.5 4:0.5', '5 1 1',
      '6 4:0.5 5:0.5 6:0.5 7:0.5', '1+ 1 1',
      '4 5:0.5 4:0.5 3:0.5 2:0.5', '2 3:0.5 2:0.5 1:0.5 7-:0.5',
      '1 2:0.5 1:0.5 7-:0.5 6-:0.5', '1:3',
      '3+ 1+:0.5 2+:0.5 3+:0.5 1+:0.5', '2+ 5:0.5 6:0.5 7:0.5 5:0.5',
      '1+ 6:0.5 7:0.5 1+:0.5 5:0.5', '♯4 3:0.5 ♯4:0.5 2',
      '2:0.5 3:0.5 ♯4:0.5 5:0.5 6:0.5 7:0.5', '1+ 7 6',
      '7 2 ♯4', '5:3',
      '5 1:0.5 7-:0.5 1', '6 1:0.5 7-:0.5 1',
      '5 4 3', '2:0.5 1:0.5 7-:0.5 1:0.5 2',
      '5-:0.5 6-:0.5 7-:0.5 1:0.5 2:0.5 3:0.5', '4 3 2',
      '3:0.5 5:0.5 1 7-', '1:3',
    ],
  },
] as const
