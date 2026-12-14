// The editor's calls to bonkverse.io's /api/drafts/ (skins/views/drafts.py).
// Kept apart from cloud.js so its rules can be tested without a browser.
import { apiGet, apiPost } from "../api/bonkverse.js";

export const api = {
  list: (onAuth) => apiGet("/api/drafts/", { onAuth }),
  get: (id, onAuth) => apiGet(`/api/drafts/${id}/`, { onAuth }),
  create: (body, onAuth) => apiPost("/api/drafts/", body, { onAuth }),
  save: (id, body, onAuth) => apiPost(`/api/drafts/${id}/`, body, { onAuth }),
  remove: (id, onAuth) => apiPost(`/api/drafts/${id}/delete/`, new URLSearchParams(), { onAuth }),
  versions: (id, onAuth) => apiGet(`/api/drafts/${id}/versions/`, { onAuth }),
  version: (id, n, onAuth) => apiGet(`/api/drafts/${id}/versions/${n}/`, { onAuth }),
  nameVersion: (id, n, label, onAuth) => apiPost(`/api/drafts/${id}/versions/${n}/`, new URLSearchParams({ label }), { onAuth }),
  published: (onAuth) => apiGet("/api/my-skins/", { onAuth }),
};

// The editor settings that follow the account (skins/views/editor_settings.py).
export const settingsApi = {
  get: () => apiGet("/api/editor-settings/"),
  saveRecent: (colours) => apiPost("/api/editor-settings/", new URLSearchParams({ recent_colours: JSON.stringify(colours) })),
};
