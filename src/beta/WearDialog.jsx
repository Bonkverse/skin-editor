// Wear, in the beta (engine PR 5b; owner 2026-12-12: Wear in the beta now,
// Publish later, the current editor keeps working as it is).
//
// Sends the final skin (hidden shapes left out) to bonkverse.io's
// /api/skins/wear-code/, the endpoint the current editor and the site use, so
// the server's checks, rate limits and token handling all apply. The code is
// built by encodeWearable, which refuses skins over 16 shapes or with a value
// that isn't a number (the button is already disabled then; the server
// refuses them too). A skin with a number bonk resets is worn, with a warning
// here and in the server's reply (`adjusted`; owner 2026-12-13, RFC-0005 2D).
//
// The server's replies (bonkverse skins/views/wear.py):
// - 401 auth "bonkverse": signed out of the site -> sign-in link
// - 401 auth "bonk": connect the bonk.io account -> password form, then the
//   wear is tried again (the reply to the login may ask for a bot check, and
//   may say it switched to another of the player's accounts)
// - anything else not ok: show its `message` (and wait `retry_after`)
import { useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiPost } from "../api/bonkverse.js";
import { BONKVERSE_BASE_URL } from "../config/env.js";
import { describeAdjusted, encodeWearable, nativeSkinIssues } from "../engine/bonk/native.js";
import Icon from "./Icon.jsx";
import SkinThumb from "./SkinThumb.jsx";
import { toast } from "../utils/toast";

const SLOTS = [1, 2, 3, 4, 5];

/**
 * The account's slots (owner, 2026-12-13): what's in each, with the active
 * one picked and marked, like the team previews in Export. From
 * /api/bonk/slots/ (bonkverse skins/views/wear.py wear_slots); without it
 * (no bonk.io account yet, or offline) the slots show as numbers.
 */
function SlotPicker({ slots, active, value, onChange, newCode, disabled }) {
  const cards = SLOTS.map((n) => ({ number: n, ...(slots?.find((s) => s.number === n) ?? {}) }));
  const chosen = cards.find((c) => c.number === value);
  return (
    <fieldset className="be-slots" disabled={disabled}>
      <legend className="be-slots__legend">Slot</legend>
      <div className="be-slots__grid" role="radiogroup" aria-label="Slot to wear in">
        {cards.map((c) => (
          <label key={c.number} className={`be-slot ${c.number === active ? "be-slot--active" : ""}`} title={c.number === active ? `Slot ${c.number}: what you wear in game now` : `Slot ${c.number}`}>
            <input type="radio" name="be-slot" checked={value === c.number} onChange={() => onChange(c.number)} />
            {slots === undefined ? (
              <span className="be-thumbimg bv-skeleton be-slot__thumb" aria-hidden="true" />
            ) : c.skin_code ? (
              <SkinThumb code={c.skin_code} size={52} className="be-slot__thumb" />
            ) : (
              <span className="be-thumbimg be-thumbimg--empty be-slot__thumb be-slot__unknown" aria-hidden="true">
                {c.number}
              </span>
            )}
            <span className="be-slot__name">Slot {c.number}</span>
            {c.number === active ? <span className="be-slot__badge">Active</span> : c.default ? <span className="be-slot__note">Default</span> : null}
          </label>
        ))}
      </div>
      {chosen && (
        <p className="be-slots__swap" aria-live="polite">
          {chosen.skin_code && <SkinThumb code={chosen.skin_code} size={28} />}
          {chosen.skin_code && <span aria-hidden="true">→</span>}
          {newCode && <SkinThumb code={newCode} size={28} />}
          <span>
            {chosen.skin_code ? "Replaces" : "Goes in"} slot {chosen.number}
            {chosen.number === active ? ", the one you wear in game." : ". Your active slot stays as it is."}
          </span>
        </p>
      )}
    </fieldset>
  );
}

// Cloudflare Turnstile, loaded only when the server asks for a bot check.
let turnstileLoading = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!turnstileLoading) {
    turnstileLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve(window.turnstile);
      script.onerror = () => {
        turnstileLoading = null;
        reject(new Error("turnstile"));
      };
      document.head.appendChild(script);
    });
  }
  return turnstileLoading;
}

