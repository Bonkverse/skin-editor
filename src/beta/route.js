// Where the beta is (RFC-0005 2B follow-up, owner 2026-12-12): the Skins
// page (like the Google Docs home) or the editor. Kept in the address's
// query, so it works on every host and the browser's Back button works.
//
//   /                       the Skins page
//   ?draft=12               the editor, on draft 12 (in the account)
//   ?draft=12&history       ... with its version history open
//   ?new                    the editor, on a new empty skin
//   ?edit                   the editor, on this browser's skin (signed out)
//   ?skin=<code>[&published=<id>&name=<name>]   the editor, on that skin
//                           (links; your published skin from the Skins page)
//   ?skin=<code>&from=<id>  ... opened from Bonkverse skin <id> (its page's
//                           "Edit in beta", or the Open box): remix credit
//   ?skin=<code>&bl=<link>  ... opened from a BonkLeagues link (credit)

/** The route for a query string. */
export function parseRoute(search) {
  const q = new URLSearchParams(search);
  if (q.has("skin")) {
    const published = Number(q.get("published"));
    const from = Number(q.get("from"));
    const bl = q.get("bl") || "";
    return {
      view: "edit",
      skin: q.get("skin"),
      published: Number.isInteger(published) && published > 0 ? published : null,
      name: (q.get("name") || "").slice(0, 100) || null,
      from: Number.isInteger(from) && from > 0 ? from : null,
      bl: /^https:\/\/bonkleagues\.io\//.test(bl) ? bl.slice(0, 500) : null,
    };
  }
  const draft = Number(q.get("draft"));
  if (q.has("draft") && Number.isInteger(draft) && draft > 0) return { view: "edit", draft, history: q.has("history") };
  if (q.has("new")) return { view: "edit", isNew: true };
  if (q.has("edit")) return { view: "edit" };
  return { view: "home" };
}

/** The query string for a route ("" for the Skins page). */
export function routeSearch(route) {
  if (route.view === "home") return "";
  if (route.skin)
    return (
      `?skin=${encodeURIComponent(route.skin)}${route.published ? `&published=${route.published}` : ""}` +
      `${route.name ? `&name=${encodeURIComponent(route.name)}` : ""}` +
      `${route.from ? `&from=${route.from}` : ""}${route.bl ? `&bl=${encodeURIComponent(route.bl)}` : ""}`
    );
  if (route.draft) return `?draft=${route.draft}${route.history ? "&history" : ""}`;
  if (route.isNew) return "?new";
  return "?edit";
}

/** Go somewhere; `replace` doesn't add a Back step. */
export function navigate(route, { replace = false } = {}) {
  const url = `${location.pathname}${routeSearch(route)}${location.hash}`;
  history[replace ? "replaceState" : "pushState"](route, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state: route }));
}
