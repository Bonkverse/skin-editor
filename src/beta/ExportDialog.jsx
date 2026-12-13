// Export (RFC-0005 2C): download the skin as a PNG (transparent background)
// or an SVG, in any mix of the normal and team colour versions (owner,
// 2026-12-13: multi-select). Rules and file names: exportSkin.js.
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import { renderNativePreview } from "../engine/render/renderNativePreview.js";
import { TEAMS } from "../engine/bonk/nativePreview.js";
import { SIZES, VERSIONS, plan, skinSvg } from "./exportSkin.js";
import { zip } from "./zip.js";

const hex = (n) => `#${(n >>> 0).toString(16).padStart(6, "0").slice(-6)}`;
const ringOf = (team) => TEAMS.find((t) => t.team === team)?.ring;

/** An SVG string drawn into a PNG of `size`×`size` (or wider, side by side). */
async function toPng(svgs, size) {
  const canvas = document.createElement("canvas");
  canvas.width = size * svgs.length;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  for (const [i, svg] of svgs.entries()) {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    ctx.drawImage(img, i * size, 0, size, size);
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"));
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function ExportDialog({ name, buildSkin, hiddenCount = 0, onClose }) {
  const [format, setFormat] = useState("png");
  const [size, setSize] = useState(512);
  const [teams, setTeams] = useState([1]);
  const [together, setTogether] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // what was saved, a sentence
  const [error, setError] = useState(null);
  const box = useRef(null);
  const skin = useMemo(() => buildSkin(), [buildSkin]);
  const what = plan({ name, format, teams, together });

  useEffect(() => {
    box.current?.querySelector("input")?.focus();
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
      e.stopPropagation();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);
  useEffect(() => setDone(null), [format, size, teams, together]);

  const toggle = (team) => setTeams((list) => (list.includes(team) ? list.filter((t) => t !== team) : [...list, team].sort()));

  async function run(e) {
    e.preventDefault();
    if (busy || (!what.files?.length && !what.combined)) return;
    setBusy(true);
    setError(null);
    try {
      const svgFor = (team, i) => skinSvg(renderNativePreview, skin, { size, team, idPrefix: `x${i}` });
      if (what.combined) {
        download(await toPng(what.combined.teams.map(svgFor), size), what.combined.name);
        setDone(`Saved ${what.combined.name} to your downloads.`);
      } else {
        const made = [];
        for (const [i, f] of what.files.entries()) {
          const svg = svgFor(f.team, i);
          const blob = format === "svg" ? new Blob([svg], { type: "image/svg+xml" }) : await toPng([svg], size);
          made.push({ name: f.name, blob });
        }
        if (what.zip) {
          const files = await Promise.all(made.map(async (m) => ({ name: m.name, data: new Uint8Array(await m.blob.arrayBuffer()) })));
          download(new Blob([zip(files)], { type: "application/zip" }), what.zip);
          setDone(`Saved ${what.zip} (${made.length} files) to your downloads.`);
        } else {
          download(made[0].blob, made[0].name);
          setDone(`Saved ${made[0].name} to your downloads.`);
        }
      }
    } catch (err) {
      console.error("export failed", err);
      setError("Couldn't make the image. Try again, or try SVG.");
    }
    setBusy(false);
  }

  const count = what.combined ? 1 : what.files.length;
  return (
    <div className="be-dialog" role="presentation">
      <div className="be-dialog__backdrop" onClick={busy ? undefined : onClose} />
      <form ref={box} className="be-dialog__box be-export" role="dialog" aria-modal="true" aria-labelledby="be-export-title" onSubmit={run}>
        <div className="be-panel-head">
          <h2 className="be-panel-title" id="be-export-title">
            Export an image
          </h2>
          <button className="bv-btn bv-btn--icon bv-btn--ghost" type="button" aria-label="Close" title="Close · Esc" onClick={onClose} disabled={busy}>
            <Icon name="close" />
          </button>
        </div>

        <div className="be-field">
          <span id="be-export-format">Format</span>
          <div className="be-segmented" role="radiogroup" aria-labelledby="be-export-format">
            {[
              ["png", "PNG", "An image with a transparent background"],
              ["svg", "SVG", "A vector image: sharp at any size"],
            ].map(([id, label, title]) => (
              <button key={id} type="button" role="radio" aria-checked={format === id} className="be-segmented__btn" title={title} onClick={() => setFormat(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {format === "png" && (
          <div className="be-field">
            <span id="be-export-size">Size</span>
            <div className="be-segmented" role="radiogroup" aria-labelledby="be-export-size">
              {SIZES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={size === s} className="be-segmented__btn" onClick={() => setSize(s)}>
                  {s} px
                </button>
              ))}
            </div>
          </div>
        )}

        <fieldset className="be-field be-export__versions">
          <legend>
            Versions{" "}
            <button className="be-link-btn" type="button" onClick={() => setTeams(teams.length === VERSIONS.length ? [1] : VERSIONS.map((v) => v.team))}>
              {teams.length === VERSIONS.length ? "Just normal" : "All"}
            </button>
          </legend>
          <div className="be-export__chips">
            {VERSIONS.map((v, i) => {
              const ring = ringOf(v.team);
              const thumb = skinSvg(renderNativePreview, skin, { size: 56, team: v.team, idPrefix: `t${i}` });
              return (
                <label key={v.team} className="be-export__chip" title={v.team === 1 ? "The skin's own colours" : `As bonk.io shows it on the ${v.label.toLowerCase()} team`}>
                  <input type="checkbox" checked={teams.includes(v.team)} onChange={() => toggle(v.team)} />
                  <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(thumb)}`} width="48" height="48" alt="" />
                  <span>
                    {ring != null && <span className="be-export__dot" style={{ background: hex(ring) }} aria-hidden="true" />}
                    {v.label}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {teams.length > 1 && format === "png" && (
          <div className="be-segmented" role="radiogroup" aria-label="How to save several versions">
            <button type="button" role="radio" aria-checked={!together} className="be-segmented__btn" onClick={() => setTogether(false)}>
              Separate files (.zip)
            </button>
            <button type="button" role="radio" aria-checked={together} className="be-segmented__btn" onClick={() => setTogether(true)}>
              Side by side in one image
            </button>
          </div>
        )}

        {hiddenCount > 0 && (
          <p className="be-meta">
            {hiddenCount} hidden shape{hiddenCount > 1 ? "s aren't" : " isn't"} in the image, like in the skin.
          </p>
        )}
        <div className="be-export__status" role="status" aria-live="polite">
          {error && <p className="be-dialog__msg be-dialog__msg--error">{error}</p>}
          {done && <p className="be-dialog__msg be-dialog__msg--ok">{done}</p>}
          {!error && !done && count === 0 && <p className="be-meta">Pick at least one version.</p>}
        </div>

        <div className="be-row be-dialog__actions">
          <button className="bv-btn" type="button" onClick={onClose} disabled={busy}>
            {done ? "Done" : "Cancel"}
          </button>
          <button className="bv-btn bv-btn--primary" type="submit" disabled={busy || count === 0}>
            {busy ? (
              <>
                <span className="be-spinner" aria-hidden="true" /> Making…
              </>
            ) : (
              <>
                <Icon name="download" size={16} /> Download{what.zip ? ` ${what.files.length} files` : ""}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
