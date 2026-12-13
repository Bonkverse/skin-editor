// src/utils/toast.js
// Lightweight toast system. Works from anywhere — React components,
// canvas hooks, keyboard handlers — no React context needed.
//
// Usage:
//   import { toast } from "./toast";
//   toast("Shape pasted!");
//   toast("Overlay mode on", { type: "info", duration: 1800 });
//   toast("Deleted 3 shapes", { type: "warn" });

const listeners = new Set();

/**
 * Fire a toast notification.
 * @param {string} message
 * @param {{ type?: "default"|"info"|"warn"|"success"|"error", duration?: number,
 *           action?: { label: string, run: () => void } }} opts
 *   action: a button in the toast (e.g. Undo); a toast with one stays longer.
 */
export function toast(message, opts = {}) {
  const { type = "default", action = null } = opts;
  const duration = opts.duration ?? (action ? 6000 : 2000);
  listeners.forEach(fn => fn({ message, type, duration, action, id: Date.now() + Math.random() }));
}

export function subscribeToasts(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}