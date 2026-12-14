// The browser's EyeDropper (Chrome, Edge; not Firefox or Safari yet):
// picks a colour from anywhere on screen. Owner (2026-12-13): where it's
// missing, the button is greyed out with this reason.
export const EYEDROPPER_UNSUPPORTED = "Your browser can't pick colours from the screen. Try Chrome or Edge.";

export function eyedropperSupported() {
  return typeof window !== "undefined" && typeof window.EyeDropper === "function";
}
