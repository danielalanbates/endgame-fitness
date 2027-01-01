// views-progress.mjs — the Progress page cards for visible progress: weekly recap, estimated 1-rep max chart, weekly sets per muscle
// chart and recent records. The numbers come from progress.mjs, the drawings from charts.mjs.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { icon as I } from "./icons.mjs";
import { ui, T, unit, esc, fmt, plural, render } from "./core.mjs";
import * as PG from "./progress.mjs";
import * as CH from "./charts.mjs";
import * as X from "./tools.mjs";
import * as R from "./game-rules.mjs";

const disp = lb => Math.round(X.toDisplay(lb, unit()) * 10) / 10;
const day = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const longDay = ms => new Date(ms).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** "+12%" / "-5%" / "same" beside a recap number; down is shown plainly, not as a warning (a lighter week can be the plan). */
function delta(p, vs) {
  if (p.pct == null) return p.now > 0 ? `<small class="rc-d new">new</small>` : "";
  if (p.pct === 0) return `<small class="rc-d">same as ${vs}</small>`;
  return `<small class="rc-d ${p.pct > 0 ? "up" : "down"}">${p.pct > 0 ? "+" : "-"}${Math.abs(p.pct)}% vs ${vs}</small>`;
}
/** Which week the recap shows first: early in the week the finished week is the news; later, this week so far. */
export const defaultWeek = (now = Date.now()) => ([1, 2].includes(new Date(now).getDay()) ? "last" : "this");

/** A record in words: "Back Squat 245 lb × 5, est. max up 8 lb" or "… rep record (was 225)". */
export function recordText(r, u = unit()) {
  const w = `${fmt(disp(r.weight))} ${u} × ${r.reps}`;
  return r.kind === "max" ? `${w}, est. max up ${fmt(disp(r.e1rm - r.prev))} ${u} to ${fmt(disp(r.e1rm))}` : `${w}, best for ${r.reps} rep${r.reps === 1 ? "" : "s"} (was ${fmt(disp(r.prev))})`;
}

