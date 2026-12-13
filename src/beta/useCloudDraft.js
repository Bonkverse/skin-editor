// Keeps the skin being edited in the person's Bonkverse account as well as
// this browser (RFC-0005 2B; model and rules in cloud.js).
//
// status: "off" (signed out: this browser only) | "loading" | "saving" |
// "saved" | "offline" (couldn't reach Bonkverse; kept here, retried on the
// next change) | "full" (50 drafts) | "conflict" (changed elsewhere too;
// `conflict` holds the account's copy until the person picks one).
//
// want: what the address asked for (route.js): { draft: id } to open one of
// the account's drafts, { isNew } for a new skin, { skin } for a skin from a
// link, or null for this browser's skin. Before switching away from this
// browser's skin, its unsaved changes are saved (or, offline, kept as the
// browser's "previous" skin, which goes up later), so nothing is lost.
//
// Versions (owner, 2026-12-12, like Google Docs): after each burst of edits,
// when the person pauses for AUTO_AFTER, the server is asked for an "auto"
// version (it merges ones under 2 minutes apart).
import { useCallback, useEffect, useRef, useState } from "react";
import { PREVIOUS_KEY, clearDraft, isEmptyDraft, readDraft, writeDraft } from "./draft.js";
import { api } from "./cloudApi.js";
import { SAVE_DELAY, decideOnOpen, draftFields, fromServer, isUntouched, markFresh, readLink, stateKey, writeLink } from "./cloud.js";
import { toast } from "../utils/toast";

export const AUTO_AFTER = 30_000; // ms of quiet after edits before an auto version

