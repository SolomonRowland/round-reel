// Background music. The built-in tracks are not recordings: each one is a recipe (tempo, key,
// chords, drum patterns, a bass line, riffs and a running order) that this file turns into sound on
// the device. That keeps the app free of music files and of licensing questions.
//
// Every track is drums and bass first, with guitars, horns or synths on top. A track is a loop of
// about a minute that starts and ends in full flow, so it can go round under a long video without a
// gap, a restart or a fade: every note, echo and reverb tail that runs past the end carries on at
// the start.

export const SR = 48000;
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };

/* ------------------------------------------------------------------------------------------------
 * The tracks.
 *
 * key     the home note of the bass, as a MIDI number.     prog   one chord per bar, as scale steps.
 * form    the running order. Each entry is one pass of the chords and lists the parts that play in
 *         it, by their tag letter. A leading > puts a rising sweep in front of that section.
 * parts   drums:  { tag, hit, pat }     pat is 16 steps to the bar, bars split by |.
 *                 X loud, x normal, g ghost, r R q a roll of 2, 3 or 4 hits inside the step.
 *         bass:   { tag, bass, line }   16 notes to the bar, counted in scale steps up from the chord's
 *                 root (0 root, 4 fifth, 7 octave). A dot is a rest, a dash holds, ~ slides into the note.
 *         chords: { tag, comp, rhythm } the bar's chord, played on the steps marked in the rhythm.
 *         riffs:  { tag, lead, line }   a tune, counted in scale steps up from the home note.
 *         arps:   { tag, arp, rhythm }  the chord's notes one at a time, in the given order.
 *         pads:   { tag, pad }          the chord held for the whole bar.
 * ---------------------------------------------------------------------------------------------- */
