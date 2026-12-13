// The Skins page (owner, 2026-12-12: "like how Google Docs has a separate
// page to see all documents"): where the beta opens. A grid of your drafts
// and published skins with big thumbnails, search and sort; New skin; each
// draft opens in the editor or straight into its version history.
//
// Signed in, this browser's skin is first saved to the account (so it's in
// the grid). Signed out, it shows this browser's skin and how to keep more.
//
// Feedback rules: claude/editor-feedback-principles.md (project doc). Cards
// rise in, lift on hover, press down on click; a deleted card collapses;
// loading shows skeleton cards, never a blank page.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SiteHeader from "./SiteHeader.jsx";
import SkinThumb from "./SkinThumb.jsx";
import Toasts from "./Toasts.jsx";
import Icon from "./Icon.jsx";
import { api } from "./cloudApi.js";
import { draftFields, readLink, writeLink } from "./cloud.js";
import { isEmptyDraft, readDraft } from "./draft.js";
import { navigate } from "./route.js";
import { ago } from "./when.js";
import { BONKVERSE_BASE_URL } from "../config/env.js";
import { editorToSkin } from "../engine/bonk/convert.js";
import { encodeSkin } from "../engine/bonk/encodeSkin.js";
import { visibleShapes } from "../engine/layers.js";
import { toast } from "../utils/toast";

const THUMB = 132;
const SORTS = {
  edited: { label: "Last edited", by: (a, b) => b.updated_at.localeCompare(a.updated_at) },
  name: { label: "Name", by: (a, b) => a.name.localeCompare(b.name) },
};
/** "Edited 5 min ago", "Edited yesterday", "Edited 3:42 PM", "Edited Dec 3". */
const said = (verb, date) => {
  const t = ago(date);
  return `${verb} ${/^(Just now|Yesterday|\d+ min ago)$/.test(t) ? t.toLowerCase() : t}`;
};
const codeOf = (s) => encodeSkin(editorToSkin(visibleShapes(s.shapes), s.baseColor));

/**
 * Signed in: make sure this browser's skin is in the account before listing
 * (a skin made before cloud drafts, or changes saved offline).
 */
async function saveBrowserSkin(account) {
  const local = readDraft();
  if (isEmptyDraft(local)) return;
  const link = readLink(account);
  if (link && !link.dirty) return;
  const body = draftFields(local, codeOf(local));
  if (link) {
    body.set("rev", String(link.rev));
    const up = await api.save(link.id, body);
    if (up.ok) writeLink(account, { id: up.draft.id, rev: up.draft.rev, dirty: false });
    return;
  }
  const up = await api.create(body);
  if (up.ok) writeLink(account, { id: up.draft.id, rev: up.draft.rev, dirty: false });
}

function Card({ index, thumb, title, meta, badge, onOpen, menu, leaving, current }) {
  return (
    <li
      className={`be-card ${leaving ? "be-card--leaving" : ""} ${current ? "be-card--current" : ""}`}
      style={{ "--i": Math.min(index, 12) }}
    >
      <button className="be-card__open" type="button" onClick={onOpen}>
        <span className="be-card__art">{thumb}</span>
        <span className="be-card__title">{title}</span>
        <span className="be-card__meta">{meta}</span>
        {badge && <span className="be-card__badge">{badge}</span>}
      </button>
      {menu}
    </li>
  );
}

