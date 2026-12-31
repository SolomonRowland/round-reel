// Scoring rules and the data behind every graphic. No DOM in this file, so it runs in tests.

const STABLEFORD = { albatross: 5, eagle: 4, birdie: 3, par: 2, bogey: 1, double: 0 };
const MODIFIED = { albatross: 8, eagle: 5, birdie: 2, par: 0, bogey: -1, double: -3 };

/**
 * Every format is a small set of rules:
 *   score: 'par' (strokes to par), 'points', 'holes' (holes won, match play) or 'skins'
 *   count: how a team gets its number on a hole: 'best' ball, 'total' of every ball, or one 'team' ball
 */
export const FORMATS = [
  { id: 'stroke', name: 'Stroke Play', note: 'Every stroke counts. Each side with its score to par, ranked from first to last. A team adds up all of its players.', score: 'par', count: 'total' },
  { id: 'match', name: 'Match Play', note: 'Win a hole with the lower score. Shows who is up and by how many holes, for example 2 UP. A team uses its best ball.', score: 'holes', count: 'best' },
  { id: 'bestball', name: 'Best Ball', note: 'Everyone plays their own ball. The lowest score on the team counts on each hole.', score: 'par', count: 'best' },
  { id: 'scramble', name: 'Scramble', note: 'Everyone hits, the team picks the best shot, and all play from there. One score per team on each hole.', score: 'par', count: 'team', tries: true },
  { id: 'shamble', name: 'Shamble', note: 'Everyone tees off and the team picks the best drive. From there each plays their own ball, and the lowest score on the team counts.', score: 'par', count: 'best' },
  { id: 'altshot', name: 'Alternate Shot', note: 'Partners take turns hitting one ball. One score per team, as a total to par.', score: 'par', count: 'team' },
  { id: 'skins', name: 'Skins', note: 'The lowest score wins the hole outright and takes the skin. A tied hole carries its skin to the next. A team uses its best ball.', score: 'skins', count: 'best', carry: true },
  { id: 'stableford', name: 'Stableford', note: 'Points on each hole. Albatross 5, eagle 4, birdie 3, par 2, bogey 1, double bogey or worse 0. Most points wins. A team uses its best ball.', score: 'points', count: 'best', points: STABLEFORD },
  { id: 'modified', name: 'Modified Stableford', note: 'Points that reward attacking. Albatross 8, eagle 5, birdie 2, par 0, bogey \u22121, double bogey or worse \u22123. A team uses its best ball.', score: 'points', count: 'best', points: MODIFIED },
  { id: 'multi', name: 'Multiple Formats', note: 'A different game on each stretch of holes. Each stretch has its own winner, and the side that wins the most stretches wins the round.', score: 'multi', count: 'best' },
  { id: 'custom', name: 'Custom', note: 'Design your own game.', score: 'par', count: 'best' },
];

export const SCORINGS = [
  { id: 'par', name: 'Strokes to Par', note: 'Lowest total wins.' },
  { id: 'points', name: 'Points', note: 'Points for each hole. Most points wins.' },
  { id: 'holes', name: 'Holes Won', note: 'Win a hole outright to go up, like match play.' },
  { id: 'skins', name: 'Skins', note: 'Win a hole outright to take the skin.' },
];
export const COUNTS = [
  { id: 'best', name: 'Best Ball', note: 'The best score on the team counts.' },
  { id: 'total', name: 'Every Ball', note: 'All scores on the team are added together.' },
  { id: 'team', name: 'One Team Ball', note: 'The team plays one ball and enters one score.' },
];
export const POINT_ROWS = [['albatross', 'Albatross or better'], ['eagle', 'Eagle'], ['birdie', 'Birdie'], ['par', 'Par'], ['bogey', 'Bogey'], ['double', 'Double bogey or worse']];
export const newCustom = () => ({ name: 'My Game', score: 'par', count: 'best', carry: true, points: { ...STABLEFORD } });

/** The rules in force for a round. A custom round carries its own. */
export function rules(r) {
  const f = rulesOf(r);
  // Holes won and skins need someone to beat. One player on their own is scored on strokes to par, whatever game was picked.
  return (f.score === 'holes' || f.score === 'skins') && !r.teams && Array.isArray(r.players) && r.players.length === 1 ? { ...f, score: 'par' } : f;
}
function rulesOf(r) {
  const f = FORMATS.find((x) => x.id === r.format) || FORMATS[0];
  if (r.format !== 'custom') return f;
  const c = { ...newCustom(), ...(r.custom || {}) };
  return { ...f, name: c.name.trim() || 'Custom', note: customNote(c), score: c.score, count: c.count, carry: c.carry, points: { ...STABLEFORD, ...c.points } };
}
function customNote(c) {
  const how = { par: 'Strokes to par, lowest total wins.', points: 'Points on every hole, most points wins.', holes: 'Win holes outright to go up.', skins: 'Win a hole outright to take the skin' + (c.carry ? ', ties carry over.' : ', ties are lost.') }[c.score];
  const team = { best: 'Teams count their best ball.', total: 'Teams add up every ball.', team: 'Teams play one ball.' }[c.count];
  return how + ' ' + team;
}
/** Points for a score against par. */
export function pointsFor(pts, d) {
  const p = pts || STABLEFORD;
  return d <= -3 ? p.albatross : d === -2 ? p.eagle : d === -1 ? p.birdie : d === 0 ? p.par : d === 1 ? p.bogey : p.double;
}

/* ---------- multiple formats ----------
 * A round can play a different game on each stretch of holes: a scramble on 1 to 6, match play on 7 to 12, skins home.
 * `r.format` is 'multi' and `r.segs` lists the stretches as { format, n }. Every hole is scored by the game of its own
 * stretch, the scoreboard starts again at each stretch, and the round goes to the side that wins the most stretches.
 * `at(r, h)` gives the round as the stretch of hole `h` sees it: the same round, read only, with that stretch's format.
 */
export const MAX_STRETCHES = 4;
const VIEWS = new WeakMap();
export const rawOf = (r) => r._raw || r;
export const isMulti = (r) => rawOf(r).format === 'multi';
/** The stretches of a round, fixed up so they always cover its holes exactly: [{ i, format, from, to }], `to` not included. */
export function stretches(r) {
  r = rawOf(r);
  const n = Math.max(1, r.holes || 1), ok = (f) => f !== 'multi' && FORMATS.some((x) => x.id === f);
  let list = (Array.isArray(r.segs) ? r.segs : []).filter(Boolean).slice(0, MAX_STRETCHES);
  if (!list.length) list = n > 1 ? [{ format: 'stroke', n: Math.ceil(n / 2) }, { format: 'match', n: n - Math.ceil(n / 2) }] : [{ format: 'stroke', n: 1 }];
  list = list.slice(0, n); // never more stretches than holes
  let lens = list.map((x) => Math.max(1, Math.round(+x.n) || 1));
  const sum = () => lens.reduce((t, v) => t + v, 0), total = sum();
  if (total !== n) { // the round got longer or shorter: every stretch keeps its share
    lens = lens.map((v) => Math.max(1, Math.floor((v * n) / total)));
    for (let d = n - sum(), i = lens.length - 1; d; i = (i - 1 + lens.length) % lens.length) { if (d > 0) { lens[i]++; d--; } else if (lens[i] > 1) { lens[i]--; d++; } }
  }
  const out = []; let from = 0;
  list.forEach((x, i) => { out.push({ i, format: ok(x.format) ? x.format : 'stroke', from, to: from + lens[i] }); from += lens[i]; });
  return out;
}
/** The round as hole `h` plays it. Anything but a round of several formats is handed straight back. */
export function at(r, h) {
  const raw = rawOf(r); if (raw.format !== 'multi') return r;
  const L = stretches(raw), x = L.find((y) => h < y.to) || L[L.length - 1];
  let c = VIEWS.get(raw); if (!c) VIEWS.set(raw, (c = {}));
  const key = [x.i, x.format, x.from, x.to].join(':');
  return c[key] || (c[key] = Object.assign(Object.create(raw), { format: x.format, _raw: raw, sIdx: x.i, sFrom: x.from, sTo: x.to }));
}
/** The holes of a stretch as the tee signs number them, such as "7\u201312". */
export const stretchHoles = (r, x) => (x.to - x.from < 2 ? String(holeNo(r, x.from)) : holeNo(r, x.from) + '\u2013' + holeNo(r, x.to - 1));
/** Every stretch with its game: "Holes 1\u20136 Scramble". */
export const stretchLine = (r) => stretches(r).map((x) => (x.to - x.from < 2 ? 'Hole ' : 'Holes ') + stretchHoles(rawOf(r), x) + ' ' + rules(at(r, x.from)).name).join('  \u00b7  ');
const gamesText = (n) => (n % 1 ? (Math.floor(n) || '') + '\u00bd' : String(n));
/** How each stretch that was played came out: [{ name, holes, text }]. */
export function stretchResults(r) {
  r = rawOf(r);
  return stretches(r).filter((x) => { for (let h = x.from; h < x.to; h++) if (r.scores[h]) return true; return false; }).map((x) => {
    const v = at(r, x.from), { S } = calc(v, r.holes), line = sides(r).length < 2 ? fmtPar(S[0] ? S[0].toPar : 0) : leadLine(v, S, true).replace('It ends in a tie', 'Tied');
    return { name: rules(v).name, holes: stretchHoles(r, x), text: line };
  });
}

export const COLORS = {
  Black: '#13231C', Charcoal: '#3A4046', Slate: '#5B6770', White: '#FFFFFF', Cream: '#F3EBD8',
  Navy: '#1B2F6E', Blue: '#2F6BDE', Sky: '#8CC8F0', Teal: '#0E8C8C', Pine: '#0E3B2E',
  Green: '#1F8A4C', Lime: '#B7E04A', Yellow: '#F2C230', Orange: '#E8771A', Red: '#D7372F',
  Maroon: '#7F1D1D', Pink: '#E86AA6', Purple: '#7A4FD0', Brown: '#6B4A2F', Gold: '#B8922E',
};
export const SOLO_COLORS = ['Blue', 'Red', 'Orange', 'Purple', 'Teal', 'Black', 'Green', 'Pink', 'Gold', 'Navy', 'Brown', 'Slate'];

export const DEFAULT_LOOK = {
  shape: 'wide', corner: 'tr', style: 'Broadcast', card: 'Grid', theme: 'Black', accent: 'Yellow', font: 'Broadcast',
  icon: 'Flag', label: '', glass: false, between: 'replay', fit: 'fill', introBg: 'card', finalBg: 'color', full: true, par: true, dist: true, shots: true, recap: true,
  photoBoard: false, photoCards: true, meet: false, meetSide: 'left', meetPhoto: true, meetShape: 'round', holeCards: false, pops: true, status: false, stats: false, fade: false, replay: false, mark: '', logo: '', tracer: false, traceApex: false, traceStay: false, captions: false, capColor: 'white', capCard: true, shotInfo: true,
  cardBg: '', // the background of the cards that fill the picture. Empty means the scoreboard's colour
  clean: true, // the clips' own sound is cleaned up when the video is built
  // the extra cards. All off until switched on, in every layout including Pro Layout.
  stakes: false, flyover: false, contest: false, turn: false, lower: false, potr: false, bag: false, h2h: false, counter: '', outro: false, outroText: '',
};