export const TRACKS = [
  {
    id: 'fairway', name: 'Fairway Groove', mood: 'Head nod hip hop, heavy kick and bass', bpm: 88, swing: 0.26, key: 29, scale: 'minor', prog: [0, 5, 3, 4], kit: 'boom',
    form: ['KSHBC', 'KSHBCG', 'KSHOBCGL', 'KHBGP', 'KSHOBCLP', 'KSHOBCGLP'],
    fill: [['s', 13, 0.45], ['s', 15, 0.7]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X.....x...X.....|X..x......X..x..', gain: 1 },
      { tag: 'S', hit: 's', pat: '....X.......X...|....X..g....X...', gain: 0.8, rev: 0.12 },
      { tag: 'S', hit: 'c', pat: '....x.......x...', gain: 0.3, rev: 0.2 },
      { tag: 'H', hit: 'h', pat: 'X.x.X.x.X.x.X.x.', gain: 0.38, pan: 0.25 },
      { tag: 'O', hit: 'o', pat: '................|..............x.', gain: 0.33, pan: 0.25 },
      { tag: 'P', hit: 'a', pat: 'x.xgx.xgx.xgx.xg', gain: 0.25, pan: -0.35 },
      { tag: 'B', bass: 'finger', line: '0 - - . . . 0 - . . 4 - . 7 - .|0 - . 0 . . . 2 - - . . 4 - 6 -', gain: 0.74 },
      { tag: 'C', comp: 'stab', rhythm: 'X.....x...x.....', tones: [0, 2, 4, 6], win: 53, len: 2.6, gain: 0.24, spread: 0.5, rev: 0.25, duck: 0.3 },
      { tag: 'G', lead: 'mute', line: '. . 7 . 6 . 4 . . . 7 . 6 4 . .|. . 4 . 6 . 7 . 9 . 7 . 6 . 4 .', oct: 36, gain: 0.58, pan: -0.3, dly: 0.25 },
      { tag: 'L', lead: 'pluck', line: '7 - . . . . 6 - 4 - . . . . . .|. . . . 4 - 6 - 7 - 9 - 7 - - -', oct: 48, gain: 0.38, pan: 0.3, dly: 0.4, rev: 0.3 },
    ],
  },
  {
    id: 'bounce', name: 'Back Nine Bounce', mood: 'Funk: slap bass, wah guitar and horns', bpm: 108, swing: 0.08, key: 28, scale: 'dorian', prog: [0, 0, 3, 4], kit: 'funk',
    form: ['KSHBG', 'KSHBGC', 'KSHOTBGCL', 'KSHTBGCLN', 'KHWNB', 'KSHOBGCR', 'KSHOTBGCLN', 'KSHOTBGCRNW'],
    fill: [['s', 12, 0.5], ['s', 13, 0.6], ['s', 14, 0.75], ['s', 15, 0.9]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X..x......X..x..|X..x....x.X.....', gain: 1 },
      { tag: 'S', hit: 's', pat: '....X..g.g..X...|....X..g.g..X..g', gain: 0.8, rev: 0.1 },
      { tag: 'H', hit: 'h', pat: 'XxxxXxxxXxxxXxxx', gain: 0.3, pan: 0.3 },
      { tag: 'O', hit: 'o', pat: '................|..............x.', gain: 0.3, pan: 0.3 },
      { tag: 'T', hit: 't', pat: '..x...x...x...x.', gain: 0.25, pan: -0.4 },
      { tag: 'N', hit: 'n', pat: '...x..x....x..x.', gain: 0.32, pan: -0.5, rev: 0.15 },
      { tag: 'N', hit: 'm', pat: '......x.......x.|.x....x.......x.', gain: 0.34, pan: -0.3, rev: 0.15 },
      { tag: 'W', hit: 'b', pat: 'x...x...x...x...', gain: 0.2, pan: 0.45 },
      { tag: 'B', bass: 'slap', line: '0 - . 0 7 . 0 . . 0 6 7 . . 4 6|0 - . 0 7 . 0 . . 7 . 6 . 4 3 4', gain: 0.7 },
      { tag: 'G', comp: 'wah', rhythm: 'g.Xg.gX.g.Xg.gX.', tones: [2, 4, 6], win: 59, gain: 0.54, pan: -0.4 },
      { tag: 'C', comp: 'stab', rhythm: '................|..........X..X..', tones: [0, 2, 4, 6], win: 60, len: 1.3, gain: 0.32, spread: 0.6, rev: 0.25 },
      { tag: 'L', lead: 'clav', line: '7 . 7 6 . 4 . 6 . 7 . . 4 6 7 .|9 . 7 . 6 4 . 2 . 4 . 6 7 . . .|7 . 7 5 . 3 . 5 . 7 . . 3 5 7 .|8 . 6 . 4 3 . 4 . 6 . 8 6 . . .', oct: 24, gain: 0.54, pan: 0.35, dly: 0.15 },
      { tag: 'R', lead: 'brass', line: '4 - - - . . 6 - 7 - - - . . . .|9 - - - 7 - 6 - 4 - - - - - . .|4 - - - . . 5 - 7 - - - . . . .|8 - - - 7 - 6 - 4 - - - - - . .', oct: 36, gain: 0.42, pan: 0.2, rev: 0.3 },
    ],
  },
  {
    id: 'shadows', name: 'Long Shadows', mood: 'Dark trap: booming 808s and rolling hats', bpm: 70, key: 28, scale: 'minor', prog: [0, 0, 5, 4], kit: 'trap',
    form: ['KSHBDA', 'KSHORBDA', '>HDAE', 'KSHORBDAE', 'KSHORBD'],
    fill: [['s', 13, 0.5], ['s', 14, 0.7], ['s', 14.5, 0.8], ['s', 15, 0.9], ['s', 15.5, 1]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X.....x...x.....|X..x......x...x.', gain: 1 },
      { tag: 'S', hit: 's', pat: '........X.......|........X.......|........X.......|........X.....g.', gain: 0.72, rev: 0.2 },
      { tag: 'S', hit: 'c', pat: '........X.......', gain: 0.5, rev: 0.25 },
      { tag: 'H', hit: 'h', pat: 'xxxxxxrxxxxxxxRx|xxxxrxxxxxxqxxxx|xxxxxxrxxxRxxxxx|xxrxxxxxxxxxqxRx', gain: 0.3, pan: 0.2 },
      { tag: 'O', hit: 'o', pat: '..........x.....|................', gain: 0.28, pan: 0.2 },
      { tag: 'R', hit: 'r', pat: '...x......x..x..|.x.....x........', gain: 0.28, pan: -0.4, rev: 0.3 },
      { tag: 'B', bass: 'sub808', line: '0 - - - - . 0 - - . 0 - - - - .|0 - . 0 - - - - . . 0 - - . ~4 -', gain: 0.8 },
      { tag: 'D', pad: 'dark', tones: [0, 2, 4], win: 52, gain: 0.16, spread: 0.7, rev: 0.4, duck: 0.35 },
      { tag: 'A', lead: 'bell', line: '4 . . 7 . . 6 . 4 . . . . . 2 .|4 . . 7 . . 6 . 9 . . . 7 . . .|5 . . 7 . . 5 . 4 . . . . . 2 .|4 . . 6 . . 4 . 1 . . . . . . .', oct: 36, gain: 0.43, pan: -0.15, dly: 0.45, rev: 0.4 },
      { tag: 'E', lead: 'pluck', line: '4 . . 7 . . 6 . 4 . . . . . 2 .|4 . . 7 . . 6 . 9 . . . 7 . . .|5 . . 7 . . 5 . 4 . . . . . 2 .|4 . . 6 . . 4 . 1 . . . . . . .', oct: 48, gain: 0.21, pan: 0.3, dly: 0.5, rev: 0.4 },
    ],
  },
  {
    id: 'driver', name: 'Sunday Driver', mood: 'House: four on the floor and a pumping bass', bpm: 122, key: 33, scale: 'minor', prog: [0, 5, 2, 6], kit: 'house',
    form: ['KCOHBS', 'KCOHBSD', 'KCOHPBSDA', 'KCOHPNBSDL', '>OHPDA', 'KCOHPNBSDAL', 'KCOHPNBSDL', 'KCOHNBSA'],
    fill: [['c', 12, 0.5], ['c', 13, 0.6], ['c', 14, 0.75], ['c', 15, 0.9]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X...X...X...X...', gain: 1 },
      { tag: 'C', hit: 'c', pat: '....X.......X...', gain: 0.6, rev: 0.22 },
      { tag: 'O', hit: 'o', pat: '..x...x...x...x.', gain: 0.34, pan: 0.2 },
      { tag: 'H', hit: 'h', pat: 'xg.xxg.xxg.xxg.x', gain: 0.2, pan: 0.3 },
      { tag: 'P', hit: 'a', pat: 'gxgxgxgxgxgxgxgx', gain: 0.21, pan: -0.4 },
      { tag: 'N', hit: 'r', pat: '...x..x....x..x.|..x...x..x....x.', gain: 0.24, pan: -0.3, rev: 0.3 },
      { tag: 'B', bass: 'synth', line: '. . 0 - . . 0 - . . 0 - . 0 7 -|. . 0 - . . 0 - . 7 0 - . . 4 -', gain: 0.7, duck: 0.5 },
      { tag: 'S', comp: 'organ', rhythm: 'X..x..x...x..x..', tones: [0, 2, 4, 6], win: 57, len: 1.2, gain: 0.24, spread: 0.6, rev: 0.25, duck: 0.6 },
      { tag: 'D', pad: 'pad', tones: [0, 2, 4, 6], win: 60, gain: 0.14, spread: 0.8, rev: 0.3, duck: 0.85 },
      { tag: 'A', arp: 'pluck', rhythm: 'x.xx.xx.x.xx.xx.', order: [0, 2, 1, 3, 2, 1], tones: [0, 2, 4, 7], win: 69, len: 1, gain: 0.27, dly: 0.35, rev: 0.2, duck: 0.4 },
      { tag: 'L', lead: 'pluck', line: '4 - - . 2 - . 4 - - . . 7 - 6 -|4 - - - . . . . . . 2 - 4 - 6 -', oct: 48, gain: 0.32, pan: 0.2, dly: 0.45, rev: 0.3, duck: 0.3 },
    ],
  },
  {
    id: 'golden', name: 'Golden Hour', mood: 'Retro synth drive with a big snare', bpm: 100, key: 26, scale: 'minor', prog: [0, 5, 2, 6], kit: 'wave',
    form: ['KSHBA', 'KSHBAD', 'KSHIBADL', 'KSHIBADL', '>HAD', 'KSHIBADL', 'KSHIBAD'],
    fill: [['f', 12, 0.8], ['f', 13, 0.7], ['g', 14, 0.85], ['g', 15, 0.8]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X.......X.....x.|X.......X.x.....', gain: 1 },
      { tag: 'S', hit: 's', pat: '....X.......X...', gain: 0.85, rev: 0.3 },
      { tag: 'H', hit: 'h', pat: 'X.x.X.x.X.x.X.x.', gain: 0.3, pan: 0.25 },
      { tag: 'I', hit: 'h', pat: '.g.g.g.g.g.g.g.g', gain: 0.25, pan: 0.25 },
      { tag: 'B', bass: 'wave', line: '0 . 0 . 0 . 7 . 0 . 0 . 0 . 7 .', oct: 12, gain: 0.66, duck: 0.35 },
      { tag: 'A', arp: 'pluck', rhythm: 'xxxxxxxxxxxxxxxx', order: [0, 1, 2, 3, 2, 1], tones: [0, 2, 4, 7], win: 62, len: 0.9, gain: 0.24, dly: 0.3, rev: 0.2, duck: 0.3 },
      { tag: 'D', pad: 'pad', tones: [0, 2, 4, 7], win: 57, gain: 0.14, spread: 0.85, rev: 0.35, duck: 0.4 },
      { tag: 'L', lead: 'saw', line: '4 - - - - - 2 - 4 - - - 7 - - -|5 - - - - - 4 - 2 - - - - - 0 -|2 - - - - - 4 - 7 - - - 9 - - -|8 - - - - - 6 - 8 - - - - - - -', oct: 48, gain: 0.32, dly: 0.3, rev: 0.35 },
    ],
  },
  {
    id: 'turn', name: 'The Turn', mood: 'West coast bounce: deep bass and a high synth lead', bpm: 92, swing: 0.14, key: 31, scale: 'minor', prog: [0, 0, 3, 4], kit: 'west',
    form: ['KSHBGD', 'KSHOBGDL', 'KSHOPBGDL', 'KSHBGP', 'KSHOPBGDLC', 'KSHOPBGDC'],
    fill: [['s', 14, 0.5], ['s', 15, 0.75]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X..x....x.X.....|X..x....x.X..x..', gain: 1 },
      { tag: 'S', hit: 's', pat: '....X.......X...', gain: 0.7, rev: 0.12 },
      { tag: 'S', hit: 'c', pat: '....X.......X...', gain: 0.42, rev: 0.22 },
      { tag: 'H', hit: 'h', pat: 'X.x.X.x.X.x.X.x.', gain: 0.34, pan: 0.25 },
      { tag: 'O', hit: 'o', pat: '..............x.', gain: 0.28, pan: 0.25 },
      { tag: 'P', hit: 'a', pat: 'gxgxgxgxgxgxgxgx', gain: 0.21, pan: -0.4 },
      { tag: 'B', bass: 'moog', line: '0 - - 0 . . 7 - 0 - . 6 ~7 - . 4|0 - - 0 . . 7 - 0 - 3 - 4 - 6 -', gain: 0.74 },
      { tag: 'G', lead: 'mute', line: '. . 4 . . 7 . . 4 . . 6 . 4 . .|. . 4 . . 7 . 9 . 7 . 6 . 4 . .', oct: 36, gain: 0.53, pan: -0.35, dly: 0.2 },
      { tag: 'D', pad: 'strings', tones: [0, 2, 4, 6], win: 67, gain: 0.11, spread: 0.8, rev: 0.4 },
      { tag: 'L', lead: 'whistle', line: '7 - - - - - - - ~9 - - - 8 - 7 -|6 - - - 4 - - - . . . . 4 - 6 -|7 - - - - - ~9 - 10 - - - 9 - 7 -|8 - - - - - 6 - 4 - - - - - - -', oct: 48, gain: 0.27, pan: 0.1, dly: 0.3, rev: 0.35 },
      { tag: 'C', comp: 'stab', rhythm: '......x.........|..........x.....', tones: [0, 2, 4, 6], win: 58, len: 1.5, gain: 0.22, spread: 0.6, rev: 0.3 },
    ],
  },
  {
    id: 'clubhouse', name: 'Grip It and Rip It', mood: 'Driving guitars, live drums and a twangy lead', bpm: 132, key: 28, scale: 'minor', prog: [0, 2, 6, 3], kit: 'rock',
    form: ['KSHBG', 'KSHBGL', 'KSOTBWL', 'KSOTBWL', 'KSHBG', 'HBL', 'KSOTBWL', 'KSOTBWGL', 'KSHBGL'],
    fill: [['s', 12, 0.6], ['s', 13, 0.7], ['f', 14, 0.9], ['g', 15, 0.9]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X.......X.x.....|X......xX.x.....', gain: 1 },
      { tag: 'S', hit: 's', pat: '....X.......X...', gain: 0.85, rev: 0.18 },
      { tag: 'H', hit: 'h', pat: 'X.x.X.x.X.x.X.x.', gain: 0.34, pan: 0.3 },
      { tag: 'O', hit: 'o', pat: 'X.x.X.x.X.x.X.x.', gain: 0.25, pan: 0.3 },
      { tag: 'T', hit: 't', pat: '..x...x...x...x.', gain: 0.22, pan: -0.4 },
      { tag: 'B', bass: 'finger', line: '0 . 0 . 0 . 0 . 0 . 0 . 0 . 0 .|0 . 0 . 0 . 0 . 0 . 0 . 4 . 6 .', gain: 0.72 },
      { tag: 'G', comp: 'chug', rhythm: 'X.x.x.X.x.x.X.x.', gain: 0.48, pan: -0.35 },
      { tag: 'W', comp: 'power', rhythm: 'X.....X.....X...', len: 5.2, gain: 0.42, pan: -0.3, rev: 0.12 },
      { tag: 'W', comp: 'power', rhythm: 'X.....X.....X...', len: 5.2, gain: 0.32, pan: 0.45, up: 12, rev: 0.12 },
      { tag: 'L', lead: 'twang', line: '4 - 7 - 9 - 7 - 11 - 9 - 7 - 6 -|9 - - - 7 - 6 - 4 - - - 6 - 7 -|8 - 6 - 3 - 6 - 8 - - - 6 - 3 -|7 - - - 5 - 3 - 4 - - - - - - -', oct: 36, gain: 0.48, pan: 0.3, dly: 0.3, rev: 0.3 },
    ],
  },
  {
    id: 'sandsave', name: 'Sand Save', mood: 'Afro house: log drum bass, shakers and congas', bpm: 114, key: 36, scale: 'minor', prog: [0, 3, 5, 4], kit: 'afro',
    form: ['KRABS', 'KRACBSN', 'KRACOBSNM', 'KRACOBSNMD', '>RANMD', 'KRACOBSNML', 'KRACOBSNMDL', 'KRACBSN'],
    fill: [['n', 13, 0.7], ['m', 14, 0.8], ['n', 15, 0.8]],
    parts: [
      { tag: 'K', hit: 'k', pat: 'X...X...X...X...', gain: 0.9 },
      { tag: 'R', hit: 'r', pat: 'x..x..x...x.x...', gain: 0.3, pan: 0.35, rev: 0.25 },
      { tag: 'A', hit: 'a', pat: 'gxXxgxXxgxXxgxXx', gain: 0.28, pan: -0.35 },
      { tag: 'C', hit: 'c', pat: '....X.......X...', gain: 0.42, rev: 0.25 },
      { tag: 'O', hit: 'o', pat: '..x...x...x...x.', gain: 0.25, pan: 0.2 },
      { tag: 'N', hit: 'n', pat: '..x..x....x..x..', gain: 0.34, pan: -0.5, rev: 0.2 },
      { tag: 'N', hit: 'm', pat: '.......x.......x', gain: 0.36, pan: -0.25, rev: 0.2 },
      { tag: 'B', bass: 'log', line: '0 . . 0 . . 7 . . 0 . . 3 . 4 .|0 . . 0 . . 7 . 6 . . 4 . . ~7 .', gain: 0.74, duck: 0.3 },
      { tag: 'S', comp: 'organ', rhythm: '..x..x....x..x..', tones: [0, 2, 4, 6], win: 60, len: 1.1, gain: 0.21, spread: 0.6, rev: 0.25, duck: 0.4 },
      { tag: 'M', lead: 'mallet', line: '7 . 9 . 7 . 6 . 4 . . . 6 . 7 .|9 . 7 . 6 . 4 . 2 . . . . . . .', oct: 36, gain: 0.48, pan: 0.3, dly: 0.3, rev: 0.25 },
      { tag: 'D', pad: 'pad', tones: [0, 2, 4, 6], win: 60, gain: 0.11, spread: 0.8, rev: 0.35, duck: 0.6 },
      { tag: 'L', lead: 'pluck', line: '7 . 9 . 7 . 6 . 4 . . . 6 . 7 .|9 . 7 . 6 . 4 . 2 . . . . . . .', oct: 48, gain: 0.21, pan: -0.3, dly: 0.4, rev: 0.3 },
    ],
  },
];

