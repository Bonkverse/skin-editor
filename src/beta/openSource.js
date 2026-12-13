// Opening a skin from a pasted code or link (RFC-0005 2C, owner 2026-12-13):
// skin codes, editor links (?skin=), Bonkverse skin pages and BonkLeagues
// links. The server's /api/skin-source/ says what it is and whose it is
// (skins/skin_source.py); these helpers are what the beta decides from it.
// Plain functions, tested without a browser.

const LINK = /^https?:\/\/\S+$/i;
// A skin code: base64, maybe URL-encoded; real ones are far longer than 20.
const CODE = /^(?:[A-Za-z0-9+/=]|%[0-9A-Fa-f]{2}){20,}$/;

/**
 * Whether pasted text could be a skin (so pasting it offers to open it).
 * Only links to places skins come from, or something shaped like a code.
 */
export function looksLikeSkin(text) {
  const t = (text || "").trim();
  if (!t || t.length > 13000) return false;
  if (LINK.test(t)) return /bonkleagues\.io\/|bonkverse\.io\/skins\/|[?&]skin=/i.test(t);
  return CODE.test(t);
}

/**
 * The editor route for a looked-up skin (a /api/skin-source/ reply):
 * - the person's own Bonkverse skin: Publish updates it;
 * - someone else's: `from` (remix credit);
 * - a BonkLeagues skin not on Bonkverse: `bl` (text credit);
 * - a code that isn't a published skin: just the skin.
 */
export function routeFor(reply) {
  const skin = reply.skin;
  const base = { view: "edit", skin: reply.skin_code };
  if (skin?.mine) return { ...base, published: skin.id, name: skin.name.slice(0, 100) };
  if (skin) return { ...base, from: skin.id, name: skin.name.slice(0, 100) };
  if (reply.bonkleagues) return { ...base, bl: reply.bonkleagues.link, name: (reply.bonkleagues.name || "").slice(0, 100) || null };
  return base;
}

/** What the Open box says about a looked-up skin: { title, note }. */
export function describe(reply) {
  const skin = reply.skin;
  if (skin?.mine) return { title: `“${skin.name}”, your skin`, note: "Publishing from the editor updates it." };
  if (skin) {
    return {
      title: `“${skin.name}”${skin.creator ? ` by ${skin.creator}` : ""}`,
      note: "Someone else's skin: it isn't saved until you change it, and what you publish credits them as a remix.",
    };
  }
  if (reply.bonkleagues) {
    const b = reply.bonkleagues;
    return {
      title: `${b.name ? `“${b.name}”` : "A skin"}${b.creator ? ` by ${b.creator}` : ""} on BonkLeagues`,
      note: "Not on Bonkverse. What you publish credits it as a remix.",
    };
  }
  return { title: "A skin code", note: "It isn't a skin published on Bonkverse." };
}