/** The extra cards, all switched off. */
export const EXTRA_OFF = { stakes: false, flyover: false, contest: false, turn: false, lower: false, potr: false, bag: false, h2h: false, counter: '', outro: false };
/** The extra cards that fill the picture, with the name each has in the app. The name tag and the counter sit over a shot instead. */
export const EXTRA_CARDS = [['h2h', 'Head to Head'], ['bag', "What's in the Bag"], ['stakes', 'Match Stakes'], ['contest', 'Shot Challenge'], ['turn', 'Turn'], ['potr', 'Player of the Round'], ['outro', 'Outro']];
export const COUNTERS = [['', 'Off'], ['pars', 'Pars or Better'], ['birdies', 'Birdies'], ['putts', 'Putts']];
export const CONTESTS = [['ctp', 'Closest to the Pin', 'FT'], ['ld', 'Longest Drive', 'YDS']];

/**
 * Pro Layout: the layout every phone starts with. A clean broadcast look in black and blue, with what a golf video normally has:
 * the scoreboard with photos, round and player intros, hole cards, score pop-ups, replays, a tracer, captions, music, the scorecards and an outro.
 */
/**
 * The new cards that Pro Layout carries: the name tag that slides in, head to head, the turn, player of the round and the outro
 * always, and the ones that wait for something to show: a flyover once the round has course photos, the stakes once they are
 * typed in, a shot challenge once a hole is chosen for it, and the bag once club distances are in Settings.
 */
export const PRO_EXTRAS = { lower: true, h2h: true, turn: true, potr: true, outro: true, flyover: true, stakes: true, contest: true };
/** What Pro Layout carries now: the cards every round has. The ones that belong to one kind of round (stakes, a shot challenge, head to head, player of the round, a flyover) are chosen on the round, or come with a Video Idea. */
export const PRO_STANDARD = { lower: true, turn: true, outro: true, h2h: false, potr: false, flyover: false, stakes: false, contest: false };
export const PRO_LOOK = {
  ...DEFAULT_LOOK, style: 'Broadcast', card: 'Grid', theme: 'Black', accent: 'Blue', font: 'Broadcast', icon: 'Flag', corner: 'tr', glass: false,
  full: false, par: true, dist: true, shots: true, shotInfo: false, recap: true, between: 'replay', photoBoard: true, photoCards: true, // the compact scoreboard: about a quarter of the width, so the golf has the picture
  meet: true, meetPhoto: true, meetSide: 'left', holeCards: true, pops: true, stats: true, fade: true, replay: true,
  tracer: true, traceApex: true, traceColor: 'Black', traceStyle: 'line', traceWidth: 1,
  captions: true, capColor: 'white', capCard: true,
  music: { on: true, track: 'sunny', vol: 0.4, lift: true, duck: true },
  ...EXTRA_OFF, ...PRO_STANDARD, // the name tag on a player's first shot, the scorecard at the turn and the outro. The rest are chosen on the round
};
/** The Pro layout as the app keeps it: the same look with the versus card and the best player card on. The app leaves those out of a round with one side. */
export const PRO_MATCH_LOOK = { ...PRO_LOOK, h2h: true, potr: true };
/**
 * Quick Start: the simple layout, for a first video and for the Free plan. A compact black scoreboard, the opening
 * card, the scorecard after each hole, the final card, one song and a fade between holes. No tracer, no captions,
 * no replays and no extra cards, so there is nothing to set up. The match one adds who leads at each tee.
 */
export const QUICK_LOOK = { ...DEFAULT_LOOK, ...EXTRA_OFF, theme: 'Black', accent: 'Yellow', style: 'Broadcast', full: false, shotInfo: false, fade: true, tracer: false, captions: false, replay: false, meet: false, holeCards: false, stats: false, status: false, music: { on: true, track: 'sunny', vol: 0.4, lift: true, duck: true } };
export const QUICK_MATCH_LOOK = { ...QUICK_LOOK, status: true };

/**
 * Clubs in bag order: id, name, the short label for a small button, and a typical distance in yards
 * that is only ever shown as a hint.
 */
export const CLUBS = [
  ['driver', 'Driver', 'Dr', 230], ['3w', '3 Wood', '3W', 210], ['5w', '5 Wood', '5W', 195], ['7w', '7 Wood', '7W', 190], ['hy', 'Hybrid', 'Hy', 185],
  ['3i', '3 Iron', '3i', 180], ['4i', '4 Iron', '4i', 175], ['5i', '5 Iron', '5i', 165], ['6i', '6 Iron', '6i', 155], ['7i', '7 Iron', '7i', 145],
  ['8i', '8 Iron', '8i', 135], ['9i', '9 Iron', '9i', 125], ['pw', 'Pitching Wedge', 'PW', 110], ['gw', 'Gap Wedge', 'GW', 95],
  ['sw', 'Sand Wedge', 'SW', 80], ['lw', 'Lob Wedge', 'LW', 65], ['putter', 'Putter', 'Putt', 0],
];
export const clubName = (id) => { const c = CLUBS.find((x) => x[0] === id); return c ? c[1] : ''; };
/** The club in `bag` (club id to yards) that flies closest to `yd`. Empty when the bag has no distances. */
export function suggestClub(bag, yd) {
  const mine = CLUBS.filter((c) => c[0] !== 'putter' && +(bag || {})[c[0]] > 0);
  if (!mine.length || !(yd > 0)) return '';
  return mine.reduce((best, c) => (Math.abs(bag[c[0]] - yd) < Math.abs(bag[best[0]] - yd) ? c : best), mine[0])[0];
}
/**
 * The line under "who is hitting": how far the shot is and the club, when the filmer noted them.
 * A tee shot's distance is the hole's own, which the header already shows, so it is left out.
 */
export function shotInfo(r, h, shot, d) {
  if (!d) return '';
  const yd = Math.round(+d.yd) || 0, same = shot === 1 && !d.ft && yd === r.yards[h];
  return [yd > 0 && !same ? yd + (d.ft ? ' FT' : ' YDS') : '', clubName(d.club).toUpperCase()].filter(Boolean).join(' \u00b7 ');
}

export const INTRO_SECONDS = 4;
export const HOLE_SECONDS = 2.6; // the card that opens each hole
export const POP_SECONDS = 2.2; // a BIRDIE or EAGLE pop-up over the end of the shot that made it
export const STATUS_SECONDS = 3.5; // the standings bar over the first shot of a hole
export const REPLAY_RATE = 0.5, REPLAY_SOURCE = 3; // a replay shows up to three seconds of the shot at half speed
export const STATS_SECONDS = 5; // the round stats card
export const FADE_SECONDS = 0.3; // the dip to black between holes
export const MEET_SECONDS = 4; // each player's introduction card
export const RECAP_SECONDS = 4.5;
export const RECAP_GROW_SECONDS = 1;
export const FINAL_SECONDS = 6; // the full closing scorecard
export const WINNER_SECONDS = 4; // then the winner card that ends the video
export const INFO_SECONDS = 4.5; // each extra card: stakes, head to head, the bag, a shot challenge, the turn, player of the round, the outro
export const LOWER_SECONDS = 3.5; // a player's name tag over their first shot
export const SET_SECONDS = 3.5; // the result tag under the scoreboard, from the moment the score is set
export const COUNT_SECONDS = 4; // the running tally over the start of a shot

export const fmtPar = (n) => (n === 0 ? 'E' : n > 0 ? '+' + n : '\u2212' + Math.abs(n));
export const formatName = (r) => rules(r).name + (hcpMode(r) ? ' (Net)' : '');
export const parOf = (r, h) => (r.pars && r.pars[h]) || 4;
/**
 * The number on the tee sign for the round's nth hole (n from 0). A round can start on any hole:
 * 18 holes from the 9th play 9 to 18 and then 1 to 8, and 9 holes from the 10th play the back nine.
 * A 9 hole round stays inside the nine it starts in.
 */
export function holeNo(r, i) {
  const s = Math.max(0, Math.min(17, r.start || 0));
  if (r.holes > 9) return ((s + i) % 18) + 1; // more than nine holes runs on through the eighteen
  const base = s >= 9 ? 9 : 0;
  return base + ((s - base + i) % 9) + 1;
}

/**
 * Video ideas: the kinds of golf video people already watch, each with the format, cards and words it needs.
 * `players` is how many it takes. `hook` is the front of the YouTube title: true means the words typed as the stakes.
 */
export const IDEAS = [
  { id: 'match', name: '1 v 1 Match', players: 2, format: 'match', look: { stakes: true, h2h: true }, stakes: 'Loser Buys Lunch' },
  { id: 'scramble', name: '2 v 2 Scramble', players: 4, format: 'scramble', teams: true, look: { stakes: true }, stakes: 'Losers Buy the Drinks' },
  { id: 'solo', name: 'Solo Round', players: 1, format: 'stroke', look: {} },
  { id: 'break', name: 'Break 90', players: 1, format: 'stroke', holes: 18, look: { stakes: true }, stakes: 'Can I Break 90?', eye: 'THE CHALLENGE', hook: true },
  { id: 'three', name: 'Three Club Challenge', players: 1, format: 'stroke', look: { stakes: true }, stakes: 'Three Clubs Only', eye: 'THE CHALLENGE', hook: 'Three Club Challenge' },
  { id: 'ctp', name: 'Closest to the Pin', players: 2, format: 'stroke', look: { contest: true }, contest: 'ctp', hook: 'Closest to the Pin Challenge' },
  { id: 'skins', name: 'Skins Game', players: 2, format: 'skins', look: { stakes: true }, stakes: 'Every Hole Is Worth a Skin' },
];
export const ideaOf = (r) => IDEAS.find((x) => x.id === r.idea) || null;
/** Sets a round up for a video idea: its format, sides, cards and words. Players are not added or removed. */
export function applyIdea(r, id) {
  const x = IDEAS.find((i) => i.id === id); if (!x) return r;
  dropIdea(r); // one idea at a time: what the last one switched on goes back first
  r.ideaWas = { look: Object.fromEntries(Object.keys(x.look).map((k) => [k, !!(r.look || {})[k]])), stakes: r.stakes || '', contest: r.contest ? { ...r.contest } : null };
  r.idea = id; r.format = x.format; if (x.holes) r.holes = x.holes;
  r.teams = !!x.teams; r.autoTeams = !!x.teams;
  if (r.teams) r.players.forEach((p, i) => { if (p.team == null || p.team >= r.teamDefs.length) p.team = i % r.teamDefs.length; });
  r.look = { ...(r.look || {}), ...x.look };
  if (x.stakes) r.stakes = x.stakes;
  if (x.contest) { const h = r.pars.slice(0, r.holes).findIndex((p) => p === 3); r.contest = { v: {}, ...(r.contest || {}), type: x.contest, h: h >= 0 ? h : Math.min(r.holes - 1, 2), auto: true }; } // the first par 3, where a closest to the pin is played
  return r;
}
/** Lets go of a round's video idea. The cards and words it set go back to what they were, unless they were changed by hand since. The format stays. */
export function dropIdea(r) {
  const x = ideaOf(r), was = r.ideaWas; delete r.idea; delete r.ideaWas;
  if (!x || !was) return r;
  if (r.look) for (const k of Object.keys(x.look)) if (r.look[k] === x.look[k]) r.look[k] = was.look[k];
  if (x.stakes && r.stakes === x.stakes) r.stakes = was.stakes;
  if (x.contest && r.contest && r.contest.auto) { if (was.contest) r.contest = was.contest; else delete r.contest; }
  return r;
}
export function newRound(base = {}) {
  return {
    id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    created: Date.now(),
    format: base.format || 'stroke',
    holes: base.holes || 18,
    custom: base.custom ? { ...base.custom, points: { ...base.custom.points } } : null,
    teams: !!base.teams,
    players: (base.players || [{ id: 'p1', name: 'Player 1', team: 0 }, { id: 'p2', name: 'Player 2', team: 1 }]).map((p) => ({ ...p })),
    teamDefs: (base.teamDefs || [{ name: 'Team Blue', color: 'Blue' }, { name: 'Team Red', color: 'Red' }]).map((t) => ({ ...t })),
    pars: (base.pars || Array(18).fill(4)).slice(),
    yards: {},
    scores: {},
    clips: [],
    started: false, done: false, hole: 0, stage: 'intro',
  };
}