/* ------------------------------------------------------------------------------------------------
 * Sound tools
 * ---------------------------------------------------------------------------------------------- */
const noiseMaker = (seed) => { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; }; };
const norm = (o, peak = 1) => { let m = 0; for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i])); if (m) { const k = peak / m; for (let i = 0; i < o.length; i++) o[i] *= k; } return o; };
const tail = (o, ms = 4) => { const n = Math.min(o.length, Math.round((ms / 1000) * SR)); for (let i = 0; i < n; i++) o[o.length - 1 - i] *= i / n; return o; };
const white = (n, seed) => { const o = new Float32Array(n), r = noiseMaker(seed); for (let i = 0; i < n; i++) o[i] = r(); return o; };

/** A filter that stays steady at any setting. mode 0 keeps the lows, 1 a band, 2 the highs. fc may change over time. */
function filt(x, mode, fc, q = 0.707) {
  const moving = typeof fc === 'function', k = 1 / q; let ic1 = 0, ic2 = 0, a1 = 0, a2 = 0, a3 = 0;
  const set = (f) => { const g = Math.tan((Math.PI * Math.max(20, Math.min(f, SR * 0.45))) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
  if (!moving) set(fc);
  for (let i = 0; i < x.length; i++) {
    if (moving && (i & 31) === 0) set(fc(i / SR));
    const v3 = x[i] - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    x[i] = mode === 0 ? v2 : mode === 1 ? k * v1 : x[i] - k * v1 - v2;
  }
  return x;
}
/** Rounds off the corner of a sawtooth so high notes do not ring with false tones. */
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };

/* ---------- drums: each sound is made once, then placed wherever the pattern says ---------- */
function mkKick({ f = 48, sweep = 110, rate = 38, dec = 9, drive = 1.8, click = 0.25, len = 0.42 }) {
  const n = Math.round(len * SR), o = new Float32Array(n), r = noiseMaker(3); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += (TAU * (f + sweep * Math.exp(-t * rate))) / SR;
    o[i] = (Math.tanh(Math.sin(ph) * drive * Math.exp(-t * dec)) / Math.tanh(drive)) * Math.min(1, t / 0.001) + r() * click * Math.exp(-t * 450);
  }
  return norm(tail(o));
}
function mkSnare({ tone = 190, body = 0.55, tdec = 24, lo = 900, hi = 9500, ndec = 17, drive = 1.6, len = 0.27, gate = 0, seed = 5 }) {
  const n = Math.round(len * SR), nz = filt(filt(white(n, seed), 2, lo, 0.7), 0, hi, 0.7), o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += (TAU * tone * (1 + 0.45 * Math.exp(-t * 55))) / SR;
    const cut = gate && t > gate ? Math.max(0, 1 - (t - gate) / 0.03) : 1; // a gated snare stops dead instead of fading
    o[i] = Math.tanh((nz[i] * Math.exp(-t * ndec) * 0.9 + Math.sin(ph) * body * Math.exp(-t * tdec)) * drive * Math.min(1, t / 0.0007)) * cut;
  }
  return norm(tail(o));
}
function mkClap({ fc = 1250, q = 1.4, dec = 24, len = 0.3, seed = 9 }) {
  const n = Math.round(len * SR), o = filt(white(n, seed), 1, fc, q), air = filt(white(n, seed + 1), 2, 5000, 0.7);
  for (let i = 0; i < n; i++) {
    const t = i / SR; let e = t >= 0.03 ? 0.85 * Math.exp(-(t - 0.03) * dec) : 0;
    for (const t0 of [0, 0.011, 0.021]) if (t >= t0 && t < t0 + 0.012) e = Math.max(e, Math.exp(-(t - t0) * 160)); // three hands, a moment apart
    o[i] = Math.tanh((o[i] * 3 + air[i] * 0.5) * e);
  }
  return norm(tail(o));
}
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800]; // six square waves that do not line up: the classic drum machine cymbal
function mkHat({ dec = 80, len = 0.09, hp = 7000, pitch = 1.6, metal = 0.55, seed = 21, attack = 0.0005 }) {
  const n = Math.round(len * SR), o = new Float32Array(n), r = noiseMaker(seed);
  for (let i = 0; i < n; i++) { const t = i / SR; let m = 0; for (const f of METAL) m += (t * f * pitch) % 1 < 0.5 ? 1 : -1; o[i] = (m / 6) * metal + r() * (1 - metal); }
  filt(filt(o, 2, hp, 0.9), 2, hp * 0.7, 0.7);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= Math.exp(-t * dec) * Math.min(1, t / attack); }
  return norm(tail(o));
}
function mkShaker({ fc = 6500, dec = 40, len = 0.12, seed = 31 }) {
  const n = Math.round(len * SR), o = filt(white(n, seed), 1, fc, 0.8);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= Math.min(1, t / 0.012) * Math.exp(-Math.max(0, t - 0.012) * dec); }
  return norm(tail(o));
}
function mkTamb() {
  const n = Math.round(0.2 * SR), o = mkHat({ dec: 26, len: 0.2, hp: 8500, pitch: 2.3, metal: 0.7, seed: 41 });
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= 0.6 + 0.4 * Math.abs(Math.sin(TAU * 38 * t)); } // the jingles rattle
  return norm(o);
}
function mkRim() {
  const n = Math.round(0.09 * SR), o = new Float32Array(n), r = noiseMaker(51);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = Math.tanh((Math.sin(TAU * 1720 * t) * Math.exp(-t * 60) + Math.sin(TAU * 430 * t) * 0.6 * Math.exp(-t * 45) + r() * 0.4 * Math.exp(-t * 600)) * 2); }
  return norm(tail(o));
}
function mkBell808() { // a cowbell
  const n = Math.round(0.4 * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] = ((t * 540) % 1 < 0.5 ? 1 : -1) + ((t * 800) % 1 < 0.5 ? 1 : -1); }
  filt(o, 1, 1900, 1.1);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= (0.6 * Math.exp(-t * 55) + 0.4 * Math.exp(-t * 9)) * Math.min(1, t / 0.0006); }
  return norm(tail(o));
}
function mkConga(f) {
  const n = Math.round(0.26 * SR), o = new Float32Array(n), slap = filt(white(n, 61 + f), 1, 1900, 1.2); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += (TAU * f * (1 + 0.22 * Math.exp(-t * 50))) / SR; o[i] = Math.sin(ph) * Math.exp(-t * 15) * Math.min(1, t / 0.001) + slap[i] * 0.9 * Math.exp(-t * 110); }
  return norm(tail(o));
}
function mkTom(f) {
  const n = Math.round(0.36 * SR), o = new Float32Array(n), r = noiseMaker(71); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; ph += (TAU * f * (1 + 0.6 * Math.exp(-t * 18))) / SR; o[i] = Math.tanh(Math.sin(ph) * 1.6 * Math.exp(-t * 9)) * Math.min(1, t / 0.001) + r() * 0.15 * Math.exp(-t * 200); }
  return norm(tail(o));
}
const mkCrash = () => { const o = mkHat({ dec: 2.4, len: 1.7, hp: 4200, pitch: 1.3, metal: 0.5, seed: 81, attack: 0.002 }); return o; };
/** A sweep of noise that climbs into a new section and stops on its first beat. */
function mkRiser(len) {
  const n = Math.round(len * SR), o = filt(white(n, 91), 1, (t) => 350 * (6500 / 350) ** (t / len), 1.6);
  for (let i = 0; i < n; i++) { const t = i / SR; o[i] *= (t / len) ** 2.2; }
  return norm(tail(o, 12));
}
const KITS = {
  boom: { k: () => mkKick({ f: 50, sweep: 120, rate: 34, dec: 9.5, drive: 2.2, click: 0.3 }), s: () => mkSnare({ tone: 185, body: 0.7, lo: 700, ndec: 15, drive: 2 }), c: () => mkClap({}), h: () => mkHat({ dec: 85, pitch: 1.5 }), o: () => mkHat({ dec: 13, len: 0.32, pitch: 1.5 }), a: () => mkShaker({}) },
  funk: { k: () => mkKick({ f: 55, sweep: 130, rate: 45, dec: 12, drive: 1.7, click: 0.35, len: 0.32 }), s: () => mkSnare({ tone: 205, body: 0.5, lo: 1100, ndec: 19, drive: 1.7, len: 0.22 }), h: () => mkHat({ dec: 110, len: 0.06, pitch: 1.8 }), o: () => mkHat({ dec: 14, len: 0.3, pitch: 1.8 }), t: mkTamb, n: () => mkConga(330), m: () => mkConga(215), b: mkBell808 },
  trap: { k: () => mkKick({ f: 46, sweep: 150, rate: 50, dec: 13, drive: 2.4, click: 0.4, len: 0.3 }), s: () => mkSnare({ tone: 215, body: 0.4, lo: 1500, hi: 11000, ndec: 20, drive: 2, len: 0.22 }), c: () => mkClap({ fc: 1400, dec: 20 }), h: () => mkHat({ dec: 120, len: 0.05, pitch: 2, hp: 8000 }), o: () => mkHat({ dec: 9, len: 0.42, pitch: 2, hp: 7500 }), r: mkRim },
  house: { k: () => mkKick({ f: 52, sweep: 160, rate: 48, dec: 8.5, drive: 2, click: 0.35, len: 0.38 }), c: () => mkClap({ fc: 1300, dec: 22 }), h: () => mkHat({ dec: 100, len: 0.06, pitch: 1.9 }), o: () => mkHat({ dec: 16, len: 0.26, pitch: 1.9 }), a: () => mkShaker({ fc: 7000 }), r: mkRim },
  wave: { k: () => mkKick({ f: 52, sweep: 140, rate: 40, dec: 10, drive: 2, click: 0.3 }), s: () => mkSnare({ tone: 180, body: 0.6, lo: 600, hi: 8000, ndec: 7, drive: 2.2, len: 0.3, gate: 0.2 }), h: () => mkHat({ dec: 90, pitch: 1.4, metal: 0.4 }), f: () => mkTom(165), g: () => mkTom(110) },
  west: { k: () => mkKick({ f: 50, sweep: 120, rate: 36, dec: 10, drive: 2, click: 0.28 }), s: () => mkSnare({ tone: 195, body: 0.5, lo: 1000, ndec: 18, drive: 1.8 }), c: () => mkClap({ fc: 1200, dec: 26 }), h: () => mkHat({ dec: 90, pitch: 1.6 }), o: () => mkHat({ dec: 12, len: 0.34, pitch: 1.6 }), a: () => mkShaker({}) },
  rock: { k: () => mkKick({ f: 58, sweep: 110, rate: 42, dec: 11, drive: 1.6, click: 0.45, len: 0.34 }), s: () => mkSnare({ tone: 200, body: 0.65, lo: 500, hi: 9000, ndec: 12, drive: 1.9, len: 0.32 }), h: () => mkHat({ dec: 70, len: 0.09, pitch: 1.3, metal: 0.45 }), o: () => mkHat({ dec: 11, len: 0.36, pitch: 1.3, metal: 0.45 }), t: mkTamb, f: () => mkTom(170), g: () => mkTom(115) },
  afro: { k: () => mkKick({ f: 48, sweep: 110, rate: 42, dec: 9.5, drive: 1.7, click: 0.2, len: 0.36 }), c: () => mkClap({ fc: 1500, dec: 30 }), a: () => mkShaker({ fc: 7200, dec: 46 }), o: () => mkHat({ dec: 15, len: 0.24, pitch: 1.9 }), r: mkRim, n: () => mkConga(345), m: () => mkConga(225) },
};

