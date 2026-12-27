// The games people play, the rules that usually go with them, and the crew's task lists.
// Nothing here touches the page or storage, so it can be tested with Node.

export const STABLEFORD = { albatross: 5, eagle: 4, birdie: 3, par: 2, bogey: 1, double: 0 };
export const MODIFIED = { albatross: 8, eagle: 5, birdie: 2, par: 0, bogey: -1, double: -3 };

/**
 * Every format is a small set of choices:
 *   score: 'par' (strokes to par), 'points', 'holes' (holes won, match play) or 'skins'
 *   count: 'best' (best ball on the side), 'total' (every ball added up) or 'team' (one ball per side)
 *   ball:  'own' (everyone plays their own ball) or 'team' (the side plays one ball)
 */
export const FORMATS = [
  { id: 'stroke', name: 'Stroke play', note: 'Every stroke counts. A team adds up all of its players.', score: 'par', count: 'total', ball: 'own' },
  { id: 'match', name: 'Match play', note: 'Win a hole with the lower score. A team uses its best ball.', score: 'holes', count: 'best', ball: 'own' },
  { id: 'bestball', name: 'Best ball (four-ball)', note: 'Everyone plays their own ball. The lowest score on the team counts on each hole.', score: 'par', count: 'best', ball: 'own' },
  { id: 'scramble', name: 'Scramble', note: 'Everyone hits, the team picks the best shot, and all play from there. One score per team.', score: 'par', count: 'team', ball: 'team', hit: 'Ball used' },
  { id: 'shamble', name: 'Shamble', note: 'Everyone tees off and the team picks the best drive. From there each plays their own ball and the best score counts.', score: 'par', count: 'best', ball: 'own' },
  { id: 'altshot', name: 'Alternate shot (foursomes)', note: 'Partners take turns hitting one ball. One score per team.', score: 'par', count: 'team', ball: 'team', hit: 'Hit by' },
  { id: 'chapman', name: 'Chapman (Pinehurst)', note: 'Both partners tee off, swap balls for the second shot, then pick one ball and alternate in. One score per team.', score: 'par', count: 'team', ball: 'team', hit: 'Hit by' },
  { id: 'skins', name: 'Skins', note: 'The lowest score wins the hole outright and takes the skin. A tied hole carries its skin to the next.', score: 'skins', count: 'best', ball: 'own', carry: true },
  { id: 'stableford', name: 'Stableford', note: 'Points on each hole: albatross 5, eagle 4, birdie 3, par 2, bogey 1. Most points wins.', score: 'points', count: 'best', ball: 'own', points: STABLEFORD },
  { id: 'modified', name: 'Modified Stableford', note: 'Points that reward attacking: albatross 8, eagle 5, birdie 2, par 0, bogey minus 1, double or worse minus 3.', score: 'points', count: 'best', ball: 'own', points: MODIFIED },
  { id: 'custom', name: 'Custom game', note: 'Build your own: how a hole is won, how a team counts, and what the points are.', score: 'par', count: 'best', ball: 'own' },
];

export const SCORE_KINDS = [
  { id: 'par', name: 'Strokes to par', note: 'Lowest total wins.' },
  { id: 'holes', name: 'Holes won', note: 'Win a hole outright to go up, like match play.' },
  { id: 'points', name: 'Points', note: 'Points on every hole, most points wins.' },
  { id: 'skins', name: 'Skins', note: 'Win a hole outright to take the skin.' },
];
export const COUNT_KINDS = [
  { id: 'best', name: 'Best ball', note: 'The best score on the team counts.' },
  { id: 'total', name: 'Every ball', note: 'Every score on the team is added up.' },
  { id: 'team', name: 'One team ball', note: 'The team plays one ball and has one score.' },
];

export const newCustom = () => ({ name: 'My game', score: 'par', count: 'best', carry: true, points: { ...STABLEFORD } });

/** The resolved rules for one stretch of holes. A stretch can override how its format is scored. */
export function rulesFor(event, segment) {
  const base = FORMATS.find((f) => f.id === (segment && segment.format)) || FORMATS[1];
  let r = { ...base, points: { ...(base.points || STABLEFORD) } };
  if (base.id === 'custom') {
    const c = { ...newCustom(), ...((event && event.custom) || {}) };
    r = { ...r, name: (c.name || '').trim() || 'Custom game', score: c.score, count: c.count, ball: c.count === 'team' ? 'team' : 'own', carry: c.carry !== false, points: { ...STABLEFORD, ...(c.points || {}) }, hit: c.count === 'team' ? 'Hit by' : undefined };
    r.note = customNote(r);
  }
  if (segment && segment.score && SCORE_KINDS.some((k) => k.id === segment.score)) r.score = segment.score;
  if (r.score === 'skins' && r.carry === undefined) r.carry = true;
  return r;
}

