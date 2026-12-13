// The shared Bonkverse header, built from Bonkverse/ui's nav.json so the
// editor shows the same links, Appearance menu and account switcher as
// bonkverse.io, the replay site and the docs. Adapted from the replay site's
// SiteHeader (ReplayRenderer browser/app/components.jsx).
//
// Paths starting with / are on bonkverse.io. bonkverse.io's session cookie
// covers .bonkverse.io, so account.mjs can read /api/me/ from here.
import { memo, useState } from "react";
import nav from "@bonkverse/ui/nav.json";
import {
  otherAccounts,
  switchAccount,
  addAccountHref,
  signInHref,
} from "@bonkverse/ui/account.mjs";
import logoUrl from "@bonkverse/ui/img/logo.png";
import Icon from "./Icon.jsx";

const SITE = "https://bonkverse.io";
const siteHref = (href) => (href.startsWith("/") ? SITE + href : href);

const THEMES = [
  ["bonkverse", "Bonkverse"],
  ["light", "Bonkverse Light"],
  ["dark", "Bonkverse Dark"],
];

/** A bonk.io account's picture: its worn skin, else the user icon. */
function AccountAvatar({ avatar }) {
  return (
    <span
      className="be-avatar"
      style={avatar ? { "--skin": `url("${avatar}")` } : undefined}
      aria-hidden="true"
    >
      <Icon name="user" />
    </span>
  );
}

/** The person's other bonk.io accounts, at the top of the account menu. */
function AccountSwitcher({ me, here }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const others = otherAccounts(me);
  if (!others.length) return null;

  const pick = async (account) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const result = await switchAccount(account.id);
    if (result.ok) {
      location.reload();
      return;
    }
    setBusy(false);
    setMessage(result.message);
  };

  return (
    <>
      <div className="bv-menu__label">Switch account</div>
      {others.map((account) =>
        account.signed_in ? (
          <button
            className="bv-menu__item"
            type="button"
            key={account.id}
            disabled={busy}
            onClick={() => pick(account)}
          >
            <AccountAvatar avatar={account.avatar} />
            <span className="bv-menu__text">{account.username}</span>
            {!account.connected && (
              <span className="bv-menu__badge" title="Wear will ask for this account's bonk.io password">
                Not connected
              </span>
            )}
          </button>
        ) : (
          <a className="bv-menu__item" key={account.id} href={signInHref(account.username, here)}>
            <AccountAvatar avatar={account.avatar} />
            <span className="bv-menu__text">{account.username}</span>
            <span className="bv-menu__badge">Sign in</span>
          </a>
        ),
      )}
      {message && (
        <p className="bv-menu__label" role="status">
          {message}
        </p>
      )}
      <div className="bv-menu__divider"></div>
    </>
  );
}

// memo: redraws only when the account changes, not on every edit.
export default memo(function SiteHeader({ me }) {
  const account = me?.user ?? null;
  const here = location.href;

  return (
    <header className="bv-header">
      <div className="bv-header__inner">
        <a className="bv-header__brand" href={nav.brand.href}>
          <img src={logoUrl} alt="" width="30" height="30" />
          <span>{nav.brand.label}</span>
        </a>

        <button
          className="bv-btn bv-btn--icon bv-header__menu-btn"
          title="Menu"
          type="button"
          aria-expanded="false"
          aria-controls="bv-nav"
          aria-label="Menu"
          data-bv-toggle=""
        >
          <Icon name="menu" />
        </button>

        <nav className="bv-header__nav" id="bv-nav" aria-label="Bonkverse">
          <ul className="bv-header__links">
            {nav.header.map((item) => (
              <li key={item.id}>
                {item.items ? (
                  <>
                    <button
                      className="bv-header__link"
                      type="button"
                      aria-expanded="false"
                      aria-controls={`bv-nav-${item.id}`}
                      // The editor is one of the Tools.
                      aria-current={item.items.some((s) => s.href.includes("editor.bonkverse.io")) ? "true" : undefined}
                      data-bv-toggle=""
                    >
                      {item.label} <Icon name="chevron" />
                    </button>
                    <div className="bv-menu" id={`bv-nav-${item.id}`} hidden>
                      {item.items.map((sub) => (
                        <a className="bv-menu__item" key={sub.href} href={siteHref(sub.href)}>
                          {sub.label}
                        </a>
                      ))}
                    </div>
                  </>
                ) : (
                  <a className="bv-header__link" href={siteHref(item.href)}>
                    {item.label}
                  </a>
                )}
              </li>
            ))}
          </ul>

          <div className="bv-header__end">
            {/* Appearance: the theme and, in season, the seasonal switch.
                theme.js shares the choice with every Bonkverse site. */}
            <div className="bv-dropdown bv-appearance">
              <button
                className="bv-header__link"
                type="button"
                aria-expanded="false"
                aria-controls="bv-appearance"
                title="Appearance"
                data-bv-toggle=""
              >
                <Icon name="palette" />
                <span className="bv-appearance__label bv-visually-hidden">Appearance</span>
              </button>
              <div className="bv-menu bv-menu--end bv-appearance__menu" id="bv-appearance" hidden>
                <label className="bv-appearance__field">
                  <span>Theme</span>
                  <select
                    className="bv-input bv-select"
                    data-bv-theme-picker=""
                    defaultValue={window.BonkverseTheme?.get() ?? "bonkverse"}
                  >
                    {THEMES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="bv-season-toggle">
                  <input
                    type="checkbox"
                    data-bv-season-toggle=""
                    defaultChecked={window.BonkverseTheme?.season?.() != null}
                  />{" "}
                  <span>Seasonal theme</span>
                </label>
              </div>
            </div>

            {account ? (
              <div className="bv-dropdown bv-header__account">
                <a className="bv-header__link" href={`${SITE}/player/${encodeURIComponent(account.username)}/`}>
                  <AccountAvatar avatar={account.avatar} />
                  <span className="bv-header__account-name">{account.username}</span>
                </a>
                <button
                  className="bv-header__link"
                  type="button"
                  aria-label="Account menu"
                  title="Account menu"
                  aria-expanded="false"
                  aria-controls="bv-account"
                  data-bv-toggle=""
                >
                  <Icon name="chevron" />
                </button>
                <div className="bv-menu bv-menu--end" id="bv-account" hidden>
                  <AccountSwitcher me={me} here={here} />
                  {/* Log out is a POST with bonkverse.io's CSRF token, so it
                      lives on bonkverse.io's own menu. */}
                  {nav.account.items
                    .filter((item) => item.method !== "post")
                    .map((item) => (
                      <a
                        className="bv-menu__item"
                        key={item.href}
                        href={item.id === "add-account" ? addAccountHref(here) : siteHref(item.href)}
                      >
                        {item.label}
                      </a>
                    ))}
                </div>
              </div>
            ) : (
              <a
                className="bv-header__link bv-header__login"
                href={`${siteHref(nav.account.signedOut.href)}?next=${encodeURIComponent(here)}`}
              >
                {nav.account.signedOut.label}
              </a>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
});