/* ---------- instruments: each returns one note ---------- */
/**
 * The workhorse synth: saw waves (and an optional square and sine) through a filter that closes as
 * the note goes on. Different settings make it a bass, a pluck, a brass stab, a pad or a lead.
 */
function sub(f, len, p) {
  const rel = p.r ?? 0.06, n = Math.round((len + rel) * SR), o = new Float32Array(n), sine = p.sine ? new Float32Array(n) : null;
  const nv = p.n || 1, ph = [], ratio = [], from = p.from || f, vib = p.vib;
  for (let v = 0; v < nv; v++) { ph.push((v * 0.37 + 0.11) % 1); ratio.push(2 ** (((p.det || 0) * (nv === 1 ? 0 : (v / (nv - 1) - 0.5) * 2)) / 1200)); }
  let sp = 0, pp = 0, up = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR; let fr = f;
    if (from !== f) fr = f * (from / f) ** Math.exp(-t / 0.028); // slide in from the note before
    if (p.punch) fr *= 1 + p.punch * Math.exp(-t * 40);
    if (p.scoop) fr *= 1 - 0.035 * Math.exp(-t * 40);
    if (vib && t > vib.delay) fr *= 1 + vib.depth * Math.sin(TAU * vib.rate * (t - vib.delay)) * Math.min(1, (t - vib.delay) / 0.2);
    let s = 0;
    for (let v = 0; v < nv; v++) { const dt = (fr * ratio[v]) / SR; let q = ph[v] + dt; if (q >= 1) q -= 1; ph[v] = q; s += 2 * q - 1 - blep(q, dt); }
    s = (s / nv) * (p.saw ?? 1);
    if (p.sq) { pp += fr / SR; if (pp >= 1) pp -= 1; s += (pp < 0.5 ? 1 : -1) * p.sq; }
    if (p.up) { up += (2 * fr) / SR; if (up >= 1) up -= 1; s += (2 * up - 1 - blep(up, (2 * fr) / SR)) * p.up; } // the same note an octave higher: what a phone speaker plays of a bass
    o[i] = s;
    if (sine) { sp += (TAU * fr) / SR; sine[i] = Math.sin(sp); }
  }
  const f0 = p.f0, f1 = p.f1 ?? f0, fdec = p.fdec || 0;
  filt(o, 0, fdec ? (t) => f1 + (f0 - f1) * Math.exp(-t * fdec) : f0, p.q || 0.8);
  const a = p.a ?? 0.004, d = p.d || 0, sus = p.s ?? 1, drive = p.drive || 0, dn = drive ? Math.tanh(drive) : 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR, e = Math.min(1, t / a) * (sus + (1 - sus) * Math.exp(-Math.max(0, t - a) * d)) * (t > len ? Math.max(0, 1 - (t - len) / rel) : 1);
    let s = o[i] + (sine ? sine[i] * p.sine : 0);
    if (drive) s = Math.tanh(s * drive) / dn;
    o[i] = s * e;
  }
  return o;
}
/** A long, booming bass drum that carries a note: the low end of a trap beat, pushed hard so it is heard on a phone. */
function mk808(f, len, from) {
  const rel = 0.09, n = Math.round((len + rel) * SR), o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, fr = from && from !== f ? f * (from / f) ** Math.exp(-t / 0.03) : f * (1 + 1.2 * Math.exp(-t * 45));
    ph += (TAU * fr) / SR;
    o[i] = Math.tanh((Math.sin(ph) + 0.45 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph) + 0.2 * Math.sin(5 * ph)) * 3.4 * (0.55 + 0.45 * Math.exp(-t * 3))) * Math.min(1, t / 0.003) * Math.exp(-t * 0.9) * (t > len ? Math.max(0, 1 - (t - len) / rel) : 1);
  }
  return filt(o, 0, 2600, 0.7);
}
/** The woody, knocking bass of an amapiano record. */
function mkLog(f, len, from) {
  const n = Math.round(Math.min(len + 0.3, 0.8) * SR), o = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, fr = from && from !== f ? f * (from / f) ** Math.exp(-t / 0.035) : f * (1 + 0.9 * Math.exp(-t * 30));
    ph += (TAU * fr) / SR;
    o[i] = Math.tanh(Math.sin(ph + 1.4 * Math.exp(-t * 14) * Math.sin(2 * ph)) * 2.6) * Math.min(1, t / 0.002) * Math.exp(-t * 5.5);
  }
  return filt(tail(o, 20), 0, 2200, 0.7);
}
function mkBell(f) {
  const n = Math.round(2 * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, w = TAU * f * t; o[i] = (Math.sin(w + 2.4 * Math.exp(-t * 7) * Math.sin(3.5 * w)) * Math.exp(-t * 3.2) + 0.3 * Math.sin(2 * w) * Math.exp(-t * 5)) * Math.min(1, t / 0.002); }
  return tail(o, 60);
}
function mkOrgan(f, len) {
  const rel = 0.04, n = Math.round((len + rel) * SR), o = new Float32Array(n), r = noiseMaker(7);
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = TAU * f * t * (1 + 0.0015 * Math.sin(TAU * 5.8 * t));
    const s = Math.sin(w) + 0.7 * Math.sin(2 * w) + 0.45 * Math.sin(3 * w) + 0.25 * Math.sin(4 * w) + 0.12 * Math.sin(6 * w);
    o[i] = Math.tanh((s * 0.5 + r() * 0.25 * Math.exp(-t * 300)) * 1.3) * Math.min(1, t / 0.003) * (t > len ? Math.max(0, 1 - (t - len) / rel) : 1);
  }
  return o;
}
function mkMallet(f) {
  const n = Math.round(0.9 * SR), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, w = TAU * f * t; o[i] = (Math.sin(w) * Math.exp(-t * 7) + 0.35 * Math.sin(4 * w) * Math.exp(-t * 26) + 0.15 * Math.sin(10 * w) * Math.exp(-t * 60)) * Math.min(1, t / 0.0015); }
  return tail(o, 30);
}
/** A plucked string: a burst of noise going round a short loop that loses a little each time, as a real string does. */
function string(f, secs, bright, damp, seed) {
  // the averaging that wears the string down also delays it by half a sample, which would leave high notes flat
  const n = Math.round(secs * SR), o = new Float32Array(n), period = SR / f - 0.5, size = Math.ceil(period) + 2, line = new Float32Array(size), r = noiseMaker(seed);
  let lp = 0, mean = 0, top = 0;
  for (let i = 0; i < size; i++) { lp += (r() - lp) * bright; line[i] = lp; mean += lp; }
  mean /= size; for (let i = 0; i < size; i++) { line[i] -= mean; top = Math.max(top, Math.abs(line[i])); }
  if (top) for (let i = 0; i < size; i++) line[i] /= top; // every note is plucked as hard as the next
  let w = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    let rp = w - period; if (rp < 0) rp += size;
    const i0 = rp | 0, i1 = i0 + 1 === size ? 0 : i0 + 1, y = line[i0] + (line[i1] - line[i0]) * (rp - i0);
    line[w] = (y + prev) * 0.5 * damp; prev = y; o[i] = y;
    if (++w === size) w = 0;
  }
  return tail(o, 8);
}
const VOICES = {
  finger: (f, len) => sub(f, len, { saw: 0.8, up: 0.4, sine: 0.55, f0: 1700, f1: 620, fdec: 8, q: 0.9, d: 5, s: 0.65, drive: 2 }),
  slap: (f, len) => sub(f, len, { saw: 0.8, sq: 0.35, up: 0.35, sine: 0.45, f0: 3400, f1: 480, fdec: 22, q: 1.6, a: 0.002, d: 9, s: 0.45, r: 0.04, drive: 2.1 }),
  synth: (f, len) => sub(f, len, { n: 2, det: 10, saw: 0.8, up: 0.35, sine: 0.45, f0: 1900, f1: 520, fdec: 14, q: 2.2, a: 0.003, d: 6, s: 0.6, r: 0.05, drive: 1.9 }),
  wave: (f, len) => sub(f, len, { n: 2, det: 14, saw: 0.8, sq: 0.3, up: 0.25, sine: 0.4, f0: 2400, f1: 520, fdec: 10, q: 1.8, a: 0.003, d: 4, s: 0.7, r: 0.05, drive: 1.7 }),
  moog: (f, len, from) => sub(f, len, { saw: 0.8, up: 0.35, sine: 0.6, f0: 1500, f1: 620, fdec: 5, q: 1.2, a: 0.006, d: 2, s: 0.8, r: 0.07, drive: 1.7, from }),
  sub808: mk808,
  log: mkLog,
  stab: (f, len) => sub(f, len, { n: 3, det: 16, f0: 5200, f1: 1500, fdec: 14, q: 1, a: 0.006, d: 3, s: 0.75, r: 0.08, drive: 1.3, scoop: true }),
  brass: (f, len) => sub(f, len, { n: 3, det: 12, f0: 4200, f1: 1700, fdec: 6, q: 1.1, a: 0.02, d: 2, s: 0.8, r: 0.09, drive: 1.4, scoop: true, vib: { rate: 5.2, depth: 0.004, delay: 0.25 } }),
  pad: (f, len) => sub(f, len, { n: 3, det: 22, f0: 1900, q: 0.7, a: 0.2, r: 0.45 }),
  dark: (f, len) => sub(f, len, { n: 3, det: 18, f0: 900, q: 0.7, a: 0.3, r: 0.6 }),
  strings: (f, len) => sub(f, len, { n: 3, det: 20, f0: 3400, q: 0.7, a: 0.12, r: 0.4 }),
  pluck: (f, len) => sub(f, Math.max(len, 0.12), { n: 2, det: 8, f0: Math.min(9000, f * 8 + 2500), f1: f * 1.2 + 200, fdec: 16, q: 1.3, a: 0.002, d: 7, s: 0, r: 0.1 }),
  saw: (f, len, from) => sub(f, len, { n: 2, det: 12, sq: 0.25, f0: 4400, f1: 2600, fdec: 3, q: 1.1, a: 0.012, d: 1.2, s: 0.8, r: 0.09, from, vib: { rate: 5.6, depth: 0.006, delay: 0.18 } }),
  whistle: (f, len, from) => sub(f, len, { saw: 0.14, sine: 1, f0: 5000, q: 0.7, a: 0.02, r: 0.08, from, vib: { rate: 5.4, depth: 0.007, delay: 0.14 } }),
  bell: (f) => mkBell(f),
  organ: mkOrgan,
  mallet: (f) => mkMallet(f),
  mute: (f) => filt(string(f, 0.24, 0.5, 0.972, Math.round(f)), 2, 140, 0.7),
  clav: (f) => { const o = filt(string(f, 0.32, 0.95, 0.984, Math.round(f) + 1), 2, 320, 0.7); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 3); return o; },
  twang: (f) => { const o = filt(string(f, 1.3, 0.85, 0.9968, Math.round(f) + 2), 2, 180, 0.7); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 2.2) * (1 + 0.25 * Math.sin((TAU * 6.2 * i) / SR)); return o; },
};
/** Whole chords for the guitars, which are strummed and then shaped as one sound. */
const CHORDS = {
  // a muted strum through a wah pedal
  wah: (ms, len, ghost) => {
    const n = Math.round(0.26 * SR), o = new Float32Array(n);
    ms.forEach((m, j) => { const s = string(hz(m), 0.2, ghost ? 0.3 : 0.7, ghost ? 0.93 : 0.975, m * 3 + (ghost ? 1 : 0)), off = Math.round(j * 0.006 * SR); for (let i = 0; i + off < n && i < s.length; i++) o[i + off] += s[i]; });
    const dry = Float32Array.from(o); filt(o, 1, (t) => 520 + 1900 * Math.exp(-t * 16), 2.4);
    for (let i = 0; i < n; i++) o[i] = o[i] * 1.6 + dry[i] * 0.3;
    return tail(o, 10);
  },
  // palm muted power chord through an overdriven amp
  chug: (ms) => amp(ms.map((m, j) => string(hz(m), 0.26, 0.6, 0.982, m * 5 + j)), 0.26, 7, 3600),
  // the same chord left to ring
  power: (ms, len) => amp(ms.map((m, j) => string(hz(m), len + 0.1, 0.8, 0.9975, m * 7 + j)), len + 0.1, 5, 4400),
};
function amp(strings, secs, drive, cab) {
  const n = Math.round(secs * SR), o = new Float32Array(n);
  for (const s of strings) for (let i = 0; i < n && i < s.length; i++) o[i] += s[i];
  norm(o); for (let i = 0; i < n; i++) o[i] = Math.tanh(o[i] * drive);
  return tail(filt(filt(o, 0, cab, 0.8), 2, 110, 0.7), 25);
}

