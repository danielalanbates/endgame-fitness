// rolling.mjs — where a "days on / days off" player is in their cycle, worked out from what they have done, not from the calendar.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Pure logic, no screens. Why it exists (7.29.0): the old rule counted days from a start date, so
//  - a rebuild (every release that changes the generator rebuilds saved programs) moved the start date to today and the cycle
//    jumped back to Day 1, telling a player who had finished Days 1 and 2 to do Day 1 again;
//  - a day that was missed simply vanished from the cycle;
//  - "done" marks looked only at today or at a calendar week, which means nothing in a 5-day cycle.
// Now the next workout is the day after the last one done (or skipped). Rest days (the "off" days) come after the last training
// day of a cycle. A missed day waits for the player: nothing in the program is silently dropped. Weekly programs (fixed weekdays)
// are not touched by any of this.
export const DAY = 864e5;
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const dayNo = w => { const m = /^Day (\d+)/i.exec(String(w?.dayOfWeek || "")); return m ? Number(m[1]) : null; };

/** The main session of each training day, in order: [{ k, w }]. Null when the schedule is not a clean Day 1..N list. */
export function mainDays(t) {
  const out = [], seen = new Set();
  for (const w of t?.schedule || []) {
    const k = dayNo(w);
    if (!k || seen.has(k) || t.customProgram?.days?.[w.dayIndex]?.session) continue; // second sessions of a day never move the cycle
    seen.add(k); out.push({ k, w });
  }
  out.sort((a, b) => a.k - b.k);
  const on = Number(t?.cycleDaysOn);
  return out.length && on >= 1 && out.length === on && out.every((m, i) => m.k === i + 1) ? out : null;
}

/** A workout name without the note in brackets at its end: "Upper Body A (Push/Pull Superset)" → "Upper Body A". */
export const baseLabel = name => String(name ?? "").replace(/\s*\([^()]*\)\s*$/, "").trim().toLowerCase();
/**
 * True when a saved workout name is the same program day as a schedule label. A rebuild can change the note in brackets
 * (7.33.0 dropped "(Push/Pull Superset)" when a hurt elbow took the superset out) without it being another day.
 */
export const sameWorkout = (saved, label) => !!saved && !!label && (saved === label || baseLabel(saved) === baseLabel(label));

/**
 * Which training day (1..N) a finished session was, in this order:
 *  1. the day number saved with it (7.29.0 on, and stamped on older sessions before every rebuild: stampDays);
 *  2. its exact name, then its name without the note in brackets (several days with one name: the saved schedule index picks);
 *  3. the saved schedule index, when that entry is still a main day whose name starts with the same word (so an old
 *     "Before bed · Breathing" session never lands on a strength day that happens to share its index).
 * Rebuilds rename days, and before 7.38.0 a renamed day dropped out of the cycle: Daniel's Day 3 did on 2026-12-16.
 */
export function dayOfSession(s, mains) {
  if (Number.isInteger(s?.rollDay) && mains.some(m => m.k === s.rollDay)) return s.rollDay; // survives a rebuild that renames the days
  for (const match of [m => m.w.workoutType === s?.programName, m => sameWorkout(s?.programName, m.w.workoutType)]) {
    const same = mains.filter(match);
    if (same.length === 1) return same[0].k;
    if (same.length > 1) return Number.isInteger(s?.dayIndex) ? same.find(m => m.w.dayIndex === s.dayIndex)?.k ?? null : null;
  }
  if (Number.isInteger(s?.dayIndex)) {
    const m = mains.find(x => x.w.dayIndex === s.dayIndex), first = v => baseLabel(v).split(/[\s·:]+/)[0];
    if (m && first(s.programName) && first(s.programName) === first(m.w.workoutType)) return m.k;
  }
  return null;
}

/** A finished session counts for a scheduled day when the names match, or when it carries that
 * day's schedule index (a manual workout stamped at finish). Pure: the Workouts page predicate. */
