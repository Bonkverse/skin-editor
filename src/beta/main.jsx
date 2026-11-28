// The RFC-0005 beta editor. Bonkverse/ui first (tokens, Jost, the shared
// header and components), then the editor's own layout. theme.js is inlined
// into beta.html by vite.config.js so the saved theme applies before paint.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@bonkverse/ui/tokens.css";
import "@bonkverse/ui/base.css";
import "@bonkverse/ui/components.css";
import "@bonkverse/ui/seasons.css";
import "@bonkverse/ui/ui.js";
import "./beta.css";
import BetaEditor from "./BetaEditor.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BetaEditor />
  </StrictMode>
);