/* ---------- reading the patterns ---------- */
const VEL = { X: 1, x: 0.72, g: 0.36, r: 0.7, R: 0.7, q: 0.7 }, ROLL = { r: 2, R: 3, q: 4 };
/** "0 - . ~4" becomes notes: [step, length in steps, scale step, slide] */
function readLine(barText) {
  const out = []; let cur = null;
  barText.trim().split(/\s+/).forEach((tok, st) => {
    if (tok === '-') { if (cur) cur[1]++; return; }
    cur = null; if (tok === '.') return;
    const slide = tok[0] === '~'; cur = [st, 1, parseInt(slide ? tok.slice(1) : tok, 10), slide]; out.push(cur);
  });
  return out;
}

const cache = new Map(); // tracks are large, so only the last two are kept

/** Build a track. Returns { L, R } at 48 kHz that loops cleanly. */
export function renderTrack(id) {
  if (cache.has(id)) return cache.get(id);
  const out = master(mixdown(TRACKS.find((x) => x.id === id) || TRACKS[0]));
  if (cache.size >= 2) cache.delete(cache.keys().next().value);
  cache.set(id, out);
  return out;
}

/** Plays a track's recipe into a loop: every part in place, with its echo and its room, before the final polish. */
export function mixdown(t) {
  const scale = SCALES[t.scale] || SCALES.minor, tone = (s) => t.key + 12 * Math.floor(s / 7) + scale[((s % 7) + 7) % 7];
  const beat = 60 / t.bpm, step = beat / 4, bar = beat * 4, P = t.prog.length, S = t.form.length, bars = S * P, N = Math.round(bars * bar * SR);
  const L = new Float32Array(N), R = new Float32Array(N), rv = new Float32Array(N), dl = new Float32Array(N);
  const duck = new Float32Array((N >> 6) + 2); // how hard the kick is pushing the music down at each moment
  const when = (b, st) => b * bar + st * step + (Math.floor(st) % 2 ? (t.swing || 0) * step : 0);
  const memo = new Map(), note = (key, make) => { let v = memo.get(key); if (!v) memo.set(key, (v = make())); return v; };
  const kit = KITS[t.kit], drum = (name) => note('d' + name, () => (kit[name] || mkRim)());
  const has = (sec, tag) => t.form[((sec % S) + S) % S].includes(tag);
  let seed = [...t.id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  /** Put one sound into the loop. Anything that runs past the end carries on at the start. */
  const mix = (buf, at, gain, pan = 0, o = {}) => {
    let k = Math.round(at * SR) % N; if (k < 0) k += N;
    const a = ((pan + 1) * Math.PI) / 4, gl = Math.cos(a) * 1.414 * gain, gr = Math.sin(a) * 1.414 * gain, rev = (o.rev || 0) * gain, dly = (o.dly || 0) * gain, dk = o.duck || 0, n = Math.min(buf.length, N);
    for (let i = 0; i < n; i++) {
      let s = buf[i]; if (dk) s *= 1 - dk * duck[k >> 6];
      L[k] += s * gl; R[k] += s * gr; if (rev) rv[k] += s * rev; if (dly) dl[k] += s * dly;
      if (++k === N) k = 0;
    }
  };
  const fold = (m, win) => win + ((((m - win) % 12) + 12) % 12); // the same note, moved into one octave starting at win
  /** The notes of the bar's chord, close together from `win` up. Two notes a semitone apart grate, so the lower one moves up an octave. */
  const voicing = (deg, tones, win) => {
    let ms = [...new Set(tones.map((s) => fold(tone(deg + s), win)))].sort((x, y) => x - y);
    for (let i = 0; i < ms.length - 1; i++) if (ms[i + 1] - ms[i] === 1) { ms[i] += 12; ms.sort((x, y) => x - y); i = -1; }
    return ms;
  };

  // The kick goes down first, because the rest of the music leans back each time it lands.
  const order = [...t.parts].sort((a, b) => (b.hit === 'k') - (a.hit === 'k'));
  for (const p of order) {
    const pats = (p.pat || p.rhythm || '').split('|'), lines = p.line ? p.line.split('|').map(readLine) : null;
    let last = null; // the note before, for slides
    for (let sec = 0; sec < S; sec++) {
      if (!has(sec, p.tag)) { last = null; continue; }
      for (let pb = 0; pb < P; pb++) {
        const b = sec * P + pb, deg = t.prog[pb], lastBar = pb === P - 1, fillNow = lastBar && t.fill && has(sec + 1, 'K') && has(sec, 'K');
        if (p.hit) {
          const pat = pats[pb % pats.length], buf = drum(p.hit);
          for (let st = 0; st < 16; st++) {
            const ch = pat[st]; if (!VEL[ch]) continue;
            if (fillNow && 'sc'.includes(p.hit) && st > 12) continue; // the fill takes over the end of the bar, after the last backbeat
            const hits = ROLL[ch] || 1;
            for (let h = 0; h < hits; h++) {
              const at = when(b, st + h / hits), v = VEL[ch] * (hits > 1 ? 0.6 + (0.4 * h) / (hits - 1) : 1) * (0.94 + rnd() * 0.12);
              mix(buf, at, p.gain * v, p.pan || 0, { rev: p.rev });
              if (p.hit === 'k') { const i0 = Math.round(at * SR) >> 6, len = Math.round((beat * 0.85 * SR) / 64); for (let j = 0; j < len; j++) { const k = (i0 + j) % duck.length, g = (1 - j / len) ** 2; if (g > duck[k]) duck[k] = g; } }
            }
          }
        } else if (p.bass) {
          const root = tone(deg) - (tone(deg) > t.key + 9 ? 12 : 0);
          for (const [st, len, n, slide] of lines[pb % lines.length]) {
            const m = root + tone(deg + n) - tone(deg) + (p.oct || 0), secs = len * step * 0.92, from = slide && last != null ? last : 0;
            mix(note(`b${p.bass}/${m}/${len}/${from}`, () => VOICES[p.bass](hz(m), secs, from ? hz(from) : 0)), when(b, st), p.gain, 0, { duck: p.duck });
            last = m;
          }
        } else if (p.lead) {
          for (const [st, len, n, slide] of lines[pb % lines.length]) {
            const m = tone(n) + p.oct, secs = len * step * 0.95, from = slide && last != null ? last : 0;
            mix(note(`l${p.lead}/${m}/${len}/${from}`, () => VOICES[p.lead](hz(m), secs, from ? hz(from) : 0)), when(b, st), p.gain, p.pan || 0, { rev: p.rev, dly: p.dly, duck: p.duck });
            last = m;
          }
        } else if (p.comp || p.arp) {
          const pat = pats[pb % pats.length]; let count = 0;
          const chord = p.tones ? (p.arp ? p.tones.map((s) => tone(deg + s) + 12 * Math.ceil((p.win - tone(deg)) / 12)) : voicing(deg, p.tones, p.win)) : null; // an arpeggio climbs from the chord's root; a chord sits close together
          for (let st = 0; st < 16; st++) {
            const ch = pat[st]; if (!VEL[ch]) continue;
            const at = when(b, st), v = VEL[ch], secs = (p.len || 1) * step;
            if (p.arp) {
              const m = chord[p.order[count++ % p.order.length] % chord.length];
              mix(note(`a${p.arp}/${m}/${p.len}`, () => VOICES[p.arp](hz(m), secs)), at, p.gain * v, count % 2 ? -0.45 : 0.45, { rev: p.rev, dly: p.dly, duck: p.duck });
            } else if (CHORDS[p.comp]) {
              // guitars play the root, the fifth and the octave unless the part names its own notes
              const r0 = fold(tone(deg), 40) + (p.up || 0), ms = chord || [r0, r0 + 7, r0 + 12], ghost = ch === 'g';
              mix(note(`c${p.comp}/${ms.join()}/${p.len}/${ghost}`, () => CHORDS[p.comp](ms, secs, ghost)), at, p.gain * (ghost ? 0.7 : v), p.pan || 0, { rev: p.rev, dly: p.dly, duck: p.duck });
            } else {
              chord.forEach((m, i) => mix(note(`c${p.comp}/${m}/${p.len}`, () => VOICES[p.comp](hz(m), secs)), at + i * 0.004, p.gain * v, ((i / Math.max(1, chord.length - 1)) * 2 - 1) * (p.spread || 0), { rev: p.rev, dly: p.dly, duck: p.duck }));
            }
          }
        } else if (p.pad) {
          const chord = voicing(deg, p.tones, p.win);
          chord.forEach((m, i) => mix(note(`p${p.pad}/${m}`, () => VOICES[p.pad](hz(m), bar * 0.98)), when(b, 0), p.gain, ((i / Math.max(1, chord.length - 1)) * 2 - 1) * (p.spread || 0), { rev: p.rev, duck: p.duck }));
        }
      }
    }
  }
  // Between sections: a short fill at the end of one, a crash on the first beat of the next when the
  // music steps up, and a rising sweep into a section that asks for one.
  for (let sec = 0; sec < S; sec++) {
    const next = sec + 1, b = sec * P + P - 1;
    if (t.fill && has(sec, 'K') && has(next, 'K')) for (const [hit, st, v] of t.fill) mix(drum(hit), when(b, st), 0.62 * v, hit === 'f' ? -0.3 : hit === 'g' ? 0.3 : 0, { rev: 0.2 });
    const steps = (x) => t.form[((x % S) + S) % S].replace('>', '').length;
    if (has(next, 'K') && (steps(next) > steps(sec) || !has(sec, 'K'))) mix(note('crash', mkCrash), next * P * bar, 0.2, 0.15, { rev: 0.3 });
    if (t.form[next % S][0] === '>' || !has(sec, 'K')) { const len = bar * 2; mix(note('riser', () => mkRiser(len)), (sec + 1) * P * bar - len + N, 0.16, 0, { rev: 0.3 }); }
  }

  // Echo: three repeats that bounce from side to side, a dotted eighth apart.
  const d = Math.round(step * 3 * SR);
  for (let i = 0; i < N; i++) {
    const s = dl[i]; if (!s) continue;
    let k = i + d; if (k >= N) k -= N; R[k] += s * 0.5; rv[k] += s * 0.12;
    k += d; if (k >= N) k -= N; L[k] += s * 0.28;
    k += d; if (k >= N) k -= N; R[k] += s * 0.15;
  }
  reverb(rv, L, R, N);
  return { L, R };
}

/**
 * The final polish, the same for every track. Rumble below hearing is taken out, then the track is brought
 * to the same loudness as the others, with the tallest drum hits rounded off instead of the whole track
 * being turned down for them.
 */
function master({ L, R }) {
  const N = L.length;
  for (const ch of [L, R]) {
    let lp = 0; const a = (TAU * 28) / SR;
    for (let i = N - Math.round(0.5 * SR); i < N; i++) lp += (ch[i] - lp) * a; // settle on the end of the loop first, so the start joins on
    for (let i = 0; i < N; i++) { lp += (ch[i] - lp) * a; ch[i] -= lp; }
  }
  // Balance. A track that is nearly all deep bass sounds like a faint tick on a phone, and one with no top sounds dull.
  // The deep end and the top are each measured against the middle and brought towards the same share in every track.
  {
    const W = Math.round(0.5 * SR), part = (ch, mode, fc) => { const x = new Float32Array(N + W); x.set(ch.subarray(N - W)); x.set(ch, W); filt(x, mode, fc, 0.6); return x.subarray(W); }; // run in from the end of the loop, so the start joins on
    const lows = [L, R].map((ch) => part(ch, 0, 115)), highs = [L, R].map((ch) => part(ch, 2, 2200));
    let eL = 0, eH = 0, eM = 0;
    for (let c = 0; c < 2; c++) for (let i = 0; i < N; i += 2) { const l = lows[c][i], h = highs[c][i], m = (c ? R : L)[i] - l - h; eL += l * l; eH += h * h; eM += m * m; }
    const gl = Math.max(0.42, Math.min(1.3, Math.sqrt(1.05 / (eL / eM || 1)))) - 1, gh = Math.max(0.8, Math.min(2.4, Math.sqrt(0.12 / (eH / eM || 1)))) - 1;
    for (let c = 0; c < 2; c++) { const ch = c ? R : L; for (let i = 0; i < N; i++) ch[i] += gl * lows[c][i] + gh * highs[c][i]; }
  }
  const CEIL = 0.89, KNEE = 0.5, TARGET = 0.19;
  const clip = (x) => { const v = Math.abs(x) / CEIL; return v <= KNEE ? x : Math.sign(x) * CEIL * (KNEE + (1 - KNEE) * Math.tanh((v - KNEE) / (1 - KNEE))); };
  let g = 1;
  for (let pass = 0; pass < 4; pass++) {
    let sq = 0; for (let i = 0; i < N; i += 3) { const l = clip(L[i] * g), r = clip(R[i] * g); sq += l * l + r * r; }
    g *= TARGET / Math.sqrt(sq / (2 * Math.ceil(N / 3)) || 1e-9);
  }
  for (let i = 0; i < N; i++) { L[i] = clip(L[i] * g); R[i] = clip(R[i] * g); }
  return { L, R };
}

/** A small room around the snare, the horns and the leads. What rings past the end of the loop is laid over its start. */
function reverb(send, L, R, N) {
  const tailN = Math.round(2.2 * SR), pre = Math.round(0.018 * SR);
  [L, R].forEach((out, ch) => {
    const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((x) => new Float32Array(Math.round((x * SR) / 44100) + ch * 23)), store = combs.map(() => 0), ci = combs.map(() => 0);
    const aps = [225, 556, 441].map((x) => new Float32Array(Math.round((x * SR) / 44100) + ch * 13)), ai = aps.map(() => 0);
    let hp = 0;
    for (let i = 0; i < N + tailN; i++) {
      const j = i - pre; let x = j >= 0 && j < N ? send[j] : 0;
      hp += (x - hp) * 0.03; x -= hp; // keep the low end out of the room
      let s = 0;
      for (let c = 0; c < 6; c++) { const buf = combs[c], y = buf[ci[c]]; store[c] = y * 0.72 + store[c] * 0.28; buf[ci[c]] = x + store[c] * 0.8; if (++ci[c] === buf.length) ci[c] = 0; s += y; }
      for (let c = 0; c < 3; c++) { const buf = aps[c], y = buf[ai[c]]; buf[ai[c]] = s + y * 0.5; s = y - s; if (++ai[c] === buf.length) ai[c] = 0; }
      out[i < N ? i : i - N] += s * 0.045;
    }
  });
}

/** Turn a music file the user picked into the same shape as a built-in track. */
export async function decodeFile(blob) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const buf = await new Ctx(2, SR, SR).decodeAudioData(await blob.arrayBuffer());
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  let peak = 0;
  for (let i = 0; i < L.length; i += 7) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak ? 0.85 / peak : 1, l = new Float32Array(L.length), r = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) { l[i] = L[i] * k; r[i] = R[i] * k; }
  return { L: l, R: r };
}