/** The sides shown on the scoreboard: teams when teams are on, otherwise each player. */
export function sides(r) {
  if (r.teams) {
    return r.teamDefs
      .map((t, i) => ({ id: 'T' + i, name: t.name, color: COLORS[t.color] || COLORS.Blue, members: r.players.filter((p) => p.team === i) }))
      .filter((s) => s.members.length);
  }
  return r.players.map((p, i) => ({ id: p.id, name: p.name, color: COLORS[p.color] || COLORS[SOLO_COLORS[i % SOLO_COLORS.length]], members: [p] })); // a player can pick a colour; otherwise one is given by position
}

/** A scramble is scored once per team. Every other format is scored per player. */
export const teamEntry = (r) => r.teams && rules(r).count === 'team';

/** Who gets a score box on the entry screen. */
export function units(r) {
  if (teamEntry(r)) return sides(r).map((s) => ({ id: s.id, name: s.name, color: s.color }));
  return sides(r).flatMap((s) => s.members.map((p) => ({ id: p.id, name: p.name, color: s.color })));
}

/** Strokes for one unit on one hole. A hole with no entry counts as par. */
export function got(r, h, id) {
  const row = r.scores[h];
  if (row && row[id] != null) return row[id];
  if (row && isMulti(r)) { // several formats: a team asked about a hole scored per player, or a player about a hole scored per team
    const raw = rawOf(r), v = at(raw, h);
    if (/^T\d+$/.test(id)) { const s = !teamEntry(v) && sides(raw).find((x) => x.id === id); if (s && s.members.some((p) => row[p.id] != null)) return sideHole(v, s, h); }
    else if (teamEntry(v)) { const p = raw.players.find((x) => x.id === id); if (p && row['T' + p.team] != null) return row['T' + p.team]; }
  }
  return parOf(r, h);
}

/* ---------- handicaps ----------
 * Strokes are given against the best player in the group: a 10 playing a 5 gets 5 strokes, and the 5 gets none.
 * Over 9 holes it is half of that. There are two ways to use them:
 *   'start': a head start. The strokes come off the total before the first tee.
 *   'holes': stroke holes. One stroke comes off on each of the hardest holes, by the hole handicap on the card.
 * A game with one ball per team has no handicaps here.
 */
export const hcpAllowed = (r) => rules(r).count !== 'team';
/** A head start only makes sense where a side's total is the sum of its players' scores. */
export const hcpStartOk = (r) => { const R = rules(r); return (R.score === 'par' || R.score === 'points') && (!r.teams || R.count === 'total'); };
export function hcpMode(r) {
  if (!r.hcp || !r.hcp.on || !hcpAllowed(r)) return '';
  return r.hcp.mode === 'start' && !isMulti(r) && hcpStartOk(r) ? 'start' : 'holes'; // a head start belongs to one game, so several formats give strokes hole by hole
}
export function strokesGiven(r, id) {
  const p = r.players.find((x) => x.id === id); if (!p) return 0;
  const d = (+p.hcp || 0) - Math.min(...r.players.map((x) => +x.hcp || 0));
  return Math.round(r.holes >= 18 ? d : (d * r.holes) / 18); // fewer holes get their share of the strokes: half for nine, a sixth for three
}
/** The hole's handicap from the scorecard, 1 for the hardest. Until one is entered the holes are taken in order. */
export function strokeIndex(r, h) {
  const raw = (i) => (r.si && r.si[i]) || i + 1;
  if (r.holes >= 18) return raw(h);
  // fewer holes of an 18 hole card carry numbers like 1, 3, 5, so they are ranked 1 to however many among themselves
  let rank = 1; for (let i = 0; i < r.holes; i++) if (raw(i) < raw(h) || (raw(i) === raw(h) && i < h)) rank++;
  return rank;
}
export function strokesOnHole(r, id, h) {
  r = at(r, h);
  if (hcpMode(r) !== 'holes') return 0;
  const n = strokesGiven(r, id);
  return Math.floor(n / r.holes) + (strokeIndex(r, h) <= n % r.holes ? 1 : 0);
}
/** A player's score on a hole after any handicap stroke. */
export const net = (r, h, id) => got(r, h, id) - strokesOnHole(r, id, h);

/** A side's score on a hole: one team ball, every ball added up, or its best ball. */
export function sideHole(r, s, h) {
  r = at(r, h);
  if (teamEntry(r)) return got(r, h, s.id);
  const v = s.members.map((p) => net(r, h, p.id));
  return r.teams && rules(r).count === 'total' ? v.reduce((a, x) => a + x, 0) : Math.min(...v);
}
/** Par for a side on a hole. It is the hole's par unless every ball on the team counts. */
export const sidePar = (r, s, h) => parOf(r, h) * (r.teams && rules(at(r, h)).count === 'total' ? s.members.length : 1);
/** Points for a side on a hole. When every ball counts, each player's points are added. */
export function sidePoints(r, s, h) {
  r = at(r, h);
  const R = rules(r), p = parOf(r, h);
  if (r.teams && R.count === 'total' && !teamEntry(r)) return s.members.reduce((a, m) => a + pointsFor(R.points, net(r, h, m.id) - p), 0);
  return pointsFor(R.points, sideHole(r, s, h) - p);
}

/** Running totals for every side over the scored holes before `upTo`. */
export function calc(r, upTo) {
  if (r.format === 'multi') return calcMulti(r, upTo);
  const R = rules(r), lo = r.sFrom || 0; // one stretch of a round of several formats counts its own holes only
  if (r.sTo != null) upTo = Math.min(upTo, r.sTo);
  const S = sides(r).map((s) => ({ ...s, strokes: 0, toPar: 0, pts: 0, won: 0, skins: 0 }));
  if (hcpMode(r) === 'start') S.forEach((s) => { const n = s.members.reduce((a, p) => a + strokesGiven(r, p.id), 0); if (R.score === 'points') s.pts = n; else s.toPar = -n; });
  let carry = 0;
  for (let h = lo; h < upTo; h++) {
    if (!r.scores[h]) continue;
    const v = S.map((s) => sideHole(r, s, h)), pts = S.map((s) => sidePoints(r, s, h));
    S.forEach((s, i) => { s.strokes += v[i]; s.toPar += v[i] - sidePar(r, s, h); s.pts += pts[i]; });
    // a hole is won outright by the lowest score, or by the most points in a points game
    const key = R.score === 'points' ? pts.map((x) => -x) : v;
    const m = Math.min(...key);
    const w = key.filter((x) => x === m).length === 1 ? key.indexOf(m) : -1;
    if (w >= 0) { S[w].won++; S[w].skins += 1 + carry; carry = 0; } else if (R.carry !== false) carry++;
  }
  return { S, carry };
}

/** Several formats: strokes run through the whole round, and each stretch that is over gives its winner a game (a half each when tied). */
function calcMulti(r, upTo) {
  const S = sides(r).map((s) => ({ ...s, strokes: 0, toPar: 0, pts: 0, won: 0, skins: 0, games: 0 }));
  let carry = 0;
  stretches(r).forEach((x) => {
    if (x.from >= upTo) return;
    const v = at(r, x.from), c = calc(v, upTo);
    c.S.forEach((y, i) => { S[i].strokes += y.strokes; S[i].toPar += y.toPar; });
    carry = c.carry;
    let any = false; for (let h = x.from; h < x.to; h++) if (r.scores[h]) any = true;
    if (upTo < x.to || !any || S.length < 2) return;
    const best = Math.min(...c.S.map((y) => rankKey(v, y)));
    if (!c.S.some((y) => rankKey(v, y) !== best)) return; // all level: nobody takes it
    const top = c.S.map((y, i) => (rankKey(v, y) === best ? i : -1)).filter((i) => i >= 0);
    top.forEach((i) => { S[i].games += top.length === 1 ? 1 : 0.5; });
  });
  return { S, carry };
}

/** Lower is better, whatever the format. */
export function rankKey(r, s) {
  const k = rules(r).score;
  return k === 'holes' ? -s.won : k === 'skins' ? -s.skins : k === 'points' ? -s.pts : k === 'multi' ? -(s.games || 0) : s.toPar;
}
export const ranked = (r, S) => [...S].sort((a, b) => rankKey(r, a) - rankKey(r, b));
/** Two-side match play keeps its order so the sides do not swap places on screen. */
export const ordered = (r, S) => (rules(r).score === 'holes' && S.length === 2 ? S : ranked(r, S));

/** The number shown beside a side. */
export function display(r, S, s) {
  const k = rules(r).score;
  if (k === 'holes') {
    if (S.length === 2) { const o = S.find((x) => x.id !== s.id); const d = s.won - o.won; return d > 0 ? d + ' UP' : d === 0 ? 'AS' : ''; }
    return String(s.won);
  }
  if (k === 'skins') return String(s.skins);
  if (k === 'points') return s.pts + ' PTS';
  if (k === 'multi' && S.length > 1) return gamesText(s.games || 0); // stretches won
  return fmtPar(s.toPar);
}

/** Returns a test for "is this side in the lead", false for everyone while all are level. */
export function leaderTest(r, S) {
  const best = Math.min(...S.map((s) => rankKey(r, s)));
  const split = S.some((s) => rankKey(r, s) !== best);
  return (s) => split && rankKey(r, s) === best;
}