export function matchesScheduledDay(s, label, dayIndex, todayStr) {
  if (!s || new Date(s.date).toDateString() !== todayStr) return false;
  if (sameWorkout(s.programName, label)) return true;
  const di = Number.isInteger(s.dayIndex) ? s.dayIndex : null;
  return di !== null && Number.isInteger(dayIndex) && di === dayIndex;
}

/** Which scheduled day a manual workout belongs to: today's open day when it is still unfinished.
 * Rolling programs use the cycle day; weekly programs use today's weekday entry. Null when there
 * is nothing scheduled (rest day) or nothing unfinished. Manual sessions stamped with the returned
 * markers show the day done. */
export function manualDayTag(t, now = Date.now()) {
  if (!t || !Array.isArray(t.schedule)) return null;
  const todayStr = new Date(now).toDateString();
  const r = rollingState(t, now);
  if (r) {
    if (r.rest || !r.entry || !Number.isInteger(r.k)) return null;
    const di = r.entry.dayIndex;
    return { dayIndex: Number.isInteger(di) ? di : null, rollDay: r.k };
  }
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayName = days[new Date(now).getDay()];
  const wdOf = w => String(w.weekday || w.dayOfWeek || "").split("·")[0].trim();
  const doneIdx = new Set((t.sessions || []).filter(s => s && new Date(s.date).toDateString() === todayStr && Number.isInteger(s.dayIndex)).map(s => s.dayIndex));
  for (const w of t.schedule) {
    if (!w || !Number.isInteger(w.dayIndex) || wdOf(w) !== todayName) continue;
    if (doneIdx.has(w.dayIndex)) continue;
    return { dayIndex: w.dayIndex, rollDay: null };
  }
  return null;
}

/**
 * Writes the day number (rollDay) onto every finished session that does not have one yet, read against the schedule the
 * player has now. Run it BEFORE a rebuild replaces the schedule (program-model.mjs installProgram) and on every launch,
 * so a later rebuild that renames or reorders the days can never take a finished day out of the cycle.
 * Returns how many sessions were stamped (the caller saves). Weekly programs are left alone.
 */
export function stampDays(t) {
  if (t?.scheduleMode !== "rolling") return 0;
  const mains = mainDays(t); if (!mains) return 0;
  let n = 0;
  for (const s of t.sessions || []) {
    if (!s || Number.isInteger(s.rollDay)) continue;
    const k = dayOfSession(s, mains);
    if (k) { s.rollDay = k; n++; }
  }
  return n;
}

/**
 * Today's place in the cycle, or null when the player is not on a rolling program (or the schedule cannot be read that way).
 *   { on, off, next, k, rest, trainedToday, missed, lapDone, lapStartMs, last, openFrom, entry }
 *   k: the day to train today (the one done today, if one was) · rest: today is an off day · next: the day after the last one done
 *   missed: whole days the next day has been waiting · lapDone: Set of day numbers finished in the current cycle
 *   lapStartMs: when this cycle began (what the Program page checks "done" against) · entry: the schedule entry for k · nextEntry: for next
 *   cycleDone: the last day of the cycle is done and the next cycle opens on openFrom (nextEntry is then the next cycle's Day 1)
 */
