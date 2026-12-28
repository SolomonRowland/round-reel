// Draws every graphic on a canvas. The same code paints the previews in the app and the frames of
// the exported video, so what you see while designing is what ends up in the file.

import { COLORS } from './engine.js';
import { shapeOf, traceAt, carried, pointAt } from './tracer.js';
import { mover } from './steady.js';

export const FONTS = {
  Broadcast: "'Barlow Condensed','Arial Narrow',sans-serif",
  Bold: "'Oswald','Arial Narrow',sans-serif",
  Classic: "'Bitter',Georgia,serif",
  Friendly: "'Fredoka','Trebuchet MS',sans-serif",
};
/** Wider typefaces are set a little smaller so the same boxes hold them. */
const FONT_SCALE = { Broadcast: 1, Bold: 0.94, Classic: 0.8, Friendly: 0.84 };

const ICONS = {
  Flag: ['M6 2h2v20H6z', 'M9 3l11 4.5L9 12z'],
  Ball: ['M12 2a7 7 0 1 0 0 14a7 7 0 1 0 0-14z', 'M9 18h6l-1 5h-4z'],
  Trophy: ['M7 2h10v3h4v3a5 5 0 0 1-5 5 5 5 0 0 1-3 2v3h3v3H8v-3h3v-3a5 5 0 0 1-3-2 5 5 0 0 1-5-5V5h4zm-2 5v1a3 3 0 0 0 2 2.8V7zm14 0h-2v3.8A3 3 0 0 0 19 8z'],
  Star: ['M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.5 5.7 21.1l1.500-7L2 9.3l7-.8z'],
  Club: ['M17.6 2l1.7 1-7.4 13-1.7-1z', 'M9.6 15.2l3 1.7-.7 2.9a2 2 0 0 1-2.2 1.5l-4.6-.6a1.4 1.4 0 0 1-.9-2.3z'], // an iron: the shaft, and the head at its foot
  Target: ['M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zm0 3a7 7 0 1 1 0 14a7 7 0 1 1 0-14z', 'M12 8.5a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7z'], // a ring and its centre
  Crown: ['M3 18h18v3H3z', 'M3 7l4.500 4L12 4l4.500 7L21 7l-1.500 9h-15z'],
};
export const ICON_NAMES = ['None', 'Flag', 'Ball', 'Club', 'Trophy', 'Target', 'Crown', 'Star'];
export const iconPaths = (name) => ICONS[name] || [];

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

/** The colours of a card that fills the picture. They follow the scoreboard unless the layout gives the cards a background of their own. */
export const cardTheme = (look) => theme(look.cardBg && COLORS[look.cardBg] ? { ...look, theme: look.cardBg, glass: false } : look);
export function theme(look) {
  const bg = COLORS[look.theme] || COLORS.Black, dark = lum(bg) < 0.6, ac = COLORS[look.accent] || COLORS.Yellow;
  const n = parseInt(bg.slice(1), 16), glass = !!look.glass;
  return {
    glass, panel: glass ? `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},.6)` : bg, cell: glass ? 'rgba(0,0,0,0)' : bg,
    bg, fg: dark ? '#FFFFFF' : '#13231C',
    sub: dark ? 'rgba(255,255,255,.82)' : 'rgba(19,35,28,.78)',
    ln: dark ? 'rgba(255,255,255,.2)' : 'rgba(19,35,28,.16)',
    sh: dark ? 'rgba(255,255,255,.1)' : 'rgba(19,35,28,.07)',
    ac, acf: lum(ac) < 0.6 ? '#FFFFFF' : '#13231C',
  };
}

/** One layout unit. A wide frame is 100 units across; a tall frame uses bigger graphics. */
const unit = (W, H) => (W >= H ? W / 100 : (W / 100) * 1.85);

function pen(ctx, look, weight, size) {
  ctx.font = weight + ' ' + size * (FONT_SCALE[look.font] || 1) + 'px ' + (FONTS[look.font] || FONTS.Broadcast);
}
/** Set the pen so `text` fits in `max`: the size comes down, to 62% at most, before anything is cut. Returns the text to draw. */
function fitText(ctx, look, weight, size, text, max) {
  pen(ctx, look, weight, size);
  const w = ctx.measureText(text).width;
  if (w > max && max > 0) pen(ctx, look, weight, size * Math.max(0.62, max / w));
  return clipText(ctx, text, max);
}
function clipText(ctx, text, max) {
  if (max <= 0) return '';
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '\u2026').width > max) t = t.slice(0, -1);
  return t + '\u2026';
}
function box(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function icon(ctx, name, x, cy, size, color) {
  const paths = ICONS[name];
  if (!paths) return 0;
  ctx.save(); ctx.translate(x, cy - size / 2); ctx.scale(size / 24, size / 24); ctx.fillStyle = color;
  paths.forEach((d) => ctx.fill(new Path2D(d)));
  ctx.restore();
  return size * 1.3;
}

/** Player faces: a photo when there is one, otherwise the first letter on the side's color. */
function drawFaces(ctx, look, faces, photos, x, cy, d) {
  const step = d * 0.78;
  faces.forEach((f, i) => {
    const cx = x + d / 2 + i * step, img = photos && photos[f.id];
    ctx.save();
    // the ring is the colour of the player's side, so a face can be matched to a team at a glance
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fillStyle = img && img.width ? f.color : '#FFFFFF'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, d / 2 - d * (img && img.width ? 0.1 : 0.07), 0, Math.PI * 2); ctx.clip();
    if (img && img.width) {
      const m = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, cx - d / 2, cy - d / 2, d, d);
    } else {
      ctx.fillStyle = f.color; ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + d * 0.52 + 'px ' + FONTS.Broadcast; ctx.fillText(f.initial, cx, cy + d * 0.03);
    }
    ctx.restore();
  });
  return faces.length ? d + (faces.length - 1) * step : 0;
}

function styleOf(look, m) { return look.style === 'Ticker' && m.rows.length > 5 ? 'Broadcast' : look.style || 'Broadcast'; }

/** Where the corner scoreboard sits. The end of hole card grows out of this box. */
export function boardRect(W, H, m, look) {
  if (m.reel) return reelRect(W, H, m, look);
  const u = unit(W, H), style = styleOf(look, m), top = look.corner[0] === 't', left = look.corner[1] === 'l', pad = 3 * u;
  if (style === 'Ticker') { const h = 6.4 * u; return { x: pad, y: top ? pad : H - pad - h, w: W - 2 * pad, h }; }
  const dense = m.rows.length > 5, compact = !look.full;
  const w = (style === 'Minimal' ? (compact ? 23 : 28) : compact ? 26 : 33) * u;
  const tight = true; // every board is kept low and compact so it covers little of the picture
  const two = look.full && !dense && m.rows.some((r) => r.sub); // rows with a second line need the room
  const rh = (dense ? 3.3 : two ? 5.2 : compact ? 3.7 : 4.2) * u;
  const hh = (tight ? 3.1 : 3.7) * u, nh = (tight ? 2.5 : 3) * u, lh = (tight ? 2.5 : 2.9) * u;
  const h = (m.label ? lh : 0) + hh + (m.now ? nh : 0) + (m.info ? nh : 0) + m.rows.length * rh + (m.footer ? 3 * u : 0);
  return { x: left ? pad : W - pad - w, y: top ? pad : H - pad - h, w, h, rh, dense, compact, tight, hh, nh, lh };
}

/** A Reel's label: a small tag in the corner with the golfer, the hole and the course. */
const reelLines = (m) => [[m.name, 2.5, 800], [m.facts, 1.9, 700], [m.shot, 1.7, 600], [m.place, 1.6, 600]].filter((l) => l[0]);
function reelRect(W, H, m, look) {
  const u = unit(W, H), L = reelLines(m), pad = 3 * u, corner = look.corner || 'tr', top = corner[0] === 't', left = corner[1] === 'l';
  const c = document.createElement('canvas').getContext('2d');
  let w = 0, h = 1.5 * u;
  L.forEach(([text, sz, wt]) => { pen(c, look, wt, sz * u); w = Math.max(w, c.measureText(text).width); h += sz * u * 1.42; });
  w = L.length ? Math.min(W - 2 * pad, Math.max(14 * u, w + 3.6 * u)) : 0;
  if (!L.length) h = 0;
  return { x: left ? pad : W - pad - w, y: top ? pad : H - pad - h, w, h };
}
function reelTag(ctx, W, H, m, look) {
  const t = theme(look), u = unit(W, H), R = reelRect(W, H, m, look), L = reelLines(m);
  if (!L.length) return R;
  const bare = look.style === 'Minimal', right = R.x > W / 2;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = right ? 'right' : 'left';
  if (bare) { ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 0.9 * u; ctx.shadowOffsetY = 0.15 * u; }
  else {
    ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2.2 * u; ctx.shadowOffsetY = 0.5 * u;
    ctx.fillStyle = t.panel; box(ctx, R.x, R.y, R.w, R.h, 0.9 * u); ctx.fill(); ctx.restore();
    ctx.fillStyle = t.accent; box(ctx, right ? R.x + R.w - 0.6 * u : R.x, R.y, 0.6 * u, R.h, 0.3 * u); ctx.fill();
  }
  const x = right ? R.x + R.w - 1.8 * u : R.x + 1.8 * u;
  let y = R.y + 0.75 * u;
  L.forEach(([text, sz, wt], i) => {
    pen(ctx, look, wt, sz * u); ctx.fillStyle = bare ? '#FFFFFF' : i ? t.sub : t.fg;
    ctx.fillText(clipText(ctx, text, R.w - 3.6 * u), x, y + sz * u * 0.71); y += sz * u * 1.42;
  });
  ctx.restore();
  return R;
}

export function drawBoard(ctx, W, H, m, look, photos) {
  if (m.reel) return reelTag(ctx, W, H, m, look);
  const t = theme(look), u = unit(W, H), style = styleOf(look, m), R = boardRect(W, H, m, look);
  ctx.save();
  ctx.textBaseline = 'middle';
  if (style === 'Ticker') { ticker(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Pills') { pills(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Blade') { blade(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Tour') { tour(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Marquee') { marquee(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Outline') { outline(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  if (style === 'Colors') { colorBars(ctx, m, look, t, u, R, photos); ctx.restore(); return R; }
  const minimal = style === 'Minimal', classic = style === 'Classic';
  const fg = minimal ? '#FFFFFF' : t.fg, sub = minimal ? '#FFFFFF' : t.sub;
  if (minimal) { ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 0.9 * u; ctx.shadowOffsetY = 0.15 * u; }
  else {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2.2 * u; ctx.shadowOffsetY = 0.5 * u;
    ctx.fillStyle = t.panel; if (t.glass) ctx.shadowColor = 'transparent'; box(ctx, R.x, R.y, R.w, R.h, (classic ? 0.5 : 0.9) * u); ctx.fill(); ctx.restore();
    box(ctx, R.x, R.y, R.w, R.h, (classic ? 0.5 : 0.9) * u); ctx.clip();
  }
  let y = R.y;
  if (m.label) {
    pen(ctx, look, 700, 1.7 * u); ctx.fillStyle = sub; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, spaced(m.label), R.w - 2.8 * u), R.x + (minimal ? 0 : 1.4 * u), y + R.lh * 0.55);
    y += R.lh;
  }
  // header: hole chip, then par, yards and shot
  const hh = R.hh, hs = (R.compact || R.dense || R.tight ? 1.7 : 2) * u;
  pen(ctx, look, 700, hs);
  const holeText = 'HOLE ' + m.hole, iconW = ICONS[look.icon] ? hs * 1.35 : 0;
  if (classic) {
    const parts = [holeText, ...m.meta], gap = 1.1 * u;
    const total = iconW + parts.reduce((a, p) => a + ctx.measureText(p).width, 0) + gap * (parts.length - 1);
    let x = R.x + Math.max(0.8 * u, (R.w - total) / 2);
    x += icon(ctx, look.icon, x, y + hh / 2, hs * 1.05, fg) && iconW;
    ctx.fillStyle = fg; ctx.textAlign = 'left';
    parts.forEach((p) => { ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += ctx.measureText(p).width + gap; });
    ctx.fillRect(R.x, y + hh - 0.3 * u, R.w, 0.3 * u);
  } else {
    const chipW = (minimal ? 0 : 1.3 * u) + iconW + ctx.measureText(holeText).width + 1.3 * u;
    if (!minimal) { ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, hh); ctx.fillStyle = t.ac; ctx.fillRect(R.x, y, chipW, hh); }
    const chipInk = minimal ? '#FFFFFF' : t.acf;
    let x = R.x + (minimal ? 0 : 1.3 * u);
    if (iconW) { icon(ctx, look.icon, x, y + hh / 2, hs * 1.05, chipInk); x += iconW; }
    ctx.fillStyle = chipInk; ctx.textAlign = 'left'; ctx.fillText(holeText, x, y + hh / 2 + 0.05 * u);
    x = R.x + chipW + (minimal ? 0 : 1.2 * u);
    ctx.fillStyle = sub;
    m.meta.forEach((p) => { if (x + ctx.measureText(p).width <= R.x + R.w - 0.6 * u) ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += ctx.measureText(p).width + 1.2 * u; });
    if (minimal) { ctx.fillStyle = t.ac; ctx.fillRect(R.x, y + hh - 0.4 * u, R.w, 0.4 * u); }
  }
  y += hh;
  if (m.now) { // who is hitting, and which shot
    const nh = R.nh;
    pen(ctx, look, 700, (R.tight ? 1.6 : 1.8) * u);
    if (!minimal && !classic) { ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, nh); }
    ctx.fillStyle = minimal ? '#FFFFFF' : classic ? t.fg : lum(t.bg) < 0.6 === lum(t.ac) < 0.6 ? t.fg : t.ac;
    ctx.textAlign = classic ? 'center' : 'left';
    ctx.fillText(clipText(ctx, spaced(m.now), R.w - 2.8 * u), classic ? R.x + R.w / 2 : R.x + (minimal ? 0 : 1.4 * u), y + nh / 2 + 0.05 * u);
    if (classic && !m.info) { ctx.fillStyle = t.ln; ctx.fillRect(R.x, y + nh - Math.max(1, 0.08 * u), R.w, Math.max(1, 0.08 * u)); }
    y += nh;
  }
  if (m.info) { // how far the shot is, and the club
    const nh = R.nh;
    pen(ctx, look, 600, (R.tight ? 1.5 : 1.7) * u);
    if (!minimal && !classic) { ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, nh); }
    ctx.fillStyle = sub; ctx.textAlign = classic ? 'center' : 'left';
    ctx.fillText(clipText(ctx, m.info, R.w - 2.8 * u), classic ? R.x + R.w / 2 : R.x + (minimal ? 0 : 1.4 * u), y + nh / 2 - 0.1 * u);
    if (classic) { ctx.fillStyle = t.ln; ctx.fillRect(R.x, y + nh - Math.max(1, 0.08 * u), R.w, Math.max(1, 0.08 * u)); }
    y += nh;
  }
  // rows
  const rh = R.rh, nameSize = (R.dense ? 2.2 : R.tight ? 2.4 : R.compact ? 2.6 : 3) * u, scoreSize = (R.dense ? 2.4 : R.tight ? 2.7 : R.compact ? 3 : 3.6) * u;
  const scW = minimal ? 0 : (R.dense ? 6.2 : R.tight ? 6.8 : R.compact ? 7 : 8.4) * u;
  const hits = [];
  m.rows.forEach((row, i) => {
    let x = R.x;
    if (!minimal && (i > 0 || !classic)) { ctx.fillStyle = classic ? t.fg : t.ln; ctx.fillRect(R.x, y, R.w, Math.max(1, 0.08 * u)); }
    if (classic) {
      const pw = 3.4 * u; pen(ctx, look, 700, 1.9 * u); ctx.fillStyle = t.fg; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + pw / 2, y + rh / 2 + 0.05 * u);
      ctx.fillRect(x + pw, y, Math.max(1, 0.08 * u), rh); x += pw;
    }
    if (minimal) {
      ctx.beginPath(); ctx.arc(x + 1.1 * u, y + rh / 2, 1.1 * u, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.beginPath(); ctx.arc(x + 1.1 * u, y + rh / 2, 0.85 * u, 0, Math.PI * 2); ctx.fillStyle = row.color; ctx.fill();
      x += 2.2 * u;
    } else { ctx.fillStyle = row.color; ctx.fillRect(x, y, 0.9 * u, rh); x += 0.9 * u; }
    x += 1.2 * u;
    if (look.photoBoard) { ctx.save(); ctx.shadowColor = 'transparent'; x += drawFaces(ctx, look, row.faces.slice(0, 2), photos, x, y + rh / 2, (R.dense ? 2.7 : R.tight ? 3.1 : 3.6) * u) + 0.9 * u; ctx.restore(); }
    const right = R.x + R.w - scW, showSub = look.full && row.sub && !R.dense;
    // score block
    if (!minimal) {
      ctx.fillStyle = classic ? t.cell : row.lead ? t.ac : t.sh; ctx.fillRect(right, y + (i > 0 || !classic ? Math.max(1, 0.08 * u) : 0), scW, rh);
      if (classic) { ctx.fillStyle = t.fg; ctx.fillRect(right, y, Math.max(1, 0.08 * u), rh); }
    }
    pen(ctx, look, 700, scoreSize);
    ctx.fillStyle = minimal ? '#FFFFFF' : classic ? t.fg : row.lead ? t.acf : t.fg;
    const scoreW = ctx.measureText(row.score).width;
    if (minimal) { ctx.textAlign = 'right'; ctx.fillText(row.score, R.x + R.w, y + rh / 2 + 0.05 * u); }
    else { ctx.textAlign = 'center'; ctx.fillText(row.score, right + scW / 2, y + rh / 2 + 0.05 * u); }
    const maxName = (minimal ? R.x + R.w - scoreW - 1.2 * u : right - 1.2 * u) - x;
    if (row.hit) hits.push([y, row.color]);
    ctx.fillStyle = fg; ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.25 * u) : nameSize, row.name, maxName), x, y + rh / 2 + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = sub; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, maxName), x, y + rh / 2 + 1.2 * u); }
    y += rh;
  });
  // the side playing this shot is lit in its own colour: a soft wash and a bright edge round its row
  hits.forEach(([hy, c]) => {
    ctx.save(); ctx.shadowColor = 'transparent';
    const x0 = minimal ? R.x - 0.8 * u : R.x, w0 = minimal ? R.w + 1.6 * u : R.w, lw = 0.38 * u;
    ctx.globalAlpha = 0.22; ctx.fillStyle = c; ctx.fillRect(x0, hy, w0, rh);
    ctx.globalAlpha = 1; ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.strokeRect(x0 + lw / 2, hy + lw / 2, w0 - lw, rh - lw);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, 0.08 * u); ctx.strokeRect(x0 + lw, hy + lw, w0 - 2 * lw, rh - 2 * lw);
    ctx.restore();
  });
  if (m.footer) {
    if (!minimal) { ctx.fillStyle = classic ? t.fg : t.ln; ctx.fillRect(R.x, y, R.w, Math.max(1, 0.08 * u)); }
    pen(ctx, look, 600, 1.7 * u); ctx.fillStyle = sub; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, m.footer, R.w - 2.8 * u), R.x + (minimal ? 0 : 1.4 * u), y + 1.55 * u);
  }
  ctx.restore();
  if (classic) { ctx.save(); ctx.strokeStyle = t.fg; ctx.lineWidth = 0.3 * u; box(ctx, R.x + 0.15 * u, R.y + 0.15 * u, R.w - 0.3 * u, R.h - 0.3 * u, 0.4 * u); ctx.stroke(); ctx.restore(); }
  return R;
}
const spaced = (s) => s;