/** How loud the music sits under the video for a 0 to 1 volume setting. Half way is a bed you can talk over. */
export const bedGain = (vol) => 0.36 * vol * vol + 0.02 * vol;
export const LIFT = 1.9; // how much louder on the cards, when "lift on the cards" is on
export const LEVELS = [[0, 'Off'], [0.5, 'Soft'], [1, 'Normal'], [2, 'Loud']];
export const DEFAULT_MUSIC = { on: false, track: 'fairway', vol: 0.5, lift: true, duck: true };

/**
 * Ducking the music under voices. Feed it the clip's own sound, one stereo sample at a time, and it gives back
 * how loud the music should be: 1 normally, about a third while someone is talking. The follower rises in a few
 * milliseconds and falls over a third of a second, so the gaps between words do not let the music back in; the
 * music drops quickly and comes back slowly.
 */
export function ducker(rate = 48000) {
  const AT = 0.06, TO = 0.32, up = 1 / (0.005 * rate), hold = 1 / (0.35 * rate), down = 1 / (0.12 * rate), back = 1 / (0.7 * rate);
  let env = 0, duck = 1;
  return (l, r) => {
    const v = Math.abs(l) + Math.abs(r);
    env += (v - env) * (v > env ? up : hold);
    duck += ((env > AT ? TO : 1) - duck) * (env > AT ? down : back);
    return duck;
  };
}

