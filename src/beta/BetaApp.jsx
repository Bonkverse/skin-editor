// The beta: the Skins page or the editor, from the address (route.js).
// The Back button moves between them. Signed out with nothing in this
// browser, the Skins page would be empty, so the editor opens straight away
// (owner, 2026-12-12).
import { useEffect, useState } from "react";
import BetaEditor from "./BetaEditor.jsx";
import SkinsPage from "./SkinsPage.jsx";
import { useAccount } from "./useAccount.js";
import { isEmptyDraft, readDraft } from "./draft.js";
import { navigate, parseRoute } from "./route.js";

export default function BetaApp() {
  const me = useAccount();
  const [route, setRoute] = useState(() => parseRoute(location.search));
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(location.search));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const known = me !== undefined;
  const signedIn = !!me?.user;
  useEffect(() => {
    if (route.view === "home" && known && !signedIn && isEmptyDraft(readDraft())) navigate({ view: "edit" }, { replace: true });
  }, [route.view, known, signedIn]);

  if (route.view === "home") return <SkinsPage me={me} />;
  // Which skin to open can depend on the account (its drafts), so wait for it.
  if (!known) return <div className="be-app be-boot" aria-busy="true" />;
  // A new key per draft or link, so the editor starts clean for each.
  const key = route.draft ? `d${route.draft}` : route.isNew ? `new${history.length}` : route.skin ? `s${route.skin}` : "local";
  return <BetaEditor key={key} me={me} route={route} />;
}