export function useCloudDraft({ account, loaded, getState, codeOf, show, change, want, paused, onPreviousUploaded }) {
  const [status, setStatus] = useState("off");
  const [conflict, setConflict] = useState(null);
  const [draftId, setDraftId] = useState(null);
  const [lastSaved, setLastSaved] = useState(null); // Date of the last save to the account
  const [versionTick, setVersionTick] = useState(0); // goes up when a version is kept
  const link = useRef(null); // { id, rev, dirty }
  const synced = useRef(null); // stateKey of what the account has
  const timer = useRef(null);
  const autoTimer = useRef(null);
  const editedSinceAuto = useRef(false);
  const busy = useRef(null);
  // Opened from a link or new, and not changed yet: no draft until it is.
  const fresh = useRef(false);
  const live = useRef({});
  live.current = { account, getState, codeOf, show, onPreviousUploaded };

  const setLink = useCallback((next) => {
    link.current = next;
    setDraftId(next?.id ?? null);
    if (live.current.account) writeLink(live.current.account, next);
  }, []);

  const load = useCallback(
    (draft) => {
      const state = fromServer(draft);
      if (!state) return false;
      synced.current = stateKey(state);
      live.current.show(state);
      setLink({ id: draft.id, rev: draft.rev, dirty: false });
      return true;
    },
    [setLink]
  );

  const onAuth = useCallback(() => setStatus("off"), []);

  /** Save to the account now. reason: null | "auto" | "save" | "publish" | "restore". */
  const push = useCallback(
    // create: make the draft even if nothing changed since opening (Publish).
    async (reason = null, { force = false, create = false } = {}) => {
      if (!live.current.account) return null;
      clearTimeout(timer.current);
      if (busy.current) await busy.current;
      const state = live.current.getState();
      const key = stateKey(state);
      const body = draftFields(state, live.current.codeOf(state));
      const run = (async () => {
        setStatus("saving");
        let reply;
        if (!link.current) {
          if (isEmptyDraft(state) && !reason) {
            setStatus(fresh.current ? "fresh" : "saved");
            return null;
          }
          // Unchanged since it was opened (e.g. leaving for the Skins page,
          // or only its name filled in): nothing to keep.
          if (!reason && !create && isUntouched(state)) {
            setStatus("fresh");
            return null;
          }
          reply = await api.create(body, onAuth);
          if (reply.ok) {
            fresh.current = false;
            markFresh(null);
            synced.current = key;
            setLink({ id: reply.draft.id, rev: reply.draft.rev, dirty: false });
            // The first version of a new draft, so its history starts here.
            if (reason) {
              busy.current = null;
              return push(reason);
            }
          }
        } else {
          body.set("rev", String(link.current.rev));
          if (reason) body.set("reason", reason);
          if (force) body.set("force", "1");
          reply = await api.save(link.current.id, body, onAuth);
          if (reply.ok) {
            synced.current = key;
            setLink({ id: reply.draft.id, rev: reply.draft.rev, dirty: stateKey(live.current.getState()) !== key });
          } else if (reply.error === "not_found") {
            setLink(null);
            busy.current = null;
            return push(reason);
          }
        }
        if (reply.handled) return null;
        if (reply.ok) {
          setStatus("saved");
          setLastSaved(new Date());
          if (reply.version) setVersionTick((n) => n + 1);
          return reply;
        }
        if (reply.error === "conflict") {
          setConflict(reply.draft);
          setStatus("conflict");
        } else if (reply.error === "draft_limit") setStatus("full");
        else setStatus("offline");
        return reply;
      })();
      busy.current = run;
      try {
        return await run;
      } finally {
        if (busy.current === run) busy.current = null;
      }
    },
    [onAuth, setLink]
  );

  // Opening: line this browser's skin up with the account, then go where
  // the address asked.
  const wantKey = JSON.stringify(want ?? null);
  useEffect(() => {
    if (!loaded || !account) {
      setStatus("off");
      return;
    }
    let stop = false;
    setStatus("loading");
    (async () => {
      const saved = readLink(account);
      const target = want?.draft ?? null;
      const leaving = saved && (target ? target !== saved.id : want?.isNew || want?.skin);

      if (leaving) {
        // This browser's skin belongs to another draft: save its changes
        // first; offline, keep it as the previous skin so it goes up later.
        const local = readDraft();
        if (saved.dirty && local && !isEmptyDraft(local)) {
          const body = draftFields(local, live.current.codeOf(local));
          body.set("rev", String(saved.rev));
          const up = await api.save(saved.id, body, onAuth);
          if (!up.ok) writeDraft(local, PREVIOUS_KEY);
        }
        if (stop) return;
        setLink(null);
      }

      if (target && (!saved || target !== saved.id)) {
        const reply = await api.get(target, onAuth);
        if (stop || reply.handled) return;
        if (reply.ok) {
          load(reply.draft);
          setStatus("saved");
        } else {
          setStatus(reply.networkError ? "offline" : "saved");
          toast(reply.networkError ? "Couldn't reach Bonkverse to open that skin." : "That skin isn't in your account any more.", {
            type: "error",
            duration: 4000,
          });
        }
      } else if (want?.isNew || want?.skin) {
        // A new or linked skin becomes a draft at its first change; until
        // then the status says so (owner, 2026-12-13: someone else's skin
        // isn't saved until it's edited).
        synced.current = stateKey(live.current.getState());
        fresh.current = true;
        setStatus("fresh");
      } else {
        let server = null;
        if (saved) {
          const reply = await api.get(saved.id, onAuth);
          if (stop || reply.handled) return;
          if (reply.networkError) {
            link.current = saved;
            setDraftId(saved.id);
            setStatus("offline");
            return;
          }
          server = reply.ok ? reply.draft : null;
        }
        const state = live.current.getState();
        const choice = decideOnOpen({ link: server ? saved : null, server, hasWork: !isEmptyDraft(state) });
        if (server) {
          link.current = saved;
          setDraftId(saved.id);
        } else if (saved) setLink(null);
        if (choice.do === "take") {
          load(choice.draft);
          setStatus("saved");
        } else if (choice.do === "in-sync") {
          synced.current = stateKey(state);
          setStatus("saved");
        } else if (choice.do === "conflict") {
          setConflict(choice.draft);
          setStatus("conflict");
        } else if (choice.do === "push" || choice.do === "create") await push();
        else setStatus("saved");
      }

      // The skin kept from before (a link opened over it, or an offline
      // switch) goes up too: nothing is lost (owner, 2026-12-12).
      const kept = readDraft(PREVIOUS_KEY);
      if (!stop && !isEmptyDraft(kept)) {
        const keptState = { ...kept, published: kept.published ?? null };
        const up = await api.create(draftFields(keptState, live.current.codeOf(keptState)), onAuth);
        if (up.ok) {
          clearDraft(PREVIOUS_KEY);
          live.current.onPreviousUploaded?.();
        }
      }
    })();
    return () => {
      stop = true;
    };
    // wantKey stands for `want`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, account, wantKey, load, push, setLink, onAuth]);

  // Edits: save a moment later; ask for a version after a pause.
  useEffect(() => {
    if (!loaded || !account || paused || status === "conflict" || status === "loading") return;
    const key = stateKey(live.current.getState());
    if (key === synced.current) return;
    if (link.current && !link.current.dirty) setLink({ ...link.current, dirty: true });
    editedSinceAuto.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push(), SAVE_DELAY);
    clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(() => {
      if (!editedSinceAuto.current) return;
      editedSinceAuto.current = false;
      push("auto");
    }, AUTO_AFTER);
    return () => clearTimeout(timer.current);
    // `change` stands for the editor state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change, loaded, account, paused]);

  useEffect(() => () => clearTimeout(autoTimer.current), []);

  // Leaving the page: save, and keep a version of the last burst.
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState !== "hidden" || !live.current.account) return;
      if (editedSinceAuto.current) {
        editedSinceAuto.current = false;
        push("auto");
      } else if (link.current?.dirty) push();
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [push]);

  /** The person chose which copy to keep after a conflict. */
  const resolve = useCallback(
    async (which) => {
      const theirs = conflict;
      setConflict(null);
      if (which === "theirs" && theirs) {
        load(theirs);
        setStatus("saved");
        toast("Now showing the other copy", { type: "success", duration: 2200 });
      } else {
        if (theirs) link.current = { id: theirs.id, rev: theirs.rev, dirty: true };
        const reply = await push(null, { force: true });
        if (reply?.ok) toast("Kept this copy", { type: "success", duration: 2200 });
      }
    },
    [conflict, load, push]
  );

  /**
   * Restore an older version: what's there now is kept as a version first,
   * then the restored state is saved as a "restore" version. Returns the
   * state from before, for Undo.
   */
  const restore = useCallback(
    async (data, name) => {
      const before = live.current.getState();
      if (live.current.account) await push("auto");
      const state = fromServer({ data, name, published: before.published });
      if (!state) return null;
      live.current.show(state);
      if (live.current.account) {
        // Let the editor take the restored state before it's sent.
        await new Promise((r) => setTimeout(r, 50));
        await push("restore");
      }
      return before;
    },
    [push]
  );

  return { status, conflict, draftId, lastSaved, versionTick, push, resolve, restore };
}