/** Weekly recap card: this week so far or last week, against the week before. */
export function recapCard(t = T()) {
  const u = unit(), which = ui.recapWeek || defaultWeek();
  const rc = PG.weeklyRecap(t.sessions, { which, unit: u, toUnit: lb => X.toDisplay(lb, u) });
  const vs = which === "this" ? "last wk" : "wk before";
  const tile = (label, p, value) => `<div class="stat rc-tile"><small>${label}</small><b>${value}</b>${delta(p, vs)}</div>`;
  return `<section class="card recap"><div class="row-between"><h3>${I("calendar")} Weekly Recap</h3><div class="seg" role="radiogroup" aria-label="Which week">${[["this", "This week"], ["last", "Last week"]].map(([v, l]) => `<label><input type="radio" name="recapWeek" value="${v}" ${v === which ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></div>
  <p class="caption rc-when">${esc(rc.label)}</p>
  <div class="stats4 rc-tiles">${tile("Workouts", rc.workouts, rc.workouts.now)}${tile("Sets", rc.sets, rc.sets.now)}${tile("Volume", rc.volume, `${fmt(Math.round(X.toDisplay(rc.volume.now, u)))} ${u}`)}${tile("Minutes", rc.minutes, rc.minutes.now)}</div>
  <ul class="rc-lines">${rc.lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
  ${rc.records.length ? `<ul class="list pr-list">${rc.records.slice(0, 5).map(r => `<li><span>${I(r.kind === "max" ? "medal" : "star")}<span><b>${esc(r.name)}</b><small>${esc(recordText(r, u))}</small></span></span><small class="muted">${day(r.at)}</small></li>`).join("")}</ul>` : ""}
  <p class="caption">${which === "this" ? "Compared with the same days last week." : "Monday to Sunday, compared with the week before."}</p></section>`;
}

/** GUI idea 45: each chart says its one main point in a plain sentence, above the chart. */
export const takeaway = text => (text ? `<p class="takeaway">${I("bulb")} <span>${esc(text)}</span></p>` : "");
/** Last workout's volume against the average of the ones before it (values in display units, oldest first). */
export function volumeTakeaway(values = []) {
  if (values.length < 2) return "";
  const last = values[values.length - 1], before = values.slice(0, -1), avg = before.reduce((a, b) => a + b, 0) / before.length;
  if (!(avg > 0)) return "";
  const pct = Math.round(((last - avg) / avg) * 100);
  return Math.abs(pct) < 5 ? "Your last workout's volume was about your usual." : `Your last workout's volume was ${Math.abs(pct)}% ${pct > 0 ? "above" : "below"} your average before it.`;
}
/** One line on a muscle's weekly sets: the last full week against its usual productive range. */
export function muscleTakeaway(group, sets, lm) {
  if (!group || !Number.isFinite(sets)) return "";
  if (!lm) return `${group} got ${plural(sets, "working set")} last week.`;
  const where = sets < lm[0] ? "below its usual range" : sets > lm[2] ? "above its usual range" : "inside its usual range";
  return `${group} got ${plural(sets, "working set")} last week, ${where} of ${lm[0]} to ${lm[2]}.`;
}
/** Estimated 1-rep max chart for one lift, picked from a list. */
export function maxCard(t = T()) {
  const u = unit(), hist = PG.history(t.sessions), choices = PG.liftChoices(t.sessions, { hist });
  if (!choices.length) return `<section class="card"><h3>${I("chart")} Estimated 1-Rep Max</h3><p class="muted">Log the same loaded lift in two workouts (sets of 1 to 12 reps) to see its estimated max over time.</p></section>`;
  const key = choices.some(c => c.key === ui.progLift) ? ui.progLift : choices[0].key;
  const pick = choices.find(c => c.key === key), pts = PG.liftSeries(t.sessions, key, { hist });
  const points = pts.map(p => ({ value: disp(p.e1rm), label: day(p.at), mark: p.pr, tip: `${day(p.at)}: ${fmt(disp(p.weight))} × ${p.reps}, est. ${fmt(disp(p.e1rm))} ${u}${p.pr ? ", record" : ""}`, title: `${longDay(p.at)}: best set ${fmt(disp(p.weight))} ${u} × ${p.reps}, est. max ${fmt(disp(p.e1rm))} ${u}${p.pr ? ", new record" : ""}` }));
  const gain = disp(pick.last) - disp(pick.first);
  return `<section class="card max-card"><div class="row-between"><h3>${I("chart")} Estimated 1-Rep Max</h3><label class="sr-only" for="progLift">Lift</label><select id="progLift" class="ch-pick" data-change="progLift">${choices.map(c => `<option value="${esc(c.key)}" ${c.key === key ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
  ${takeaway(`${pick.name}: ${gain > 0 ? `up ${fmt(Math.round(gain * 10) / 10)} ${u}` : gain < 0 ? `down ${fmt(Math.round(-gain * 10) / 10)} ${u}` : "level"} since ${day(pts[0].at)}, best ${fmt(disp(pick.best))} ${u}.`)}
  <div class="max-head"><div><small>Best</small><b>${fmt(disp(pick.best))} ${u}</b></div><div><small>Since ${day(pts[0].at)}</small><b class="${gain > 0 ? "rc-up" : ""}">${gain > 0 ? "+" : ""}${fmt(Math.round(gain * 10) / 10)} ${u}</b></div><div><small>Sessions</small><b>${pick.exposures}</b></div></div>
  ${CH.lineChart(points, { unit: u, yTitle: `Est. 1-rep max (${u})`, xTitle: pts.length < pick.exposures ? `Workout date (latest ${pts.length})` : "Workout date", aria: `Estimated 1-rep max for ${pick.name} over time`, fromZero: false, markLabel: "new record" })}
  <p class="caption">Estimated from your best set each workout. Rings mark new records. Tap a point for its date and value.</p></section>`;
}

/** Working sets per week for one muscle group, with its usual productive range shaded. */
export function muscleWeeksCard(t = T()) {
  const wk = PG.weeklyMuscleSets(t.sessions, { weeks: 8 });
  if (!wk.groups.length) return `<section class="card"><h3>${I("muscle")} Weekly Sets per Muscle</h3><p class="muted">Finish working sets to see how many each muscle gets per week.</p></section>`;
  const g = wk.groups.includes(ui.progMuscle) ? ui.progMuscle : wk.groups[0], lm = R.VOLUME_LANDMARKS[g];
  const band = lm ? [lm[0], lm[2]] : null, bandLabel = lm ? `Usual productive range: ${lm[0]} to ${lm[2]} sets a week` : "";
  const bars = wk.weeks.map((w, i) => ({ value: w.sets[g] || 0, label: w.label, partial: i === wk.weeks.length - 1, title: `Week of ${w.label}: ${w.sets[g] || 0} working sets${i === wk.weeks.length - 1 ? " so far" : ""}` }));
  return `<section class="card"><div class="row-between"><h3>${I("muscle")} Weekly Sets per Muscle</h3><label class="sr-only" for="progMuscle">Muscle group</label><select id="progMuscle" class="ch-pick" data-change="progMuscle">${wk.groups.map(m => `<option ${m === g ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></div>
  ${takeaway(muscleTakeaway(g, wk.weeks.length > 1 ? wk.weeks[wk.weeks.length - 2].sets[g] || 0 : wk.weeks[0].sets[g] || 0, lm))}
  ${CH.weekBars(bars, { yTitle: "Working sets", xTitle: "Week starting (last 8)", band, bandLabel, aria: `Working sets per week for ${g}` })}
  <p class="caption">${band ? `Shaded: ${esc(bandLabel.toLowerCase())}. ` : ""}The hollow bar is this week so far. Warm-ups, mobility, cardio and conditioning pieces aren't counted.</p></section>`;
}

/** Records set in the last 90 days, newest first. */
export function recentRecordsCard(t = T()) {
  const u = unit(), recs = PG.recentRecords(t.sessions, { days: 90, limit: 8 });
  if (!recs.length) return "";
  return `<section class="card"><h3>${I("medal")} Recent Records</h3><ul class="list pr-list">${recs.map(r => `<li><span>${I(r.kind === "max" ? "medal" : "star")}<span><b>${esc(r.name)}</b><small>${esc(recordText(r, u))}</small></span></span><small class="muted">${day(r.at)}</small></li>`).join("")}</ul>
  <p class="caption">Medal: best estimated max. Star: most weight at that rep count.</p></section>`;
}

/** The records panel on the Session Complete sheet. */
export function summaryRecords(list = []) {
  if (!list?.length) return "";
  const u = unit();
  return `<div class="pr-burst joy-in" style="--d:.35s" role="status"><div class="pr-badge">${I("medal", { size: 30 })}</div><div><b>${list.length === 1 ? "New personal record" : `${list.length} new personal records`}</b><ul>${list.slice(0, 4).map(r => `<li><b>${esc(r.name)}</b> ${esc(recordText(r, u))}</li>`).join("")}${list.length > 4 ? `<li>and ${list.length - 4} more</li>` : ""}</ul></div></div>`;
}

globalThis.__changes ||= {};
globalThis.__changes.progLift = el => { ui.progLift = el.value; render(); };
globalThis.__changes.progMuscle = el => { ui.progMuscle = el.value; render(); };
document.addEventListener?.("change", e => { if (e.target?.name === "recapWeek") { ui.recapWeek = e.target.value; render(); } });