export function rollingState(t, now = Date.now()) {
  if (t?.scheduleMode !== "rolling") return null;
  const mains = mainDays(t); if (!mains) return null;
  const on = mains.length, off = Math.max(0, Number(t.cycleDaysOff) || 0), today = dayStart(now);
  const events = [];
  for (const s of t.sessions || []) {
    const k = dayOfSession(s, mains), at = new Date(s?.date).getTime();
    if (k && Number.isFinite(at) && at <= now + DAY) events.push({ at, k });
  }
  for (const x of t.rollSkips || []) if (mains.some(m => m.k === x.k) && Number.isFinite(x.at)) events.push({ at: x.at, k: x.k, skipped: true });
  events.sort((a, b) => a.at - b.at);

  let next = 1, openFrom = dayStart(t.rollingStartDay ?? now), lap = new Set(), lapStartMs = null, finished = false, last = null;
  for (const e of events) {
    const day = dayStart(e.at);
    if (finished) { lap = new Set(); lapStartMs = null; finished = false; } // the first day after a finished cycle starts a new one
    if (lapStartMs == null) lapStartMs = day;
    if (!e.skipped) lap.add(e.k); // a skipped day is passed over, never ticked
    last = { k: e.k, day, skipped: !!e.skipped };
    if (e.k >= on) { finished = true; next = 1; openFrom = e.skipped ? day : day + (off + 1) * DAY; }
    else { next = e.k + 1; openFrom = e.skipped ? day : day + DAY; }
  }
  if (finished && today >= openFrom) { lap = new Set(); lapStartMs = null; } // rest is over: a fresh cycle, nothing ticked yet

  const trainedToday = !!last && !last.skipped && last.day === today;
  const rest = !trainedToday && today < openFrom;
  const k = trainedToday ? last.k : rest ? null : next;
  const missed = !trainedToday && !rest && last ? Math.max(0, Math.round((today - openFrom) / DAY)) : 0;
  // cycleDone: every day of this cycle is behind the player and the next cycle has not opened yet (the rest days after Day N).
  // The ticks in lapDone belong to the cycle just finished: the Workouts page must not show the next cycle's Day 1 as done.
  const cycleDone = finished && today < openFrom;
  return { on, off, next, k, rest, trainedToday, missed, lapDone: lap, lapStartMs: lapStartMs ?? today, last, openFrom, cycleDone,
    entry: k ? mains.find(m => m.k === k).w : null, nextEntry: mains.find(m => m.k === next).w };
}

/** Skip a day: the cycle moves on to the day after it, today. Returns the day number skipped, or null. */
export function skipDay(t, now = Date.now()) {
  const r = rollingState(t, now); if (!r || r.rest || r.trainedToday || !r.k) return null;
  (t.rollSkips ||= []).push({ k: r.k, at: now });
  if (t.rollSkips.length > 40) t.rollSkips.splice(0, t.rollSkips.length - 40);
  return r.k;
}

/** True for a day's main session (not a second session of the same day). */
export const isMainEntry = (t, w) => !!w && !t?.customProgram?.days?.[w.dayIndex]?.session;
/** The "Day k" number of a main schedule entry, or null. */
export const dayNumberOf = (t, w) => (isMainEntry(t, w) ? dayNo(w) : null);

/** The day a schedule entry belongs to: "Day 2", "Monday" (older saves write "Monday · afternoon" for a second session). */
export const dayKeyOf = w => String(w?.dayOfWeek || "").split("·")[0].trim();
/**
 * The schedule grouped by training day, in schedule order: [{ key, w, entries: [{ w, idx }] }]. `idx` is the entry's place in
 * `t.schedule`; `w` is the day's main session. A day's sessions sit next to each other in the schedule (the generator puts a
 * day's extra sessions right after its main one), so neighbours with the same day label, or a second session, join the day.
 * Daniel (2026-12-16): "under workouts, i want all of a day's sessions to be combined under 'day x'. i don't want different
 * headers for each session." The Workouts page browses these groups, one header and one day pill per day.
 */
export function dayGroups(t) {
  const out = [];
  (t?.schedule || []).forEach((w, idx) => {
    const key = dayKeyOf(w), last = out[out.length - 1];
    const second = !!t?.customProgram?.days?.[w?.dayIndex]?.session;
    if (last && ((key && key === last.key) || (second && (!key || !last.key)))) last.entries.push({ w, idx });
    else out.push({ key, w, entries: [{ w, idx }] });
  });
  for (const g of out) g.w = (g.entries.find(e => isMainEntry(t, e.w)) || g.entries[0]).w;
  return out;
}
/** Which day group holds schedule entry `idx` (a place in `t.schedule`); -1 when none does. */
export const groupIndexOf = (groups, idx) => (groups || []).findIndex(g => g.entries.some(e => e.idx === idx));

