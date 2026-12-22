// cardio-log.mjs — distance, pace and average heart rate on cardio sets (7.61.0). Pure, no DOM.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
//
// Daniel (Dec 17 2026) picked "real cardio logging: distance, pace and heart rate, not just minutes, so Home shows real numbers".
// A cardio set keeps its time in durationSecs, as before, and may now carry:
//   distanceM  metres (typed in miles when weights are in lb, kilometres when in kg)
//   avgHr      average heart rate, whole beats per minute (optional)
// Pace is never stored: it is worked out from distance and time, in the form each activity uses
// (running and walking: time per mile or km; bikes: speed; rowers and ski ergs: time per 500 m; swimming: time per 100 m).
// Sets saved before 7.61.0 have neither field and read exactly as before.
import { isCardioExercise, isCardioSession, fmtDistance, fmtMinutes } from "./tools.mjs";

export const M_PER_MI = 1609.344;
const MAX_M = 500_000; // 500 km: anything beyond is a typo
const HR_MIN = 30, HR_MAX = 240;
const done = x => x && x.completed !== false;

/** "mi" for lb players, "km" for kg players. */
export const distUnit = unit => unit === "kg" ? "km" : "mi";

/** Does this exercise log distance and heart rate? Timed cardio, intervals or walks (not warm-ups, Tabatas or metcons). */
export function logsDistance(e) {
  if (!e || e.tracking !== "timed" || e.kind === "metcon" || e.protocol === "tabata") return false;
  if (/^(warm-?up|skill)\b/i.test(e.name || "")) return false;
  return isCardioExercise(e);
}
/** The one variable a cardio block is logged by: time is always timed, and the player picks one of these to type.
 *  Stored on the exercise (e.metric) so the back end reads the same signal every session. */
export const CARDIO_METRICS = [["distance", "Distance"], ["steps", "Steps"], ["calories", "Calories"], ["hr", "Avg heart rate"]];
export const metricOf = e => e?.metric || (logsDistance(e) ? "distance" : "hr");
export const metricLabel = m => (CARDIO_METRICS.find(x => x[0] === m) || ["", ""])[1];
/** Typed step/calorie counts. Blank → null (clears it); anything else that is not a plain number → undefined (leave as is). */
export function cleanCount(text, max) {
  const t = String(text ?? "").trim().replace(/,/g, "");
  if (!t) return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  const v = Math.round(Number(t));
  return !Number.isFinite(v) || v < 0 || v > max ? undefined : v;
}

/** Typed distance → metres. Accepts "3.1", "3,1", "5k", "5 km", "2 mi", "800 m". Blank → null (clears it); nonsense → undefined (leave as is). */
export function toMeters(text, unit) {
  let s = String(text ?? "").trim().toLowerCase();
  if (!s) return null;
  // "1,500 m" is fifteen hundred metres; "3,1" and "1,500 km" keep the comma as a decimal point.
  s = /^\d{1,3}(,\d{3})+\s*(m|meters?|metres?)$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  const m = s.match(/^(\d+(?:\.\d+)?|\.\d+)\s*(km|k|mi|miles?|m|meters?|metres?)?$/);
  if (!m) return undefined;
  const n = Number(m[1]);
  // A bare 400 or more is a track or rower distance in metres: nobody logs 1500 miles.
  const per = !m[2] && n >= 400 && Number.isInteger(n) ? 1 : m[2] === "km" || m[2] === "k" ? 1000 : /^mi/.test(m[2] || "") ? M_PER_MI : m[2] && /^m/.test(m[2]) ? 1 : unit === "kg" ? 1000 : M_PER_MI;
  const meters = Math.round(n * per * 10) / 10;
  if (!(meters > 0)) return null;
  return meters > MAX_M ? undefined : meters;
}

/** Metres → the number shown in the distance box ("3.1", "5", "0.25"); "" when there is none. */
export function distanceValue(meters, unit) {
  const m = Number(meters) || 0;
  if (!(m > 0)) return "";
  const v = unit === "kg" ? m / 1000 : m / M_PER_MI;
  return String(Math.round(v * 100) / 100);
}

/** Typed heart rate → whole bpm between 30 and 240, or null (blank or out of range). */
export function cleanHr(text) {
  const n = Math.round(Number(String(text ?? "").trim()));
  return Number.isFinite(n) && n >= HR_MIN && n <= HR_MAX ? n : null;
}

/** How pace reads for this activity: "pace" (per mi/km), "speed" (mph, km/h), "split500" (per 500 m), "per100" (per 100 m). */
export function paceKind(e) {
  const n = String(e?.name || "");
  if (/\b(swim|swimming|pool)\b/i.test(n)) return "per100";
  if (/\b(row|rower|rowing|erg|ski)\b/i.test(n)) return "split500";
  if (/\b(bike|cycle|cycling|ride|riding|spin|airdyne|assault)\b/i.test(n)) return "speed";
  return "pace";
}

const clock = secs => {
  const t = Math.round(secs);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
};

/** Pace or speed text from metres and seconds, or "" when either is missing. */
export function paceText(meters, secs, unit, kind = "pace") {
  const m = Number(meters) || 0, t = Number(secs) || 0;
  if (!(m > 0) || !(t > 0)) return "";
  if (kind === "speed") {
    const v = unit === "kg" ? (m / 1000) / (t / 3600) : (m / M_PER_MI) / (t / 3600);
    return `${Math.round(v * 10) / 10} ${unit === "kg" ? "km/h" : "mph"}`;
  }
  if (kind === "split500") return `${clock(t / (m / 500))} /500 m`;
  if (kind === "per100") return `${clock(t / (m / 100))} /100 m`;
  const per = unit === "kg" ? 1000 : M_PER_MI;
  return `${clock(t / (m / per))} /${distUnit(unit)}`;
}

