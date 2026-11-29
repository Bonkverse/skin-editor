// The editor's toolbar: the skin's name, whether it's saved, undo/redo, and
// getting the skin out.
// Wear and Publish come to the beta in phase 2 (RFC-0005); until then they
// open the skin in the current editor, which has both.
import { toast } from "../utils/toast";
import Icon from "./Icon.jsx";

// The current editor: editor.bonkverse.io from the beta's own address,
// otherwise this host's / (local dev, or /beta.html before DNS).
function currentEditorUrl(code) {
  const base = location.hostname.startsWith("beta.") ? "https://editor.bonkverse.io/" : "/";
  return `${base}?skin=${code}`;
}

async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied`, { type: "success", duration: 1800 });
  } catch {
    toast(`Couldn't copy the ${what.toLowerCase()}`, { type: "error", duration: 3000 });
  }
}

function SaveStatus({ saved }) {
  if (!saved) return null;
  if (!saved.ok) {
    return (
      <span className="be-save be-save--failed" role="status" title="Private browsing, or storage is full or turned off. Copy the code or link to keep your work.">
        Not saved: this browser blocks saving
      </span>
    );
  }
  const time = new Date(saved.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return (
    <span className="be-save" role="status" title={`Saved at ${time}. Comes back when you open the beta again in this browser.`}>
      Saved in this browser
    </span>
  );
}

export default function Toolbar({ shapes, bonk, skinName, report, saved }) {
  const empty = shapes.shapes.length === 0;
  const issues = report && !report.ok;

  function openInCurrentEditor() {
    window.open(currentEditorUrl(bonk.buildSkinCode()), "_blank", "noopener");
  }

  return (
    <div className="be-toolbar" role="toolbar" aria-label="Skin">
      <label className="be-name">
        <span className="bv-visually-hidden">Skin name</span>
        <input
          className="be-name__input"
          value={skinName.name}
          maxLength={40}
          onChange={(e) => skinName.setName(e.target.value)}
        />
      </label>
      <span className="be-badge">Beta</span>
      <SaveStatus saved={saved} />

      <span className="be-divider" aria-hidden="true"></span>
      <button className="bv-btn bv-btn--icon" type="button" aria-label="Undo (Ctrl+Z)" title="Undo · Ctrl+Z" onClick={shapes.undo}>
        <Icon name="undo" />
      </button>
      <button className="bv-btn bv-btn--icon" type="button" aria-label="Redo (Ctrl+Shift+Z)" title="Redo · Ctrl+Shift+Z" onClick={shapes.redo}>
        <Icon name="redo" />
      </button>

      <div className="be-toolbar__end">
        {issues && (
          <span className="be-warn" role="status">
            Some shapes will change in bonk.io (see Layers)
          </span>
        )}
        <button className="bv-btn" type="button" disabled={empty} onClick={() => copy(decodeURIComponent(bonk.buildSkinCode()), "Skin code")}>
          Copy code
        </button>
        <button
          className="bv-btn"
          type="button"
          disabled={empty}
          onClick={() => copy(`https://editor.bonkverse.io/?skin=${bonk.buildSkinCode()}`, "Link")}
          title="A link that opens this skin in the Bonkverse skin editor"
        >
          Copy link
        </button>
        <button
          className="bv-btn"
          type="button"
          disabled={empty}
          onClick={openInCurrentEditor}
          title="Wear comes to the beta soon. For now this opens the skin in the current editor, which can wear it."
        >
          Wear <Icon name="external" size={16} />
        </button>
        <button
          className="bv-btn bv-btn--primary"
          type="button"
          disabled={empty}
          onClick={openInCurrentEditor}
          title="Publish comes to the beta soon. For now this opens the skin in the current editor, which can publish it."
        >
          Publish <Icon name="external" size={16} />
        </button>
      </div>
    </div>
  );
}