/**
 * How a two side match ended. A match is over once a side is up by more holes than are left, which is
 * written like "3 & 2": three up with two to play. A match that goes the distance is won "1 UP".
 */
export function matchResult(r) {
  const S = sides(r); if (rules(r).score !== 'holes' || S.length !== 2) return null;
  let up = 0, n = 0;
  const end = r.sTo != null ? r.sTo : r.holes; // a match over one stretch of the round ends with the stretch
  for (let h = r.sFrom || 0; h < end; h++) {
    if (!r.scores[h]) continue;
    const a = sideHole(r, S[0], h), b = sideHole(r, S[1], h); up += a < b ? 1 : a > b ? -1 : 0; n++;
    const left = end - (h + 1);
    if (Math.abs(up) > left) return { winner: S[up > 0 ? 0 : 1], text: left ? Math.abs(up) + ' & ' + left : Math.abs(up) + ' UP' };
  }
  return null; // level, or stopped before it was decided
}

/** True when one side plays alone: nobody to beat, so nothing on the video speaks of a winner, a lead or a tie. */
export const alone = (r) => sides(r).length < 2;
const COUNT_WORDS = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six'];
/** The name a card uses for a side or a player: a first name, or the team's own name. */
const sn = (r, x) => { const p = r.players.find((q) => q.id === x.id); return (p && firstName(r, p)) || x.name; };
export function leadLine(r, S, final) {
  const R = ranked(r, S), m = final ? matchResult(r) : null;
  if (R.length < 2) { // a round played alone ends on its total, and has no lead to speak of on the way
    if (!final || !R.length) return '';
    const k = rules(r).score, shown = display(r, S, R[0]);
    if (k === 'points') return 'Round total: ' + (/pt/i.test(shown || '') ? shown.replace(/pts?/i, (x) => (x.length > 2 ? 'points' : 'point')) : (shown || '0') + ' points');
    if (k !== 'par' && k !== 'multi') return 'Round complete';
    const u = stats(r)[0]; return u && played(r) ? 'Round total: ' + u.st + ' (' + fmtPar(u.toPar) + ')' : 'Round complete';
  }
  if (m) return sn(r, m.winner) + ' wins ' + m.text;
  const top = R.filter((s) => rankKey(r, s) === rankKey(r, R[0]));
  if (top.length > 1) {
    if (!final) return rules(r).score === 'holes' ? 'All square' : top.length === R.length ? 'All tied up' : 'Tied for the lead';
    if (R.length === 2) return 'It ends in a tie';
    if (top.length === R.length) return (COUNT_WORDS[top.length] || top.length) + '-way tie';
    return top.length === 2 ? shortSide(r, top[0]) + ' and ' + shortSide(r, top[1]) + ' tie for the win' : (COUNT_WORDS[top.length] || top.length) + '-way tie for the win';
  }
  if (final && rules(r).score === 'multi' && R.length === 2) return sn(r, R[0]) + ' wins ' + gamesText(R[0].games || 0) + ' to ' + gamesText(R[1].games || 0);
  return sn(r, R[0]) + (final ? ' wins' : ' leads');
}

/** The line on the right of the scorecard: who is ahead and by how much. */
export function standing(r, S) {
  const k = rules(r).score, R = ranked(r, S);
  if (R.length < 2) return '';
  if (rankKey(r, R[0]) === rankKey(r, R[1])) return k === 'holes' ? 'All square' : R.length === 2 || R.every((s) => rankKey(r, s) === rankKey(r, R[0])) ? 'All tied' : 'Tied for the lead';
  const gap = rankKey(r, R[1]) - rankKey(r, R[0]);
  if (k === 'holes' && R.length === 2) return sn(r, R[0]) + ' ' + gap + ' up';
  if (k === 'par') return sn(r, R[0]) + ' leads by ' + gap;
  if (k === 'points') return sn(r, R[0]) + ' leads by ' + gap + (gap === 1 ? ' pt' : ' pts');
  return sn(r, R[0]) + ' leads';
}
/** The scorecard headline. Stroke and points games say how far along the round is; match play and skins say who won the hole. */
function headline(r, h, S, winner) {
  const R = rules(r), n = Object.keys(r.scores).filter((x) => +x <= h).length;
  if (S.length < 2 || R.score === 'par' || R.score === 'points') return 'Through ' + n + (n === 1 ? ' hole' : ' holes');
  if (R.score === 'skins') {
    if (!winner) return R.carry !== false ? 'No winner, the skin carries over' : 'No winner on this hole';
    const won = winner.skins - (calc(r, h).S.find((s) => s.id === winner.id).skins);
    return sn(r, winner) + ' wins ' + won + (won === 1 ? ' skin' : ' skins');
  }
  return winner ? sn(r, winner) + ' wins the hole' : 'Hole halved';
}

export const played = (r) => Object.keys(r.scores).length;

export function stats(r) {
  return units(r).map((u) => {
    let st = 0, par = 0, b = 0, p = 0, bo = 0;
    Object.keys(r.scores).forEach((h) => {
      const v = got(r, +h, u.id), d = v - parOf(r, +h);
      st += v; par += parOf(r, +h);
      if (d < 0) b++; else if (d === 0) p++; else bo++;
    });
    return { ...u, st, toPar: st - par, b, p, bo };
  });
}

export function awards(r) {
  const st = stats(r);
  if (st.length < 2 || !played(r)) return []; // awards compare players, so a round played alone has none
  // The best figure and who has it. Two who share it are both named; more than two is simply a tie.
  const top = (f) => { const m = Math.max(...st.map(f)), w = st.filter((x) => f(x) === m); return { m, n: w.length === 1 ? sn(r, w[0]) : w.length === 2 && st.length > 2 ? sn(r, w[0]) + ' & ' + sn(r, w[1]) : 'Tied' }; }; // an award everybody shares is no award
  const mvp = top((x) => -x.st), birdie = top((x) => x.b), pars = top((x) => x.p);
  // An award nobody earned is left out: no "most birdies" when there were none.
  // Three or more sharing a figure is no award at all, so it is left out. A team is not a player, so it is the best team.
  return [
    { t: teamEntry(r) ? 'Best Team' : 'MVP', n: mvp.n, d: 'Lowest score' },
    birdie.m > 0 ? { t: 'Most birdies', n: birdie.n, d: birdie.m + (birdie.m === 1 ? ' birdie or better' : ' birdies or better') } : null,
    pars.m > 0 ? { t: 'Most pars', n: pars.n, d: pars.m + (pars.m === 1 ? ' par' : ' pars') } : null,
  ].filter((x) => x && x.n !== 'Tied');
}

const membersLine = (s, sep) => s.members.map((p) => p.name).join(sep);
/**
 * A player's first name, for the scoreboard and the scorecards, where room is short. Two players with the same first
 * name get the first letter of their last name as well: "John S." and "John M.".
 */
export function firstName(r, p) {
  const w = (p.name || '').trim().split(/\s+/).filter(Boolean), f = w[0] || '';
  if (w.length < 2) return f;
  const twin = r.players.some((q) => q !== p && ((q.name || '').trim().split(/\s+/)[0] || '').toLowerCase() === f.toLowerCase());
  return twin ? f + ' ' + w[w.length - 1][0].toUpperCase() + '.' : f;
}
/** A side's name where room is short: a solo player by first name, a team by its own name. */
const shortSide = (r, s) => (!r.teams && s.members.length === 1 && firstName(r, s.members[0])) || s.name;
const shortMembers = (r, s, sep) => s.members.map((p) => firstName(r, p) || p.name).join(sep);
const faces = (s) => s.members.slice(0, 4).map((p) => ({ id: p.id, initial: (p.name || '?')[0].toUpperCase(), color: s.color }));

/** Everything the corner scoreboard needs for hole `h` (standings are through the holes before it). */
/** Shots are counted per player. When a team plays one ball they are counted per team. */
export function shotKey(r, who) { // callers with a hole in hand pass `at(r, h)`, so a round of several formats answers for that hole
  const p = r.players.find((x) => x.id === who);
  if (!p) return '';
  return teamEntry(r) ? 'T' + p.team : p.id;
}
/** The shot number the next clip by `who` would get on hole `h`. */
/**
 * In a scramble several players hit the same stroke, so counting clips would count too many.
 * Each clip carries the stroke it belongs to instead.
 */
export const sharedStrokes = (r) => teamEntry(r) && !!rules(r).tries;
/** A team's clips on a hole with the stroke each one counts as. An older clip with no stroke saved counts one on from the clip before. */
export function strokesOn(r, h, key) {
  r = at(r, h);
  let n = 0;
  return r.clips.filter((c) => c.h === h && !c.x && shotKey(r, c.who) === key).map((c) => { n = c.s || n + 1; return { c, s: n }; });
}
/**
 * The shot number the next clip by `who` would get on hole `h`.
 * With shared strokes a teammate's hit stays on the same stroke, and it moves on when a player who has
 * already hit this stroke hits again. `r.sOver` is the filmer's own correction for the next clip.
 */
export function nextShot(r, h, who) {
  r = at(r, h);
  const key = shotKey(r, who), list = strokesOn(r, h, key);
  if (!sharedStrokes(r)) return list.length + 1;
  const o = r.sOver; if (o && o.h === h && o.key === key) return o.n;
  if (!list.length) return 1;
  const cur = list[list.length - 1].s;
  return list.some((x) => x.s === cur && x.c.who === who) ? cur + 1 : cur;
}
const hitter = (r, who) => { const p = r.players.find((x) => x.id === who); return p && r.players.length > 1 ? firstName(r, p).slice(0, 12).toUpperCase() + ' \u00b7 ' : ''; };

/** The small label on a Reel: who, which hole and where. A Reel is one shot, so there are no scores to show. */
export function reelModel(r, details) {
  const t = r.tag || {}, d = details || {}, par = +t.par || 0, yd = Math.round(+t.yards) || 0, hole = Math.round(+t.hole) || 0;
  const club = clubName((d.id ? d.club : t.club) || '').toUpperCase(), to = Math.round(+d.yd) || 0; // once filmed, the club is the clip's own
  return {
    reel: true, rows: [], label: '', footer: '', now: '', info: '',
    name: (t.name || '').trim().toUpperCase(),
    facts: [hole ? 'HOLE ' + hole : '', par ? 'PAR ' + par : '', yd ? yd + ' YDS' : ''].filter(Boolean).join(' \u00b7 '),
    shot: [to && to !== yd ? to + (d.ft ? ' FT' : ' YDS') + ' TO THE PIN' : '', club].filter(Boolean).join(' \u00b7 '),
    place: (t.course || '').trim().toUpperCase(),
  };
}