// ---- Browsing microcycles on the Workouts page (7.47.0) ----
// Daniel (2026-12-16): "the workouts tab only shows 1 microcycle at a time. i can't go on to the next micro cycle". The page showed the
// schedule's days once (◀ ▶ wrapped from the last day back to Day 1 of the same cycle), always planned for today's mesocycle week.
// Now ui.browseCycle says which microcycle the page shows: 0 is the current one, 1 the next, and so on. A future cycle's days are
// planned for the mesocycle week they will most likely fall in (cycleDayMs), so the loads, sets and deloads of later weeks show.
// One microcycle is one pass through the schedule: the days on plus the days off for a days-on / days-off program, a calendar
// week (or the weeks the schedule spans, "Wk 2 · Monday") for a weekly one.
const mondayOf = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
export const CYCLES_AHEAD_MIN = 4, CYCLES_AHEAD_MAX = 12;

/** Days in one microcycle. */
export function cycleDays(t) {
  if (t?.scheduleMode === "rolling") return Math.max(1, (Number(t.cycleDaysOn) || 0) + Math.max(0, Number(t.cycleDaysOff) || 0)) || 7;
  const weeks = Math.max(1, ...(t?.schedule || []).map(w => Number(/Wk (\d+)/i.exec(String(w?.dayOfWeek || ""))?.[1]) || 1));
  return 7 * weeks;
}
/** How many microcycles ahead the page lets the player look: to the end of one mesocycle (at least 4, at most 12). */
export function cyclesAhead(t) {
  const weeks = t?.customProgram?.meso?.weeks?.length || 0;
  return Math.min(CYCLES_AHEAD_MAX, Math.max(CYCLES_AHEAD_MIN, Math.ceil((weeks * 7) / cycleDays(t))));
}
/**
 * The microcycle the page opens on. After the last day of a days-on / days-off cycle (its rest days), the next workout is the next
 * cycle's Day 1, so the page opens on the next cycle: the cycle just finished keeps its ticks, the next one starts clean.
 */
export const defaultCycle = (t, now = Date.now()) => (rollingState(t, now)?.cycleDone ? 1 : 0);
/** First day (local midnight) of microcycle `c` ahead (c ≥ 1); null for the current one, which runs on today's dates. */
export function cycleStartMs(t, c, now = Date.now()) {
  if (!(c >= 1)) return null;
  const L = cycleDays(t), r = rollingState(t, now), today = dayStart(now);
  if (r) {
    // The next cycle opens after the days still to train in this one and the rest days (a missed day waits, so it pushes it later).
    const next = r.cycleDone ? r.openFrom
      : Math.max(dayStart(r.lapStartMs) + L * DAY, today + (r.on - r.lapDone.size + r.off + (r.trainedToday ? 1 : 0)) * DAY);
    return dayStart(next + (c - 1) * L * DAY + 12 * 36e5); // + 12 h, then back to midnight: a clock change never moves the day
  }
  return mondayOf(mondayOf(now) + c * L * DAY + 12 * 36e5);
}
/** The date to plan day page `idx` of microcycle `c` for (today for the current cycle). */
export function cycleDayMs(t, c, idx, now = Date.now()) {
  const start = cycleStartMs(t, c, now);
  if (start == null) return now;
  if (t?.scheduleMode === "rolling") return dayStart(start + Math.max(0, idx) * DAY + 12 * 36e5);
  return start; // a weekly program's whole week sits in one mesocycle week
}
/** ◀ ▶ one day: past the last day into the next microcycle's first, before the first into the previous one's last. */
export function stepDay(pos, d, pages, maxAhead) {
  let cycle = Math.max(0, pos?.cycle || 0), idx = (pos?.idx || 0) + d;
  const n = Math.max(1, pages);
  if (idx >= n) { if (cycle < maxAhead) { cycle++; idx = 0; } else idx = n - 1; }
  else if (idx < 0) { if (cycle > 0) { cycle--; idx = n - 1; } else idx = 0; }
  return { cycle, idx };
}
/** "This microcycle", "Next microcycle", "3 microcycles ahead". */
export const cycleLabel = c => (c <= 0 ? "This microcycle" : c === 1 ? "Next microcycle" : `${c} microcycles ahead`);