export function customNote(r) {
  const how = { par: 'Strokes to par, lowest total wins.', points: 'Points on every hole, most points wins.', holes: 'Win holes outright to go up.', skins: 'Win a hole outright to take the skin' + (r.carry === false ? '.' : ', and ties carry over.') }[r.score];
  const team = { best: 'Teams count their best ball.', total: 'Teams add up every ball.', team: 'Teams play one ball.' }[r.count];
  return how + ' ' + team;
}

/** A short name for a stretch, such as "Scramble, holes won". */
export function segmentName(event, segment) {
  const base = FORMATS.find((f) => f.id === segment.format) || FORMATS[1];
  const r = rulesFor(event, segment);
  const kind = segment.score && segment.score !== base.score && base.id !== 'custom' ? ', ' + SCORE_KINDS.find((k) => k.id === r.score).name.toLowerCase() : '';
  return r.name + kind;
}

/** The holes being played, in order. */
export function playedHoles(event) {
  const start = Math.max(1, (event.play && event.play.start) || 1);
  const count = Math.max(1, (event.play && event.play.count) || event.holes.length);
  return event.holes.filter((h) => h.n >= start && h.n < start + count);
}

/** Stretches of holes with their format. Counts are fixed up so they always cover the round exactly. */
export function segmentsOf(event) {
  const holes = playedHoles(event);
  const raw = event.segments && event.segments.length ? event.segments : [{ format: 'match', count: holes.length }];
  const out = [];
  let used = 0;
  raw.forEach((s, i) => {
    const last = i === raw.length - 1;
    let count = Math.max(0, parseInt(s.count, 10) || 0);
    if (last || used + count > holes.length) count = holes.length - used;
    if (count <= 0) return;
    const mine = holes.slice(used, used + count);
    out.push({ ...s, count, index: out.length, holes: mine.map((h) => h.n), from: mine[0].n, to: mine[mine.length - 1].n });
    used += count;
  });
  if (!out.length) out.push({ format: 'match', count: holes.length, index: 0, holes: holes.map((h) => h.n), from: holes[0].n, to: holes[holes.length - 1].n });
  return out;
}

export function segmentForHole(event, hole) {
  const list = segmentsOf(event);
  return list.find((s) => s.holes.includes(hole)) || list[0];
}

export const holesLabel = (s) => (s.from === s.to ? 'Hole ' + s.from : 'Holes ' + s.from + ' to ' + s.to);

// ---------- rules ----------