export function boardModel(r, h, look, shot, who, details, settled) {
  if (r.reel) return reelModel(r, details);
  // `settled`: the sides whose score on this hole already counts, because the moment it was made has gone by (Set Score)
  const raw = rawOf(r);
  const on = settled && settled.length && r.scores[h] ? { ...raw, scores: { ...r.scores, [h]: Object.fromEntries(Object.entries(r.scores[h]).filter(([id]) => settled.includes(id))) } } : null;
  r = at(raw, h);
  const { S, carry } = on ? calc(at(on, h), h + 1) : calc(r, h);
  const lead = h > 0 || on ? leaderTest(r, S) : () => false;
  const yd = r.yards[h];
  return {
    hole: holeNo(r, h),
    label: look.label ? look.label.toUpperCase() : '',
    meta: [look.par && 'PAR ' + parOf(r, h), look.dist && yd ? yd + ' YDS' : ''].filter(Boolean),
    // who is hitting and which shot it is, on its own line so a long name never pushes it off the board
    now: look.shots && shot ? hitter(r, who) + 'SHOT ' + shot : '',
    info: look.shotInfo !== false && shot ? shotInfo(r, h, shot, details) : '',
    rows: ordered(r, S).map((s) => ({
      name: shortSide(r, s).toUpperCase(), sub: r.teams ? shortMembers(r, s, ' \u00b7 ').toUpperCase() : '',
      color: s.color, score: display(r, S, s) || '\u2013', lead: lead(s), faces: faces(s),
      hit: !!(shot && who) && S.length > 1 && (s.id === who || s.members.some((p) => p.id === who)), // the side playing this shot
    })),
    footer: rules(r).score === 'skins' ? carry + 1 + (carry ? ' SKINS' : ' SKIN') + ' ON THIS HOLE' : '',
  };
}

/** The full card shown when a hole ends: the nine in play, hole by hole, with totals. */
export function fullModel(r, h) {
  r = at(r, h);
  const closes = r.sTo === h + 1 && sides(r).length > 1; // the last hole of a stretch says how that game ended
  const { S } = calc(r, h + 1);
  const lead = leaderTest(r, S);
  const v = rules(r).score === 'points' ? S.map((s) => -sidePoints(r, s, h)) : S.map((s) => sideHole(r, s, h));
  const m = Math.min(...v);
  const solo = v.filter((x) => x === m).length === 1;
  const start = h < 9 ? 0 : 9;
  const cols = [];
  for (let i = start; i < Math.min(start + 9, r.holes); i++) cols.push({ i, n: holeNo(r, i), par: parOf(r, i), cur: i === h });
  const showPlayers = r.teams && !teamEntry(r) && S.length <= 5;
  return {
    hole: holeNo(r, h), par: parOf(r, h),
    head: headline(r, h, S, solo ? S[v.indexOf(m)] : null).toUpperCase(),
    lead: (closes ? rules(r).name + ': ' + leadLine(r, S, true).replace('It ends in a tie', 'Tied') : standing(r, S)).toUpperCase(),
    totLabel: { holes: 'MATCH', skins: 'SKINS', points: 'POINTS' }[rules(r).score] || 'TO PAR',
    cols,
    rows: ordered(r, S).map((s) => ({
      name: shortSide(r, s), color: s.color, faces: faces(s), lead: lead(s), total: display(r, S, s) || '\u2013',
      cells: cols.map((c) => { const i = c.i; if (i > h || !(r.scores[i] || i === h)) return null; const val = sideHole(r, s, i); return { v: val, d: val - sidePar(r, s, i) }; }),
    })),
    foot: showPlayers ? 'THIS HOLE   ' + units(r).map((u) => sn(r, u).toUpperCase() + ' ' + got(r, h, u.id)).join('   \u00b7   ') : '',
  };
}

function sideCards(r, S, value) {
  // beside a score, or among many, a player goes by first name so the name is never cut short
  return S.map((s) => ({ name: value || S.length > 4 ? shortSide(r, s) : s.name, sub: r.teams ? membersLine(s, ', ') : '', color: s.color, faces: faces(s), value: value ? value(s) : '' }));
}

export function introModel(r, look) {
  const S = sides(r);
  return {
    eye: (look.label ? look.label.toUpperCase() + ' \u00b7 ' : '') + formatName(r).toUpperCase() + ' \u00b7 ' + r.holes + (r.holes === 1 ? ' HOLE' : ' HOLES'),
    title: (S.length === 2 ? S[0].name + ' vs ' + S[1].name : S.length < 2 ? (S[0] ? S[0].name : formatName(r)) : S.length + (r.teams ? ' teams' : ' players') + ', one winner').toUpperCase(),
    sub: S.length < 2 ? 'A solo round. ' + r.holes + (r.holes === 1 ? ' hole' : ' holes') + ', every shot on camera.' : isMulti(r) ? stretchLine(r) : rules(r).note,
    sides: sideCards(r, S),
  };
}

/**
 * One player's introduction card: who they are, what they play off, and a couple of lines about them.
 * `known` is what they are known for and `fun` is a line of their own; both are optional and typed at setup.
 */
export function meetModel(r, pid) {
  const i = r.players.findIndex((p) => p.id === pid), p = r.players[i];
  if (!p) return null;
  const side = sides(r).find((s) => s.members.includes(p)), name = (p.name || '').trim() || 'Player ' + (i + 1), parts = name.split(/\s+/);
  const facts = [];
  const index = p.hcpx != null && p.hcpx !== '' ? +p.hcpx : p.hcp; // the card shows the handicap as typed, to one decimal; strokes are still given on the whole number
  if (index != null && index !== '' && (r.hcp && r.hcp.on || +index > 0)) facts.push(['HANDICAP', String(Math.round((+index || 0) * 10) / 10)]);
  if ((p.from || '').trim()) facts.push(['FROM', p.from.trim().toUpperCase()]);
  if (r.teams && side) facts.push(['TEAM', side.name.toUpperCase()]);
  return {
    id: p.id, n: i + 1, of: r.players.length, color: side ? side.color : COLORS.Blue, initial: name[0].toUpperCase(),
    first: parts.length > 1 ? parts.slice(0, -1).join(' ').toUpperCase() : '', last: parts[parts.length - 1].toUpperCase(),
    nick: (p.nick || '').trim(), facts, known: (p.known || '').trim(), fun: (p.fun || '').trim(),
  };
}

/** The card that opens a hole: its number, par, length and handicap, and how the game stands going into it. */
export function holeCardModel(r, h) {
  const yd = r.yards && r.yards[h], si = r.si && r.si[h], facts = ['PAR ' + parOf(r, h)];
  if (yd) facts.push(yd + ' YARDS');
  if (si) facts.push('HANDICAP ' + si);
  let status = '';
  const v = at(r, h);
  if (v !== r && v.sFrom === h && stretches(r).length > 1) status = rules(v).name + ' \u00b7 ' + (v.sTo - h < 2 ? 'Hole ' : 'Holes ') + stretchHoles(rawOf(r), { from: v.sFrom, to: v.sTo }); // a new stretch opens on its game
  else if (h > 0 && Object.keys(r.scores).some((k) => +k < h && +k >= (v.sFrom || 0))) status = standing(v, calc(v, h).S);
  return { no: holeNo(r, h), n: h + 1, of: r.holes, facts, status: status.toUpperCase(), note: ((r.hnotes || {})[h] || '').trim().toUpperCase() };
}
/* ---------- the extra cards ---------- */
const upper = (x) => String(x || '').trim().toUpperCase();
const handicapOf = (r, p) => { const v = p.hcpx != null && p.hcpx !== '' ? +p.hcpx : p.hcp; return v != null && v !== '' && (r.hcp && r.hcp.on || +v > 0) ? String(Math.round((+v || 0) * 10) / 10) : ''; };
const faceOf = (r, p) => { const s = sides(r).find((x) => x.members.includes(p)); return { id: p.id, initial: ((p.name || '?').trim()[0] || '?').toUpperCase(), color: s ? s.color : COLORS.Blue }; };
/** The hole a shot challenge is played on, or -1 when none is set up. */
export const contestHole = (r) => {
  if (!r.contest) return -1;
  if (r.contest.auto) { const h = r.pars.slice(0, r.holes).findIndex((p) => p === 3); if (h >= 0) return h; } // set by a video idea: the first par 3, whatever course is picked afterwards
  return r.contest.h >= 0 && r.contest.h < r.holes ? r.contest.h : -1;
};
/**
 * Each player's distance in the shot challenge, best first. A typed figure wins; for Longest Drive a player with
 * nothing typed gets the yards noted on their tee shot at that hole.
 */
export function contestRows(r) {
  const h = contestHole(r); if (h < 0) return [];
  const ld = r.contest.type === 'ld', v = r.contest.v || {};
  const rows = r.players.map((p) => {
    let n = +v[p.id] || 0;
    if (!n && ld) { const c = r.clips.find((x) => x.h === h && !x.x && !x.after && x.who === p.id); n = c && !c.ft ? +c.yd || 0 : 0; if (n && n === r.yards[h]) n = 0; } // the hole's own yardage is not a drive
    return { p, n };
  }).filter((x) => x.n > 0);
  return rows.sort((a, b) => (ld ? b.n - a.n : a.n - b.n));
}
/** Wins for each side in earlier finished rounds between the same two names, as [first, second, ties]. */
export function recordOf(r, past) {
  const S = sides(r); if (S.length !== 2) return null;
  const key = (x) => upper(x.name), a = key(S[0]), b = key(S[1]), rec = [0, 0, 0];
  (past || []).forEach((q) => {
    if (!q || q === r || q.id === r.id || !q.done || q.reel) return;
    const Q = sides(q); if (Q.length !== 2) return;
    const names = Q.map(key); if (!(names.includes(a) && names.includes(b)) || a === b) return;
    const { S: C } = calc(q, q.holes), lead = leaderTest(q, C), w = C.filter((x) => lead(x));
    if (w.length !== 1) rec[2]++; else rec[key(w[0]) === a ? 0 : 1]++;
  });
  return rec;
}
/** What a running counter says for one side going into a shot: `clipIndex` is the shot's place in the round's clips. */
export function countFor(r, look, h, who, clipIndex) {
  r = at(r, h);
  const key = shotKey(r, who), u = units(r).find((x) => x.id === key); if (!u || !look.counter) return null;
  const done = Object.keys(r.scores).map(Number).filter((x) => x < h);
  if (look.counter === 'putts') {
    const n = r.clips.filter((c, i) => i < clipIndex && !c.x && c.h >= 0 && c.club === 'putter' && shotKey(r, c.who) === key).length;
    return { label: 'PUTTS', val: String(n), name: upper(u.name), color: u.color };
  }
  if (!done.length) return null;
  const hit = done.filter((x) => { const d = got(r, x, u.id) - parOf(r, x); return look.counter === 'birdies' ? d < 0 : d <= 0; }).length;
  return look.counter === 'birdies' ? { label: 'BIRDIES', val: String(hit), name: upper(u.name), color: u.color } : { label: 'PARS OR BETTER', val: hit + ' OF ' + done.length, name: upper(u.name), color: u.color };
}
/** The name tag for a player's first shot of the round. */
export function lowerModel(r, pid) {
  const p = r.players.find((x) => x.id === pid); if (!p) return null;
  const side = sides(r).find((s) => s.members.includes(p)), hc = handicapOf(r, p);
  const sub = [(p.nick || '').trim(), hc ? 'Handicap ' + hc : '', r.teams && side ? side.name : ''].filter(Boolean).slice(0, 2).join('  \u00b7  ');
  return { name: upper(p.name) || 'PLAYER', sub: upper(sub), color: side ? side.color : COLORS.Blue };
}
/** The player an award card is about: the lowest scorer, or the first of them when two share it. */
function bestUnit(r) { const st = stats(r); return st.length && played(r) ? st.slice().sort((a, b) => a.st - b.st)[0] : null; }
/**
 * What one of the extra cards says. Every one has the same parts, and the drawing code lays out whichever are there:
 * `eye` a small label, `title` the headline, `sub` a line under it, `people` one or two faces with lines of their own,
 * `rows` of label and value, `grid` a list of short pairs in columns, and `logo` when the layout's logo belongs on it.
 * Returns null when the card has nothing to say, and then it is left out of the video.
 */
