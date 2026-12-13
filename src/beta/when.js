// "When" in words people use, for the Skins page and version history.

const MIN = 60_000;
const DAY = 86_400_000;

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** "Just now", "5 min ago", "3:42 PM", "Yesterday", "Dec 3", "Dec 3, 2025". */
export function ago(date, now = new Date()) {
  const d = new Date(date);
  const diff = now - d;
  if (diff < MIN) return "Just now";
  if (diff < 60 * MIN) return `${Math.floor(diff / MIN)} min ago`;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY);
  if (days === 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

/** The heading a version goes under: "Today", "Yesterday", "Friday", "December 3". */
export function dayHeading(date, now = new Date()) {
  const d = new Date(date);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / DAY);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { month: "long", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

/** "3:42 PM". */
export function clock(date) {
  return new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
