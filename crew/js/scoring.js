// Pure functions that turn the log into scores and exports.
// Nothing here touches the page or storage, so it can be tested with Node.

import { STABLEFORD, rulesFor, segmentsOf, segmentForHole, playedHoles } from './formats.js';

export const RESULTS = ['Fairway', 'Rough', 'Bunker', 'Green', 'Holed', 'Penalty'];
export const JOBS = ['Scorer', 'Notes', 'Camera', 'Audio'];

/** Entries that have not been undone, oldest first. */
export function liveEntries(entries) {
  const voided = new Set(entries.filter((e) => e.type === 'void').map((e) => e.ref));
  return entries
    .filter((e) => e.type !== 'void' && !voided.has(e.id))
    .sort((a, b) => a.at - b.at || (a.seq || 0) - (b.seq || 0));
}

/** Where each player or team ball stands on one hole: strokes so far, last result, final score. */
export function holeState(entries, groupId, hole, playerIds) {
  const state = {};
  for (const id of playerIds) state[id] = { strokes: 0, last: null, score: null };
  for (const e of liveEntries(entries)) {
    if (e.type !== 'shot' || e.groupId !== groupId || e.hole !== hole) continue;
    const s = state[e.unit || e.playerId];
    if (!s || s.score !== null) continue;
    s.strokes += e.result === 'Penalty' ? 2 : 1;
    s.last = e.result;
    if (e.result === 'Holed') s.score = s.strokes;
  }
  return state;
}

export function scoreName(score, par) {
  const d = score - par;
  if (score === 1) return 'Hole in one';
  if (d <= -3) return 'Albatross';
  if (d === -2) return 'Eagle';
  if (d === -1) return 'Birdie';
  if (d === 0) return 'Par';
  if (d === 1) return 'Bogey';
  if (d === 2) return 'Double bogey';
  return '+' + d;
}

const TEAM = 'team:';
const playersIn = (event, group) => group.playerIds.map((id) => event.players.find((p) => p.id === id)).filter(Boolean);

/** The sides competing inside one group: each team, plus anyone without a team on their own. */
export function sidesOf(event, group) {
  const out = [];
  for (const p of playersIn(event, group)) {
    if (!p.team) { out.push({ id: p.id, name: p.name, team: '', playerIds: [p.id] }); continue; }
    let side = out.find((s) => s.team === p.team);
    if (!side) { side = { id: TEAM + p.team, name: p.team, team: p.team, playerIds: [] }; out.push(side); }
    side.playerIds.push(p.id);
  }
  return out;
}

/** Who the scorer taps: each side when one ball is in play, otherwise each player. */
export function unitsOf(event, group, rules) {
  if (rules.ball === 'team') return sidesOf(event, group).map((s) => ({ id: s.id, name: s.team ? s.team + ' team' : s.name, team: s.team, playerIds: s.playerIds, isTeam: !!s.team }));
  return playersIn(event, group).map((p) => ({ id: p.id, name: p.name, team: p.team, playerIds: [p.id], isTeam: false }));
}

export function unitName(event, id) {
  if (typeof id === 'string' && id.startsWith(TEAM)) return id.slice(TEAM.length) + ' team';
  return (event.players.find((p) => p.id === id) || {}).name || 'Unknown player';
}

export function pointsFor(score, par, table) {
  const d = score - par;
  const t = table || STABLEFORD;
  if (d <= -3) return t.albatross;
  if (d === -2) return t.eagle;
  if (d === -1) return t.birdie;
  if (d === 0) return t.par;
  if (d === 1) return t.bogey;
  return t.double;
}

export const fmtPar = (n) => (n === 0 ? 'E' : n > 0 ? '+' + n : String(n));

/** One side's score on one hole: its team ball, its best ball, or every ball added up. Null until it has one. */
function sideHole(side, st, rules, par) {
  if (rules.ball === 'team') {
    const sc = st[side.id] ? st[side.id].score : null;
    return sc === null ? null : { strokes: sc, toPar: sc - par, pts: pointsFor(sc, par, rules.points), cmp: sc };
  }
  const scores = side.playerIds.map((id) => (st[id] ? st[id].score : null));
  if (rules.count === 'total') {
    if (!scores.length || scores.some((x) => x === null)) return null;
    const sum = scores.reduce((a, b) => a + b, 0);
    return { strokes: sum, toPar: sum - par * scores.length, pts: scores.reduce((a, b) => a + pointsFor(b, par, rules.points), 0), cmp: sum };
  }
  const have = scores.filter((x) => x !== null);
  if (!have.length) return null;
  const best = Math.min(...have);
  return { strokes: best, toPar: best - par, pts: pointsFor(best, par, rules.points), cmp: best };
}

/**
 * Where one group stands over one stretch of holes, in the format that stretch is played in.
 * A hole counts once every side has a score on it.
 */