export function infoModel(r, look, kind) {
  const S = sides(r);
  if (kind === 'stakes') {
    const text = (r.stakes || '').trim(); if (!text) return null;
    return { eye: (ideaOf(r) || {}).eye || 'THE STAKES', title: upper(text), sub: formatName(r) + ' \u00b7 ' + r.holes + ' holes', people: S.length === 2 ? S.map((s) => ({ face: faces(s)[0], name: upper(s.name), color: s.color, lines: [] })) : null, vs: S.length === 2 };
  }
  if (kind === 'h2h') {
    if (S.length !== 2) return null;
    const rec = r.rec || [0, 0, 0], games = rec[0] + rec[1] + rec[2];
    return {
      eye: upper(formatName(r)) + ' \u00b7 ' + r.holes + ' HOLES', title: 'HEAD TO HEAD', sub: games ? 'Record in Round Reel: ' + rec[0] + ' \u2013 ' + rec[1] + (rec[2] ? ', ' + rec[2] + (rec[2] === 1 ? ' tie' : ' ties') : '') : 'First meeting in Round Reel', vs: true,
      people: S.map((s, i) => {
        const p = s.members[0], hc = !r.teams && p ? handicapOf(r, p) : '';
        const lines = r.teams ? [s.members.length > 2 ? s.members.slice(0, -1).map((p) => p.name).join(', ') + ' & ' + s.members[s.members.length - 1].name : membersLine(s, ' & ')] : [hc ? 'HANDICAP ' + hc : '', upper(p.from), upper(p.known)].filter(Boolean);
        return { face: faces(s)[0], name: upper(s.name), color: s.color, lines: lines.map(upper).slice(0, 3), big: games ? String(rec[i]) : '' };
      }),
    };
  }
  if (kind === 'bag') {
    const p = r.players.find((x) => x.id === r.me), bag = r.bag || {}; if (!p) return null;
    const grid = CLUBS.filter((c) => +bag[c[0]] > 0).map((c) => [upper(c[1]), bag[c[0]] + ' YDS']); if (grid.length < 3) return null;
    return { eye: "WHAT'S IN THE BAG", title: upper(p.name), sub: grid.length + ' clubs', people: [{ face: faceOf(r, p), name: '', color: faceOf(r, p).color, lines: [] }], grid };
  }
  if (kind === 'contest') {
    const h = contestHole(r), rows = contestRows(r); if (h < 0 || !rows.length) return null;
    const ld = r.contest.type === 'ld', unitWord = ld ? ' YDS' : ' FT';
    return {
      eye: 'HOLE ' + holeNo(r, h) + ' \u00b7 PAR ' + parOf(r, h), title: ld ? 'LONGEST DRIVE' : 'CLOSEST TO THE PIN', sub: '',
      rows: rows.slice(0, 6).map((x, i) => ({ label: upper(x.p.name), val: x.n + unitWord, color: faceOf(r, x.p).color, face: faceOf(r, x.p), best: i === 0 && (rows.length === 1 || rows[1].n !== x.n) })),
    };
  }
  if (kind === 'turn') {
    if (r.holes <= 9) return null;
    const { S: C } = calc(r, 9), front = (s) => { let st = 0, par = 0; for (let h = 0; h < 9; h++) if (r.scores[h]) { st += sideHole(r, s, h); par += sidePar(r, s, h); } return { st, par }; };
    const R = ranked(r, C), lead = leaderTest(r, C);
    return {
      eye: 'AT THE TURN \u00b7 ' + upper(formatName(r)), title: upper(standing(r, C) || leadLine(r, C, false)), sub: 'Front nine',
      rows: R.slice(0, 6).map((s) => { const f = front(s); return { label: upper(s.name), val: rules(r).score === 'par' ? f.st + '  (' + fmtPar(f.st - f.par) + ')' : (display(r, C, s) || '\u2013') + '   \u00b7   ' + f.st, color: s.color, face: faces(s)[0], best: lead(s) }; }),
    };
  }
  if (kind === 'potr') {
    const u = bestUnit(r); if (!u) return null;
    let bestH = null; Object.keys(r.scores).forEach((h) => { const d = got(r, +h, u.id) - parOf(r, +h); if (!bestH || d < bestH.d) bestH = { d, h: +h }; });
    const far = Math.max(0, ...r.clips.filter((c) => !c.x && c.h >= 0 && !c.ft && shotKey(r, c.who) === u.id).map((c) => +c.yd || 0));
    const word = (d) => (d <= -3 ? 'ALBATROSS' : d === -2 ? 'EAGLE' : d === -1 ? 'BIRDIE' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : '+' + d);
    const p = r.players.find((x) => x.id === u.id), face = p ? faceOf(r, p) : { id: u.id, initial: (u.name || '?')[0].toUpperCase(), color: u.color };
    return {
      eye: S.length < 2 ? 'ROUND SUMMARY' : 'PLAYER OF THE ROUND', title: upper(u.name), sub: '', people: [{ face, name: '', color: u.color, lines: [] }],
      rows: [
        { label: 'SCORE', val: u.st + '  (' + fmtPar(u.toPar) + ')' },
        u.b ? { label: 'BIRDIES OR BETTER', val: String(u.b) } : null,
        { label: 'PARS', val: String(u.p) },
        bestH ? { label: 'BEST HOLE', val: word(bestH.d) + ' ON ' + holeNo(r, bestH.h) } : null,
        far ? { label: 'LONGEST SHOT NOTED', val: far + ' YDS' } : null,
      ].filter(Boolean),
    };
  }
  if (kind === 'outro') return { eye: upper(look.label) || upper(formatName(r)), title: 'THANKS FOR WATCHING', sub: (look.outroText || '').trim(), logo: true, center: true };
  return null;
}

/** The name golf gives a score that beats par, or '' for anything else. */
/** What a score on a hole is called: BIRDIE, PAR, DOUBLE BOGEY. */
export function resultWord(strokes, par) {
  const d = strokes - par;
  return popWord(strokes, par) || (d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : d === 2 ? 'DOUBLE BOGEY' : d === 3 ? 'TRIPLE BOGEY' : '+' + d);
}
/** The clip `c` has a Set Score moment that falls inside what is kept of it. */
export const hasMoment = (c) => !!c && c.sc != null && c.sc > c.a && c.sc < c.b;
/**
 * Set Score. A shot can carry the moment the score was made (`sc`, a time in the clip): the putt dropping. From then
 * on the scoreboard counts that hole, and a tag under it says what was made. In stroke play with every golfer on
 * their own, each side's score counts from its own moment. In every other game a hole is decided between the sides,
 * so the board changes for everyone at the last moment marked on the hole.
 * Each shot of the hole gets `settled` (the sides already counted as it starts) and a marked one gets
 * `set: { at, ids, tag }`: seconds into the shot, who counts from then, and the tag.
 */
function setMoments(r, out, first, h) {
  if (r.reel || !r.scores[h]) return;
  r = at(r, h);
  const U = units(r), each = rules(r).score === 'par' && !r.teams, done = [];
  const shots = out.slice(first).filter((x) => x.k === 'clip' && !x.x && !x.replay && x.h === h), marked = shots.filter((x) => hasMoment(r.clips[x.i]));
  if (!marked.length) return;
  for (const it of shots) {
    if (done.length) it.settled = [...done];
    if (!marked.includes(it)) continue;
    const u = U.find((x) => x.id === shotKey(r, it.who)) || (U.length === 1 ? U[0] : null), n = u ? r.scores[h][u.id] : null;
    (each ? (u ? [u.id] : []) : it === marked[marked.length - 1] ? U.map((x) => x.id) : []).forEach((id) => { if (!done.includes(id)) done.push(id); });
    it.set = { at: Math.round((r.clips[it.i].sc - it.a) * 100) / 100, ids: [...done], tag: n != null ? { word: resultWord(n, parOf(r, h)), name: U.length > 1 ? u.name : '', color: u.color, d: n - parOf(r, h) } : null };
    if (u) shots.forEach((x) => { if (x.pop && shotKey(r, x.who) === u.id) x.pop.off = true; }); // the tag says it at the moment itself, so not again at the end of the shot
  }
}
/** A replay that follows a shot shows the board as that shot left it. */
function settleReplays(out, first) {
  out.slice(first).forEach((x, i, all) => { if (!x.replay) return; const src = all.slice(0, i).reverse().find((y) => y.k === 'clip' && !y.replay && y.i === x.i), s = src && (src.set ? src.set.ids : src.settled); if (s && s.length) x.settled = [...s]; });
}

export function popWord(strokes, par) {
  const d = strokes - par;
  return strokes === 1 && par > 2 ? 'HOLE IN ONE' : d <= -3 ? 'ALBATROSS' : d === -2 ? 'EAGLE' : d === -1 ? 'BIRDIE' : '';
}

/** The round in numbers, side by side: the best figure in each row is marked, unless everyone has the same. */
export function statsModel(r) {
  const st = stats(r).slice().sort((a, b) => a.st - b.st).slice(0, 4), n = played(r);
  const best = (u) => { let m = null; Object.keys(r.scores).forEach((h) => { const d = got(r, +h, u.id) - parOf(r, +h); if (m == null || d < m.d) m = { d, h: +h }; }); return m; };
  const word = (m) => (!m ? '\u2013' : (m.d <= -3 ? 'ALBATROSS' : m.d === -2 ? 'EAGLE' : m.d === -1 ? 'BIRDIE' : m.d === 0 ? 'PAR' : m.d === 1 ? 'BOGEY' : '+' + m.d));
  const row = (label, f, dir) => { const v = st.map(f), t = dir > 0 ? Math.max(...v) : Math.min(...v), same = v.every((x) => x === v[0]); return { label, vals: v.map(String), best: v.map((x) => !same && x === t) }; };
  const bh = st.map(best), bd = bh.map((m) => (m ? m.d : 99)), bt = Math.min(...bd), bsame = bd.every((x) => x === bd[0]);
  return {
    eye: n + (n === 1 ? ' HOLE' : ' HOLES') + ' \u00b7 ' + formatName(r).toUpperCase(), title: 'ROUND STATS',
    cols: st.map((u) => ({ name: sn(r, u).toUpperCase(), color: u.color })),
    rows: [
      row('BIRDIES OR BETTER', (x) => x.b, 1), row('PARS', (x) => x.p, 1), row('BOGEYS OR WORSE', (x) => x.bo, -1),
      { label: 'BEST HOLE', vals: bh.map(word), best: bd.map((x) => !bsame && x === bt) },
      row('STROKES', (x) => x.st, -1),
    ],
  };
}

