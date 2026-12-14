// Recent colours that follow you (RFC-0005 3A). The colour picker keeps the
// list (src/utils/recentColors.js); this hook loads and saves it: in the
// browser (localStorage `bv-editor-beta:recent-colours`) always, and on the
// account (/api/editor-settings/) when signed in. On sign-in the account's
// list comes first, then this browser's colours it doesn't have.
import { useEffect } from "react";
import { getRecentColors, setRecentColors, subscribeRecentColors } from "../utils/recentColors";
import { cleanRecent, mergeRecent, sameList } from "./colours.js";
import { settingsApi } from "./cloudApi.js";

export const RECENT_KEY = "bv-editor-beta:recent-colours";
const SAVE_DELAY = 1500;

function readBrowser() {
  try {
    return cleanRecent(JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

function writeBrowser(list) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Not saved here; the account copy (if any) still is.
  }
}

/** me: useAccount()'s answer (undefined while loading, null signed out). */
export function useRecentColours(me) {
  const signedIn = !!me?.user;
  const account = me?.user?.username ?? null;

  // This browser's list, once.
  useEffect(() => {
    const saved = readBrowser();
    if (saved.length && !sameList(saved, getRecentColors())) setRecentColors(saved);
  }, []);

  useEffect(() => {
    let live = true;
    let timer = null;
    let lastSent = null;
    let ready = !signedIn; // signed in: wait for the account's list first

    const send = (list) => {
      if (!signedIn || !ready || (lastSent && sameList(lastSent, list))) return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const res = await settingsApi.saveRecent(list);
        if (res?.ok) lastSent = cleanRecent(res.recent_colours);
      }, SAVE_DELAY);
    };

    const stop = subscribeRecentColors((list) => {
      writeBrowser(list);
      send(list);
    });

    if (signedIn) {
      settingsApi.get().then((res) => {
        if (!live) return;
        ready = true;
        if (!res?.ok) return; // offline or refused: keep this browser's list
        const fromAccount = cleanRecent(res.recent_colours);
        lastSent = fromAccount;
        const merged = mergeRecent(fromAccount, getRecentColors());
        if (!sameList(merged, getRecentColors())) setRecentColors(merged);
        else send(merged);
      });
    }

    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [signedIn, account]);
}