/**
 * Pills: no panel at all. The hole, and each side, is its own rounded capsule floating on the picture,
 * with the side's colour as a dot and the score in a smaller capsule at the end.
 */
function pills(ctx, m, look, t, u, R, photos) {
  const g = 0.2 * u, px = 1.3 * u;
  const slab = (y, h, fill, edge) => {
    const hh = h - 2 * g, r = Math.min(1.5 * u, hh / 2);
    ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.38)'; ctx.shadowBlur = 1.3 * u; ctx.shadowOffsetY = 0.3 * u;
    ctx.fillStyle = fill; box(ctx, R.x, y + g, R.w, hh, r); ctx.fill(); ctx.restore();
    if (edge) { const lw = 0.36 * u; ctx.save(); ctx.strokeStyle = edge; ctx.lineWidth = lw; box(ctx, R.x + lw / 2, y + g + lw / 2, R.w - lw, hh - lw, Math.max(0, r - lw / 2)); ctx.stroke(); ctx.restore(); }
  };
  let y = R.y;
  if (m.label) {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 0.9 * u; ctx.shadowOffsetY = 0.15 * u;
    pen(ctx, look, 700, 1.7 * u); ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center';
    ctx.fillText(clipText(ctx, m.label, R.w - 2 * u), R.x + R.w / 2, y + R.lh * 0.5); ctx.restore();
    y += R.lh;
  }
  // the hole capsule, in the accent colour, with par and distance at its far end
  const hs = 1.7 * u; slab(y, R.hh, t.ac);
  pen(ctx, look, 700, hs);
  let x = R.x + px; const cy = y + R.hh / 2 + 0.05 * u;
  if (ICONS[look.icon]) { icon(ctx, look.icon, x, y + R.hh / 2, hs * 1.05, t.acf); x += hs * 1.35; }
  ctx.fillStyle = t.acf; ctx.textAlign = 'left'; ctx.fillText('HOLE ' + m.hole, x, cy); x += ctx.measureText('HOLE ' + m.hole).width + 1.1 * u;
  if (m.meta.length) { pen(ctx, look, 600, 1.6 * u); ctx.textAlign = 'right'; ctx.globalAlpha = 0.86; ctx.fillText(clipText(ctx, m.meta.join('  '), R.x + R.w - px - x), R.x + R.w - px, cy); ctx.globalAlpha = 1; }
  y += R.hh;
  for (const [text, weight, size, ink] of [[m.now, 700, 1.6, t.fg], [m.info, 600, 1.5, t.sub]]) {
    if (!text) continue;
    slab(y, R.nh, t.panel); pen(ctx, look, weight, size * u); ctx.fillStyle = ink; ctx.textAlign = 'center';
    ctx.fillText(clipText(ctx, text, R.w - 2 * px), R.x + R.w / 2, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.2 : 2.4) * u, scoreSize = (R.dense ? 2.3 : 2.6) * u, scW = (R.dense ? 5.6 : 6.2) * u;
  m.rows.forEach((row) => {
    slab(y, rh, t.panel, row.hit ? row.color : null);
    const mid = y + rh / 2, showSub = look.full && row.sub && !R.dense, inner = rh - 2 * g;
    let nx = R.x + px;
    if (look.photoBoard && row.faces.length) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx - 0.5 * u, mid, Math.min(inner - 0.5 * u, 3.4 * u)) + 0.3 * u;
    else { ctx.beginPath(); ctx.arc(nx + 0.75 * u, mid, 0.75 * u, 0, Math.PI * 2); ctx.fillStyle = row.color; ctx.fill(); nx += 2.4 * u; }
    // the score sits in its own capsule: the accent colour for the leader
    const sh = Math.min(inner - 0.7 * u, 3.6 * u), sx = R.x + R.w - scW - 0.45 * u;
    ctx.fillStyle = row.lead ? t.ac : t.sh; box(ctx, sx, mid - sh / 2, scW, sh, sh / 2); ctx.fill();
    pen(ctx, look, 700, scoreSize); ctx.fillStyle = row.lead ? t.acf : t.fg; ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, look, 700, scoreSize, row.score, scW - 0.8 * u), sx + scW / 2, mid + 0.05 * u);
    const max = sx - 0.8 * u - nx; ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
    ctx.fillText(fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.2 * u) : nameSize, row.name, max), nx, mid + (showSub ? -0.9 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 500, 1.45 * u, row.sub, max), nx, mid + 1.15 * u); }
    y += rh;
  });
  if (m.footer) { slab(y, 3 * u, t.panel); pen(ctx, look, 600, 1.6 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'center'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + R.w / 2, y + 1.55 * u); }
}

/**
 * Tour: a soft rounded card, the look of a modern golf app. The hole number sits in a round badge, each side has a
 * dot of its own colour, and every score is in a rounded pill: filled with the accent colour for whoever leads.
 */
function tour(ctx, m, look, t, u, R, photos) {
  const hair = Math.max(1, 0.08 * u), px = 1.3 * u, rad = 1.2 * u;
  ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.42)'; ctx.shadowBlur = 2.4 * u; ctx.shadowOffsetY = 0.55 * u;
  ctx.fillStyle = t.panel; box(ctx, R.x, R.y, R.w, R.h, rad); ctx.fill(); ctx.restore();
  box(ctx, R.x, R.y, R.w, R.h, rad); ctx.clip();
  let y = R.y;
  if (m.label) {
    pen(ctx, look, 700, 1.5 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, spaced(m.label.toUpperCase()), R.w - 2 * px), R.x + px, y + R.lh * 0.6); y += R.lh;
  }
  // header: the hole number in a round badge, then par and distance
  const hh = R.hh, br = hh * 0.39, bx = R.x + px + br;
  ctx.fillStyle = t.ac; ctx.beginPath(); ctx.arc(bx, y + hh / 2, br, 0, Math.PI * 2); ctx.fill();
  pen(ctx, look, 800, 1.75 * u); ctx.fillStyle = t.acf; ctx.textAlign = 'center'; ctx.fillText(fitText(ctx, look, 800, 1.75 * u, String(m.hole), br * 1.7), bx, y + hh / 2 + 0.05 * u);
  pen(ctx, look, 700, 1.6 * u); ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
  let x = bx + br + 0.8 * u;
  ctx.fillText('HOLE', x, y + hh / 2 + 0.05 * u); x += ctx.measureText('HOLE').width + 1.1 * u; ctx.fillStyle = t.sub;
  m.meta.forEach((p) => { const w = ctx.measureText(p).width; if (x + w <= R.x + R.w - 0.6 * u) ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += w + 1.0 * u; });
  y += hh;
  for (const [text, weight, size, ink] of [[m.now, 700, 1.55, t.fg], [m.info, 600, 1.45, t.sub]]) {
    if (!text) continue;
    ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, R.nh);
    pen(ctx, look, weight, size * u); ctx.fillStyle = ink; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, text, R.w - 2 * px), R.x + px, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.15 : 2.4) * u, scoreSize = (R.dense ? 2.1 : 2.35) * u, pillW = (R.dense ? 5.4 : 6) * u, pillH = rh * 0.68;
  m.rows.forEach((row, i) => {
    if (i || m.now || m.info) { ctx.fillStyle = t.ln; ctx.fillRect(R.x + px, y, R.w - 2 * px, hair); }
    const mid = y + rh / 2, showSub = look.full && row.sub && !R.dense;
    if (row.hit) { ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = row.color; ctx.fillRect(R.x, y, R.w, rh); ctx.restore(); ctx.fillStyle = row.color; ctx.fillRect(R.x, y, 0.45 * u, rh); }
    let nx = R.x + px;
    if (look.photoBoard) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, mid, (R.dense ? 2.6 : 3) * u) + 0.8 * u;
    else { ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(nx + 0.6 * u, mid, 0.6 * u, 0, Math.PI * 2); ctx.fill(); nx += 2 * u; }
    const pxr = R.x + R.w - px - pillW;
    ctx.fillStyle = row.lead ? t.ac : t.sh; box(ctx, pxr, mid - pillH / 2, pillW, pillH, pillH / 2); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = row.lead ? t.acf : t.fg;
    ctx.fillText(fitText(ctx, look, 800, scoreSize, row.score, pillW - 1.1 * u), pxr + pillW / 2, mid + 0.05 * u);
    const max = pxr - 0.9 * u - nx; ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
    ctx.fillText(fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.2 * u) : nameSize, row.name.toUpperCase(), max), nx, mid + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, max), nx, mid + 1.2 * u); }
    y += rh;
  });
  if (m.footer) { ctx.fillStyle = t.ln; ctx.fillRect(R.x + px, y, R.w - 2 * px, hair); pen(ctx, look, 600, 1.55 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + px, y + 1.55 * u); }
}

/**
 * Outline: the picture shows through. A dark tint with a thin frame of the accent colour, the hole line and every
 * score in that colour, and a bar of each side's own colour beside its name.
 */
function outline(ctx, m, look, t, u, R, photos) {
  const hair = Math.max(1, 0.08 * u), px = 1.3 * u, rad = 0.7 * u, line = Math.max(2, 0.22 * u), ac = lum(t.ac) < 0.28 ? '#FFFFFF' : t.ac; // a dark accent would vanish on the tint
  ctx.fillStyle = 'rgba(8,12,10,.5)'; box(ctx, R.x, R.y, R.w, R.h, rad); ctx.fill();
  ctx.strokeStyle = ac; ctx.lineWidth = line; box(ctx, R.x + line / 2, R.y + line / 2, R.w - line, R.h - line, rad); ctx.stroke();
  ctx.save(); box(ctx, R.x, R.y, R.w, R.h, rad); ctx.clip();
  ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 0.5 * u;
  let y = R.y;
  if (m.label) { pen(ctx, look, 700, 1.5 * u); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, spaced(m.label.toUpperCase()), R.w - 2 * px), R.x + px, y + R.lh * 0.6); y += R.lh; }
  const hh = R.hh; pen(ctx, look, 800, 1.75 * u); ctx.textAlign = 'left'; ctx.fillStyle = ac;
  let x = R.x + px; const head = 'HOLE ' + m.hole; ctx.fillText(head, x, y + hh / 2 + 0.05 * u); x += ctx.measureText(head).width + 1.1 * u;
  pen(ctx, look, 700, 1.6 * u); ctx.fillStyle = '#FFFFFF';
  m.meta.forEach((p) => { const w = ctx.measureText(p).width; if (x + w <= R.x + R.w - 0.6 * u) ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += w + 1.0 * u; });
  y += hh; ctx.fillStyle = ac; ctx.fillRect(R.x, y - line / 2, R.w, line);
  for (const [text, weight, size, ink] of [[m.now, 700, 1.55, '#FFFFFF'], [m.info, 600, 1.45, 'rgba(255,255,255,.8)']]) {
    if (!text) continue;
    pen(ctx, look, weight, size * u); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, text, R.w - 2 * px), R.x + px, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.15 : 2.4) * u, scoreSize = (R.dense ? 2.2 : 2.5) * u, scoreW = (R.dense ? 5.2 : 5.8) * u;
  m.rows.forEach((row, i) => {
    if (i || m.now || m.info) { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(R.x + px, y, R.w - 2 * px, hair); }
    const mid = y + rh / 2, showSub = look.full && row.sub && !R.dense;
    if (row.hit) { ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(R.x, y, R.w, rh); }
    ctx.fillStyle = row.color; ctx.fillRect(R.x + px, y + rh * 0.2, 0.5 * u, rh * 0.6);
    let nx = R.x + px + 1.3 * u;
    if (look.photoBoard) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, mid, (R.dense ? 2.6 : 3) * u) + 0.8 * u;
    const sx = R.x + R.w - px; ctx.textAlign = 'right'; ctx.fillStyle = row.lead ? ac : '#FFFFFF';
    ctx.fillText(fitText(ctx, look, 800, scoreSize, row.score, scoreW), sx, mid + 0.05 * u);
    const max = sx - scoreW - 0.6 * u - nx; ctx.textAlign = 'left'; ctx.fillStyle = '#FFFFFF';
    ctx.fillText(fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.2 * u) : nameSize, row.name.toUpperCase(), max), nx, mid + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, max), nx, mid + 1.2 * u); }
    y += rh;
  });
  if (m.footer) { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(R.x + px, y, R.w - 2 * px, hair); pen(ctx, look, 600, 1.55 * u); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + px, y + 1.55 * u); }
  ctx.restore();
}
/**
 * Colors: every side is a solid bar of its own colour, the way team sports show a score. The hole sits on a dark
 * header above, the score is set in a darker block at the end of each bar, and the leader's block takes the accent colour.
 */
