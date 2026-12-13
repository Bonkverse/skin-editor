import { useEffect, useState } from "react";
import { getMe } from "@bonkverse/ui/account.mjs";

/**
 * Who is signed in on bonkverse.io ({ user, accounts }), null when signed
 * out (or unreachable), undefined until /api/me/ has answered.
 */
export function useAccount() {
  const [me, setMe] = useState(undefined);
  useEffect(() => {
    let live = true;
    getMe().then((found) => live && setMe(found));
    return () => {
      live = false;
    };
  }, []);
  return me;
}
