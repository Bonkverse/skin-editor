// Keeps the skin being edited in the person's Bonkverse account as well as
// this browser (RFC-0005 2B; model and rules in cloud.js).
//
// status: "off" (signed out: this browser only) | "saving" | "saved" |
// "offline" (couldn't reach Bonkverse; kept here, retried on the next change)
// | "full" (50 drafts) | "conflict" (changed elsewhere too; `conflict` holds
// the account's copy until the person picks one).
import { useCallback, useEffect, useRef, useState } from "react";
import { PREVIOUS_KEY, clearDraft, isEmptyDraft, readDraft } from "./draft.js";
import { api } from "./cloudApi.js";
import { SAVE_DELAY, decideOnOpen, draftFields, fromServer, readLink, stateKey, writeLink } from "./cloud.js";
import { toast } from "../utils/toast";

export function useCloudDraft({ account, loaded, getState, codeOf, show, change, onPreviousUploaded }) {
  const [status, setStatus] = useState("off");
  const [conflict, setConflict] = useState(null); // the account's copy, while asking
  const [draftId, setDraftId] = useState(null);
  const link = useRef(null); // { id, rev, dirty }
  const synced = useRef(null); // stateKey of what the account has
  const timer = useRef(null);
  const busy = useRef(null); // the save in flight, so saves don't overlap
  const live = useRef({});
  live.current = { account, getState, codeOf, show, onPreviousUploaded };

  const setLink = useCallback((next) => {
    link.current = next;
    setDraftId(next?.id ?? null);
    if (live.current.account) writeLink(live.current.account, next);
  }, []);

  /** Load a skin from the account into the editor, as the synced state. */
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

  /** Save to the account now. reason: null | "save" | "publish"; force overwrites a newer copy. */
  const push = useCallback(
    async (reason = null, { force = false } = {}) => {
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
            setStatus("saved");
            return null;
          }
          reply = await api.create(body, onAuth);
          if (reply.ok) {
            synced.current = key;
            setLink({ id: reply.draft.id, rev: reply.draft.rev, dirty: false });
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
            // Deleted elsewhere: save it as a new draft instead.
            setLink(null);
            busy.current = null;
            return push(reason);
          }
        }
        if (reply.handled) return null;
        if (reply.ok) {
          setStatus("saved");
          return reply;
        }
        if (reply.error === "conflict") {
          setConflict(reply.draft);
          setStatus("conflict");
        } else if (reply.error === "draft_limit") {
          setStatus("full");
        } else {
          setStatus("offline");
        }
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

  // Opening the editor signed in: line this browser's skin up with the account.
  useEffect(() => {
    if (!loaded || !account) {
      setStatus("off");
      return;
    }
    let stop = false;
    (async () => {
      const saved = readLink(account);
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
      if (choice.do === "take") load(choice.draft);
      else if (choice.do === "in-sync") {
        synced.current = stateKey(state);
        setStatus("saved");
      } else if (choice.do === "conflict") {
        setConflict(choice.draft);
        setStatus("conflict");
      } else if (choice.do === "push" || choice.do === "create") await push();
      else setStatus("saved");

      // The skin kept from before a link was opened goes up too (owner,
      // 2026-12-12: the browser's skins become drafts, nothing is lost).
      const kept = readDraft(PREVIOUS_KEY);
      if (!stop && !isEmptyDraft(kept)) {
        const keptState = { ...kept, published: kept.published ?? null };
        const body = draftFields(keptState, live.current.codeOf(keptState));
        const up = await api.create(body, onAuth);
        if (up.ok) {
          clearDraft(PREVIOUS_KEY);
          live.current.onPreviousUploaded?.();
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [loaded, account, load, push, setLink, onAuth]);

  // Edits: mark this browser's copy as ahead, and save a moment later.
  useEffect(() => {
    if (!loaded || !account || status === "conflict") return;
    const key = stateKey(live.current.getState());
    if (key === synced.current) return;
    if (link.current && !link.current.dirty) setLink({ ...link.current, dirty: true });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => push(), SAVE_DELAY);
    return () => clearTimeout(timer.current);
    // `change` stands for the editor state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change, loaded, account]);

  // Leaving the page: one last try (the browser copy is kept regardless).
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden" && link.current?.dirty) push();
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
      } else {
        if (theirs) link.current = { id: theirs.id, rev: theirs.rev, dirty: true };
        await push(null, { force: true });
      }
    },
    [conflict, load, push]
  );

  /** Open another of the person's drafts (this one is saved first). */
  const open = useCallback(
    async (id) => {
      if (link.current?.dirty) await push();
      const reply = await api.get(id, onAuth);
      if (!reply.ok) {
        if (!reply.handled) toast("Couldn't open that draft. Try again.", { type: "error", duration: 3000 });
        return false;
      }
      const ok = load(reply.draft);
      setStatus("saved");
      return ok;
    },
    [load, push, onAuth]
  );

  /** Start a new, empty skin (this one is saved first). */
  const startNew = useCallback(
    async (state) => {
      if (link.current?.dirty) await push();
      setLink(null);
      synced.current = stateKey(state);
      live.current.show(state);
    },
    [push, setLink]
  );

  /** Restore a version into the editor; the current state is kept as a version first. */
  const restore = useCallback(
    async (data, name) => {
      await push("save");
      const state = fromServer({ data, name, published: live.current.getState().published });
      if (!state) return false;
      live.current.show(state);
      return true;
    },
    [push]
  );

  return { status, conflict, draftId, push, resolve, open, startNew, restore };
}