function colorBars(ctx, m, look, t, u, R, photos) {
  const px = 1.3 * u, rad = 0.9 * u, gap = Math.max(1, 0.18 * u);
  ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.42)'; ctx.shadowBlur = 2.4 * u; ctx.shadowOffsetY = 0.55 * u;
  ctx.fillStyle = t.panel; box(ctx, R.x, R.y, R.w, R.h, rad); ctx.fill(); ctx.restore();
  ctx.save(); box(ctx, R.x, R.y, R.w, R.h, rad); ctx.clip();
  let y = R.y;
  if (m.label) { pen(ctx, look, 700, 1.5 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, spaced(m.label.toUpperCase()), R.w - 2 * px), R.x + px, y + R.lh * 0.6); y += R.lh; }
  const hh = R.hh; pen(ctx, look, 800, 1.75 * u); ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
  let x = R.x + px;
  if (ICONS[look.icon]) { icon(ctx, look.icon, x, y + hh / 2, 1.9 * u, lum(t.ac) < 0.28 && lum(t.panel) < 0.28 ? t.fg : t.ac); x += 2.6 * u; }
  const head = 'HOLE ' + m.hole; ctx.fillText(head, x, y + hh / 2 + 0.05 * u); x += ctx.measureText(head).width + 1.1 * u;
  pen(ctx, look, 700, 1.6 * u); ctx.fillStyle = t.sub;
  m.meta.forEach((p) => { const w = ctx.measureText(p).width; if (x + w <= R.x + R.w - 0.6 * u) ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += w + 1.0 * u; });
  y += hh;
  for (const [text, weight, size, ink] of [[m.now, 700, 1.55, t.fg], [m.info, 600, 1.45, t.sub]]) {
    if (!text) continue;
    ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, R.nh); pen(ctx, look, weight, size * u); ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, text, R.w - 2 * px), R.x + px, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.15 : 2.4) * u, scoreSize = (R.dense ? 2.2 : 2.5) * u, blockW = (R.dense ? 5.6 : 6.4) * u;
  m.rows.forEach((row) => {
    const mid = y + rh / 2, showSub = look.full && row.sub && !R.dense, ink = lum(row.color) > 0.62 ? '#13231C' : '#FFFFFF';
    ctx.fillStyle = row.color; ctx.fillRect(R.x, y + gap, R.w, rh - gap);
    if (!row.hit) { ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(R.x, y + gap, R.w, rh - gap); } // whoever is hitting is the brightest bar
    const bx = R.x + R.w - blockW; ctx.fillStyle = row.lead ? t.ac : 'rgba(0,0,0,.34)'; ctx.fillRect(bx, y + gap, blockW, rh - gap);
    ctx.textAlign = 'center'; ctx.fillStyle = row.lead ? t.acf : '#FFFFFF'; ctx.fillText(fitText(ctx, look, 800, scoreSize, row.score, blockW - 1.1 * u), bx + blockW / 2, mid + gap / 2 + 0.05 * u);
    let nx = R.x + px;
    if (look.photoBoard) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, mid + gap / 2, (R.dense ? 2.6 : 3) * u) + 0.8 * u;
    const max = bx - 0.9 * u - nx; ctx.textAlign = 'left'; ctx.fillStyle = ink;
    ctx.fillText(fitText(ctx, look, 800, showSub ? Math.min(nameSize, 2.2 * u) : nameSize, row.name.toUpperCase(), max), nx, mid + gap / 2 + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.globalAlpha = 0.85; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, max), nx, mid + gap / 2 + 1.2 * u); ctx.globalAlpha = 1; }
    y += rh;
  });
  if (m.footer) { pen(ctx, look, 600, 1.55 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + px, y + 1.55 * u); }
  ctx.restore();
}
/**
 * Marquee: the leaderboard of a televised tournament. A bar of the accent colour across the top, the header set in
 * spaced capitals, and each side's score first, in a square block of its own colour, with the name beside it.
 */
function marquee(ctx, m, look, t, u, R, photos) {
  const hair = Math.max(1, 0.08 * u), px = 1.3 * u, bar = 0.5 * u;
  ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.45)'; ctx.shadowBlur = 2.2 * u; ctx.shadowOffsetY = 0.5 * u;
  ctx.fillStyle = t.panel; box(ctx, R.x, R.y, R.w, R.h, 0.35 * u); ctx.fill(); ctx.restore();
  box(ctx, R.x, R.y, R.w, R.h, 0.35 * u); ctx.clip();
  let y = R.y;
  if (m.label) {
    pen(ctx, look, 700, 1.5 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'center';
    ctx.fillText(clipText(ctx, spaced(m.label.toUpperCase()), R.w - 2 * px), R.x + R.w / 2, y + R.lh * 0.62); y += R.lh;
  }
  // header: hole on the left, par and distance on the right, over a bar of the accent colour
  const hh = R.hh;
  ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, hh); ctx.fillStyle = t.ac; ctx.fillRect(R.x, y, R.w, bar);
  const hy = y + bar + (hh - bar) / 2 + 0.05 * u;
  pen(ctx, look, 800, 1.7 * u); ctx.fillStyle = t.fg; ctx.textAlign = 'left';
  const holeText = spaced('HOLE ' + m.hole); ctx.fillText(holeText, R.x + px, hy);
  const used = ctx.measureText(holeText).width + px + 1.2 * u;
  pen(ctx, look, 600, 1.5 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'right';
  ctx.fillText(clipText(ctx, m.meta.join('  \u00b7  '), R.w - used - px), R.x + R.w - px, hy);
  y += hh;
  for (const [text, weight, size, ink] of [[m.now, 700, 1.55, lum(t.bg) < 0.6 === lum(t.ac) < 0.6 ? t.fg : t.ac], [m.info, 600, 1.45, t.sub]]) {
    if (!text) continue;
    pen(ctx, look, weight, size * u); ctx.fillStyle = ink; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, spaced(text), R.w - 2 * px), R.x + px, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.15 : 2.4) * u, scoreSize = (R.dense ? 2.3 : 2.6) * u, scW = (R.dense ? 5.6 : 6.2) * u;
  m.rows.forEach((row) => {
    ctx.fillStyle = t.ln; ctx.fillRect(R.x, y, R.w, hair);
    const mid = y + rh / 2, showSub = look.full && row.sub && !R.dense;
    if (row.hit) { ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = row.color; ctx.fillRect(R.x, y, R.w, rh); ctx.restore(); }
    // the score first, in a block of the side's colour
    ctx.fillStyle = row.color; ctx.fillRect(R.x, y + hair, scW, rh - hair);
    ctx.textAlign = 'center'; ctx.fillStyle = lum(row.color) < 0.6 ? '#FFFFFF' : '#13231C';
    ctx.fillText(fitText(ctx, look, 800, scoreSize, row.score, scW - 0.9 * u), R.x + scW / 2, mid + 0.05 * u);
    let nx = R.x + scW + 1.0 * u;
    if (look.photoBoard) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, mid, (R.dense ? 2.6 : 3) * u) + 0.8 * u;
    // the leader carries a small marker of the accent colour at the end of the row
    const mk = row.lead ? 1.5 * u : 0;
    if (row.lead) { ctx.fillStyle = t.ac; ctx.beginPath(); ctx.moveTo(R.x + R.w - px, mid - 0.75 * u); ctx.lineTo(R.x + R.w - px, mid + 0.75 * u); ctx.lineTo(R.x + R.w - px - 1.0 * u, mid); ctx.closePath(); ctx.fill(); }
    const max = R.x + R.w - px - mk - nx; ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
    ctx.fillText(fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.2 * u) : nameSize, row.name.toUpperCase(), max), nx, mid + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, max), nx, mid + 1.2 * u); }
    if (row.hit) { const lw = 0.3 * u; ctx.strokeStyle = row.color; ctx.lineWidth = lw; ctx.strokeRect(R.x + lw / 2, y + lw / 2, R.w - lw, rh - lw); }
    y += rh;
  });
  if (m.footer) { ctx.fillStyle = t.ln; ctx.fillRect(R.x, y, R.w, hair); pen(ctx, look, 600, 1.55 * u); ctx.fillStyle = t.sub; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + px, y + 1.55 * u); }
}

/**
 * Blade: the angled look of a sports channel. A bright bar across the top, a hole tab cut on a slant,
 * leaning letters, and every score in a slanted block of that side's own colour.
 */
function blade(ctx, m, look, t, u, R, photos) {
  const lean = () => { ctx.font = 'italic ' + ctx.font; }, hair = Math.max(1, 0.08 * u), px = 1.4 * u;
  const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
  ctx.save(); ctx.shadowColor = t.glass ? 'transparent' : 'rgba(0,0,0,.42)'; ctx.shadowBlur = 2.2 * u; ctx.shadowOffsetY = 0.5 * u;
  ctx.fillStyle = t.panel; box(ctx, R.x, R.y, R.w, R.h, 0.25 * u); ctx.fill(); ctx.restore();
  box(ctx, R.x, R.y, R.w, R.h, 0.25 * u); ctx.clip();
  let y = R.y;
  if (m.label) {
    pen(ctx, look, 700, 1.6 * u); lean(); ctx.fillStyle = t.sub; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, m.label.toUpperCase(), R.w - 2 * px), R.x + px, y + R.lh * 0.58); y += R.lh;
  }
  // header: the hole tab, cut on a slant
  const hh = R.hh, hs = 1.75 * u, holeText = 'HOLE ' + m.hole, iconW = ICONS[look.icon] ? hs * 1.35 : 0;
  pen(ctx, look, 700, hs); lean();
  const tabW = px + iconW + ctx.measureText(holeText).width + 1.2 * u, cut = hh * 0.42;
  ctx.fillStyle = t.sh; ctx.fillRect(R.x, y, R.w, hh);
  poly([[R.x, y], [R.x + tabW + cut, y], [R.x + tabW, y + hh], [R.x, y + hh]], t.ac);
  poly([[R.x + tabW + cut + 0.5 * u, y], [R.x + tabW + cut + 1.0 * u, y], [R.x + tabW + 1.0 * u, y + hh], [R.x + tabW + 0.5 * u, y + hh]], t.ac);
  let x = R.x + px;
  if (iconW) { icon(ctx, look.icon, x, y + hh / 2, hs * 1.05, t.acf); x += iconW; }
  ctx.fillStyle = t.acf; ctx.textAlign = 'left'; ctx.fillText(holeText, x, y + hh / 2 + 0.05 * u);
  x = R.x + tabW + cut + 2 * u; ctx.fillStyle = t.sub;
  m.meta.forEach((p) => { const w = ctx.measureText(p).width; if (x + w <= R.x + R.w - 0.6 * u) ctx.fillText(p, x, y + hh / 2 + 0.05 * u); x += w + 1.1 * u; });
  y += hh;
  for (const [text, weight, size, ink] of [[m.now, 700, 1.6, lum(t.bg) < 0.6 === lum(t.ac) < 0.6 ? t.fg : t.ac], [m.info, 600, 1.5, t.sub]]) {
    if (!text) continue;
    pen(ctx, look, weight, size * u); lean(); ctx.fillStyle = ink; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, text, R.w - 2 * px), R.x + px, y + R.nh / 2 + 0.05 * u); y += R.nh;
  }
  const rh = R.rh, nameSize = (R.dense ? 2.2 : 2.45) * u, scoreSize = (R.dense ? 2.4 : 2.8) * u, scW = (R.dense ? 6.2 : 7) * u, sl = rh * 0.34;
  m.rows.forEach((row) => {
    ctx.fillStyle = t.ln; ctx.fillRect(R.x, y, R.w, hair);
    const mid = y + rh / 2, right = R.x + R.w - scW, showSub = look.full && row.sub && !R.dense;
    if (row.hit) { ctx.save(); ctx.globalAlpha = 0.24; ctx.fillStyle = row.color; ctx.fillRect(R.x, y, R.w, rh); ctx.restore(); }
    // a slanted flash of the side's colour at the start of the row
    poly([[R.x, y], [R.x + 0.9 * u + sl, y], [R.x + 0.9 * u, y + rh], [R.x, y + rh]], row.color);
    let nx = R.x + 0.9 * u + sl + 0.9 * u;
    if (look.photoBoard) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, mid, (R.dense ? 2.7 : 3.1) * u) + 0.8 * u;
    // the score, in a slanted block of the side's colour, with a thin flash ahead of it
    poly([[right + sl, y + hair], [R.x + R.w, y + hair], [R.x + R.w, y + rh], [right, y + rh]], row.color);
    poly([[right + sl - 0.75 * u, y + hair], [right + sl - 0.35 * u, y + hair], [right - 0.35 * u, y + rh], [right - 0.75 * u, y + rh]], row.color);
    const ink = lum(row.color) < 0.6 ? '#FFFFFF' : '#13231C';
    ctx.textAlign = 'center'; ctx.fillStyle = ink;
    const sc = fitText(ctx, look, 700, scoreSize, row.score, scW - sl - 0.6 * u); lean(); ctx.fillText(sc, right + sl / 2 + scW / 2, mid + 0.05 * u);
    if (row.lead) poly([[right + sl + 0.2 * u, y + rh - 0.42 * u], [R.x + R.w, y + rh - 0.42 * u], [R.x + R.w, y + rh], [right + sl * 0.12 + 0.2 * u, y + rh]], t.ac); // the leader is underlined in the accent colour
    const max = right - 1.4 * u - nx; ctx.textAlign = 'left'; ctx.fillStyle = t.fg;
    const nm = fitText(ctx, look, 700, showSub ? Math.min(nameSize, 2.25 * u) : nameSize, row.name.toUpperCase(), max); lean(); ctx.fillText(nm, nx, mid + (showSub ? -0.95 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 500, 1.5 * u, row.sub, max), nx, mid + 1.2 * u); }
    if (row.hit) { const lw = 0.34 * u; ctx.strokeStyle = row.color; ctx.lineWidth = lw; ctx.strokeRect(R.x + lw / 2, y + lw / 2, R.w - lw, rh - lw); }
    y += rh;
  });
  if (m.footer) { ctx.fillStyle = t.ln; ctx.fillRect(R.x, y, R.w, hair); pen(ctx, look, 600, 1.6 * u); lean(); ctx.fillStyle = t.sub; ctx.textAlign = 'left'; ctx.fillText(clipText(ctx, m.footer, R.w - 2 * px), R.x + px, y + 1.55 * u); }
  ctx.fillStyle = t.ac; ctx.fillRect(R.x, R.y, R.w, 0.32 * u); // the bright bar across the top
}

function ticker(ctx, m, look, t, u, R, photos) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2.2 * u; ctx.shadowOffsetY = 0.5 * u;
  ctx.fillStyle = t.panel; if (t.glass) ctx.shadowColor = 'transparent'; box(ctx, R.x, R.y, R.w, R.h, 0.9 * u); ctx.fill(); ctx.restore();
  box(ctx, R.x, R.y, R.w, R.h, 0.9 * u); ctx.clip();
  const cy = R.y + R.h / 2 + 0.05 * u;
  pen(ctx, look, 700, 2.5 * u);
  const holeText = 'HOLE ' + m.hole, iconW = ICONS[look.icon] ? 3.2 * u : 0;
  const chipW = 1.6 * u + iconW + ctx.measureText(holeText).width + 1.6 * u;
  ctx.fillStyle = t.ac; ctx.fillRect(R.x, R.y, chipW, R.h);
  let x = R.x + 1.6 * u;
  if (iconW) { icon(ctx, look.icon, x, R.y + R.h / 2, 2.5 * u, t.acf); x += iconW; }
  ctx.fillStyle = t.acf; ctx.textAlign = 'left'; ctx.fillText(holeText, x, cy);
  x = R.x + chipW;
  // with three or more sides the bar is tight, so it keeps only the par and gives the room to the names
  const crowded = m.rows.length > 2, meta = crowded ? m.meta.slice(0, 1) : m.now ? [...m.meta, m.now.replace(' \u00b7 ', ' '), ...(m.info && m.rows.length < 2 ? [m.info] : [])] : m.meta;
  if (meta.length) {
    pen(ctx, look, 600, 1.9 * u);
    const text = meta.join(' \u00b7 '), mw = ctx.measureText(text).width + 2.8 * u;
    ctx.fillStyle = t.sh; ctx.fillRect(x, R.y, mw, R.h);
    ctx.fillStyle = t.sub; ctx.fillText(text, x + 1.4 * u, cy); x += mw;
  }
  const each = (R.x + R.w - x) / m.rows.length, scW = Math.min(7.4 * u, each * 0.36);
  m.rows.forEach((row) => {
    ctx.fillStyle = t.ln; ctx.fillRect(x, R.y, Math.max(1, 0.08 * u), R.h);
    ctx.fillStyle = row.color; ctx.fillRect(x, R.y, 0.9 * u, R.h);
    let nx = x + 1.9 * u;
    // faces are shown only when the name still fits beside them
    pen(ctx, look, 700, 2.6 * u);
    const faceW = Math.min(2, row.faces.length) * 2.7 * u * 0.78 + 2.7 * u * 0.22 + 0.8 * u, nameW = ctx.measureText(row.name).width * 0.62;
    if (look.photoBoard && !crowded && nameW <= x + each - scW - 0.8 * u - nx - faceW) nx += drawFaces(ctx, look, row.faces.slice(0, 2), photos, nx, R.y + R.h / 2, 2.7 * u) + 0.8 * u;
    ctx.fillStyle = row.lead ? t.ac : t.sh; ctx.fillRect(x + each - scW, R.y, scW, R.h);
    pen(ctx, look, 700, 3.1 * u); ctx.fillStyle = row.lead ? t.acf : t.fg; ctx.textAlign = 'center';
    ctx.fillText(row.score, x + each - scW / 2, cy);
    ctx.fillStyle = t.fg; ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, look, 700, 2.6 * u, row.name, x + each - scW - 0.8 * u - nx), nx, cy);
    if (row.hit) { // the side playing this shot, lit in its own colour
      const lw = 0.38 * u; ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = row.color; ctx.fillRect(x, R.y, each, R.h);
      ctx.globalAlpha = 1; ctx.strokeStyle = row.color; ctx.lineWidth = lw; ctx.strokeRect(x + lw / 2, R.y + lw / 2, each - lw, R.h - lw); ctx.restore();
    }
    x += each;
  });
}

