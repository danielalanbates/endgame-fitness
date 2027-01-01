// friend-row.mjs — one friend on the Friends pane (GUI idea 44): a drawn badge with their first letter, their level and
// week, when they last trained, and a green ring round the badge when that was today. No pictures: nothing a friend
// uploads is shown to other players.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org

const sameDay = (a, b) => { const x = new Date(a), y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate(); };

/** True when the friend's last finished workout was on today's date (the viewer's own calendar day). */
export function trainedToday(lastAt, now = Date.now()) {
  const t = Number(lastAt);
  return Number.isFinite(t) && t > 0 && t <= now + 60000 && sameDay(t, now);
}

/** "Trained 2 h ago", "Trained yesterday", "Last workout 9 days ago". Empty when the service gave no date. */
export function lastWorkoutText(lastAt, now = Date.now()) {
  const t = Number(lastAt);
  if (!Number.isFinite(t) || t <= 0 || t > now + 60000) return "";
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (trainedToday(t, now)) return mins < 60 ? "Trained just now" : `Trained ${Math.round(mins / 60)} h ago`;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (sameDay(t, y)) return "Trained yesterday";
  const days = Math.max(2, Math.round((now - t) / 864e5));
  return days > 60 ? "No workout in 2 months" : `Last workout ${days} days ago`;
}

/** The letter on a friend's badge: the first letter or digit of their name, or a dot. */
export function monogram(name) {
  const m = String(name || "").trim().match(/[\p{L}\p{N}]/u);
  return m ? m[0].toUpperCase() : "•";
}

/** One of six badge colours, fixed for a friend by their id so it doesn't change between visits. */
export function hueOf(id) {
  let h = 0;
  for (const c of String(id || "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h % 6;
}