function DraftMenu({ draft, onDelete }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && (setOpen(false), setConfirm(false));
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div className="be-card__menu" ref={ref}>
      <button
        className="bv-btn bv-btn--icon bv-btn--ghost be-btn--sm"
        type="button"
        aria-label={`More for ${draft.name}`}
        aria-expanded={open}
        title="More"
        onClick={() => setOpen(!open)}
      >
        ⋯
      </button>
      {open && (
        <div className="bv-menu bv-menu--end be-card__popup" role="menu">
          {confirm ? (
            <div className="be-card__confirm">
              <p>
                Delete “{draft.name}” and its version history? This can't be undone.
                {draft.published ? " The published skin stays on Bonkverse." : ""}
              </p>
              <div className="be-row">
                <button className="bv-btn be-btn--sm" type="button" onClick={() => setConfirm(false)}>
                  Keep it
                </button>
                <button
                  className="bv-btn be-btn--sm bv-btn--danger-outline"
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onDelete(draft);
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <>
              <button className="bv-menu__item" type="button" role="menuitem" onClick={() => navigate({ view: "edit", draft: draft.id })}>
                Open
              </button>
              <button className="bv-menu__item" type="button" role="menuitem" onClick={() => navigate({ view: "edit", draft: draft.id, history: true })}>
                Version history
              </button>
              <button className="bv-menu__item be-menu__danger" type="button" role="menuitem" onClick={() => setConfirm(true)}>
                Delete…
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function SkinsPage({ me }) {
  const account = me?.user?.username ?? null;
  const [tab, setTab] = useState("drafts");
  const [drafts, setDrafts] = useState(null);
  const [published, setPublished] = useState(null);
  const [max, setMax] = useState(50);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("edited");
  const [leaving, setLeaving] = useState(null); // id of a card collapsing
  const [opening, setOpening] = useState(null); // id of a card being opened
  const current = account ? readLink(account)?.id : null;
  const local = useMemo(() => readDraft(), []);

  const load = useCallback(async () => {
    setError(null);
    setDrafts(null);
    await saveBrowserSkin(account);
    const [d, p] = await Promise.all([api.list(), api.published()]);
    if (d.ok) {
      setDrafts(d.drafts);
      setMax(d.max);
    } else setError(d.networkError ? "Couldn't reach Bonkverse." : "Couldn't load your skins.");
    if (p.ok) setPublished(p.skins);
  }, [account]);
  useEffect(() => {
    if (account) load();
  }, [account, load]);

  async function remove(draft) {
    const reply = await api.remove(draft.id);
    if (!reply.ok) {
      toast("Couldn't delete it. Check your connection and try again.", { type: "error", duration: 4000 });
      return;
    }
    if (account && readLink(account)?.id === draft.id) writeLink(account, null);
    setLeaving(draft.id);
    setTimeout(() => {
      setDrafts((list) => list.filter((d) => d.id !== draft.id));
      setLeaving(null);
    }, 200);
    toast(`Deleted “${draft.name}”`, { duration: 2600 });
  }

  function open(route, id) {
    setOpening(id);
    navigate(route);
  }

  const match = (s) => s.name.toLowerCase().includes(query.trim().toLowerCase());
  // A published draft lives under Published (keeping its history) and shows
  // here only while it has edits not yet published (owner, 2026-12-13).
  // An older server doesn't say: those stay here, as before.
  const inDrafts = (drafts ?? []).filter((d) => !d.published || d.unpublished_changes !== false);
  const shownDrafts = inDrafts.filter(match).sort(SORTS[sort].by);
  const keptWithPublished = (drafts?.length ?? 0) - inDrafts.length;
  const shownPublished = (published ?? []).filter(match).sort(SORTS[sort].by);
  const signInUrl = `${BONKVERSE_BASE_URL}/login/?next=${encodeURIComponent(window.location.href)}`;
  const imageUrl = (u) => (u?.startsWith("/") ? `${BONKVERSE_BASE_URL}${u}` : u);

  const newTile = (
    <li className="be-card be-card--new" style={{ "--i": 0 }}>
      <button className="be-card__open" type="button" onClick={() => open({ view: "edit", isNew: true }, "new")}>
        <span className="be-card__art be-card__plus" aria-hidden="true">
          +
        </span>
        <span className="be-card__title">New skin</span>
        <span className="be-card__meta">Start from an empty ball</span>
      </button>
    </li>
  );

  return (
    <div className="be-app be-home">
      <SiteHeader me={me} />
      <main className={`be-home__main ${opening ? "be-home__main--leaving" : ""}`}>
        <div className="be-home__head">
          <h1 className="be-home__title">Your skins</h1>
          {account && (
            <div className="be-segmented" role="tablist" aria-label="Which skins">
              {[
                ["drafts", `Drafts${drafts ? ` · ${inDrafts.length}` : ""}`],
                ["published", `Published${published ? ` · ${published.length}` : ""}`],
              ].map(([id, label]) => (
                <button key={id} className="be-segmented__btn" type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {account && (
            <div className="be-home__tools">
              <input className="bv-input be-home__search" type="search" placeholder="Search your skins" aria-label="Search your skins" value={query} onChange={(e) => setQuery(e.target.value)} />
              <select className="bv-input be-home__sort" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
                {Object.entries(SORTS).map(([id, s]) => (
                  <option key={id} value={id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {!account ? (
          <>
            <p className="be-home__note">
              You're not signed in, so your skin is kept in this browser only. <a href={signInUrl}>Sign in to Bonkverse</a> to keep up to 50
              skins in your account, with a version history, on any device.
            </p>
            <ul className="be-grid">
              {newTile}
              {!isEmptyDraft(local) && (
                <Card
                  index={1}
                  thumb={<SkinThumb state={local} size={THUMB} />}
                  title={local.name}
                  meta="In this browser"
                  onOpen={() => open({ view: "edit" }, "local")}
                />
              )}
            </ul>
          </>
        ) : error ? (
          <div className="be-home__error" role="alert">
            <p>{error} Your skins are safe in your account.</p>
            <button className="bv-btn" type="button" onClick={load}>
              Try again
            </button>
          </div>
        ) : tab === "drafts" ? (
          <ul className="be-grid" aria-busy={drafts === null}>
            {newTile}
            {drafts === null
              ? [1, 2, 3, 4].map((i) => (
                  <li className="be-card be-card--skeleton" key={i} aria-hidden="true">
                    <span className="be-card__art bv-skeleton" />
                    <span className="bv-skeleton bv-skeleton--line" />
                  </li>
                ))
              : shownDrafts.map((d, i) => (
                  <Card
                    key={d.id}
                    index={i + 1}
                    current={d.id === current}
                    leaving={leaving === d.id}
                    thumb={<SkinThumb code={d.skin_code} size={THUMB} />}
                    title={d.name}
                    meta={`${d.id === current ? "Last open · " : ""}${said("Edited", d.updated_at)} · ${d.shapes} shape${d.shapes === 1 ? "" : "s"}`}
                    badge={d.published ? "Unpublished edits" : null}
                    onOpen={() => open({ view: "edit", draft: d.id }, d.id)}
                    menu={<DraftMenu draft={d} onDelete={remove} />}
                  />
                ))}
            {drafts && inDrafts.length > 0 && shownDrafts.length === 0 && <li className="be-home__empty">No drafts called “{query}”.</li>}
          </ul>
        ) : (
          <ul className="be-grid" aria-busy={published === null}>
            {published === null ? (
              <li className="be-home__empty">Loading your published skins…</li>
            ) : shownPublished.length === 0 ? (
              <li className="be-home__empty">{published.length ? `No published skins called “${query}”.` : "Nothing published yet. Publish a skin from the editor and it shows up here."}</li>
            ) : (
              shownPublished.map((s, i) => (
                <Card
                  key={s.id}
                  index={i}
                  thumb={s.skin_code ? <SkinThumb code={s.skin_code} size={THUMB} /> : <img className="be-thumbimg" src={imageUrl(s.image_url)} width={THUMB} height={THUMB} alt="" />}
                  title={s.name}
                  meta={`${said("Published", s.created_at)} · ▲ ${s.upvotes}`}
                  badge={s.unpublished_changes ? "Unpublished edits" : null}
                  // Its draft, with its version history, if it has one;
                  // else a new draft from the published skin.
                  onOpen={() =>
                    s.draft_id
                      ? open({ view: "edit", draft: s.draft_id }, `p${s.id}`)
                      : s.skin_code && open({ view: "edit", skin: encodeURIComponent(decodeURIComponent(s.skin_code)), published: s.id, name: s.name }, `p${s.id}`)
                  }
                  menu={
                    <a className="bv-btn bv-btn--icon bv-btn--ghost be-btn--sm be-card__menu" href={s.page_url} target="_blank" rel="noopener noreferrer" title="Open its page on Bonkverse" aria-label={`Open the page of ${s.name}`}>
                      <Icon name="external" size={16} />
                    </a>
                  }
                />
              ))
            )}
          </ul>
        )}
        {account && drafts && tab === "drafts" && (
          <p className="be-home__count">
            {drafts.length} of {max} drafts used
            {keptWithPublished > 0 ? `, ${keptWithPublished} of them kept with published skins (under Published)` : ""}. Each keeps a version
            history: a version after every burst of edits, plus each Save (Ctrl+S) and Publish. Publishing a draft moves it to Published.
          </p>
        )}
      </main>
      <Toasts />
    </div>
  );
}