const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

/**
 * The end of hole card. `k` runs from 0 to 1: at 0 it sits where the corner scoreboard was,
 * at 1 it is centered and full size, with the picture behind it dimmed.
 */
/** The scorecard designs. Grid is the board's own colours; Color Marks fills the birdies and bogeys in colour; Paper is a clubhouse card. */
export const CARD_STYLES = [['Grid', 'Grid'], ['Marks', 'Color Marks'], ['Paper', 'Paper Card'], ['Chalk', 'Chalkboard'], ['Ink', 'Black and White']];
const MARKS = { eagle: '#E0A100', birdie: '#D92D2D', bogey: '#2F6FD6', worse: '#17376E' };
// Chalkboard: the clubhouse board, chalk on dark green. Black and White: a printed card, black ink on white.
const CHALK = { glass: false, panel: '#1E3F32', cell: '#1E3F32', bg: '#1E3F32', fg: '#F4F1E6', sub: 'rgba(244,241,230,.74)', ln: 'rgba(244,241,230,.32)', sh: 'rgba(0,0,0,.2)', head: '#14291F', wash: 'rgba(244,241,230,.1)' };
const INK = { glass: false, panel: '#FFFFFF', cell: '#FFFFFF', bg: '#FFFFFF', fg: '#0B0B0B', sub: 'rgba(11,11,11,.7)', ln: 'rgba(11,11,11,.85)', sh: 'rgba(11,11,11,.07)', head: '#0B0B0B', wash: 'rgba(11,11,11,.1)' };
const PAPER = { glass: false, panel: '#F5EFDC', cell: '#F5EFDC', bg: '#F5EFDC', fg: '#1C2B22', sub: 'rgba(28,43,34,.74)', ln: 'rgba(28,43,34,.28)', sh: 'rgba(28,43,34,.07)' };
export function drawFull(ctx, W, H, m, look, photos, k = 1, from = null) {
  const skin = look.card === 'Chalk' ? CHALK : look.card === 'Ink' ? INK : look.card === 'Paper' ? PAPER : null, paper = !!skin, marks = look.card === 'Marks'; // the ruled cards share one drawing and differ in their colours
  const t = skin ? { ...theme(look), ...skin } : theme(look), e = ease(k);
  const PW = W * 0.92, pu = PW / 92;
  // The rows share what the frame has left under the header, so two players get tall rows and twelve still fit
  const foot = m.foot ? 4 * pu : 0, room = H * 0.9 / pu - 12.2 - foot / pu, q = Math.max(0.5, Math.min(1, room / (m.rows.length * 5.2))), mix = (a, b) => a + (b - a) * (1 - q) * 2;
  const fh = mix(5.2, 4) * pu, hrow = mix(3.4, 2.4) * pu, prow = mix(3.6, 2.4) * pu, row = 5.2 * q * pu;
  const PH = fh + hrow + prow + m.rows.length * row + foot;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,' + 0.55 * e + ')'; ctx.fillRect(0, 0, W, H);
  const start = from ? { cx: from.x + from.w / 2, cy: from.y + from.h / 2, s: Math.min(from.w / PW, 1) } : { cx: W / 2, cy: H / 2, s: 0.34 };
  const s = start.s + (1 - start.s) * e;
  ctx.translate(start.cx + (W / 2 - start.cx) * e, start.cy + (H / 2 - start.cy) * e); ctx.scale(s, s);
  ctx.globalAlpha = 0.35 + 0.65 * e;
  const x0 = -PW / 2, y0 = -PH / 2;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4 * pu; ctx.shadowOffsetY = pu;
  ctx.fillStyle = t.panel; if (t.glass) ctx.shadowColor = 'transparent'; box(ctx, x0, y0, PW, PH, 1.2 * pu); ctx.fill(); ctx.restore();
  box(ctx, x0, y0, PW, PH, 1.2 * pu); ctx.clip();
  ctx.textBaseline = 'middle';
  // header
  ctx.fillStyle = paper ? skin.head || '#1F4D36' : t.sh; ctx.fillRect(x0, y0, PW, fh);
  pen(ctx, look, 700, 2.3 * pu);
  const chip = m.chip || 'HOLE ' + m.hole + ' \u00b7 PAR ' + m.par, iconW = ICONS[look.icon] ? 3 * pu : 0;
  const chipW = 1.8 * pu + iconW + ctx.measureText(chip).width + 1.8 * pu;
  ctx.fillStyle = t.ac; ctx.fillRect(x0, y0, chipW, fh);
  let x = x0 + 1.8 * pu;
  if (iconW) { icon(ctx, look.icon, x, y0 + fh / 2, 2.3 * pu, t.acf); x += iconW; }
  ctx.fillStyle = t.acf; ctx.textAlign = 'left'; ctx.fillText(chip, x, y0 + fh / 2 + 0.05 * pu);
  pen(ctx, look, 600, 1.9 * pu); ctx.fillStyle = paper ? 'rgba(255,255,255,.85)' : t.sub; ctx.textAlign = 'right';
  const leadW = ctx.measureText(m.lead).width; ctx.fillText(m.lead, x0 + PW - 1.8 * pu, y0 + fh / 2 + 0.05 * pu);
  ctx.fillStyle = paper ? '#FFFFFF' : t.fg; ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, look, 700, 3.3 * pu, m.head, PW - chipW - leadW - 5.4 * pu), x0 + chipW + 1.8 * pu, y0 + fh / 2 + 0.05 * pu);
  // grid
  // the total column is as wide as its longest figure needs, such as "27 PTS" on an 18 hole card
  pen(ctx, look, 700, mix(3.2, 2.1) * pu);
  const nameFr = look.photoCards ? 5.2 : 4.2, need = Math.max(0, ...m.rows.map((r) => ctx.measureText(String(r.total)).width)) + 1.6 * pu;
  const totW = Math.max((1.7 * PW) / (nameFr + m.cols.length + 1.7), need), fr = (PW - totW) / (nameFr + m.cols.length), nameW = nameFr * fr;
  const colX = (i) => x0 + nameW + i * fr, totX = x0 + PW - totW;
  const cur = m.cols.findIndex((c) => c.cur);
  let y = y0 + fh;
  if (cur >= 0) { ctx.fillStyle = t.sh; ctx.fillRect(colX(cur), y, fr, hrow + prow + m.rows.length * row); }
  ctx.fillStyle = t.sh; ctx.fillRect(totX, y + hrow + prow, totW, m.rows.length * row);
  if (paper) { ctx.fillStyle = t.ln; for (let i = 0; i <= m.cols.length; i++) ctx.fillRect(colX(i), y, Math.max(1, 0.08 * pu), hrow + prow + m.rows.length * row); ctx.fillStyle = skin.wash || 'rgba(31,77,54,.13)'; ctx.fillRect(x0, y, PW, hrow); }
  pen(ctx, look, 600, mix(1.8, 1.5) * pu); ctx.fillStyle = t.sub;
  ctx.textAlign = 'left'; ctx.fillText('HOLE', x0 + 1.9 * pu, y + hrow / 2);
  ctx.textAlign = 'center'; m.cols.forEach((c, i) => ctx.fillText(String(c.n), colX(i) + fr / 2, y + hrow / 2));
  ctx.fillText(m.totLabel, totX + totW / 2, y + hrow / 2);
  y += hrow;
  ctx.fillStyle = t.ln; ctx.fillRect(x0, y, PW, Math.max(1, 0.08 * pu));
  pen(ctx, look, 600, mix(2.1, 1.5) * pu); ctx.fillStyle = t.sub;
  ctx.textAlign = 'left'; ctx.fillText('PAR', x0 + 1.9 * pu, y + prow / 2);
  ctx.textAlign = 'center'; m.cols.forEach((c, i) => ctx.fillText(String(c.par), colX(i) + fr / 2, y + prow / 2));
  y += prow;
  m.rows.forEach((r) => {
    ctx.fillStyle = t.ln; ctx.fillRect(x0, y, PW, Math.max(1, 0.08 * pu));
    ctx.fillStyle = r.color; ctx.fillRect(x0, y, 0.9 * pu, row);
    let nx = x0 + 1.9 * pu;
    if (look.photoCards) nx += drawFaces(ctx, look, r.faces.slice(0, m.cols.length > 9 ? 2 : 3), photos, nx, y + row / 2, mix(3.4, 2.2) * pu) + 0.9 * pu;
    ctx.fillStyle = t.fg; ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, look, 700, mix(2.7, 1.9) * pu, r.name, x0 + nameW - nx - 0.8 * pu), nx, y + row / 2 + 0.05 * pu);
    pen(ctx, look, 600, Math.min(mix(2.6, 1.8) * pu, fr * 0.55)); ctx.textAlign = 'center';
    r.cells.forEach((c, i) => {
      if (!c) return;
      const cx = colX(i) + fr / 2, cy = y + row / 2, d = Math.min(mix(3.5, 2.2) * pu, fr * 0.72);
      if (marks && c.d) { // a filled disc for under par and a filled square for over, in the colours television uses
        ctx.fillStyle = c.d < -1 ? MARKS.eagle : c.d < 0 ? MARKS.birdie : c.d > 1 ? MARKS.worse : MARKS.bogey;
        if (c.d < 0) { ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fill(); } else { box(ctx, cx - d / 2, cy - d / 2, d, d, d * 0.16); ctx.fill(); }
        ctx.fillStyle = '#FFFFFF'; ctx.fillText(String(c.v), cx, cy + 0.05 * pu); return;
      }
      ctx.fillStyle = t.fg; ctx.fillText(String(c.v), cx, cy + 0.05 * pu);
      ctx.strokeStyle = skin === PAPER ? (c.d < 0 ? MARKS.birdie : MARKS.bogey) : t.fg; ctx.lineWidth = mix(0.28, 0.2) * pu;
      // golf card marks: circle for a birdie, two for an eagle, square for a bogey, two for worse
      if (c.d < 0) { ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.stroke(); if (c.d < -1) { ctx.beginPath(); ctx.arc(cx, cy, d / 2 + Math.min(0.5 * pu, fr * 0.1), 0, Math.PI * 2); ctx.stroke(); } }
      if (c.d > 0) { ctx.strokeRect(cx - d / 2, cy - d / 2, d, d); if (c.d > 1) { const o = Math.min(0.5 * pu, fr * 0.1); ctx.strokeRect(cx - d / 2 - o, cy - d / 2 - o, d + 2 * o, d + 2 * o); } }
    });
    if (r.lead) { ctx.fillStyle = t.ac; ctx.fillRect(totX, y + Math.max(1, 0.08 * pu), totW, row); }
    pen(ctx, look, 700, mix(3.2, 2.1) * pu); ctx.fillStyle = r.lead ? t.acf : t.fg; ctx.textAlign = 'center';
    ctx.fillText(r.total, totX + totW / 2, y + row / 2 + 0.05 * pu);
    if (m.final && r.win) { // the winner's row on the closing card: a wash of the accent colour and a bright edge
      const lw = 0.42 * pu; ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = t.ac; ctx.fillRect(x0, y, PW - totW, row);
      ctx.globalAlpha = 1; ctx.strokeStyle = t.ac; ctx.lineWidth = lw; ctx.strokeRect(x0 + lw / 2, y + lw / 2, PW - lw, row - lw); ctx.restore();
    }
    y += row;
  });
  if (m.foot) {
    ctx.fillStyle = t.ln; ctx.fillRect(x0, y, PW, Math.max(1, 0.08 * pu));
    pen(ctx, look, 500, 1.9 * pu); ctx.fillStyle = t.sub; ctx.textAlign = 'left';
    ctx.fillText(clipText(ctx, m.foot, PW - 3.8 * pu), x0 + 1.9 * pu, y + foot / 2);
  }
  if (paper) { ctx.strokeStyle = '#1F4D36'; ctx.lineWidth = 0.5 * pu; box(ctx, x0 + 0.25 * pu, y0 + 0.25 * pu, PW - 0.5 * pu, PH - 0.5 * pu, 1.1 * pu); ctx.stroke(); }
  ctx.restore();
}

function wrap(ctx, text, max, maxLines) {
  const words = text.split(' '), lines = [];
  let line = '';
  words.forEach((w) => {
    const next = line ? line + ' ' + w : w;
    if (ctx.measureText(next).width <= max || !line) line = next; else { lines.push(line); line = w; }
  });
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = clipText(ctx, lines[maxLines - 1] + ' \u2026', max); }
  return lines.map((l) => clipText(ctx, l, max));
}

/** The opening and final cards: a label chip, a headline, one line under it, and the sides along the bottom. */
/** The card that opens a hole. `time` of `len` seconds in: the number rises in, and the facts and standings follow it. */
export function drawHoleCard(ctx, W, H, m, look, time = 1, len = 0, pic = null) {
  const t = cardTheme(look), u = unit(W, H), tall = H > W, ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
  const a = len ? ease(time / 0.4) : 1, b = len ? ease((time - 0.18) / 0.45) : 1, c = len ? ease((time - 0.4) / 0.45) : 1, out = len ? Math.min(1, Math.max(0, (len - time) / 0.3)) : 1;
  ctx.save(); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  // a flyover card sits over a photo of the course when the round has one, darkened so the words stay easy to read
  if (pic && (pic.width || pic.naturalWidth)) { drawCover(ctx, pic, W, H); ctx.globalAlpha = 0.62; ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.6); g.addColorStop(0, t.sh); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const note = look.flyover && m.note ? m.note : '';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const cx = W / 2, cy = H * (tall ? 0.42 : 0.44) - (note ? 2 * u : 0);
  // the number, very large and faint, behind everything
  ctx.globalAlpha = 0.07 * a * out; ctx.fillStyle = t.fg; pen(ctx, look, 700, (tall ? 46 : 40) * u); ctx.fillText(String(m.no), cx, cy + u);
  ctx.globalAlpha = a * out; pen(ctx, look, 700, 2 * u); ctx.fillStyle = t.ac; ctx.fillText('HOLE ' + m.n + ' OF ' + m.of, cx, cy - 9.5 * u - (1 - a) * 2 * u);
  ctx.fillStyle = t.fg; pen(ctx, look, 700, 13 * u); ctx.fillText('HOLE ' + m.no, cx, cy - (1 - a) * 3 * u);
  ctx.globalAlpha = b * out; ctx.fillStyle = t.ac; ctx.fillRect(cx - 5 * u * b, cy + 8.2 * u, 10 * u * b, 0.45 * u);
  ctx.fillStyle = t.fg; ctx.fillText(fitText(ctx, look, 600, 3.1 * u, m.facts.join(tall ? '  \u00b7  ' : '   \u00b7   '), W - 6 * u), cx, cy + 12.4 * u);
  if (note) { ctx.globalAlpha = c * out; ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 600, 2.3 * u, note, W - 8 * u), cx, cy + 16.6 * u); }
  if (m.status) {
    pen(ctx, look, 700, 2.1 * u); const txt = clipText(ctx, m.status, W - 14 * u), w = ctx.measureText(txt).width + 4 * u, hh = 4.2 * u, y = cy + (note ? 19.6 : 17.2) * u + (1 - c) * 1.5 * u;
    ctx.globalAlpha = c * out; ctx.fillStyle = t.ac; box(ctx, cx - w / 2, y, w, hh, hh / 2); ctx.fill(); ctx.fillStyle = t.acf; ctx.fillText(txt, cx, y + hh / 2 + 0.1 * u);
  }
  ctx.restore();
}
/**
 * A thumbnail for the video: a frame of your own, darkened at the bottom, with a few big words over it.
 * `frame` is anything a canvas can draw (a video at the moment you chose, or a photo) with its width and height.
 */