const TEAM_BALL = ['scramble', 'altshot', 'chapman'];
/** when: which formats a rule belongs to. on: whether it starts switched on. */
export const RULES = [
  { id: 'play-it-down', group: 'Standard', text: 'Play the ball as it lies. No improving your lie unless a rule below allows it.', when: 'all', on: true },
  { id: 'honors', group: 'Standard', text: 'Lowest score on the last hole tees off first.', when: 'all', on: true },
  { id: 'ob', group: 'Standard', text: 'Out of bounds or lost ball: one penalty stroke, replay from the previous spot.', when: 'all', on: true },
  { id: 'hole-out', group: 'Standard', text: 'Every ball that counts must be holed out.', when: ['stroke', 'stableford', 'modified', 'skins'], on: true },
  { id: 'match-concede', group: 'Standard', text: 'A putt, a hole or the match can be conceded at any time. A conceded putt counts as holed.', when: ['match'], on: true },
  { id: 'match-close', group: 'Standard', text: 'The match ends when a side is up by more holes than remain.', when: ['match'], on: true },
  { id: 'scramble-pick', group: 'Standard', text: 'After every shot the team picks one ball. Everyone plays the next shot from within one club length of that spot, no closer to the hole.', when: ['scramble'], on: true },
  { id: 'scramble-same', group: 'Standard', text: 'The ball stays in the same condition: rough stays rough, a bunker stays a bunker. On the green, place within one putter head.', when: ['scramble'], on: true },
  { id: 'scramble-drives', group: 'Extra', text: 'Each player must have at least two drives used during the round.', when: ['scramble', 'shamble'], on: false },
  { id: 'shamble-drive', group: 'Standard', text: 'The team picks the best drive. From there each player plays their own ball into the hole.', when: ['shamble'], on: true },
  { id: 'alt-order', group: 'Standard', text: 'Partners alternate every shot, including putts. One partner tees off on odd holes and the other on even holes.', when: ['altshot'], on: true },
  { id: 'alt-penalty', group: 'Standard', text: 'Penalty strokes do not change whose turn it is.', when: ['altshot', 'chapman'], on: true },
  { id: 'chapman-swap', group: 'Standard', text: 'Both partners tee off and play each other\'s ball for the second shot. Then pick one ball and alternate until it is holed.', when: ['chapman'], on: true },
  { id: 'skins-carry', group: 'Standard', text: 'A tied hole carries its skin over to the next hole.', when: ['skins'], on: true },
  { id: 'skins-validate', group: 'Extra', text: 'A skin must be validated with a par or better on the next hole.', when: ['skins'], on: false },
  { id: 'stableford-pickup', group: 'Standard', text: 'Pick up once you can no longer score a point on the hole.', when: ['stableford', 'modified'], on: true },
  { id: 'bestball-pickup', group: 'Standard', text: 'A player whose score cannot help the team may pick up.', when: ['bestball', 'match', 'shamble'], on: true },
  { id: 'gimmes', group: 'Extra', text: 'Gimmes: putts inside the leather of the putter grip are good.', when: 'all', on: false },
  { id: 'mulligans', group: 'Extra', text: 'Mulligans: one free replay per player per nine holes, tee shots only.', when: 'all', on: false },
  { id: 'breakfast-ball', group: 'Extra', text: 'Breakfast ball: one free replay on the first tee.', when: 'all', on: false },
  { id: 'max-score', group: 'Extra', text: 'Maximum score on any hole is double par. Pick up when you reach it.', when: 'all', on: false },
  { id: 'lift-clean', group: 'Extra', text: 'Lift, clean and place within one club length in your own fairway.', when: 'all', on: false },
  { id: 'ready-golf', group: 'Extra', text: 'Ready golf: hit when you are ready, unless the cameras are still setting up.', when: 'all', on: false },
  { id: 'press', group: 'Extra', text: 'Presses: a side that is two down may start a new bet for the remaining holes.', when: ['match', 'bestball', 'skins'], on: false },
  { id: 'forward-tees', group: 'Advantages', text: 'Higher handicap players play from the forward tees.', when: 'all', on: false },
  { id: 'strokes', group: 'Advantages', text: 'Strokes are given on the hardest holes, based on the difference in handicaps.', when: 'all', on: false },
  { id: 'camera-wait', group: 'Filming', text: 'Wait for the camera crew to call "rolling" before every tee shot.', when: 'all', on: true },
  { id: 'camera-retake', group: 'Filming', text: 'Retakes are for the camera only. The first ball always counts.', when: 'all', on: true },
];
export const RULE_GROUPS = ['Standard', 'Extra', 'Advantages', 'Filming'];

/** Every rule that fits the formats in this event, with whether it is switched on. */
export function rulesOf(event) {
  const used = new Set(segmentsOf(event).map((s) => s.format));
  const teamBall = [...used].some((f) => TEAM_BALL.includes(f));
  const saved = event.rules || {};
  const list = RULES.filter((r) => r.when === 'all' || r.when.some((f) => used.has(f)))
    .filter((r) => !(r.id === 'hole-out' && teamBall && used.size === 1))
    .map((r) => ({ id: r.id, group: r.group, text: r.text, on: saved[r.id] === undefined ? r.on : !!saved[r.id], custom: false }));
  for (const c of event.customRules || []) if ((c.text || '').trim()) list.push({ id: c.id, group: 'Your rules', text: c.text.trim(), on: c.on !== false, custom: true });
  return list;
}

// ---------- people and tasks ----------

export const PERSON_TYPES = ['Player', 'Crew', 'Vendor', 'Other'];
export const CREW_JOBS = ['Event lead', 'Scorer', 'Notes', 'Camera', 'Audio', 'Drone', 'Editor', 'Helper'];
export const TASK_PHASES = ['Before', 'During', 'After'];

export const DEFAULT_TASKS = [
  ['Before', 'Charge every camera, mic and drone battery', 'Camera'],
  ['Before', 'Format the cards and label them by camera', 'Camera'],
  ['Before', 'Film the clock check screen on every camera', 'Camera'],
  ['Before', 'Mic check: every player wearing the right mic', 'Audio'],
  ['Before', 'Confirm audio is recording on every channel', 'Audio'],
  ['Before', 'Walk through the format and rules with the players', 'Event lead'],
  ['Before', 'Share the day overview with players and crew', 'Event lead'],
  ['During', 'Swap batteries and check cards at the turn', 'Camera'],
  ['During', 'Check mic batteries at the turn', 'Audio'],
  ['After', 'Copy every card to two drives before formatting anything', 'Camera'],
  ['After', 'Save the log from each phone', 'Scorer'],
  ['After', 'Line up cameras and audio using the clock check', 'Editor'],
  ['After', 'Rough cut', 'Editor'],
  ['After', 'Thumbnail and title', 'Editor'],
];