/**
 * The sound that goes with a birdie or better: three soft bell notes rising, a little over a second long.
 * One channel of samples, quiet enough to sit under a voice and over the music.
 */
export function chime(rate = 48000) {
  const notes = [[1046.5, 0], [1318.5, 0.09], [1568, 0.18]], secs = 1.3, out = new Float32Array(Math.round(secs * rate));
  for (const [f, at] of notes) {
    const from = Math.round(at * rate);
    for (let i = from; i < out.length; i++) {
      const t = (i - from) / rate, env = Math.min(1, t / 0.004) * Math.exp(-t / 0.28);
      out[i] += 0.075 * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
    }
  }
  const tail = Math.round(0.05 * rate); for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail; // ends on silence, with no click
  return out;
}
/** Play the pop-up sound through the speaker, so it can be heard before a video is built. */
export function playChime() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!Ctx) return;
  try {
    const ctx = (preview.ctx = preview.ctx || new Ctx()); if (ctx.state === 'suspended') ctx.resume();
    const data = chime(SR), buf = ctx.createBuffer(1, data.length, SR); buf.copyToChannel(data, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.start();
  } catch (e) { /* no sound on this device right now */ }
}

let player = null;
/** Play a short sample through the speaker. Calling it again, or with nothing, stops it. */
export function preview(track, vol = 0.6, seconds = 12, from = 0) {
  if (player) { try { player.src.stop(); } catch (e) { /* already ended */ } player = null; }
  if (!track) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = (preview.ctx = preview.ctx || new Ctx());
  if (ctx.state === 'suspended') ctx.resume();
  const n = Math.min(track.L.length, Math.round(seconds * SR)), start = Math.min(Math.round(from * SR), Math.max(0, track.L.length - n));
  const buf = ctx.createBuffer(2, n, SR);
  buf.copyToChannel(track.L.subarray(start, start + n), 0); buf.copyToChannel(track.R.subarray(start, start + n), 1);
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buf; g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.setValueAtTime(vol, ctx.currentTime + seconds - 1.5); g.gain.linearRampToValueAtTime(0, ctx.currentTime + seconds);
  src.connect(g); g.connect(ctx.destination); src.start();
  player = { src };
  src.onended = () => { if (player && player.src === src) player = null; if (preview.onend) preview.onend(); };
  return player;
}