export function drawThumb(ctx, W, H, frame, m, look, logo) {
  const t = theme(look), u = unit(W, H), tall = H > W, pad = 5 * u;
  ctx.save(); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  if (frame && frame.w && frame.h) { const s = Math.max(W / frame.w, H / frame.h); ctx.drawImage(frame.el, (W - frame.w * s) / 2, (H - frame.h * s) / 2, frame.w * s, frame.h * s); }
  const g = ctx.createLinearGradient(0, H * (tall ? 0.45 : 0.3), 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.82)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  // the words, in one or two lines, as large as the width allows
  const words = (m.title || '').trim().toUpperCase().split(/\s+/).filter(Boolean), max = W - 2 * pad, base = (tall ? 13 : 12) * u;
  let lines = [words.join(' ')];
  pen(ctx, look, 700, base);
  if (ctx.measureText(lines[0]).width > max && words.length > 1) { // split where the two lines come out most alike
    let best = 1, gap = Infinity;
    for (let i = 1; i < words.length; i++) { const d = Math.abs(ctx.measureText(words.slice(0, i).join(' ')).width - ctx.measureText(words.slice(i).join(' ')).width); if (d < gap) { gap = d; best = i; } }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const size = base * Math.min(1, ...lines.map((l) => max / Math.max(1, ctx.measureText(l).width))), lh = size * 1.02;
  let y = H - pad - (m.sub ? 5.2 * u : 0) - (lines.length - 1) * lh;
  ctx.fillStyle = t.ac; ctx.fillRect(pad, y - size * 0.95 - 2.4 * u, 12 * u, 1.1 * u);
  pen(ctx, look, 700, size); ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 2 * u; ctx.shadowOffsetY = 0.5 * u;
  lines.forEach((l, i) => { ctx.fillStyle = i === lines.length - 1 && lines.length > 1 ? t.ac : '#FFFFFF'; ctx.fillText(l, pad, y); y += lh; });
  if (m.sub) { pen(ctx, look, 700, 3 * u); ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.92; ctx.fillText(clipText(ctx, m.sub.toUpperCase(), max), pad, H - pad); }
  ctx.restore();
  if (logo) drawMark(ctx, W, H, { ...look, corner: 'bl' }, logo); // top right, clear of the words
}
/** The round stats card: a column for each side, a row for each figure, the best in each row lit. Rows arrive one after another. */
export function drawStats(ctx, W, H, m, look, time = 9, len = 0) {
  const t = cardTheme(look), u = unit(W, H), tall = H > W, ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3, n = m.cols.length;
  ctx.save(); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H); ctx.textBaseline = 'middle';
  const cw = Math.min(W - 8 * u, 96 * u), x0 = (W - cw) / 2, lw = tall ? 0 : cw * 0.34, colw = (cw - lw) / n, rh = tall ? 9.2 * u : 6.4 * u, hh = 6 * u;
  const total = 13 * u + hh + m.rows.length * rh, y0 = Math.max(4 * u, (H - total) / 2);
  const a = ease(time / 0.4);
  ctx.globalAlpha = a; ctx.textAlign = 'center';
  pen(ctx, look, 700, 1.9 * u); ctx.fillStyle = t.ac; ctx.fillText(clipText(ctx, m.eye, cw), W / 2, y0 + 1.5 * u);
  pen(ctx, look, 700, 6.4 * u); ctx.fillStyle = t.fg; ctx.fillText(m.title, W / 2, y0 + 7 * u);
  // who each column is, over a bar in their colour
  let y = y0 + 13 * u;
  m.cols.forEach((c, i) => {
    const cx = x0 + lw + colw * (i + 0.5);
    ctx.fillStyle = t.fg; ctx.fillText(fitText(ctx, look, 700, (tall && n > 2 ? 1.7 : 2.4) * u, c.name, colw - 1.2 * u), cx, y + 2 * u);
    ctx.fillStyle = c.color; box(ctx, cx - Math.min(colw - 3 * u, 14 * u) / 2, y + 4.4 * u, Math.min(colw - 3 * u, 14 * u), 0.6 * u, 0.3 * u); ctx.fill();
  });
  y += hh;
  m.rows.forEach((row, ri) => {
    const k = len ? ease((time - 0.35 - ri * 0.14) / 0.4) : 1; ctx.globalAlpha = k;
    const yy = y + ri * rh + (1 - k) * 1.2 * u;
    ctx.fillStyle = t.ln || 'rgba(255,255,255,.12)'; ctx.fillRect(x0, yy, cw, Math.max(1, 0.1 * u));
    pen(ctx, look, 600, tall ? 1.7 * u : 2 * u); ctx.fillStyle = t.sub;
    if (tall) { ctx.textAlign = 'center'; ctx.fillText(row.label, W / 2, yy + 2.3 * u); } else { ctx.textAlign = 'left'; ctx.fillText(row.label, x0 + 0.6 * u, yy + rh / 2); }
    ctx.textAlign = 'center';
    row.vals.forEach((v, i) => {
      const cx = x0 + lw + colw * (i + 0.5), cy = tall ? yy + 6 * u : yy + rh / 2;
      const txt = fitText(ctx, look, 700, (tall && n > 2 ? 2.3 : 3.3) * u, v, colw - (tall && n > 2 ? 2.8 : 2.4) * u);
      if (row.best[i]) { const w = Math.max(ctx.measureText(txt).width + 2.6 * u, 6 * u), bh = 4.4 * u; ctx.fillStyle = t.ac; box(ctx, cx - w / 2, cy - bh / 2, w, bh, 1 * u); ctx.fill(); ctx.fillStyle = t.acf; }
      else ctx.fillStyle = t.fg;
      ctx.fillText(txt, cx, cy + 0.15 * u);
    });
  });
  ctx.restore();
}

/**
 * One of the extra cards: stakes, head to head, the bag, a shot challenge, the turn, player of the round, the outro.
 * They all share this layout, which draws whichever parts the card has, centred as one block. `time` of `len` seconds
 * in: the heading rises in, the rows follow one after another, and it all fades at the end.
 */
export function drawInfo(ctx, W, H, m, look, photos, time = 9, len = 0, logo = null) {
  if (!m) return;
  const t = cardTheme(look), u = unit(W, H), tall = H > W, ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
  const a = len ? ease(time / 0.4) : 1, out = len ? Math.min(1, Math.max(0, (len - time) / 0.3)) : 1, cx = W / 2;
  const people = m.people || [], duo = people.length === 2, solo = people.length === 1 ? people[0] : null, rows = m.rows || [], grid = m.grid || [];
  const cw = Math.min(W - 8 * u, 76 * u), x0 = (W - cw) / 2, mark = m.logo && logo && (logo.naturalWidth || logo.width) ? logo : null;
  pen(ctx, look, 500, 2.4 * u); const subs = m.sub ? wrap(ctx, m.sub, cw, 2) : [];
  pen(ctx, look, 700, 6.2 * u); const titles = wrap(ctx, m.title || '', (W - 8 * u) / 0.74, tall ? 2 : duo || rows.length > 3 || grid.length ? 1 : 2), th = 6.6 * u;
  const gcols = grid.length ? (tall ? (grid.length > 8 ? 2 : 1) : grid.length > 10 ? 3 : 2) : 0, grows = gcols ? Math.ceil(grid.length / gcols) : 0, gh = (tall ? 4.6 : 3.7) * u;
  const rh = (tall ? 6.4 : 5.6) * u, lines = duo ? Math.max(...people.map((p) => p.lines.length)) : 0, big = duo && people.some((p) => p.big);
  const faceD = (solo ? (rows.length > 3 || grid.length ? 8 : 11) : 10) * u, showFace = look.photoCards !== false;
  const hSolo = solo && showFace ? faceD + 2 * u : 0, hMark = mark ? 11 * u : 0, hHead = 3.4 * u + titles.length * th + (subs.length ? 1 * u + subs.length * 3.2 * u : 0);
  const hDuo = duo ? 3 * u + (showFace ? faceD + 1.6 * u : 0) + 3.6 * u + lines * 2.7 * u + (big ? 6.4 * u : 0) : 0;
  const hRows = rows.length ? 2.6 * u + rows.length * rh : 0, hGrid = grows ? 2.6 * u + grows * gh : 0;
  let y = Math.max(3 * u, (H - (hSolo + hMark + hHead + hDuo + hRows + hGrid)) / 2);
  ctx.save(); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(cx, H * 0.45, 0, cx, H * 0.45, Math.max(W, H) * 0.6); g.addColorStop(0, t.sh); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = a * out;
  const rise = (1 - a) * 2 * u;
  if (mark) { const lh = 8.5 * u, lw = Math.min(lh * 3.4, (mark.naturalWidth || mark.width) / (mark.naturalHeight || mark.height) * lh); ctx.drawImage(mark, cx - lw / 2, y - rise, lw, lh); y += hMark; }
  if (hSolo) { drawFaces(ctx, look, [solo.face], photos, cx - faceD / 2, y + faceD / 2 - rise, faceD); y += hSolo; }
  pen(ctx, look, 700, 1.9 * u); ctx.fillStyle = t.ac; ctx.fillText(clipText(ctx, m.eye || '', cw), cx, y + 1.2 * u - rise); y += 3.4 * u;
  ctx.fillStyle = t.fg;
  titles.forEach((l) => { pen(ctx, look, 700, 6.2 * u); const k = Math.max(0.5, Math.min(1, ((W - 8 * u) / ctx.measureText(l).width) * 0.985)); pen(ctx, look, 700, 6.2 * u * k); ctx.fillText(clipText(ctx, l, W - 8 * u), cx, y + th / 2 - rise * 0.6); y += th; });
  if (subs.length) { y += 1 * u; pen(ctx, look, 500, 2.4 * u); ctx.fillStyle = t.sub; subs.forEach((l) => { ctx.fillText(l, cx, y + 1.5 * u); y += 3.2 * u; }); }
  if (duo) {
    y += 3 * u; const b = len ? ease((time - 0.25) / 0.45) : 1, colw = cw / 2 - 3 * u;
    people.forEach((p, i) => {
      const px = cx + (i ? 1 : -1) * (cw / 4 + 1.5 * u), slide = (i ? 1 : -1) * (1 - b) * 3 * u; let py = y;
      ctx.globalAlpha = b * out;
      if (showFace) { drawFaces(ctx, look, [p.face], photos, px - faceD / 2 + slide, py + faceD / 2, faceD); py += faceD + 1.6 * u; }
      ctx.fillStyle = t.fg; ctx.textAlign = 'center'; ctx.fillText(fitText(ctx, look, 700, 3 * u, p.name, colw), px + slide, py + 1.5 * u);
      ctx.fillStyle = p.color; box(ctx, px + slide - 4 * u, py + 3.2 * u, 8 * u, 0.45 * u, 0.2 * u); ctx.fill(); py += 3.6 * u;
      p.lines.forEach((l) => { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 600, 1.8 * u, l, colw), px + slide, py + 1.9 * u); py += 2.7 * u; });
      if (big && p.big) { py = y + (showFace ? faceD + 1.6 * u : 0) + 3.6 * u + lines * 2.7 * u; ctx.fillStyle = t.ac; pen(ctx, look, 700, 5.4 * u); ctx.fillText(p.big, px + slide, py + 3.4 * u); }
    });
    if (m.vs) { ctx.globalAlpha = b * out; pen(ctx, look, 700, 2.6 * u); ctx.fillStyle = t.ac; ctx.fillText('VS', cx, y + (showFace ? faceD / 2 : 1.5 * u)); }
    y += hDuo - 3 * u;
  }
  if (rows.length) {
    y += 2.6 * u;
    rows.forEach((row, ri) => {
      const k = len ? ease((time - 0.35 - ri * 0.12) / 0.4) : 1, yy = y + ri * rh + (1 - k) * 1.2 * u, mid = yy + rh / 2; ctx.globalAlpha = k * out;
      ctx.fillStyle = t.ln; ctx.fillRect(x0, yy, cw, Math.max(1, 0.1 * u));
      let lx = x0 + 0.6 * u;
      if (row.color) { ctx.fillStyle = row.color; box(ctx, lx, yy + 1.1 * u, 0.7 * u, rh - 2.2 * u, 0.35 * u); ctx.fill(); lx += 1.8 * u; }
      if (row.face && showFace) lx += drawFaces(ctx, look, [row.face], photos, lx, mid, rh - 1.8 * u) + 1.2 * u;
      pen(ctx, look, 700, 2.8 * u); const val = clipText(ctx, row.val, cw * 0.55), vw = ctx.measureText(val).width; ctx.textAlign = 'right';
      if (row.best) { const bw = vw + 2.6 * u, bh = rh - 1.8 * u; ctx.fillStyle = t.ac; box(ctx, x0 + cw - bw, mid - bh / 2, bw, bh, 0.9 * u); ctx.fill(); ctx.fillStyle = t.acf; ctx.fillText(val, x0 + cw - 1.3 * u, mid + 0.15 * u); }
      else { ctx.fillStyle = t.fg; ctx.fillText(val, x0 + cw - 0.6 * u, mid + 0.15 * u); }
      ctx.textAlign = 'left'; ctx.fillStyle = row.color ? t.fg : t.sub;
      ctx.fillText(fitText(ctx, look, row.color ? 700 : 600, (row.color ? 2.6 : 2.1) * u, row.label, x0 + cw - vw - 4.5 * u - lx), lx, mid + 0.15 * u);
    });
    ctx.textAlign = 'center'; y += rows.length * rh;
  }
  if (grows) {
    y += 2.6 * u; const gap = 3 * u, colw = (cw - gap * (gcols - 1)) / gcols;
    grid.forEach(([label, val], i) => {
      const col = Math.floor(i / grows), row = i % grows, k = len ? ease((time - 0.35 - row * 0.07) / 0.4) : 1, gx = x0 + col * (colw + gap), mid = y + row * gh + gh / 2; ctx.globalAlpha = k * out;
      ctx.fillStyle = t.ln; ctx.fillRect(gx, y + row * gh, colw, Math.max(1, 0.1 * u));
      pen(ctx, look, 700, 2.1 * u); ctx.textAlign = 'right'; ctx.fillStyle = t.fg; ctx.fillText(val, gx + colw - 0.4 * u, mid + 0.1 * u); const vw = ctx.measureText(val).width;
      ctx.textAlign = 'left'; ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 600, 1.9 * u, label, colw - vw - 2 * u), gx + 0.4 * u, mid + 0.1 * u);
    });
  }
  ctx.restore();
}

