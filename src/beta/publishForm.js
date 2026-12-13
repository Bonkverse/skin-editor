// The beta's Publish form (RFC-0005 2A): the name rule, the tags it suggests,
// and what it sends to bonkverse.io's /api/publish-skin/.
import { shapeTags } from "../engine/shapes/catalog.js";

// bonkverse skins/views/publish.py: letters, numbers, spaces and underscores.
const NAME_RULE = /^[A-Za-z0-9 _]+$/;
export const MAX_TAGS = 30; // skins/editing.py
export const MAX_TAG_LENGTH = 40;
export const SUGGESTED = 6;
const PER_SHAPE = 3; // a shape's first tags are its best (catalog.js)

/** Why the name can't be published, or null if it can. */
export function nameProblem(name) {
  const n = (name ?? "").trim();
  if (!n) return "Give the skin a name.";
  if (!NAME_RULE.test(n)) return "Names can only use letters, numbers, spaces and underscores.";
  return null;
}

/**
 * The name the form starts with (owner, 2026-12-12): the skin's own name,
 * else the name of the published skin it updates, else empty to type one.
 */
export function startingName(skinName, published) {
  const own = (skinName ?? "").trim();
  if (own && own !== "Untitled Skin") return own;
  return published?.name?.trim() || "";
}

/** A typed tag tidied like the server does: spaces squeezed, lower case. */
export function cleanTag(t) {
  return String(t ?? "").split(/\s+/).filter(Boolean).join(" ").toLowerCase().slice(0, MAX_TAG_LENGTH);
}

/**
 * Tags suggested for a skin: the tags of the shapes in it (the person's own
 * tags for a shape first, then up to PER_SHAPE of its own), most used first, ties in the order the shapes are
 * stacked from the top. Tags every shape has ("shape") aren't useful, so any
 * tag on more than 3 in 4 of a big skin's distinct shapes is left out.
 */
export function suggestTags(shapes, personal = { tags: {} }, max = SUGGESTED) {
  const ids = [];
  for (let i = shapes.length - 1; i >= 0; i--) if (!ids.includes(shapes[i].id)) ids.push(shapes[i].id);
  const count = new Map();
  const order = [];
  for (const id of ids) {
    const tags = [...(personal.tags?.[id] ?? []), ...shapeTags(id).slice(0, PER_SHAPE)].map(cleanTag).filter(Boolean);
    for (const t of new Set(tags)) {
      if (!count.has(t)) order.push(t);
      count.set(t, (count.get(t) ?? 0) + 1);
    }
  }
  const tooCommon = ids.length >= 4 ? (t) => count.get(t) > ids.length * 0.75 : () => false;
  return order
    .filter((t) => !tooCommon(t))
    .sort((a, b) => count.get(b) - count.get(a) || order.indexOf(a) - order.indexOf(b))
    .slice(0, max);
}

/**
 * The form data for /api/publish-skin/. tags null = leave the skin's tags as
 * they are (an update where the tags weren't changed).
 */
export function publishBody({ name, code, svg, tags, update, draft }) {
  const fd = new FormData();
  fd.append("skin_name", name.trim());
  fd.append("skin_code", code);
  fd.append("svg", new Blob([svg], { type: "image/svg+xml" }), "skin.svg");
  if (tags) fd.append("tags", JSON.stringify(tags));
  if (update) fd.append("update", String(update));
  // The account's draft: a new skin gets its remix credit (RFC-0005 2C).
  if (draft) fd.append("draft", String(draft));
  return fd;
}
