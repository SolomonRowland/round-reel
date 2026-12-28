/**
 * Titles: every heading on a screen is written the same way, whoever typed it. Each word starts with a capital, except
 * the small joining words (a, the, to, of and the like) in the middle of a title.
 */
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'for', 'on', 'in', 'at', 'by', 'with', 'from', 'as', 'vs']);
const AFTER = new Set(['sign', 'signed', 'log', 'turn', 'turned', 'switch', 'zoom', 'fill']); // "Sign In", "Turn On": the small word is part of the verb

export function titleCase(text) {
  const words = text.split(' ');
  let first = true, prev = '';
  return words.map((w, i) => {
    if (!w) return w;
    const low = w.toLowerCase(), last = !words.slice(i + 1).some((x) => /[A-Za-z0-9]/.test(x));
    let out = w;
    if (/^[a-z]/.test(w) || SMALL.has(low)) {
      const keep = SMALL.has(low) && !first && !last && !/[:.?!]$/.test(prev) && !((low === 'on' || low === 'in') && AFTER.has(prev.toLowerCase()));
      out = keep ? low : w[0].toUpperCase() + w.slice(1);
    }
    if (/[A-Za-z]/.test(w)) first = false;
    prev = w;
    return out;
  }).join(' ');
}

/** Tidy the headings inside one part of the page. Text only: icons and buttons inside a heading are left alone. */
export function tidyTitles(root) {
  for (const h of root.querySelectorAll('h1,h2')) {
    if (h.closest('.modal')) continue; // a question in a pop-up is a sentence, and is styled there
    if (h.children.length) { for (const n of h.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) n.nodeValue = titleCase(n.nodeValue); } else h.textContent = titleCase(h.textContent);
  }
  // the name on a switch and the name over a field are titles too. Only the name itself: the line of small print under it stays a sentence
  for (const el of root.querySelectorAll('button.toggle > span:first-child, label')) {
    if (el.closest('.modal')) continue;
    const n = [...el.childNodes].find((x) => (x.nodeType === 3 && x.nodeValue.trim()) || x.nodeType === 1);
    if (n && n.nodeType === 3 && n.nodeValue.trim().length < 48 && !/[.?!]\s*$/.test(n.nodeValue)) n.nodeValue = titleCase(n.nodeValue);
    else if (n && n.nodeType === 1 && n.tagName === 'SPAN' && !n.children.length && !n.className && el.tagName === 'LABEL' && n.textContent.length < 48 && !/[.?!]\s*$/.test(n.textContent)) n.textContent = titleCase(n.textContent);
  }
}