/** Where the standings bar and a name tag sit: on the side away from the scoreboard, at the other end of the picture from it. */
const awaySlot = (W, H, look, u) => ({ top: (look.corner || 'tr')[0] !== 't', right: (look.corner || 'tr')[1] === 'l', y: (look.corner || 'tr')[0] !== 't' ? 3 * u : H * (H > W ? 0.76 : 0.8) });
/** A player's name tag over their first shot: the name on a dark bar with their colour at the edge, and one line about them under it. */
export function drawLower(ctx, W, H, m, look, time = 1, len = 0) {
  if (!m) return;
  const t = theme(look), u = unit(W, H), ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3, k = len ? ease(time / 0.4) * ease((len - time) / 0.4) : 1, s = awaySlot(W, H, look, u);
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  pen(ctx, look, 700, 2.9 * u); const name = clipText(ctx, m.name, W * 0.5), nw = ctx.measureText(name).width;
  pen(ctx, look, 700, 1.6 * u); const sub = m.sub ? clipText(ctx, m.sub, W * 0.5) : '', sw = sub ? ctx.measureText(sub).width : 0;
  const w = Math.max(nw, sw) + 5.2 * u, nh = 5 * u, sh = sub ? 3 * u : 0, x = s.right ? W - 3 * u - w : 3 * u, y = s.top ? s.y : s.y + 5 * u - nh - sh;
  ctx.globalAlpha = k; ctx.translate((s.right ? 1 : -1) * (1 - k) * (w + 3 * u), 0);
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2.4 * u; ctx.shadowOffsetY = 0.6 * u;
  ctx.fillStyle = t.bg; box(ctx, x, y, w, nh + sh, 1.1 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  if (sub) { ctx.fillStyle = t.ac; box(ctx, x, y + nh, w, sh, [0, 0, 1.1 * u, 1.1 * u]); ctx.fill(); ctx.fillStyle = t.acf; pen(ctx, look, 700, 1.6 * u); ctx.fillText(sub, x + 3.2 * u, y + nh + sh / 2 + 0.1 * u); }
  ctx.fillStyle = m.color; box(ctx, x, y, 1.2 * u, nh + sh, [1.1 * u, 0, 0, 1.1 * u]); ctx.fill();
  ctx.fillStyle = t.fg; pen(ctx, look, 700, 2.9 * u); ctx.fillText(name, x + 3.2 * u, y + nh / 2 + 0.15 * u);
  ctx.restore();
}
/** The running tally for whoever is hitting, small, under or over the scoreboard's own corner at the other end of the picture. */
export function drawCount(ctx, W, H, m, look, time = 1, len = 0) {
  if (!m) return;
  const t = theme(look), u = unit(W, H), tall = H > W, k = len ? Math.min(1, time / 0.3) * Math.min(1, Math.max(0, (len - time) / 0.3)) : 1, c = look.corner || 'tr', hh = 3.8 * u;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.globalAlpha = k;
  pen(ctx, look, 700, 1.6 * u); const label = m.label, lw = ctx.measureText(label).width + 2.4 * u;
  pen(ctx, look, 700, 2 * u); const vw = ctx.measureText(m.val).width + 2.6 * u, w = lw + vw;
  const x = c[1] === 'l' ? 3 * u : W - 3 * u - w, y = c[0] === 't' ? H * (tall ? 0.845 : 0.84) : 3 * u;
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2 * u; ctx.shadowOffsetY = 0.5 * u;
  ctx.fillStyle = t.bg; box(ctx, x, y, w, hh, 0.9 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = m.color; box(ctx, x, y, 0.8 * u, hh, [0.9 * u, 0, 0, 0.9 * u]); ctx.fill();
  ctx.fillStyle = t.sub; pen(ctx, look, 700, 1.6 * u); ctx.fillText(label, x + 1.6 * u, y + hh / 2 + 0.1 * u);
  ctx.fillStyle = t.fg; pen(ctx, look, 700, 2 * u); ctx.fillText(m.val, x + lw + 1 * u, y + hh / 2 + 0.1 * u);
  ctx.restore();
}
/** The channel's name, and its logo when there is one, small in the corner under or over the scoreboard. */
export function drawMark(ctx, W, H, look, logo) {
  const name = ''; if (!logo) return; // a logo only: a typed channel name is no longer shown anywhere
  const u = unit(W, H), c = look.corner || 'tr', top = c[0] !== 't', left = c[1] === 'l', pad = 3 * u, lh = 4.6 * u;
  const lw = logo ? Math.min(lh * 3, (logo.naturalWidth || logo.width) / (logo.naturalHeight || logo.height) * lh) : 0;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; pen(ctx, look, 700, 2 * u);
  const txt = name ? clipText(ctx, name, 40 * u) : '', tw = txt ? ctx.measureText(txt).width : 0, gap = logo && txt ? 1.2 * u : 0, w = lw + gap + tw;
  const x = left ? pad : W - pad - w, y = top ? pad : H - pad - lh;
  ctx.globalAlpha = 0.9;
  if (logo) ctx.drawImage(logo, x, y, lw, lh);
  if (txt) { ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 0.8 * u; ctx.shadowOffsetY = 0.2 * u; ctx.fillStyle = '#FFFFFF'; ctx.fillText(txt, x + lw + gap, y + lh / 2 + 0.1 * u); }
  ctx.restore();
}
/** The small REPLAY tag that sits on a slow-motion replay, in the top corner away from the scoreboard. */
export function drawReplayTag(ctx, W, H, look) {
  const t = theme(look), u = unit(W, H), left = (look.corner || 'tr')[1] !== 'l', hh = 4 * u, y = 3 * u; // across from the scoreboard, which is also clear of the logo
  ctx.save(); pen(ctx, look, 700, 1.9 * u); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const w = ctx.measureText('REPLAY').width + 5.2 * u, x = left ? 3 * u : W - 3 * u - w;
  ctx.fillStyle = t.ac; box(ctx, x, y, w, hh, hh / 2); ctx.fill();
  ctx.fillStyle = t.acf; ctx.beginPath(); ctx.arc(x + 2 * u, y + hh / 2, 0.7 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillText('REPLAY', x + 3.6 * u, y + hh / 2 + 0.1 * u);
  ctx.restore();
}
/** How the game stands, on a bar that slides in from the side away from the scoreboard, holds, and slides out. */
export function drawStatus(ctx, W, H, m, look, time = 1, len = 0) {
  const t = theme(look), u = unit(W, H), tall = H > W, ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
  const k = len ? ease(time / 0.4) * ease((len - time) / 0.4) : 1, top = (look.corner || 'tr')[0] !== 't', right = (look.corner || 'tr')[1] === 'l', hh = 5 * u;
  const y = top ? 3 * u : H * (tall ? 0.76 : 0.8);
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  pen(ctx, look, 700, 1.9 * u); const lw = ctx.measureText(m.label).width + 2.8 * u;
  pen(ctx, look, 700, 2.3 * u); const txt = clipText(ctx, m.text, W - 6 * u - lw - 4 * u), tw = ctx.measureText(txt).width + 3.6 * u;
  const x = right ? W - 3 * u - lw - tw : 3 * u; // on the side away from the scoreboard, which is where the logo sits
  ctx.globalAlpha = k; ctx.translate((right ? 1 : -1) * (1 - k) * (lw + tw + 3 * u), 0);
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 2.4 * u; ctx.shadowOffsetY = 0.6 * u;
  ctx.fillStyle = t.bg; box(ctx, x, y, lw + tw, hh, 1.1 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = t.ac; box(ctx, x, y, lw, hh, [1.1 * u, 0, 0, 1.1 * u]); ctx.fill();
  ctx.fillStyle = t.acf; pen(ctx, look, 700, 1.9 * u); ctx.fillText(m.label, x + 1.4 * u, y + hh / 2 + 0.1 * u);
  ctx.fillStyle = t.fg; pen(ctx, look, 700, 2.3 * u); ctx.fillText(txt, x + lw + 1.8 * u, y + hh / 2 + 0.1 * u);
  ctx.restore();
}
/**
 * The result tag for Set Score: BIRDIE, PAR, DOUBLE BOGEY, tucked against the scoreboard `rect` (under it when the
 * board is at the top, over it when it is at the bottom) from the moment the score was made. `time` of `len` seconds in.
 */
export function drawSetTag(ctx, W, H, rect, m, look, time = 1, len = 0) {
  if (!m || !rect) return;
  const t = theme(look), u = unit(W, H), ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
  const k = len ? ease(time / 0.3) * ease((len - time) / 0.4) : 1, top = (look.corner || 'tr')[0] === 't', hh = 3.6 * u, gap = 0.8 * u;
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  pen(ctx, look, 800, 1.9 * u); const ww = ctx.measureText(m.word).width;
  pen(ctx, look, 600, 1.7 * u); const name = m.name ? clipText(ctx, m.name.toUpperCase(), Math.max(0, rect.w - ww - 5.4 * u)) : '', nw = name ? ctx.measureText(name).width + 1.2 * u : 0;
  const w = Math.min(rect.w, 1 * u + 1.6 * u + nw + ww + 1.6 * u), x = (look.corner || 'tr')[1] === 'l' ? rect.x : rect.x + rect.w - w, y = top ? rect.y + rect.h + gap : rect.y - gap - hh;
  ctx.globalAlpha = k; ctx.translate(0, (top ? -1 : 1) * (1 - k) * hh * 0.6);
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 1.8 * u; ctx.shadowOffsetY = 0.4 * u;
  ctx.fillStyle = t.bg; box(ctx, x, y, w, hh, 0.9 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = m.color || t.ac; box(ctx, x, y, 1 * u, hh, [0.9 * u, 0, 0, 0.9 * u]); ctx.fill();
  let tx = x + 1 * u + 1.2 * u;
  if (name) { ctx.fillStyle = t.fg; ctx.globalAlpha = k * 0.75; pen(ctx, look, 600, 1.7 * u); ctx.fillText(name, tx, y + hh / 2 + 0.1 * u); tx += nw; ctx.globalAlpha = k; }
  ctx.fillStyle = m.d < 0 ? (t.good || t.fg) : t.fg; pen(ctx, look, 800, 1.9 * u); ctx.fillText(m.word, tx, y + hh / 2 + 0.1 * u);
  ctx.restore();
}
/** BIRDIE, EAGLE and the like, called out over the picture: it pops in low in the frame, holds, and fades. `time` of `len` seconds in. */
export function drawPop(ctx, W, H, m, look, time = 0.8, len = 0) {
  const t = theme(look), u = unit(W, H), tall = H > W;
  const k = len ? Math.min(1, time / 0.22) : 1, pop = len ? 1 + 0.18 * Math.sin(Math.min(1, time / 0.34) * Math.PI) : 1, out = len ? Math.min(1, Math.max(0, (len - time) / 0.35)) : 1;
  const cx = W / 2, cy = H * (tall ? 0.7 : 0.74);
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, k * out)); ctx.translate(cx, cy); ctx.scale(pop * (0.6 + 0.4 * k), pop * (0.6 + 0.4 * k)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  pen(ctx, look, 700, 7.5 * u); const fit = Math.min(1, (W - 14 * u) / ctx.measureText(m.word).width), fs = 7.5 * u * fit; pen(ctx, look, 700, fs);
  const w = Math.max(ctx.measureText(m.word).width + 7 * u, 26 * u), h = 10.5 * u * (0.5 + 0.5 * fit), nh = 3.6 * u;
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 3 * u; ctx.shadowOffsetY = u;
  ctx.fillStyle = t.ac; box(ctx, -w / 2, -h / 2, w, h, 1.4 * u); ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.fillStyle = m.color; box(ctx, -w / 2, -h / 2, 1.1 * u, h, [1.4 * u, 0, 0, 1.4 * u]); ctx.fill(); box(ctx, w / 2 - 1.1 * u, -h / 2, 1.1 * u, h, [0, 1.4 * u, 1.4 * u, 0]); ctx.fill();
  ctx.fillStyle = t.acf; ctx.fillText(m.word, 0, 0.3 * u);
  // who made it, on a dark tab under the word
  pen(ctx, look, 700, 1.9 * u); const name = clipText(ctx, m.name.toUpperCase(), w - 6 * u), nw = ctx.measureText(name).width + 3.6 * u;
  ctx.fillStyle = 'rgba(8,12,10,.86)'; box(ctx, -nw / 2, h / 2 - 0.4 * u, nw, nh, [0, 0, 1.1 * u, 1.1 * u]); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.fillText(name, 0, h / 2 - 0.4 * u + nh / 2 + 0.1 * u);
  ctx.restore();
}

/**
 * A player's introduction card, at the left or right of the picture. `time` is how long it has been up, out of `len`:
 * it slides in from its edge, holds, and slides back out. Drawn over whatever is in the frame.
 */
export function drawMeet(ctx, W, H, m, look, photos, time = 1, len = 0) {
  if (!m) return;
  const t = theme(look), u = unit(W, H), tall = H > W, right = look.meetSide === 'right';
  const img = look.meetPhoto !== false && photos ? photos[m.id] : null, pic = img && img.width;
  const w = (tall ? 27 : 23) * u, h = Math.min(H * (tall ? 0.5 : 0.84), (tall ? 50 : 46) * u) - (pic || (m.known && m.fun) ? 0 : 5 * u), pad = 2 * u, gap = (tall ? 2.2 : 3.2) * u;
  const ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3, show = len ? Math.min(ease(time / 0.45), ease((len - time) / 0.35)) : 1;
  const x0 = right ? W - gap - w : gap, x = x0 + (right ? 1 : -1) * (1 - show) * (w + gap), y = tall ? H * 0.3 : (H - h) / 2 + 2 * u;
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, show * 1.4));
  // the panel, with an edge in the player's colour
  // every colour on the card is the player's own, or their team's. A very dark one is lifted for the lettering so it can be read on the dark panel.
  const n = parseInt(m.color.slice(1), 16), lift = lum(m.color) < 0.3 ? 0.55 : lum(m.color) < 0.5 ? 0.3 : 0, mix = (c) => Math.round(c + (255 - c) * lift);
  const tint = `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
  const edge = ctx.createLinearGradient(x, y, x + w, y + h); edge.addColorStop(0, tint); edge.addColorStop(0.5, m.color); edge.addColorStop(1, tint);
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 3 * u; ctx.shadowOffsetY = u;
  ctx.fillStyle = edge; box(ctx, x - 0.35 * u, y - 0.35 * u, w + 0.7 * u, h + 0.7 * u, 1.5 * u); ctx.fill();
  ctx.shadowColor = 'transparent';
  const body = ctx.createLinearGradient(0, y, 0, y + h); body.addColorStop(0, '#1b2420'); body.addColorStop(1, '#070a09');
  ctx.fillStyle = body; box(ctx, x, y, w, h, 1.2 * u); ctx.fill();
  ctx.save(); box(ctx, x, y, w, h, 1.2 * u); ctx.clip();
  // thin arcs in the player's colour, so the panel is not a flat slab
  ctx.strokeStyle = m.color; ctx.globalAlpha *= 0.16; ctx.lineWidth = 0.12 * u;
  for (let i = 1; i <= 9; i++) { ctx.beginPath(); ctx.arc(x + (right ? w : 0), y + h * 0.18, i * 3.4 * u, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
  // the face: the photo across the top of the panel; without one, the initial sits in a ring
  const fy = y + pad;
  let ty;
  if (pic && look.meetShape !== 'wide') {
    // the photo in a round frame, the same shape it was cropped to when it was added, ringed in the player's colour
    const d = Math.min(w - 2 * pad - 2 * u, h * (m.known && m.fun ? 0.27 : 0.34)), cx = x + w / 2, cy = y + pad + 0.6 * u + d / 2, m0 = Math.min(img.width, img.height);
    ctx.beginPath(); ctx.arc(cx, cy, d / 2 + 0.45 * u, 0, Math.PI * 2); ctx.fillStyle = edge; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(img, (img.width - m0) / 2, (img.height - m0) / 2, m0, m0, cx - d / 2, cy - d / 2, d, d);
    ctx.restore();
    ty = cy + d / 2 + 1.6 * u;
  } else if (pic) {
    // the photo fills the top of the panel, inside its border, close to square so a face is not cropped away.
    // It ends on a hard line in the player's colour, and the lettering starts clear below it.
    const ph = Math.min(w * 0.8, h * (m.known && m.fun ? 0.36 : 0.4)), sc = Math.max(w / img.width, ph / img.height), sw = w / sc, sh = ph / sc;
    ctx.save(); box(ctx, x, y, w, ph, [1.2 * u, 1.2 * u, 0, 0]); ctx.clip();
    ctx.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) * 0.2), sw, sh, x, y, w, ph);
    ctx.restore();
    ctx.fillStyle = edge; ctx.fillRect(x, y + ph, w, 0.45 * u);
    ty = y + ph + 1.5 * u;
  } else {
    const d = 9 * u, cx = x + pad + d / 2, cy = fy + d / 2 + 0.6 * u;
    ctx.beginPath(); ctx.arc(cx, cy, d / 2, 0, Math.PI * 2); ctx.fillStyle = m.color; ctx.fill();
    ctx.lineWidth = 0.35 * u; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + d * 0.52 + 'px ' + FONTS.Broadcast; ctx.fillText(m.initial, cx, cy + d * 0.03);
    pen(ctx, look, 600, 1.5 * u); ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillText('PLAYER ' + m.n + ' OF ' + m.of, x + w - pad, fy + 1.4 * u);
    ty = fy + d + 3.2 * u;
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; const tw = w - 2 * pad, tx = x + pad;
  if (m.first) { ctx.fillStyle = '#FFFFFF'; ctx.fillText(fitText(ctx, look, 500, 2.5 * u, m.first, tw), tx, ty + 1.9 * u); ty += 2.5 * u; }
  ctx.fillStyle = '#FFFFFF'; ctx.fillText(fitText(ctx, look, 700, 5 * u, m.last, tw), tx, ty + 4 * u); ty += 5 * u;
  if (m.nick) { ctx.fillStyle = tint; ctx.fillText(fitText(ctx, look, 700, 1.9 * u, '\u201c' + m.nick.toUpperCase() + '\u201d', tw), tx, ty + 1.5 * u); ty += 2.6 * u; }
  ctx.fillStyle = edge; ctx.fillRect(tx, ty, 6 * u, 0.4 * u); ty += 1.6 * u;
  const bottom = y + h - pad;
  for (const [k, v] of m.facts) {
    if (ty + 2.4 * u > bottom) break;
    pen(ctx, look, 600, 1.45 * u); ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.fillText(k, tx, ty + 1.5 * u); const kw = ctx.measureText(k + '  ').width;
    ctx.fillStyle = k === 'HANDICAP' ? tint : '#FFFFFF'; ctx.fillText(fitText(ctx, look, 700, k === 'HANDICAP' ? 2 * u : 1.7 * u, v, tw - kw), tx + kw, ty + 1.6 * u); ty += 2.7 * u;
  }
  if (m.known && ty + 4.8 * u <= bottom) {
    ty += 0.5 * u; pen(ctx, look, 600, 1.35 * u); ctx.fillStyle = 'rgba(255,255,255,.62)'; ctx.fillText('KNOWN FOR', tx, ty + 1.3 * u); ty += 2 * u;
    pen(ctx, look, 700, 1.9 * u); ctx.fillStyle = '#FFFFFF';
    for (const l of wrap(ctx, m.known.toUpperCase(), tw, 2)) { if (ty + 2.2 * u > bottom) break; ctx.fillText(l, tx, ty + 1.7 * u); ty += 2.3 * u; }
  }
  if (m.fun && ty + 3 * u <= bottom) {
    ty += 0.9 * u; pen(ctx, look, 500, 1.7 * u); ctx.fillStyle = 'rgba(255,255,255,.86)';
    for (const l of wrap(ctx, m.fun.toUpperCase(), tw, 2)) { if (ty + 2 * u > bottom) break; ctx.fillText(l, tx, ty + 1.5 * u); ty += 2.1 * u; }
  }
  ctx.restore();
}
/** What an introduction plays over when there is no filmed intro: the board colour, with the game's name large and faint on the far side. */
export function drawMeetBack(ctx, W, H, look, words) {
  const t = cardTheme(look), u = unit(W, H), right = look.meetSide === 'right', tall = H > W;
  ctx.save(); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(right ? W * 0.25 : W * 0.75, H * 0.5, 0, right ? W * 0.25 : W * 0.75, H * 0.5, W * 0.6); g.addColorStop(0, t.sh); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'middle'; ctx.textAlign = tall ? 'center' : right ? 'left' : 'right';
  const x = tall ? W / 2 : right ? 5 * u : W - 5 * u, y = tall ? H * 0.16 : H / 2, max = tall ? W - 10 * u : W - 38 * u;
  pen(ctx, look, 700, 1.9 * u); ctx.fillStyle = t.ac; ctx.fillText('MEET THE PLAYERS', x, y - 4.4 * u);
  ctx.fillStyle = t.fg; ctx.fillText(fitText(ctx, look, 700, 6 * u, words, max), x, y + 0.6 * u);
  ctx.restore();
}

/** Fill the frame with the look's board colour: the plain background for the opening card and the closing scorecard. */
export function drawPlain(ctx, W, H, look) { ctx.save(); ctx.fillStyle = cardTheme(look).bg; ctx.fillRect(0, 0, W, H); ctx.restore(); }

/** `over` 0 to 1 draws the card on top of whatever is already in the frame, at that strength, with a tint so the words stay readable. */
let cardLogo = null;
/** The logo that goes in the corner of the opening and closing cards, or null for none. */
export function setCardLogo(img) { cardLogo = img && (img.naturalWidth || img.width) ? img : null; }
export function drawCard(ctx, W, H, m, look, photos, over = null) {
  const t = cardTheme(look), u = unit(W, H), tall = H > W, pad = 5 * u, many = m.sides.length > 6;
  ctx.save();
  if (over != null) { ctx.globalAlpha = Math.max(0, Math.min(1, over)); ctx.save(); ctx.globalAlpha *= 0.72; ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  else { ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H); }
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  let y = tall ? H * 0.16 : (many ? 3.4 : 5) * u;
  pen(ctx, look, 700, 2.1 * u);
  const eye = clipText(ctx, m.eye, W - 2 * pad - 3 * u), ew = ctx.measureText(eye).width + 3 * u;
  ctx.fillStyle = t.ac; box(ctx, pad, y, ew, 3.6 * u, 0.5 * u); ctx.fill();
  ctx.fillStyle = t.acf; ctx.fillText(eye, pad + 1.5 * u, y + 1.85 * u);
  y += 3.6 * u + (many ? 1.6 : 2.6) * u;
  const ts = (many ? 5 : 7) * u; pen(ctx, look, 700, ts); ctx.fillStyle = t.fg;
  const lineH = ts * (FONT_SCALE[look.font] || 1) * 1.02;
  wrap(ctx, m.title, W - 2 * pad, tall ? 4 : 2).forEach((l) => { ctx.fillText(l, pad, y + lineH / 2); y += lineH; });
  y += (many ? 0.8 : 1.6) * u;
  if (m.sub) { pen(ctx, look, 500, 2.5 * u); ctx.fillStyle = t.sub; wrap(ctx, m.sub, W - 2 * pad, tall ? 4 : 2).forEach((l) => { ctx.fillText(l, pad, y + 1.6 * u); y += 3.3 * u; }); }
  // sides, anchored to the bottom
  const n = m.sides.length, cols = tall ? (n > 4 ? 2 : 1) : n > 8 ? 4 : n > 4 ? Math.ceil(n / 2) : Math.max(n, 2);
  const rows = Math.ceil(n / cols), gap = 1.4 * u, cw = (W - 2 * pad - gap * (cols - 1)) / cols, ch = (many ? 4 : 7.4) * u;
  const y0 = H - (tall ? H * 0.1 : (many ? 3.4 : 5) * u) - rows * ch - (rows - 1) * gap;
  m.sides.forEach((s, i) => {
    const x = pad + (i % cols) * (cw + gap), cy0 = y0 + Math.floor(i / cols) * (ch + gap);
    ctx.fillStyle = t.sh; box(ctx, x, cy0, cw, ch, u); ctx.fill();
    ctx.fillStyle = s.color; box(ctx, x + 1.2 * u, cy0 + (many ? 0.7 : 1.2) * u, u, ch - (many ? 1.4 : 2.4) * u, 0.5 * u); ctx.fill();
    let nx = x + 3.6 * u;
    if (look.photoCards) nx += drawFaces(ctx, look, s.faces, photos, nx, cy0 + ch / 2, (many ? 2.9 : 5) * u) + 1.2 * u;
    let right = x + cw - 1.6 * u;
    if (s.value) { const vs = (many ? 2.8 : 4.2) * u; pen(ctx, look, 700, vs); const vw = ctx.measureText(s.value).width; if (vw > cw * 0.3) pen(ctx, look, 700, (vs * cw * 0.3) / vw); ctx.fillStyle = t.fg; ctx.textAlign = 'right'; ctx.fillText(s.value, right, cy0 + ch / 2 + 0.05 * u); right -= ctx.measureText(s.value).width + 1.2 * u; }
    ctx.textAlign = 'left';
    const showSub = s.sub && !many;
    ctx.fillStyle = t.fg;
    ctx.fillText(fitText(ctx, look, 700, (many ? 2.4 : 3.2) * u, s.name, right - nx), nx, cy0 + ch / 2 + (showSub ? -1.2 * u : 0.05 * u));
    if (showSub) { ctx.fillStyle = t.sub; ctx.fillText(fitText(ctx, look, 500, 2 * u, s.sub, right - nx), nx, cy0 + ch / 2 + 1.7 * u); }
  });
  if (cardLogo) { const lh = 7 * u, lw = Math.min(lh * 3, ((cardLogo.naturalWidth || cardLogo.width) / (cardLogo.naturalHeight || cardLogo.height)) * lh); ctx.drawImage(cardLogo, W - 3 * u - lw, H - 3 * u - lh, lw, lh); } // the logo, bottom right
  ctx.restore();
}

/** A simple painted golf hole, used wherever there is no real footage yet. */
/** Fill the frame with a picture, cropped to fit. */
export function drawCover(ctx, img, W, H) {
  const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight, s = Math.max(W / iw, H / ih);
  ctx.drawImage(img.el || img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
}

// The sample golf hole shown behind previews before there is a clip. A photo is used when it has loaded;
// the drawn hole below is the fallback, so previews never show an empty frame.
let scenePhoto = null;
export const sceneReady = typeof Image === 'undefined' ? Promise.resolve() : new Promise((done) => {
  // a weak signal can drop the photo, so it is asked for up to three times before the drawn hole stands in
  // the photo is unpacked ahead of time, so the first preview does not stall while it is read
  const load = (left) => { const img = new Image(); img.onload = () => { const ok = () => { scenePhoto = img; done(); }; if (img.decode) img.decode().then(ok, ok); else ok(); }; img.onerror = () => (left > 1 ? setTimeout(() => load(left - 1), 1500) : done()); img.src = new URL('../assets/par3.jpg', import.meta.url).href; };
  // it waits for the first screen to be drawn, so a slow connection spends its first moments on the app itself
  const start = () => load(3);
  if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 2500 }); else setTimeout(start, 600);
});
export function drawScene(ctx, W, H) {
  if (!scenePhoto) return drawnScene(ctx, W, H);
  // a wide photo in a tall frame is cropped around the green, which sits a little left of centre
  const iw = scenePhoto.naturalWidth, ih = scenePhoto.naturalHeight, k = Math.max(W / iw, H / ih), w = iw * k, h = ih * k;
  ctx.save(); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(scenePhoto, (W - w) * 0.5, (H - h) * 0.5, w, h); ctx.restore();
}
function drawnScene(ctx, W, H) {
  const s = Math.max(W / 800, H / 450), P = (d) => new Path2D(d);
  const grad = (y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([at, c]) => g.addColorStop(at, c)); return g; };
  const blob = (x, y, rx, ry, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  const pine = (x, y, h, c1, c2) => { // layered evergreen, lit from the left
    ctx.fillStyle = '#4A3524'; ctx.fillRect(x - h * 0.03, y - h * 0.12, h * 0.06, h * 0.14);
    for (let i = 0; i < 4; i++) { const w = h * (0.3 - i * 0.055), top = y - h * (0.34 + i * 0.2), base = y - h * (0.08 + i * 0.2);
      ctx.fillStyle = c1; ctx.fill(P(`M${x} ${top} L${x + w} ${base} L${x - w} ${base}Z`));
      ctx.fillStyle = c2; ctx.fill(P(`M${x} ${top} L${x - w} ${base} L${x - w * 0.15} ${base}Z`)); }
  };
  const oak = (x, y, r, c1, c2) => { // round leafy tree with a soft shadow on the grass
    blob(x + r * 0.25, y + r * 0.08, r * 1.15, r * 0.2, 'rgba(20,50,30,.28)');
    ctx.fillStyle = '#4A3524'; ctx.fillRect(x - r * 0.09, y - r * 0.7, r * 0.18, r * 0.75);
    blob(x, y - r * 1.25, r, r * 0.85, c1); blob(x + r * 0.5, y - r * 0.95, r * 0.7, r * 0.6, c1); blob(x - r * 0.55, y - r * 0.9, r * 0.65, r * 0.55, c1);
    blob(x - r * 0.3, y - r * 1.45, r * 0.55, r * 0.42, c2); blob(x - r * 0.65, y - r * 1.0, r * 0.35, r * 0.28, c2);
  };
  ctx.save();
  ctx.translate((W - 800 * s) / 2, (H - 450 * s) / 2); ctx.scale(s, s);
  // sky, low sun and clouds
  ctx.fillStyle = grad(-200, 210, [[0, '#4E9FDB'], [0.6, '#9FD0EE'], [1, '#F6E7C4']]); ctx.fillRect(-400, -400, 1600, 620);
  const sun = ctx.createRadialGradient(610, 150, 0, 610, 150, 190); sun.addColorStop(0, 'rgba(255,244,205,.95)'); sun.addColorStop(0.18, 'rgba(255,236,180,.55)'); sun.addColorStop(1, 'rgba(255,236,180,0)');
  ctx.fillStyle = sun; ctx.fillRect(360, -80, 520, 300);
  [[150, 70, 1], [470, 45, 0.7], [700, 95, 0.85], [-120, 110, 0.9], [960, 60, 1]].forEach(([x, y, k]) => { [[0, 0, 44, 11], [-26, 5, 28, 8], [30, 6, 32, 8], [6, -8, 24, 9]].forEach(([dx, dy, rx, ry]) => blob(x + dx * k, y + dy * k, rx * k, ry * k, 'rgba(255,255,255,.85)')); });
  // far hills and the tree line behind the green
  ctx.fillStyle = '#8FB7B5'; ctx.fill(P('M-400 190 Q-200 120 0 165 Q140 110 300 160 Q460 120 600 158 Q760 115 900 160 Q1050 130 1200 170 V260 H-400Z'));
  ctx.fillStyle = '#5E957F'; ctx.fill(P('M-400 205 Q-150 160 60 190 Q230 165 400 192 Q590 160 780 195 Q980 170 1200 200 V270 H-400Z'));
  for (let i = 0; i < 46; i++) { const x = -390 + i * 35 + ((i * 53) % 17), h = 30 + ((i * 37) % 22); if (x > 330 && x < 470) continue; pine(x, 226 + ((i * 7) % 5), h, '#2F6B45', '#3F8355'); }
  // rough, then the fairway running up to the green with mowing stripes
  ctx.fillStyle = grad(215, 450, [[0, '#5E9E4D'], [1, '#3F7F3C']]); ctx.fill(P('M-400 222 H1200 V850 H-400Z'));
  const fairway = P('M60 850 L190 450 Q250 330 340 285 Q372 262 352 244 Q400 232 452 244 Q436 264 470 290 Q560 340 640 450 L760 850Z');
  ctx.fillStyle = grad(235, 450, [[0, '#8ED06A'], [1, '#62B24E']]); ctx.fill(fairway);
  ctx.save(); ctx.clip(fairway); ctx.fillStyle = 'rgba(255,255,255,.10)';
  for (let i = 0; i < 9; i++) { const y0 = 250 + i * i * 2.6 + i * 6, h = 5 + i * 2.6; if (i % 2 === 0) ctx.fillRect(-400, y0, 1600, h); }
  ctx.restore();
  // the pond, with a bright edge of sky in it and reeds on the bank
  const pond = P('M92 318 Q70 296 122 286 Q190 274 262 290 Q306 302 286 322 Q250 342 170 338 Q110 336 92 318Z');
  ctx.fillStyle = '#356E3A'; ctx.save(); ctx.translate(0, 3); ctx.fill(pond); ctx.restore();
  ctx.fillStyle = grad(280, 340, [[0, '#BFE3F2'], [0.5, '#5FA9D6'], [1, '#2F78B0']]); ctx.fill(pond);
  ctx.save(); ctx.clip(pond); ctx.fillStyle = 'rgba(47,107,69,.35)'; ctx.fillRect(60, 280, 260, 9);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; [[130, 304, 44], [196, 316, 58], [150, 326, 36], [236, 302, 26]].forEach(([x, y, w]) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke(); });
  ctx.restore();
  ctx.strokeStyle = '#2E6B3A'; ctx.lineWidth = 1.4; for (let i = 0; i < 9; i++) { const x = 84 + i * 4.5; ctx.beginPath(); ctx.moveTo(x, 322); ctx.quadraticCurveTo(x - 2, 310, x + (i % 3) - 1, 300 - (i % 4) * 2); ctx.stroke(); }
  // bunkers by the green and beside the fairway
  [['M300 262 Q318 250 344 258 Q352 268 330 272 Q306 274 300 262Z', 0], ['M462 262 Q484 252 506 262 Q508 274 486 275 Q466 274 462 262Z', 0], ['M560 356 Q600 340 650 356 Q664 376 620 382 Q566 380 560 356Z', 1]].forEach(([d, big]) => {
    ctx.fillStyle = '#3E7C3B'; ctx.save(); ctx.translate(0, big ? -3 : -2); ctx.fill(P(d)); ctx.restore();
    ctx.fillStyle = '#F2E2B4'; ctx.fill(P(d)); ctx.save(); ctx.clip(P(d)); ctx.fillStyle = 'rgba(190,160,100,.35)'; ctx.fillRect(250, big ? 356 : 258, 450, big ? 7 : 4); ctx.restore();
  });
  // the green, the hole and the flag
  blob(402, 246, 62, 11, '#7CC864'); blob(402, 245, 56, 9, '#A6E07E');
  blob(418, 247.5, 9, 1.6, 'rgba(20,60,30,.3)'); blob(402, 246.5, 3, 1, '#1E3D24');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(401.2, 204, 1.8, 42.5);
  ctx.fillStyle = '#E5484D'; ctx.fill(P('M403 204 q9 2 19 7 q-10 2 -19 8z'));
  // trees along both sides, larger as they come toward the camera
  oak(248, 268, 15, '#3C8A49', '#63B463'); oak(540, 272, 16, '#35803F', '#5CAE5B'); pine(214, 276, 52, '#2A6A41', '#3E8A56'); pine(578, 282, 58, '#2A6A41', '#3E8A56');
  oak(690, 318, 28, '#3C8A49', '#69BA66'); pine(742, 330, 96, '#266038', '#3B8452'); oak(44, 356, 34, '#35803F', '#63B463'); pine(-20, 372, 120, '#245C36', '#397F4F');
  oak(790, 400, 52, '#2F7A3C', '#5CAE5B'); pine(880, 420, 170, '#225733', '#35794A'); pine(-110, 430, 180, '#225733', '#35794A'); oak(-200, 440, 60, '#2F7A3C', '#5CAE5B'); oak(1010, 430, 70, '#2F7A3C', '#5CAE5B');
  // tee box in the foreground
  ctx.fillStyle = '#4F9A45'; ctx.fill(P('M300 450 L326 416 H474 L500 450Z')); ctx.fillStyle = '#74C25C'; ctx.fill(P('M312 450 L334 420 H466 L488 450Z'));
  blob(352, 436, 3.2, 3.2, '#F4C22F'); blob(448, 436, 3.2, 3.2, '#F4C22F');
  // soft haze so a scoreboard drawn on top stays easy to read
  ctx.fillStyle = grad(150, 260, [[0, 'rgba(255,240,205,0)'], [0.7, 'rgba(255,240,205,.16)'], [1, 'rgba(255,240,205,0)']]); ctx.fillRect(-400, 150, 1600, 110);
  ctx.restore();
}

/** Make sure the chosen typeface is ready before drawing with it. */
export async function loadFonts(names = Object.keys(FONTS)) {
  if (typeof document === 'undefined' || !document.fonts) return;
  const jobs = [];
  names.forEach((n) => { const fam = FONTS[n].split(',')[0]; ['500', '600', '700'].forEach((w) => jobs.push(document.fonts.load(w + ' 40px ' + fam).catch(() => {}))); });
  await Promise.all(jobs);
}

/* ---------- ball tracer ----------
 * The line's shape and timing come from tracer.js. Here it is drawn: tapered like a line running
 * away from the camera, with a glow, a bright ball at its head and a ripple where it lands. Its
 * points are kept in the clip's own picture (0 to 1 across and down), so the line lands in the same
 * place however the clip is cropped into the video.
 */
export const TRACE_COLORS = { Black: '#111111', White: '#FFFFFF', Red: '#FF3B30', Blue: '#3EA6FF', Green: '#34C759', Yellow: '#FFD60A', Orange: '#FF9500', Pink: '#FF2D92' };
export const TRACE_DEFAULT = 'Black';
export const TRACE_STYLES = [['line', 'Classic'], ['comet', 'Comet'], ['neon', 'Neon']];
export const TRACE_WIDTHS = [[0.7, 'Thin'], [1, 'Normal'], [1.5, 'Bold']];
/** Maps between a clip's own picture and the video frame. `contain` is a clip shown whole; otherwise it fills the frame. */
export function traceMap(cw, ch, W, H, contain, z = 1) {
  const w = cw || W, h = ch || H, s = (contain ? Math.min : Math.max)(W / w, H / h) * z;
  return { to: (x, y) => [W / 2 + (x - 0.5) * w * s, H / 2 + (y - 0.5) * h * s], from: (x, y) => [(x - W / 2) / (w * s) + 0.5, (y - H / 2) / (h * s) + 0.5], upright: h > w, asp: w / h };
}
/** The outline of a line through `pts` (each [x, y, half its width there]), `k` times as wide, with round ends. */
function ribbon(ctx, pts, k) {
  const n = pts.length - 1, nx = [], ny = [];
  for (let i = 0; i <= n; i++) { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; nx.push(-dy / l); ny.push(dx / l); }
  ctx.beginPath();
  for (let i = 0; i <= n; i++) ctx.lineTo(pts[i][0] + nx[i] * pts[i][2] * k, pts[i][1] + ny[i] * pts[i][2] * k);
  const ah = Math.atan2(ny[n], nx[n]); ctx.arc(pts[n][0], pts[n][1], pts[n][2] * k, ah, ah - Math.PI, true);
  for (let i = n; i >= 0; i--) ctx.lineTo(pts[i][0] - nx[i] * pts[i][2] * k, pts[i][1] - ny[i] * pts[i][2] * k);
  const a0 = Math.atan2(-ny[0], -nx[0]); ctx.arc(pts[0][0], pts[0][1], pts[0][2] * k, a0, a0 - Math.PI, true);
  ctx.closePath();
}
/**
 * Draws the tracer `tr` as it is `time` seconds into its clip: nothing before the hit, the line growing
 * behind the ball while it flies, and the whole line once it is down. `map` is the clip's traceMap for
 * this frame. The color, style and width come from the look, so every tracer in a video matches.
 * When the camera moved during the clip (tr.cam), the line is moved with the scenery: `frameAt` is the moment of the
 * picture it is being drawn on, which is `time` unless the whole line is being shown on some other picture.
 * Returns where the ball is, or null when nothing was drawn.
 */
export const TRACE_HOLD = 1, TRACE_FADE = 0.8; // after the ball lands the whole line stays this long, then takes this long to run off: it lets go at the tee first and follows the flight to where the ball came down
const START_FADE = 0.3; // how much of the flight, from the hit, has its line faded away
let layerCv = null;
/** A spare canvas the size of the frame, kept between frames. None where canvases cannot be made, and the line is then drawn straight on. */
function traceLayer(W, H) {
  try {
    if (!layerCv) layerCv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (layerCv && (layerCv.width !== W || layerCv.height !== H)) { layerCv.width = W; layerCv.height = H; }
  } catch (e) { layerCv = null; }
  return layerCv;
}
export function drawTrace(ctx, W, H, tr, time, map, look, sh = shapeOf(tr, map.upright), frameAt = time) {
  const at = traceAt(tr, sh, time);
  if (!(at.t > 0)) return null;
  const mv = tr.cam ? mover(tr.cam, tr.t0, Number.isFinite(frameAt) ? frameAt : tr.t0, map.asp) : null;
  const P = (t) => { const q = pointAt(sh, t), r = mv ? mv.to(q) : q; return map.to(r[0], r[1]); };
  const color = TRACE_COLORS[look.traceColor] || TRACE_COLORS[TRACE_DEFAULT], dark = color === TRACE_COLORS.Black, glow = dark ? 'rgba(255,255,255,.6)' : color;
  const style = look.traceStyle || 'line', base = W * 0.0055 * (look.traceWidth || 1), landed = at.since >= 0;
  const B = P(1);
  const half = (t) => ((sh.far + (1 - sh.far) * (1 - t) ** 1.6) * base) / 2; // thinner the further away it is
  const run = (from, to) => { const n = Math.max(4, Math.ceil(72 * (to - from))), pts = []; for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n, q = P(t); pts.push([q[0], q[1], half(t)]); } return pts; };
  const head = P(at.t), ball = dark ? '#111111' : '#FFFFFF';
  const gone = Math.min(B[0], B[1], W - B[0], H - B[1]) < W * 0.025; // the ball flew out of the picture, so there is no landing to mark
  const still = time === Infinity;
  // Once the ball is down the line has done its job. It stays for a moment so the landing can be seen, then runs off
  // from the tee end, chasing the flight to the landing spot, and is gone. It is never left standing, since a line
  // that stays would be drawn over a person who walks in front of it. A comet has no line to run off and fades at once.
  const off = still || !landed ? 0 : Math.max(0, Math.min(1, (at.since - (tr.putt ? 0.25 : TRACE_HOLD)) / (tr.putt ? 0.5 : TRACE_FADE))), cut = off * off * (3 - 2 * off);
  let show = cut >= 1 ? 0 : Math.min(1, (1 - cut) / 0.15);
  if (show <= 0 && style !== 'comet') return { head, t: at.t, flying: false };
  ctx.save();
  // The line is drawn on a layer of its own so that its first stretch can be faded out. Where it leaves the ball it is
  // gone within a moment, so the start does not have to sit exactly on the ball to look right.
  const layer = traceLayer(W, H), c = layer ? layer.getContext('2d') : ctx;
  if (layer) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.shadowBlur = 0; c.shadowOffsetY = 0; c.clearRect(0, 0, W, H); c.save(); }
  if (style === 'comet') {
    // on a still picture of the whole shot the tail is shown along all of the line, since there is no moment to fade from
    show = still ? 1 : landed ? Math.max(0, 1 - at.since / 1.2) : 1;
    // the tail is the same line drawn several times, each a little shorter, so it builds up towards the ball
    c.fillStyle = color;
    for (let j = 0; j < 9 && show > 0; j++) { c.globalAlpha = 0.24 * show; ribbon(c, run(still ? 0.6 * (j / 9) : Math.max(0, at.t - 0.55 * (1 - j / 9)), at.t), 1.15); c.fill(); }
  } else {
    const pts = run(cut * at.t, at.t);
    c.fillStyle = color; c.shadowColor = glow;
    if (style === 'neon') {
      c.globalAlpha = 0.9 * show; c.shadowBlur = base * 3.2; ribbon(c, pts, 1.5); c.fill(); ribbon(c, pts, 1.1); c.fill();
      c.globalAlpha = show; c.shadowBlur = 0; c.fillStyle = dark ? '#2B2B2B' : '#FFFFFF'; ribbon(c, pts, 0.55); c.fill();
    } else {
      // a crisp line with a soft shadow under it, so it reads on sky and on trees without a halo
      c.globalAlpha = show; c.shadowColor = dark ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.5)'; c.shadowBlur = base * (dark ? 0.9 : 1.3); c.shadowOffsetY = dark ? 0 : base * 0.22;
      ribbon(c, pts, 1); c.fill();
      // a fine bright thread down the middle of a coloured line gives it a lit, rounded look
      c.shadowBlur = 0; c.shadowOffsetY = 0; c.shadowColor = glow; if (!dark) { c.globalAlpha = 0.6 * show; c.fillStyle = '#FFFFFF'; ribbon(c, pts, 0.26); c.fill(); c.globalAlpha = show; }
    }
  }
  if (layer) {
    c.restore();
    const A = P(cut * at.t), sf = tr.putt ? 0.36 : START_FADE /* a putt: the first few feet stay clear, so the line is not drawn over the putter */, f = still ? sf : Math.min(sf, at.t * 0.7), E = P(Math.min(1, cut * at.t + f)), R = Math.min(H * 0.38, Math.hypot(E[0] - A[0], E[1] - A[1]));
    if (R > 1) { const g = c.createRadialGradient(A[0], A[1], 0, A[0], A[1], R); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,.9)'); g.addColorStop(0.7, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g; c.beginPath(); c.arc(A[0], A[1], R, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.drawImage(layer, 0, 0);
  }
  ctx.shadowColor = dark ? 'rgba(255,255,255,.7)' : color;
  if (!landed) { // the ball
    ctx.globalAlpha = 1; ctx.shadowBlur = base * 1.8; ctx.fillStyle = ball;
    ctx.beginPath(); ctx.arc(head[0], head[1], Math.max(base * 0.55, half(at.t) * 2), 0, 7); ctx.fill();
  } else if (!gone) {
    const r0 = Math.max(base * 0.5, half(1) * 1.8);
    if (at.since < 0.7) { // a ripple on the ground where it comes down
      const k = at.since / 0.7; ctx.shadowBlur = 0; ctx.globalAlpha = (1 - k) * show; ctx.lineWidth = base * 0.35; ctx.strokeStyle = dark ? '#FFFFFF' : color;
      ctx.beginPath(); ctx.ellipse(B[0], B[1], r0 * (1 + 5 * k), r0 * (1 + 5 * k) * 0.45, 0, 0, 7); ctx.stroke();
    }
    if (show > 0) { ctx.globalAlpha = show; ctx.shadowBlur = base; ctx.fillStyle = ball; ctx.beginPath(); ctx.arc(B[0], B[1], r0, 0, 7); ctx.fill(); }
  }
  if (look.traceApex && sh.air && show > 0 && (still || at.t >= sh.tm)) { // the top of the flight, marked once the ball has reached it
    const T = P(sh.tm), u = unit(W, H), size = 1.9 * u, text = tr.ap > 0 ? 'APEX ' + tr.ap + ' FT' : 'APEX', grow = still ? 1 : Math.min(1, Math.max(0, (at.x - (sh.view ? sh.view.tp : 0.5)) * (tr.dur || 3)) / 0.25 + 0.4);
    ctx.shadowBlur = 0; ctx.globalAlpha = show * Math.min(1, grow);
    pen(ctx, look, 700, size);
    const lead = base * 3.4, bw = ctx.measureText(text).width + size * 1.2, bh = size * 1.55, x = Math.max(u, Math.min(W - bw - u, T[0] - bw / 2)), below = T[1] - lead - bh < u, y = below ? T[1] + lead : T[1] - lead - bh;
    // a small dot on the line, a hairline up to the tag
    ctx.lineWidth = Math.max(1, base * 0.22); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(T[0], below ? y : y + bh); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(T[0], T[1], base * 0.75, 0, 7); ctx.fill();
    ctx.fillStyle = dark ? '#111111' : color; ctx.beginPath(); ctx.arc(T[0], T[1], base * 0.42, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(8,12,10,.78)'; box(ctx, x, y, bw, bh, bh / 2); ctx.fill();
    ctx.lineWidth = Math.max(1, u * 0.08); ctx.strokeStyle = 'rgba(255,255,255,.28)'; box(ctx, x, y, bw, bh, bh / 2); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + bw / 2, y + bh / 2 + size * 0.05);
  }
  // the distance is not drawn on the line: it lives on the scoreboard
  ctx.restore();
  return { head, t: at.t, flying: !landed };
}

/**
 * Captions: the spoken words, in a dark box low in the middle of the picture, on up to two lines.
 * `avoid` is the scoreboard's rectangle; when the board sits where the caption would go, the caption moves above it.
 * `low` is how far down the box's bottom edge sits (a fraction of the height), for cards that keep players along the bottom.
 */
export function drawCaption(ctx, W, H, text, look, avoid, low, under) {
  if (!text) return;
  // Small and out of the way: one short line, across the picture from the scoreboard. With the board at the top the
  // words sit bottom centre; with the board at the bottom they sit in the top corner on the other side. Over a card
  // (`low`) they are always centred, at that height. White or black lettering, on a soft card or on nothing.
  // In the top corner they sit on the same row as the logo, so the two read as one tidy line; while the
  // standings bar is in that corner (`under`) they step down below it.
  const u = unit(W, H), tall = H > W, size = 2.1 * u, pad = size * 0.55, c = look.corner || 'tr', dark = look.capColor === 'black', card = look.capCard !== false;
  ctx.save(); pen(ctx, look, 600, size);
  const line = clipText(ctx, String(text).replace(/\s+/g, ' ').trim(), W * (tall ? 0.8 : 0.5)), tw = ctx.measureText(line).width, bw = tw + pad * 2, bh = size * 1.25 + pad * 0.9;
  const bottom = !!low || c[0] === 't', x = bottom ? (W - bw) / 2 : c[1] === 'l' ? W - 3 * u - bw : 3 * u, y = bottom ? H * (low || (tall ? 0.86 : 0.9)) - bh : under ? 9.5 * u : 5.3 * u - bh / 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (card) { ctx.fillStyle = dark ? 'rgba(255,255,255,.74)' : 'rgba(8,12,10,.62)'; box(ctx, x, y, bw, bh, size * 0.4); ctx.fill(); }
  else { ctx.shadowColor = dark ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.8)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = dark ? 0 : size * 0.06; }
  ctx.fillStyle = dark ? '#101512' : '#FFFFFF';
  ctx.fillText(line, x + pad, y + bh / 2 + size * 0.04);
  if (!card) ctx.fillText(line, x + pad, y + bh / 2 + size * 0.04); // twice, so the soft edge is strong enough to read over grass
  ctx.restore();
}
