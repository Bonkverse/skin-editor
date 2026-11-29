// Finding shapes by name, tag or number, for the shape panel and quick add.
//
// "smile" finds the Smile first, then shapes tagged smile; "eye" finds
// every eye; "14" finds shape 14 first. Several words must all match
// ("thin rect"). Extra names and tags (people's own, phase 1B) are searched
// the same way.
import { NAMES } from "../engine/shapes/catalog.js";
import { TOTAL_BONK_SHAPES } from "../engine/bonk/constants.js";

const ALL = Array.from({ length: TOTAL_BONK_SHAPES }, (_, i) => i + 1);

const norm = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();

/** How well one query word matches one shape's names and tags (0 = not). */
function wordScore(word, names, tags) {
  let best = 0;
  for (const name of names) {
    if (name === word) best = Math.max(best, 100);
    else if (name.startsWith(word)) best = Math.max(best, 80);
    else if (name.split(/[\s-]+/).includes(word)) best = Math.max(best, 70);
    else if (name.split(/[\s-]+/).some((w) => w.startsWith(word))) best = Math.max(best, 60);
    else if (name.includes(word)) best = Math.max(best, 20);
  }
  for (const tag of tags) {
    if (tag === word) best = Math.max(best, 50);
    else if (tag.startsWith(word) || tag.split(/\s+/).some((w) => w.startsWith(word))) best = Math.max(best, 40);
    else if (tag.includes(word)) best = Math.max(best, 10);
  }
  return best;
}

/**
 * Shape numbers matching the query, best first. An empty query gives every
 * shape in number order.
 *
 * extra: { names: { id: string }, tags: { id: string[] } } — people's own.
 */
export function searchShapes(query, extra = {}) {
  const q = norm(query ?? "");
  if (!q) return ALL;

  if (/^\d+$/.test(q)) {
    const exact = ALL.filter((id) => String(id) === q);
    return [...exact, ...ALL.filter((id) => String(id) !== q && String(id).includes(q))];
  }

  const words = q.split(/\s+/);
  const scored = [];
  for (const id of ALL) {
    const [name, tags] = NAMES[id] ?? [`Shape ${id}`, []];
    const names = [norm(name)];
    if (extra.names?.[id]) names.push(norm(extra.names[id]));
    const allTags = [...tags, ...(extra.tags?.[id] ?? [])].map(norm);
    let total = 0;
    for (const word of words) {
      const s = wordScore(word, names, allTags);
      if (s === 0) {
        total = 0;
        break;
      }
      total += s;
    }
    if (total > 0) scored.push([id, total]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}