export default function WearDialog({ buildSkin, me, onClose }) {
  const [slot, setSlot] = useState(""); // "" = the account's active slot
  // The account's slots: undefined while loading, null if unknown.
  const [slots, setSlots] = useState(me?.user ? undefined : null);
  const [activeSlot, setActiveSlot] = useState(null);
  const newCode = useMemo(() => {
    try {
      return encodeWearable(buildSkin(), { allowAdjusted: true });
    } catch {
      return null;
    }
  }, [buildSkin]);
  const adjusted = useMemo(() => describeAdjusted(nativeSkinIssues(buildSkin())), [buildSkin]);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  async function loadSlots({ pick = false } = {}) {
    const reply = await apiGet("/api/bonk/slots/");
    if (!open.current) return;
    setSlots(reply?.ok && reply.slots ? reply.slots : null);
    if (reply?.ok && reply.active_slot) {
      setActiveSlot(reply.active_slot);
      // Picked to start with, so Wear goes where they'd expect.
      if (pick) setSlot((s) => s || reply.active_slot);
    }
  }
  useEffect(() => {
    if (me?.user) loadSlots({ pick: true });
    // Once, when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [step, setStep] = useState("ready"); // ready | wearing | signin | connect | done
  const [message, setMessage] = useState(null); // { text, kind: "error" | "ok" | "info" }
  const [account, setAccount] = useState(me?.user?.username ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const botBox = useRef(null);
  const botWidget = useRef(null);
  const [botKey, setBotKey] = useState(null);
  const dialog = useRef(null);

  useEffect(() => dialog.current?.querySelector("button, input")?.focus(), [step]);
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitUntil]);
  useEffect(() => {
    if (!botKey || !botBox.current) return;
    loadTurnstile()
      .then((ts) => {
        if (botWidget.current !== null) ts.reset(botWidget.current);
        else botWidget.current = ts.render(botBox.current, { sitekey: botKey, theme: "auto" });
      })
      .catch(() =>
        setMessage((m) => ({ text: `${m?.text ? `${m.text} ` : ""}The bot check couldn't load; try again in a moment.`, kind: "error" }))
      );
  }, [botKey]);

  // `now` only drives the redraws; read the clock fresh.
  const secondsLeft = now >= 0 ? Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000)) : 0;

  async function wear() {
    let code;
    try {
      code = encodeWearable(buildSkin(), { allowAdjusted: true });
    } catch (e) {
      setMessage({ text: `Can't wear this skin: ${e.message}.`, kind: "error" });
      return;
    }
    setStep("wearing");
    setMessage(null);
    const body = new URLSearchParams({ skin_code: code });
    if (slot) body.set("slot", slot);
    const data = await apiPost("/api/skins/wear-code/", body, {
      onAuth: (kind, reply) => {
        if (kind === "bonk") {
          if (reply?.account) setAccount(reply.account);
          setStep("connect");
        } else setStep("signin");
      },
    });
    if (data.handled) return;
    if (data.networkError) {
      setStep("ready");
      setMessage({ text: "Couldn't reach Bonkverse. Check your connection and try again.", kind: "error" });
      return;
    }
    if (data.ok) {
      // The slot shows its new skin straight away.
      setSlots((list) => (list ? list.map((x) => (x.number === data.slot ? { ...x, skin_code: code, default: false } : x)) : list));
      setStep("done");
      const note = data.adjusted || adjusted;
      setMessage({ text: note ? `Applied to slot ${data.slot}, but ${note}.` : `Applied to slot ${data.slot}.`, kind: note ? "note" : "ok" });
      toast(`Skin applied to slot ${data.slot}`, { type: note ? "warn" : "success" });
      return;
    }
    setStep("ready");
    if (data.retry_after) setWaitUntil(Date.now() + data.retry_after * 1000);
    setMessage({ text: data.message || "bonk.io didn't accept this skin.", kind: "error" });
  }

  async function connect(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const form = new FormData();
    form.set("bonk_username", account);
    form.set("bonk_password", password);
    const token = botWidget.current !== null ? window.turnstile?.getResponse(botWidget.current) : null;
    if (token) form.set("cf-turnstile-response", token);
    const data = await apiPost("/api/bonk/login/", form, { onAuth: () => setStep("signin") });
    setBusy(false);
    if (data.handled) return;
    if (!data.ok) {
      setMessage({ text: data.networkError ? "Couldn't reach Bonkverse." : data.message || "Login failed.", kind: "error" });
      if (data.bot_check) setBotKey(data.bot_check);
      else if (botWidget.current !== null) window.turnstile?.reset(botWidget.current);
      if (data.retry_after) setWaitUntil(Date.now() + data.retry_after * 1000);
      return;
    }
    setPassword("");
    if (data.switched_to) setMessage({ text: `Connected. Now using ${data.switched_to}.`, kind: "info" });
    await wear();
    // A newly connected (or switched) account: its own slots.
    loadSlots();
  }

  const signInUrl = `${BONKVERSE_BASE_URL}/login/?next=${encodeURIComponent(window.location.href)}`;

  return (
    <div className="be-dialog" role="presentation" onKeyDown={(e) => e.key === "Escape" && !busy && onClose()}>
      <div className="be-dialog__backdrop" onClick={busy ? undefined : onClose} />
      <section ref={dialog} className="be-dialog__box" role="dialog" aria-modal="true" aria-labelledby="be-wear-title">
        <div className="be-panel-head">
          <h2 id="be-wear-title" className="be-panel-title">
            Wear on bonk.io
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose} disabled={busy}>
            <Icon name="close" />
          </button>
        </div>

        {step === "signin" ? (
          <>
            <p className="be-panel-note">Sign in to Bonkverse to wear skins. Your skin stays here (it's saved in this browser).</p>
            <div className="be-row be-dialog__actions">
              <button className="bv-btn" type="button" onClick={() => setStep("ready")}>
                Back
              </button>
              <a className="bv-btn bv-btn--primary" href={signInUrl} target="_blank" rel="noopener noreferrer">
                Sign in <Icon name="external" size={16} />
              </a>
            </div>
          </>
        ) : step === "connect" ? (
          <form onSubmit={connect} className="be-dialog__form">
            <p className="be-panel-note">
              To wear on <b>{account || "your account"}</b>, sign in with its bonk.io password once. Bonkverse keeps a token, not the
              password.
            </p>
            <label className="be-field">
              <span>bonk.io username</span>
              <input className="bv-input" value={account} onChange={(e) => setAccount(e.target.value)} autoComplete="username" required />
            </label>
            <label className="be-field">
              <span>Password</span>
              <input
                className="bv-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            {botKey && <div ref={botBox} className="be-dialog__bot" />}
            {message && <p className={`be-dialog__msg be-dialog__msg--${message.kind}`} role="status">{message.text}</p>}
            <div className="be-row be-dialog__actions">
              <button className="bv-btn" type="button" onClick={() => setStep("ready")} disabled={busy}>
                Back
              </button>
              <button className="bv-btn bv-btn--primary" type="submit" disabled={busy || !account || !password || secondsLeft > 0}>
                {busy ? "Connecting…" : secondsLeft > 0 ? `Wait ${secondsLeft}s` : "Connect and wear"}
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="be-panel-note">
              {me?.user ? (
                <>
                  Wearing on <b>{me.user.username}</b>.
                </>
              ) : (
                "Puts this skin on your bonk.io account."
              )}{" "}
              Hidden shapes are left out.
            </p>
            <SlotPicker
              slots={slots}
              active={activeSlot}
              value={slot === "" ? null : Number(slot)}
              onChange={(n) => setSlot(n)}
              newCode={newCode}
              disabled={step === "wearing"}
            />
            {adjusted && step !== "done" && (
              <p className="be-dialog__msg be-dialog__msg--note be-wear__adjusted" role="note">
                <Icon name="alert" size={14} /> It can be worn, but {adjusted}.
              </p>
            )}
            {message && <p className={`be-dialog__msg be-dialog__msg--${message.kind}`} role="status">{message.text}</p>}
            <div className="be-row be-dialog__actions">
              <button className="bv-btn" type="button" onClick={onClose}>
                {step === "done" ? "Close" : "Cancel"}
              </button>
              <button
                className="bv-btn bv-btn--primary"
                type="button"
                onClick={wear}
                disabled={step === "wearing" || secondsLeft > 0}
              >
                {step === "wearing" ? "Wearing…" : secondsLeft > 0 ? `Wait ${secondsLeft}s` : step === "done" ? "Wear again" : "Wear"}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