/** Totals for one exercise's finished sets: { secs, meters, paceMeters, paceSecs, hr }.
 *  Pace uses only sets that have both a distance and a time; heart rate is weighted by each set's time. */
export function exerciseTotals(e) {
  let secs = 0, meters = 0, paceMeters = 0, paceSecs = 0, hrSum = 0, hrW = 0, steps = 0, calories = 0;
  for (const x of (e?.sets || []).filter(done)) {
    const t = Number(x.durationSecs) || 0, d = Number(x.distanceM) || 0, hr = Number(x.avgHr) || 0;
    secs += t; meters += d; steps += Number(x.steps) || 0; calories += Number(x.calories) || 0;
    if (d > 0 && t > 0) { paceMeters += d; paceSecs += t; }
    if (hr > 0) { const w = t > 0 ? t : 1; hrSum += hr * w; hrW += w; }
  }
  return { secs, meters, paceMeters, paceSecs, hr: hrW ? Math.round(hrSum / hrW) : null, steps, calories };
}

/** One line under a cardio exercise's sets: "3.1 mi in 35:00 · 11:17 /mi · avg 142 bpm". "" when nothing extra was logged. */
export function exerciseSummary(e, unit) {
  const t = exerciseTotals(e);
  if (!(t.meters > 0) && !t.hr && !(t.steps > 0) && !(t.calories > 0)) return "";
  const parts = [];
  if (t.meters > 0) parts.push(t.secs > 0 ? `${fmtDistance(t.meters, unit)} in ${clock(t.secs)}` : fmtDistance(t.meters, unit));
  const p = paceText(t.paceMeters, t.paceSecs, unit, paceKind(e));
  if (p) parts.push(p);
  if (t.steps > 0) parts.push(`${t.steps.toLocaleString("en-US")} steps`);
  if (t.calories > 0) parts.push(`${t.calories.toLocaleString("en-US")} kcal`);
  if (t.hr) parts.push(`avg ${t.hr} bpm`);
  return parts.join(" · ");
}

/** One finished set in history: "35:00 · 3.1 mi · 11:17 /mi · 142 bpm" (just "35:00" for sets without the new fields). */
export function setLine(x, e, unit) {
  const t = Number(x?.durationSecs) || 0, d = Number(x?.distanceM) || 0, hr = Number(x?.avgHr) || 0;
  const parts = [clock(t)];
  if (d > 0) parts.push(fmtDistance(d, unit));
  const p = paceText(d, t, unit, paceKind(e));
  if (p) parts.push(p);
  if (Number(x?.steps) > 0) parts.push(`${Number(x.steps).toLocaleString("en-US")} steps`);
  if (Number(x?.calories) > 0) parts.push(`${Number(x.calories).toLocaleString("en-US")} kcal`);
  if (hr > 0) parts.push(`${hr} bpm`);
  return parts.join(" · ");
}

/** The PREVIOUS column on the workout screen: "35:00 · 3.1". */
export function prevLine(x, unit) {
  if (!x) return "—";
  const t = clock(Number(x.durationSecs) || 0), d = distanceValue(x.distanceM, unit);
  if (d) return `${t} · ${d}`;
  if (Number(x.steps) > 0) return `${t} · ${Number(x.steps).toLocaleString("en-US")} st`;
  if (Number(x.calories) > 0) return `${t} · ${Number(x.calories).toLocaleString("en-US")} kcal`;
  return t;
}

/** A whole session's cardio: { secs, meters, pace, hr, steps, calories }. Pace only when all the distance came from one kind of activity. */
export function sessionCardio(s, unit) {
  let secs = 0, meters = 0, pm = 0, ps = 0, hrSum = 0, hrW = 0, steps = 0, calories = 0;
  const kinds = new Set();
  for (const e of s?.exercises || []) {
    if (!isCardioExercise(e)) continue;
    const t = exerciseTotals(e);
    secs += t.secs; meters += t.meters; pm += t.paceMeters; ps += t.paceSecs; steps += t.steps; calories += t.calories;
    if (t.paceMeters > 0) kinds.add(paceKind(e));
    if (t.hr) { const w = t.secs > 0 ? t.secs : 1; hrSum += t.hr * w; hrW += w; }
  }
  const pace = kinds.size === 1 ? paceText(pm, ps, unit, [...kinds][0]) : "";
  return { secs, meters, pace, hr: hrW ? Math.round(hrSum / hrW) : null, steps, calories };
}

/** The small line under a cardio session's headline on Home: "35 min · 11:17 /mi · 142 bpm".
*  "" for strength sessions (a cool-down does not count) and when the session logged no distance or heart rate (the caller then shows its sets and exercises, as before). */
export function sessionDetail(s, unit) {
  if (!isCardioSession(s)) return "";
  const c = sessionCardio(s, unit);
  if (!(c.meters > 0) && !c.hr) return "";
  return [c.meters > 0 && c.secs > 0 ? fmtMinutes(c.secs) : "", c.pace, c.hr ? `${c.hr} bpm` : ""].filter(Boolean).join(" · ");
}