export function finalModel(r) {
  const { S } = calc(r, r.holes);
  const n = played(r);
  return {
    eye: 'FINAL \u00b7 ' + n + (n === 1 ? ' HOLE' : ' HOLES') + ' \u00b7 ' + formatName(r).toUpperCase(),
    title: leadLine(r, S, true).toUpperCase(),
    sub: (isMulti(r) && S.length > 1 ? stretchResults(r).map((x) => x.name + ': ' + x.text) : awards(r).map((a) => a.t + ': ' + a.n)).join('   \u00b7   '),
    sides: sideCards(r, ranked(r, S), (s) => display(r, S, s) || '\u2013'),
  };
}

/** The closing scorecard: the same hole by hole card shown after each hole, for the whole round, with the winner marked. */
export function finalCardModel(r) {
  const { S } = calc(r, r.holes), lead = leaderTest(r, S), n = played(r);
  const lastPlayed = Math.max(0, ...Object.keys(r.scores).map(Number));
  const count = r.holes > 9 && lastPlayed >= 9 ? r.holes : Math.min(9, r.holes); // a round that stopped on the front nine shows nine columns
  const cols = [];
  for (let i = 0; i < count; i++) cols.push({ i, n: holeNo(r, i), par: parOf(r, i), cur: false });
  const a = awards(r);
  return {
    final: true, chip: 'FINAL',
    head: leadLine(r, S, true).toUpperCase(),
    lead: n + (n === 1 ? ' HOLE' : ' HOLES') + ' \u00b7 ' + formatName(r).toUpperCase(),
    totLabel: { holes: 'MATCH', skins: 'SKINS', points: 'POINTS', multi: S.length > 1 ? 'GAMES' : '' }[rules(r).score] || 'TO PAR',
    cols,
    rows: ranked(r, S).map((s) => ({
      name: shortSide(r, s), color: s.color, faces: faces(s), lead: lead(s), win: lead(s), total: display(r, S, s) || '\u2013',
      cells: cols.map((c) => { const i = c.i; if (!r.scores[i]) return null; const val = sideHole(r, s, i); return { v: val, d: val - sidePar(r, s, i) }; }),
    })),
    foot: (isMulti(r) && S.length > 1 ? stretchResults(r).map((x) => (x.name + ': ' + x.text).toUpperCase()) : a.map((x) => x.t.toUpperCase() + ': ' + x.n.toUpperCase())).join('   \u00b7   '),
  };
}


/**
 * How far a clip is cropped in at a moment of it. Only clips that the app zoomed by cropping carry
 * this: `z` for one zoom all the way through, or `zk`, a list of [seconds, zoom] steps when the zoom
 * moved while it recorded. A clip zoomed by the phone's own lens needs nothing, the zoom is in the picture.
 */
export function zoomAt(c, t) {
  const k = c && c.zk;
  if (!k || !k.length) return (c && c.z) || 1;
  let z = k[0][1];
  for (const [at, v] of k) { if (at > t + 1e-6) break; z = v; }
  return z;
}
/** The finished video in order: opening card, each hole's clips, a recap after each scored hole, final card. */
export function timeline(r, look) {
  const out = [];
  if (!r.started) return out;
  if (r.reel) { // a Reel is the one shot and nothing else: no opening card, no scorecards
    r.clips.forEach((c, i) => out.push({ k: 'clip', group: 'Reel', h: 0, i, id: c.id, shot: 1, who: c.who || '', z: c.z || 1, a: c.a, b: c.b, len: Math.max(0, c.b - c.a), star: !!c.star, club: c.club || '', yd: c.yd || 0, ft: !!c.ft }));
    return out;
  }
  // Extras are clips with no scoreboard: the filmed intro (hole -1), and anything else that is not a golf shot.
  const extra = (c, i, group) => out.push({ k: 'clip', x: true, group, h: c.h, i, id: c.id, shot: 0, who: '', au: !!c.au, label: c.au ? 'Voice' : c.h < 0 ? 'Intro clip' : 'Extra', z: c.z || 1, a: c.a, b: c.b, len: Math.max(0, c.b - c.a), star: !!c.star });
  // The opening card plays on its own, or over the start of the first filmed intro when the look asks for that.
  // A voice recording has no picture, so the opening card always plays over it.
  const firstIntro = r.clips.find((c) => c.h < 0), over = firstIntro && (look.introBg === 'clip' || firstIntro.au);
  if (!over) out.push({ k: 'intro', group: 'Open', label: 'Intro', len: INTRO_SECONDS });
  r.clips.forEach((c, i) => { if (c.h >= 0 || c.pid) return; extra(c, i, 'Open'); if ((over && c === firstIntro) || c.au) Object.assign(out[out.length - 1], { card: 'intro', label: c.au ? 'Voice' : 'Intro' }); });
  // Player introductions: one card each, at the side of the picture. They play over the filmed intro for as long as it
  // lasts, after the opening card has gone, and any players it has no room for get a few seconds of their own after it.
  // A player's own filmed intro comes next, in playing order, with that player's card on it for the first twelve seconds, or until a second before it ends.
  const own = new Set();
  r.players.forEach((p) => r.clips.forEach((c, i) => {
    if (c.h >= 0 || c.pid !== p.id || own.has(p.id)) return;
    own.add(p.id); extra(c, i, 'Open'); const it = out[out.length - 1];
    it.label = ((p.name || '').trim().split(/\s+/)[0] || 'Player').slice(0, 8); it.pid = p.id;
    if (!c.au && it.len > 1) it.meet = [{ pid: p.id, at: 0.3, dur: Math.max(1, Math.min(12, it.len - 1.3)) }]; // the card slides in, then out again after twelve seconds, or a second before a shorter clip ends
  }));
  if (look.meet) {
    const ids = r.players.map((p) => p.id).filter((id) => !own.has(id)), host = out.find((x) => x.k === 'clip' && x.h < 0 && !x.au && !x.pid);
    if (host) { const from = host.card === 'intro' ? INTRO_SECONDS : 0.4; host.meet = []; while (ids.length && from + (host.meet.length + 1) * MEET_SECONDS <= host.len + 0.05) host.meet.push({ pid: ids.shift(), at: from + host.meet.length * MEET_SECONDS }); }
    ids.forEach((pid) => { const p = r.players.find((x) => x.id === pid); out.push({ k: 'meet', group: 'Open', pid, label: ((p.name || '').trim().split(/\s+/)[0] || 'Player').slice(0, 8), len: MEET_SECONDS }); });
  }
  // The extra cards that set the round up, after everyone is introduced: head to head, the bag, then what is at stake.
  const info = (kind, group, label, extra) => { if (look[kind] && infoModel(r, look, kind)) out.push({ k: 'info', kind, group, label, len: INFO_SECONDS, ...extra }); };
  info('h2h', 'Open', 'Versus'); info('bag', 'Open', 'Bag'); info('stakes', 'Open', 'Stakes');
  const last = r.done ? r.holes : r.hole + 1, tagged = new Set(), pics = !!(r.bgs && r.bgs.length);
  for (let h = 0; h < last; h++) {
    const count = {}, first = out.length, v = at(r, h);
    // a card to open the hole, when the look asks for one and something was filmed on it
    if ((look.holeCards || look.flyover) && r.clips.some((c) => c.h === h && !c.after && !c.end)) out.push({ k: 'hole', group: 'Hole ' + holeNo(r, h), h, label: look.flyover && pics ? 'Flyover' : 'Card', len: HOLE_SECONDS + (look.flyover && pics ? 1.4 : 0), fly: !!(look.flyover && pics) }); // a flyover needs a course photo to fly over; without one it is the plain hole card
    r.clips.forEach((c, i) => {
      if (c.h !== h || c.after) return;
      if (c.x) return extra(c, i, 'Hole ' + holeNo(r, h));
      const key = shotKey(v, c.who), shot = (count[key] = (sharedStrokes(v) && c.s) || (count[key] || 0) + 1);
      out.push({ k: 'clip', group: 'Hole ' + holeNo(r, h), h, i, id: c.id, shot, who: c.who || '', z: c.z || 1, a: c.a, b: c.b, len: Math.max(0, c.b - c.a), star: !!c.star, club: c.club || '', yd: c.yd || 0, ft: !!c.ft });
      const it = out[out.length - 1];
      // a name tag the first time each player hits, and the running tally for whoever is hitting
      if (look.lower && c.who && !tagged.has(c.who) && it.len >= 2) { tagged.add(c.who); const lm = lowerModel(r, c.who); if (lm) it.lower = lm; }
      if (look.counter && it.len >= 2) { const cm = countFor(r, look, h, c.who, i); if (cm) it.count = cm; }
    });
    // How the game stands, over the first shot of the hole. The hole card already says it, so one or the other.
    if (look.status && !look.holeCards && !look.flyover && h > 0) {
      const m = holeCardModel(r, h), it = out.slice(first).find((x) => x.k === 'clip' && x.len >= 1.5);
      if (it && m.status) it.status = { text: m.status, label: 'THRU ' + h };
    }
    const finished = r.scores[h] && (h < r.hole || r.stage === 'recap' || r.done);
    // A score that beats par is called out over the end of the last shot that side hit on the hole.
    if (finished && look.pops !== false) units(v).forEach((u) => {
      const n = r.scores[h][u.id], word = n != null ? popWord(n, parOf(r, h)) : '';
      if (!word) return;
      for (let i = out.length - 1; i >= first; i--) { const it = out[i]; if (it.k === 'clip' && !it.x && it.h === h && shotKey(v, it.who) === u.id && it.len >= 1) { it.pop = { word, name: u.name, color: u.color }; break; } }
    });
    setMoments(r, out, first, h);
    // A slow-motion replay follows every starred shot and every shot that made a birdie or better. With a tracer it is
    // the moment of the hit and the flight; without one, where the hit is not known, it is the last seconds of the clip.
    if (look.replay) for (let i = out.length - 1; i >= first; i--) {
      const it = out[i], c = r.clips[it.i];
      if (it.k !== 'clip' || it.x || it.au || !(it.star || it.pop) || it.len < 1.5) continue;
      let a = Math.max(it.a, it.b - REPLAY_SOURCE), b = it.b;
      if (c && c.tr) { a = Math.max(it.a, c.tr.t0 - 0.5); b = Math.min(it.b, a + REPLAY_SOURCE); }
      if (b - a < 1) continue;
      out.splice(i + 1, 0, { k: 'clip', replay: true, rate: REPLAY_RATE, label: 'Replay', group: it.group, h: it.h, i: it.i, id: it.id, shot: it.shot, who: it.who, z: it.z, a, b, len: (b - a) / REPLAY_RATE, club: it.club, yd: it.yd, ft: it.ft });
    }
    settleReplays(out, first);
    if (finished && contestHole(r) === h) info('contest', 'Hole ' + holeNo(r, h), 'Challenge', { h });
    if (finished && look.recap) out.push({ k: 'recap', group: 'Hole ' + holeNo(r, h), h, label: 'Recap', len: RECAP_SECONDS });
    // extras filmed after the hole was finished play after its scorecard
    r.clips.forEach((c, i) => { if (c.h === h && c.after) extra(c, i, 'Hole ' + holeNo(r, h)); });
    if (h === 8 && finished && (r.done || r.hole > 8)) info('turn', 'Turn', 'Turn');
  }
  if (r.done) {
    // The closing scorecard plays over a plain colour, or over the closing video when one was filmed and the look asks for it.
    const i = r.clips.findIndex((c) => c.end), c = r.clips[i];
    const potr = look.potr && infoModel(r, look, 'potr') ? [{ k: 'info', kind: 'potr', group: 'Close', label: 'Best', len: INFO_SECONDS }] : [];
    if (c && (look.finalBg === 'clip' || c.au)) out.push({ k: 'clip', x: true, au: !!c.au, card: 'final', group: 'Close', h: c.h, i, id: c.id, shot: 0, who: '', label: 'Final', z: c.z || 1, a: c.a, b: c.b, len: Math.max(FINAL_SECONDS + WINNER_SECONDS, c.b - c.a) });
    else out.push({ k: 'final', group: 'Close', label: 'Final', len: FINAL_SECONDS }, ...(look.stats ? [{ k: 'stats', group: 'Close', label: 'Stats', len: STATS_SECONDS }] : []), ...potr, ...(alone(r) ? [] : [{ k: 'winner', group: 'Close', label: 'Winner', len: WINNER_SECONDS }])); // no winner card when one plays alone
    if (out[out.length - 1].k === 'clip') { if (look.stats) out.push({ k: 'stats', group: 'Close', label: 'Stats', len: STATS_SECONDS }); out.push(...potr); }
    info('outro', 'Close', 'Outro');
  }
  // a quick dip to black where one hole ends and the next begins
  if (look.fade) for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i]; if (a.group !== b.group && /^Hole /.test(a.group) && /^Hole /.test(b.group)) { a.fadeOut = true; b.fadeIn = true; } }
  return out;
}