export function standing(event, entries, group, segment) {
  let rules = rulesFor(event, segment);
  const sides = sidesOf(event, group).map((s) => ({ ...s, strokes: 0, toPar: 0, pts: 0, won: 0, skins: 0 }));
  if (sides.length < 2 && (rules.score === 'holes' || rules.score === 'skins')) rules = { ...rules, score: 'par' };
  const ids = [...group.playerIds, ...sides.map((s) => s.id)];
  let thru = 0;
  let carry = 0;
  let up = 0;
  for (const n of segment.holes) {
    const hole = event.holes.find((h) => h.n === n);
    if (!hole) continue;
    const st = holeState(entries, group.id, n, ids);
    const got = sides.map((s) => sideHole(s, st, rules, hole.par));
    if (!sides.length || got.some((g) => g === null)) continue;
    thru += 1;
    got.forEach((g, i) => { sides[i].strokes += g.strokes; sides[i].toPar += g.toPar; sides[i].pts += g.pts; });
    const key = rules.score === 'points' ? got.map((g) => -g.pts) : got.map((g) => g.cmp);
    const low = Math.min(...key);
    const winners = key.reduce((a, k, i) => (k === low ? [...a, i] : a), []);
    if (winners.length === 1 && sides.length > 1) {
      sides[winners[0]].won += 1;
      sides[winners[0]].skins += 1 + carry;
      carry = 0;
      if (sides.length === 2) up += winners[0] === 0 ? 1 : -1;
    } else if (rules.carry !== false) carry += 1;
  }
  const rank = (s) => (rules.score === 'holes' ? -s.won : rules.score === 'skins' ? -s.skins : rules.score === 'points' ? -s.pts : s.toPar);
  const best = sides.length ? Math.min(...sides.map(rank)) : 0;
  const top = sides.filter((s) => rank(s) === best);
  const leader = thru && top.length === 1 && sides.length > 1 ? top[0] : null;
  const tail = ' thru ' + thru;
  let text = 'Not started';
  if (thru) {
    if (rules.score === 'holes' && sides.length === 2) text = (up ? `${sides[up > 0 ? 0 : 1].name} ${Math.abs(up)} up` : 'All square') + tail;
    else if (rules.score === 'holes') text = sides.map((s) => `${s.name} ${s.won}`).join(', ') + ' holes won' + tail;
    else if (rules.score === 'skins') text = sides.map((s) => `${s.name} ${s.skins}`).join(', ') + ' skins' + (carry ? `, ${carry} carried` : '') + tail;
    else if (rules.score === 'points') text = sides.map((s) => `${s.name} ${s.pts}`).join(', ') + ' pts' + tail;
    else text = sides.map((s) => `${s.name} ${fmtPar(s.toPar)}`).join(', ') + tail;
  }
  return { text, sides, thru, total: segment.holes.length, done: thru === segment.holes.length, leader, tied: thru && !leader ? top : [], up: Math.abs(up), carry, rules };
}

/** The standing for the stretch a hole belongs to. */
export function matchStatus(event, entries, group, hole) {
  return standing(event, entries, group, segmentForHole(event, hole || playedHoles(event)[0].n));
}

const half = (n) => (Number.isInteger(n) ? String(n) : (Math.floor(n) || '') + '\u00bd');

/**
 * Team points across the whole event, Ryder Cup style: every group plays every stretch as its own match.
 * The side ahead in a match holds its point, and a tied match splits it.
 */
export function eventPoints(event, entries) {
  const teams = [...new Set(event.players.map((p) => p.team).filter(Boolean))];
  if (teams.length < 2) return null;
  const pts = Object.fromEntries(teams.map((t) => [t, 0]));
  let matches = 0;
  let finished = 0;
  for (const group of event.groups) {
    for (const seg of segmentsOf(event)) {
      const s = standing(event, entries, group, seg);
      const inPlay = s.sides.filter((x) => x.team);
      if (!s.thru || inPlay.length < 2) continue;
      matches += 1;
      if (s.done) finished += 1;
      if (s.leader && s.leader.team) pts[s.leader.team] += 1;
      else { const tied = s.tied.filter((x) => x.team); tied.forEach((x) => { pts[x.team] += 1 / tied.length; }); }
    }
  }
  const order = teams.slice().sort((a, b) => pts[b] - pts[a]);
  return { teams: pts, matches, finished, text: matches ? order.map((t) => `${t} ${half(Math.round(pts[t] * 2) / 2)}`).join(', ') : 'Not started' };
}

/** One line of plain words for an entry, used in the timeline and the exports. */
export function describe(entry, event) {
  switch (entry.type) {
    case 'shot': {
      const unit = entry.unit || entry.playerId;
      const who = unitName(event, unit);
      const hit = entry.unit && entry.playerId && entry.unit !== entry.playerId ? ` (${unitName(event, entry.playerId)})` : '';
      const yd = entry.yards ? `, ${entry.yards} yds` : '';
      const pen = entry.result === 'Penalty' ? ' (+1)' : '';
      return `${who}, shot ${entry.shot}${hit}${yd}, ${entry.result.toLowerCase()}${pen}`;
    }
    case 'hole-done':
      return `Hole ${entry.hole} finished`;
    default:
      return entry.text || entry.type;
  }
}

function csvCell(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** The whole log as a spreadsheet. Times are ISO so any editor or script can read them. */
export function toCSV(event, entries) {
  const groupName = (id) => (event.groups.find((g) => g.id === id) || {}).name || '';
  const rows = [['time_iso', 'time_ms', 'group', 'hole', 'job', 'type', 'player_or_team', 'hit_by', 'shot', 'yards', 'result', 'text', 'logged_by', 'entry_id']];
  for (const e of liveEntries(entries)) {
    const unit = e.unit || e.playerId;
    const player = unit ? unitName(event, unit) : '';
    const hit = e.unit && e.playerId && e.unit !== e.playerId ? unitName(event, e.playerId) : '';
    rows.push([new Date(e.at).toISOString(), e.at, groupName(e.groupId), e.hole, e.job, e.type, player, hit, e.shot, e.yards, e.result, describe(e, event), e.by, e.id]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
}
