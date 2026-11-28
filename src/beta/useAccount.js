import { useEffect, useState } from "react";
import { getMe } from "@bonkverse/ui/account.mjs";

/** Who is signed in on bonkverse.io ({ user, accounts }), or null. */
export function useAccount() {
  const [me, setMe] = useState(null);
  useEffect(() => {
    let live = true;
    getMe().then((found) => live && setMe(found));
    return () => {
      live = false;
    };
  }, []);
  return me;
}