/**
 * The short version of the round: the opening card, the best shots, and the closing cards.
 * The best shots are the ones you starred and the ones that made a birdie or better. When that is fewer
 * than three, the last shot of every hole joins them, so there is always something to show.
 */
export const SHORT_SECONDS = 58; // a Short stays under a minute, which every app that plays them allows
/** How the video looks as a Short: upright, with only the scoreboard and the pop-ups, and nothing that needs a wide picture. */
export const shortLook = (look) => ({ ...look, ...EXTRA_OFF, shape: 'tall', fit: 'fill', corner: 'tr', full: false, holeCards: false, status: false, fade: false, meet: false, stats: false, replay: false, counter: '', introBg: 'card', finalBg: 'color' });
/**
 * A Short cut from the round: the best shots, each kept to a few seconds from just before the hit, then the winner
 * card. The shots are the ones the highlight reel picks. With more than fit, starred shots and scores under par stay.
 */
export function shortCut(r, look) {
  const hl = highlightReel(r, { ...shortLook(look), shape: look.shape });
  let shots = hl.filter((x) => x.k === 'clip' && !x.replay);
  if (!shots.length) return [];
  const end = hl.find((x) => x.k === 'winner'), room = SHORT_SECONDS - (end ? end.len : 0), MIN = 4, MAX = 9;
  const most = Math.max(1, Math.floor(room / MIN));
  if (shots.length > most) { const rank = (x) => (x.star ? 2 : 0) + (x.pop ? 1 : 0), keep = new Set(shots.map((x, i) => [x, i]).sort((a, b) => rank(b[0]) - rank(a[0]) || a[1] - b[1]).slice(0, most).map((p) => p[0])); shots = shots.filter((x) => keep.has(x)); }
  const each = Math.min(MAX, room / shots.length);
  const cut = shots.map((x) => {
    const c = r.clips[x.i] || {}, hit = c.tr ? c.tr.t0 : c.hit, from = hit != null && hit - 1.5 > x.a && hit < x.b ? hit - 1.5 : x.a; // start just before the hit, when it is known
    const a = Math.round(from * 10) / 10, b = Math.min(x.b, a + each);
    return { ...x, a, b, len: Math.max(0, b - a), fadeIn: false, fadeOut: false };
  }).filter((x) => x.len > 0.5);
  return cut.length ? [...cut, ...(end ? [end] : [])] : [];
}
/** The name a part of the video is known by, for the things kept against it: its music level and its voiceover. */
export const partKey = (it) => (it.k === 'clip' ? it.id : it.k === 'recap' ? 'recap' + it.h : it.k === 'info' ? 'info-' + it.kind : it.k);
export function highlightReel(r, look) {
  if (!r.started || r.reel) return [];
  const T = timeline(r, { ...look, pops: true, holeCards: false, status: false, fade: false, meet: false, stats: false, introBg: 'card', finalBg: 'color', ...EXTRA_OFF }).filter((x) => !x.replay || look.replay);
  const all = T.filter((x) => x.k === 'clip' && !x.x && !x.au && x.len > 0), shots = all.filter((x) => !x.replay), pick = new Set(shots.filter((x) => x.star || x.pop));
  if (pick.size < 3) shots.forEach((x, i) => { const n = shots[i + 1]; if (!n || n.h !== x.h) pick.add(x); });
  const mid = all.filter((x, i) => pick.has(x) || (x.replay && pick.has(all[i - 1]))); // a replay goes wherever its shot goes
  if (!mid.length) return [];
  if (look.pops === false) mid.forEach((x) => delete x.pop);
  if (look.fade) mid.forEach((x, i) => { if (i) x.fadeIn = true; if (i < mid.length - 1) x.fadeOut = true; });
  return [T.find((x) => x.k === 'intro'), ...mid, ...T.filter((x) => x.k === 'final' || x.k === 'winner')].filter(Boolean);
}

/** Fill in par for anyone without a score, so the hole counts. */
export function commitHole(r, h) {
  r.scores[h] = r.scores[h] || {};
  units(at(r, h)).forEach((u) => { if (r.scores[h][u.id] == null) r.scores[h][u.id] = parOf(r, h); });
}

export function setScore(r, h, id, delta) {
  commitHole(r, h);
  r.scores[h][id] = Math.max(1, Math.min(15, r.scores[h][id] + delta));
}

export const scoreWord = (d) => ({ '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey' }[d] || (d > 0 ? '+' + d : Math.abs(d) + ' under'));


/**
 * What YouTube asks for when a video is uploaded, written from the round: { title, description, tags, chapters }.
 * The chapters are where each part of the video starts, taken from the same running order the video is built from, so
 * a viewer can jump to any hole. The title never gives the result away.
 */
export function youtubeKit(r, look) {
  const S = sides(r), R = rules(r), course = ((r.course && r.course.name) || '').trim(), n = r.holes, holes = n + (n === 1 ? ' hole' : ' holes'), Holes = n + (n === 1 ? ' Hole' : ' Holes');
  const names = S.map((s) => s.name.trim()).filter(Boolean), clock = (t) => { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + sec : m + ':' + sec; };
  const who = names.length === 1 ? names[0] : names.length === 2 ? names[0] + ' vs ' + names[1] : names.length <= 4 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.length + ' Players';
  const what = names.length === 1 ? Holes + (course ? ' at ' + course : '') : formatName(r) + (course ? ' at ' + course : ', ' + Holes);
  const idea = ideaOf(r), hook = idea && idea.hook ? (idea.hook === true ? (r.stakes || '').trim() : idea.hook) : ''; // a video made from an idea leads with it
  let title = (hook ? hook + ' | ' + who + (course ? ' at ' + course : '') : who + ' | ' + what).replace(/\s+/g, ' ').trim();
  if (title.length > 100) title = title.slice(0, 97).trim() + '...';
  // chapters: the start of each part of the video
  const chapters = []; let t = 0, last = null;
  for (const x of timeline(r, look)) {
    if (x.group !== last) {
      last = x.group; let name = x.group || 'Round';
      const m = /^Hole (\d+)$/.exec(name), h = m ? r.holes && [...Array(r.holes).keys()].find((i) => String(holeNo(r, i)) === m[1]) : null;
      if (m && h != null) name += ' (Par ' + r.pars[h] + (r.yards && r.yards[h] ? ', ' + r.yards[h] + ' yards' : '') + ')';
      if (name === 'Open') name = 'Intro'; if (name === 'Close') name = 'Final Scorecard';
      // YouTube wants the first chapter at 0:00 and each one at least ten seconds long
      if (!chapters.length) chapters.push([0, name]); else if (t - chapters[chapters.length - 1][0] >= 10) chapters.push([t, name]); else chapters[chapters.length - 1][1] = name; // a part too short to be a chapter gives its place to the one that follows
    }
    t += x.len;
  }
  const lines = chapters.length >= 3 ? chapters.map(([at, name]) => clock(at) + ' ' + name) : [];
  const first = names.length === 1 ? names[0] + ' plays ' + holes + (course ? ' at ' + course : '') + ', every shot on camera.'
    : (names.length === 2 ? names[0] + ' and ' + names[1] : who) + (names.length > 4 ? ' play ' : names.length === 2 ? ' go head to head in ' : ' play ') + holes + ' of ' + formatName(r).toLowerCase() + (course ? ' at ' + course : '') + '.' + (r.stakes ? ' On the line: ' + r.stakes + '.' : '');
  const slug = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const hash = ['#golf', '#golfvlog', '#' + slug(R.name), ...(course ? ['#' + slug(course)] : [])].filter((x, i, a) => x.length > 1 && a.indexOf(x) === i).slice(0, 4);
  const description = [first, ...(lines.length ? ['', 'Chapters', ...lines] : []), '', 'Filmed and edited on a phone with Round Reel.', '', hash.join(' ')].join('\n');
  const tags = ['golf', 'golf vlog', 'golf course vlog', R.name.toLowerCase(), names.length === 2 ? 'golf match' : names.length === 1 ? 'solo round' : 'golf with friends', ...(course ? [course.toLowerCase()] : []), holes, ...names.map((x) => x.toLowerCase())]
    .filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
  // the same round as a Short: a title of its own, with the tag that tells YouTube what it is
  let short = ((hook || who) + ' | Best Shots' + (course ? ' at ' + course : '')).replace(/\s+/g, ' ').trim(); if (short.length > 91) short = short.slice(0, 88).trim() + '...';
  return { title, description, tags, chapters, short: short + ' #Shorts' };
}
