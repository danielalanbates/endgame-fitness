// views-landing.mjs — the home page for people without an account (signed out, no player on this device).
// It sells one idea: name the goal, and the program, food targets and game layer follow from it. The "first week"
// preview is not a mock-up: it runs the same generator the app uses, in the browser. Styles: landing.css.
// 7.88.0: picking a goal anywhere on the page starts programming it (setup opens with the goal already chosen).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import { actions, esc, note, persist, render, store, ui } from "./core.mjs";
import { icon as I, iconizeHtml } from "./icons.mjs";
import { NOT_A_PRO } from "./waiver.mjs";
import * as PG from "./program-generator.mjs";
import * as PM from "./program-model.mjs";
import * as GL from "./goals.mjs";
import { GOAL_TREE } from "./goal-catalog.mjs";
import * as L from "./local-game.mjs";
import { demoSvg } from "./exercise-demos.mjs";
import { dragonSprite, ACTIVITIES as DRAGON_ACTIVITIES } from "./dragon-sprites.mjs";
import { thinking, thinkingHtml, STEPS as THINK, THINK_MS } from "./thinking.mjs";
import * as S from "./share.mjs";

export const PLAN_KEY = "ef-landing-plan";
export const PLACEHOLDER = "Player"; // the hero "Start" makes; setup asks for the real name
export const EXERCISE_COUNT = 876; // exercise_library.json; tests/landing.test.mjs keeps it true
const SOURCE_URL = "https://github.com/danielalanbates/endgame-fitness";

export const DAY_CHOICES = [2, 3, 4, 5, 6];
export const MINUTE_CHOICES = [[30, "30 min"], [45, "45 min"], [60, "60 min"], [90, "90 min"], [0, "No limit"]];
export const GEAR_CHOICES = [["Full Gym", "Full gym"], ["Home Gym", "Home gym"], ["Minimal", "A few weights"], ["Bodyweight", "Bodyweight"]];

/** The goals offered as one tap in the hero: the common reasons people start, in their words. */
export const QUICK_GOALS = [
  ["build-muscle", "Build muscle"], ["general-strength", "Get strong"], ["fat-loss", "Lose fat"], ["restart", "Get back in shape"],
  ["run-5k", "Run a 5K"], ["marathon", "Run a marathon"], ["healthy-aging", "Age well"], ["firefighter", "Pass the fire test"],
];
/** Words people search for that the goal names don't contain. */
const SYNONYMS = {
  "fat-loss": "weight loss lose weight slim cut", "build-muscle": "gain muscle bulk hypertrophy size", "general-strength": "stronger bench squat deadlift",
  "powerlifting": "bench squat deadlift", "restart": "beginner comeback out of shape", "calisthenics": "pull up push up bodyweight", "run-5k": "couch running jog",
  "back-health": "back pain posture desk", "older-adults": "senior 60", "healthy-aging": "longevity live longer", "military": "army navy marines air force pt test",
  "hiking": "hike walk", "snow": "ski snowboard", "soccer": "football futbol", "energy": "stress sleep tired",
};
/** Goals matching what was typed: name first, then synonyms, area and description. */
export function searchGoals(query, limit = 6) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const score = g => {
    const name = g.name.toLowerCase();
    const also = SYNONYMS[g.id] || "";
    if (name.startsWith(q)) return 0;
    if (` ${also} `.includes(` ${q} `)) return 1; // what people call it beats a part of another goal's name
    if (name.includes(q)) return 2;
    if (also.includes(q)) return 3;
    if ((GL.pathTo(g.id)[0]?.name || "").toLowerCase().includes(q)) return 4;
    return ` ${(g.blurb || "").toLowerCase()}`.includes(` ${q}`) ? 5 : 9;
  };
  return GL.PURSUIT_GOALS.map(g => [score(g), g]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).slice(0, limit).map(([, g]) => g);
}

/** What the visitor has chosen in the preview. Kept here so a redraw (sign-in check finishing) doesn't reset it.
 *  Every goal starts at level 1, as in the app, so there is no level to pick. */
export const pick = { cat: "health", goal: "general-fitness", level: "beginner", days: 4, minutes: 60, gear: "Full Gym" };
/** UI state that is not part of the plan: the open goal area and the search box. */
export const view = { area: null, query: "", busy: null };

export const goalsIn = cat => GL.PURSUIT_GOALS.filter(g => GL.pathTo(g.id)[0]?.id === cat);

// ---------- The preview: the real generator ----------
const cache = new Map(); // a redraw asks for the hero's plan and the visitor's: keep both, don't rebuild
const WARMUP = /^warm-?up\b/i;

/** "Back Squats 3x4-6" -> ["Back Squats", "3 × 4-6"]; "Zone 2 Cardio (Bike) 15 min" -> [name, "15 min"]. */
export function splitLine(line) {
  const m = /^(.*?)\s+(\d+\s*x\s*\d[\w-]*(?:\s+each(?:\s+\w+)?)?|\d+\s*min)\s*$/i.exec(line);
  return m ? [m[1], m[2].replace(/(\d)x(\d)/, "$1 × $2")] : [line, ""];
}

/** The answers the preview builds from: the app's own defaults plus the visitor's picks. */
export function previewAnswers(p = pick) {
  const goal = GL.normalizePursuitGoal({ id: p.goal, level: p.level });
  const base = { ...PG.defaultAnswers(), daysPerWeek: p.days, dailyMinutes: p.minutes, equipment: p.gear,
    trainingYears: PM.yearsFor(GL.EXPERIENCE_FOR_LEVEL[p.level]) };
  return GL.applyGoalToAnswers(base, goal);
}

/** { goal, days: [{ day, minutes, sessions: [{ name, minutes, lifts: [[name, scheme]] }] }], weeks: [{ week, sets, deload, phase, rir }] } */
export function previewPlan(p = pick, now = Date.now()) {
  const key = JSON.stringify([p.goal, p.level, p.days, p.minutes, p.gear]);
  if (cache.has(key)) return cache.get(key);
  const t = { sessions: [], settings: {}, profile: {} };
  PM.buildFromAnswers(t, previewAnswers(p), now);
  const days = [];
  for (const w of t.schedule) {
    let d = days.find(x => x.day === w.dayOfWeek);
    if (!d) days.push(d = { day: w.dayOfWeek, minutes: 0, sessions: [] });
    d.minutes += w.estimatedDuration;
    d.sessions.push({
      name: w.workoutType.replace(/\s*\((?:Push\/Pull )?Superset\)$/i, "").replace(/^(?:Morning|Midday|Afternoon|Evening) · /, ""),
      minutes: w.estimatedDuration,
      lifts: w.exercises.filter(e => !WARMUP.test(e)).map(splitLine),
    });
  }
  const weeks = PM.mesoTable(t.customProgram).map(r => ({ week: r.week, deload: r.deload, phase: r.phase, rir: r.rir,
    sets: Math.round(Object.values(r.sets).reduce((a, b) => a + b, 0)) }));
  // A goal can ask for more than the picks (a marathon's long run); the app says so, and so does the preview.
  const overrides = (t.customProgram.overrides || []).map(o => o.text);
  const plan = { goal: GL.goalById(p.goal), days, weeks, overrides };
  if (cache.size > 40) cache.clear();
  cache.set(key, plan);
  return plan;
}

// ---------- Small drawings (all the app's own) ----------
const ring = (pct, size, stroke, label = "", sub = "") => {
  const r = (100 - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="lp-ring" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--panel-3)" stroke-width="${stroke}"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--accent)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(c * pct).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/>${label ? `<text x="50" y="${sub ? 52 : 59}" text-anchor="middle" class="lp-ring-t">${label}</text>` : ""}${sub ? `<text x="50" y="68" text-anchor="middle" class="lp-ring-s">${sub}</text>` : ""}</svg>`;
};
const medal = (icon, name, on = true) => `<figure class="lp-medal ${on ? "" : "off"}"><span><svg viewBox="0 0 64 72" aria-hidden="true"><path class="lp-hex" d="M32 2 60 18v36L32 70 4 54V18z"/><path class="lp-hex-in" d="M32 10 53 22v28L32 62 11 50V22z"/></svg>${I(icon)}</span><figcaption>${name}</figcaption></figure>`;

/** The hero phone: the first training day the preview builds, in the app's Forge look. */
function phone(plan) {
  const day = plan.days[0], s = day.sessions[0];
  const rows = s.lifts.slice(0, 4).map(([n, scheme], i) => `<li class="${i < 2 ? "done" : ""}"><span class="lp-tick">${i < 2 ? I("check") : ""}</span><b>${esc(n)}</b><small>${esc(scheme)}</small></li>`).join("");
  return `<div class="lp-stage" role="img" aria-label="Example of the Today screen: a workout with sets ticked off, a level bar and a day streak">
    <div class="lp-phone"><div class="lp-notch"></div>
      <div class="lp-p-head"><div><small>Today · Week 1</small><b>${esc(s.name)}</b></div><span class="lp-streak">${I("flame")} 12</span></div>
      <div class="lp-p-hero"><span>${I("play")}</span><div><b>${s.minutes} minutes</b><small>${s.lifts.length} exercises · 3 reps in reserve</small></div></div>
      <ul class="lp-p-list">${rows}</ul>
      <div class="lp-p-xp">${ring(.68, 52, 12, "7")}<div><b>Level 7</b><div class="lp-bar"><i style="width:68%"></i></div><small>340 of 500 XP</small></div></div>
    </div>
    <div class="lp-float a"><span class="lp-fi">${I("trophy")}</span><div><b>New record</b><small>Deadlift 315 lb, up 15</small></div></div>
    <div class="lp-float b"><span class="lp-fi">${I("sparkle")}</span><div><b>Quest complete</b><small>+120 XP</small></div></div>
    <div class="lp-float c"><span class="lp-fi">${I("shield")}</span><div><b>Knee pain logged</b><small>Set cut, load held</small></div></div>
  </div>`;
}

// ---------- Preview builder ----------
const chips = (act, list, value, label) => `<div class="lp-chips" role="group" aria-label="${esc(label)}">${list.map(([v, l]) => `<button class="lp-chip ${String(v) === String(value) ? "on" : ""}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${String(v) === String(value)}">${esc(l)}</button>`).join("")}</div>`;

export function weekHtml(plan, { actions: withActions = true } = {}) {
  const max = Math.max(...plan.weeks.map(w => w.sets), 1);
  const total = plan.days.reduce((a, d) => a + d.minutes, 0);
  const days = plan.days.map(d => `<article class="lp-day"><header><b>${esc(d.day)}</b><small>${d.minutes} min</small></header>${d.sessions.map(s => {
    const more = s.lifts.length - 4;
    return `<div class="lp-session"><h4>${esc(s.name)}</h4><ul>${s.lifts.slice(0, 4).map(([n, sc]) => `<li><span>${esc(n)}</span><em>${esc(sc)}</em></li>`).join("")}</ul>${more > 0 ? `<small>+ ${more} more</small>` : ""}</div>`;
  }).join("")}</article>`).join("");
  const bars = plan.weeks.map(w => `<div class="lp-wk ${w.deload ? "dl" : ""}"><span class="lp-wk-n">${w.sets}</span><i style="--h:${Math.max(.08, w.sets / max).toFixed(2)}"></i><small>${w.deload ? "Deload" : `Wk ${w.week}`}</small></div>`).join("");
  return `<div class="lp-week-head"><div><small>${withActions ? "Your first week for" : "Example week for"}</small><h3>${esc(plan.goal.name)}</h3></div><p><b>${plan.days.length}</b> training days · <b>${Math.floor(total / 60)} h ${total % 60} min</b> a week</p></div>
    ${plan.overrides.length ? `<div class="lp-override" role="note">${I("target")}<div><b>This goal asks for more than ${withActions ? "you picked" : "these sample settings"}</b>${plan.overrides.map(o => `<p>${esc(o)}</p>`).join("")}</div></div>` : ""}
    <div class="lp-days" style="--cols:${plan.days.length === 4 || plan.days.length === 2 ? 2 : 3}">${days}</div>
    <div class="lp-meso"><div><h4>Then it builds</h4><p>Hard sets per week across your first ${plan.weeks.length}-week block. Effort rises, then a deload week lets you recover and come back stronger.</p></div><div class="lp-bars" role="img" aria-label="Weekly hard sets: ${plan.weeks.map(w => `week ${w.week} ${w.sets}${w.deload ? " deload" : ""}`).join(", ")}">${bars}</div></div>
    ${withActions ? `<div class="lp-week-cta"><button class="lp-btn primary" data-act="lpStart">Program this for me ${I("arrow")}</button><button class="lp-btn" data-act="lpShare">${I("share")} Share this plan</button><small>It then asks your age, weight, lifts and injuries and tunes the program to you.</small></div>` : ""}`;
}

function builderHtml() {
  const goals = goalsIn(pick.cat);
  return `<div class="lp-controls">
      <label class="lp-field"><span>Area</span><select name="lpCat" data-change="lpCat">${GOAL_TREE.map(c => `<option value="${c.id}" ${c.id === pick.cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label class="lp-field"><span>Goal</span><select name="lpGoal" data-change="lpGoal">${goals.map(g => `<option value="${g.id}" ${g.id === pick.goal ? "selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>
      <div class="lp-field"><span>Days a week</span>${chips("lpDays", DAY_CHOICES.map(n => [n, String(n)]), pick.days, "Days a week")}</div>
      <div class="lp-field"><span>Time on a training day</span>${chips("lpMin", MINUTE_CHOICES, pick.minutes, "Time a day")}</div>
      <div class="lp-field"><span>Equipment</span>${chips("lpGear", GEAR_CHOICES, pick.gear, "Equipment")}</div>
      <p class="lp-goalnote">${esc(GL.goalById(pick.goal)?.blurb || "")}</p>
    </div>
    <div class="lp-week" aria-live="polite">${view.busy ? `<div class="lp-busy">${thinkingHtml(view.busy, THINK.build)}</div>` : weekHtml(previewPlan())}</div>`;
}

// ---------- Goal picking: one tap starts the programming ----------
const goalBtn = (g, label = g.name, cls = "lp-goal") => `<button class="${cls}" data-act="lpPick" data-id="${g.id}">${esc(label)}</button>`;
export function resultsHtml(query) {
  const found = searchGoals(query);
  if (String(query || "").trim().length < 2) return "";
  if (!found.length) return `<p class="lp-none">No goal by that name. Try a sport, a lift or what you want to change.</p>`;
  return `<ul>${found.map(g => `<li><button data-act="lpPick" data-id="${g.id}"><b>${esc(g.name)}</b><small>${esc(GL.pathTo(g.id)[0]?.name || "")}</small>${I("arrow")}</button></li>`).join("")}</ul>`;
}
function pickerHtml() {
  return `<div class="lp-pick" id="lp-pick" tabindex="-1"><p class="lp-pick-head">Pick your goal. We start programming.</p>
    <div class="lp-quick">${QUICK_GOALS.map(([id, label]) => goalBtn(GL.goalById(id), label)).join("")}</div>
    <div class="lp-search">${I("target")}<input type="search" name="lpSearch" data-input="lpSearch" data-results="lp-results" value="${esc(view.query)}" placeholder="Or search all ${GL.PURSUIT_GOALS.length} goals: soccer, hiking, bench…" aria-label="Search all goals" autocomplete="off" enterkeyhint="go"></div>
    <div class="lp-results" id="lp-results" aria-live="polite">${resultsHtml(view.query)}</div></div>`;
}
function areaHtml() {
  const c = GOAL_TREE.find(x => x.id === view.area);
  if (!c) return "";
  return `<div class="lp-area-head"><b>${esc(c.name)}</b><small>Tap one and we start programming it.</small></div><div class="lp-area-list">${goalsIn(c.id).map(g => goalBtn(g)).join("")}</div>`;
}

// ---------- Page ----------
const section = (id, kicker, head, sub, body, cls = "") => `<section class="lp-sec ${cls}" id="lp-${id}"><div class="lp-wrap"><header class="lp-sec-head"><small>${kicker}</small><h2>${head}</h2>${sub ? `<p>${sub}</p>` : ""}</header>${body}</div></section>`;
const go = (to, label, cls = "") => `<button class="${cls}" data-act="lpGo" data-to="lp-${to}">${label}</button>`;

const STEPS = [
  ["target", "Name the finish line", "Pick from real goals, or rank what matters to you: muscle, strength, longevity, range of motion and more."],
  ["calendar", "Tell it your real week", "Days, time, equipment, injuries. It aims for what is optimal, two sessions a day if that helps, and works within your limits. Where a goal needs more, it tells you."],
  ["dumbbell", "Train with a plan in hand", "Guided sets, rest timers, animated demos and swaps when a machine is taken. Rate the effort and the next session adjusts."],
  ["trophy", "Level up for real", "Hit your goal's benchmarks to earn the next level. XP, streaks, quests and friends keep the days adding up."],
];
/** The splash page's dragon strip: one pixel dragon per training life, each switching the sample builder to its goals. */
const DRAGONS = [
  ["lift", "Strength", "strength", "Squat, deadlift, press. Powerlifting totals, Olympic weightlifting, strongman events: chase a number and beat it."],
  ["run", "Running", "running", "First 5K to ultramarathon, sprints to hurdles. Goal times work out your paces."],
  ["ride", "Endurance", "endurance", "Cycling, swimming, rowing and triathlon. Big engines, built patiently."],
  ["fight", "Fight ready", "functional", "CrossFit, HYROX, boxing, martial arts, military and fire tests. Engine, skill and grit."],
  ["stretch", "Move well", "mobility", "Mobility, yoga-like movement, longevity. Bend further, hurt less, train for decades."],
  ["flex", "Look the part", "physique", "Build muscle, bodybuilding stage shape, fat loss that keeps the muscle."],
];
for (const [act, , cat] of DRAGONS) {
  if (!DRAGON_ACTIVITIES.includes(act)) throw new Error(`landing: no ${act} dragon`);
  if (!GOAL_TREE.some(c => c.id === cat)) throw new Error(`landing: no ${cat} goal category`);
}
const FEATURES = [
  ["book", `${EXERCISE_COUNT} exercises`, "Searchable by muscle and equipment, with step-by-step instructions."],
  ["person", "Animated demos", "The app's own figure shows how common moves are done."],
  ["swap", "Smart substitutions", "Machine taken? Get a same-pattern move for the gear you own."],
  ["bandage", "Rehab for sore joints", "Eight joints, four stages, and a program that trains the rest of you meanwhile."],
  ["stopwatch", "Every timer", "Rest, Tabata and work timers that keep running while you lift."],
  ["scale", "Calculators", "Plates, one-rep max, energy needs and macros."],
  ["chart", "Progress you can see", "Records, weekly sets per muscle, strength rate and a 12-month calendar."],
  ["plate", "Food diary", "Thousands of foods with calories and macros against your targets, plus a guided meal plan."],
  ["heart", "Live heart rate", "Pair a Bluetooth strap in Chrome, on a computer or Android."],
  ["bolt", "Works with no signal", "Add it to your home screen and train in the gym basement."],
  ["people", "Household players", "Share one device; each person gets a hero, with a PIN if wanted."],
  ["moon", "Dark or light", "Built to be read mid-set, in either look."],
  ["share", "Your data is yours", "Export your training log, or delete your account, whenever you like."],
];
const FAQ = [
  ["Is it really free?", "Yes. Endgame is in open beta, and people who join during the beta keep it free for life."],
  ["Do I need an account?", "No. You can train on one device without one. Signing in with Google (through a BatesAI account) saves your training to every device and opens up friends, leaderboards and groups."],
  ["Does it work on my phone?", "It runs in the browser on iPhone, Android, Mac and Windows, can be added to your home screen, and works offline once opened."],
  ["I am a beginner. Is this for me?", "Yes. Every goal starts at level 1, setup asks how long you have trained, and the first weeks build the base."],
  ["What if I only have a little equipment, or none?", "Choose your gear. The program only uses moves you can do with it, including bodyweight only."],
  ["What if I have an injury?", "Say so in setup and pick the joint. You get a step by step rehab plan you can do on your own, and a program that trains everything else while it heals. Each step opens when the soreness stays low. It is built with AI and is not physical therapy: see a clinician about a new, severe or lasting injury."],
];

// Captured from the app itself with demo data (scripts/app-screenshots notes in Docs/HOME_PAGE.md).
export const SHOTS = [
  ["program", "Your program", "Every session laid out for the week, inside your time and gear."],
  ["workout", "Today's workout", "Guided sets with loads, rest timers and demos."],
  ["progress", "Progress", "Records, weekly volume and strength over time."],
  ["nutrition", "Food", "Calories and macros for every food, against your targets."],
];
const shotsHtml = () => `<ul class="lp-shots">${SHOTS.map(([id, title, text]) => `<li><img src="./shot-${id}.jpg" alt="The app's ${title} screen" width="390" height="760" loading="lazy" decoding="async"><b>${title}</b><p>${text}</p></li>`).join("")}</ul>`;

/** The whole signed-out page. `checking`: the account check is still running. `google` / `apple`: sign-in URLs ("" hides Apple). */
export function landingPage({ checking = false, error = false, google, apple }) {
  const plan = previewPlan({ cat: "health", goal: "general-fitness", level: "beginner", days: 4, minutes: 60, gear: "Full Gym" });
  const cats = GOAL_TREE.map(c => {
    const n = goalsIn(c.id).length, sample = goalsIn(c.id).slice(0, 3).map(g => g.name.replace(/\s*\(.*\)$/, "")).join(" · ");
    return `<button class="lp-cat ${view.area === c.id ? "on" : ""}" data-act="lpArea" data-v="${c.id}" aria-expanded="${view.area === c.id}"><span class="lp-cat-ic">${I(c.icon)}</span><b>${esc(c.name)}</b><small>${esc(sample)}</small><em>${n} goals ${I("arrow")}</em></button>`;
  }).join("");

  const effort = `<div class="lp-art lp-art-effort"><div class="lp-art-row"><small>How hard was that set?</small><div class="lp-rir">${[["4+", "Easy"], ["3", "Solid"], ["2", "Hard"], ["1", "Very hard"], ["0", "All out"]].map(([n, l], i) => `<span class="${i === 2 ? "on" : ""}"><b>${n}</b>${l}</span>`).join("")}</div></div>
    <svg viewBox="0 0 300 110" class="lp-line" aria-hidden="true"><path class="grid" d="M0 90H300M0 60H300M0 30H300"/><path class="area" d="M8 92 50 82 92 80 134 66 176 58 218 62 260 40 292 24V104H8z"/><path class="line" d="M8 92 50 82 92 80 134 66 176 58 218 62 260 40 292 24"/>${[[8, 92], [50, 82], [92, 80], [134, 66], [176, 58], [218, 62], [260, 40], [292, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join("")}</svg><small>Estimated one-rep max, week by week</small></div>`;
  const pain = `<div class="lp-art lp-art-pain"><div class="lp-demo">${demoSvg("hipThrust", { label: "Animated figure doing a hip thrust" })}</div><ul class="lp-swaps"><li><span>${I("bandage")}</span><div><b>Knee: sore</b><small>Logged from the exercise menu</small></div></li><li><span>${I("swap")}</span><div><b>Load held or move swapped</b><small>Depending on how bad and how often</small></div></li><li><span>${I("check")}</span><div><b>Back when it settles</b><small>And you are told what changed</small></div></li></ul></div>`;
  const life = `<div class="lp-art lp-art-life"><div class="lp-wkstrip">${[["M", "done"], ["T", "done"], ["W", "rest"], ["T", "miss"], ["F", "now"], ["S", ""], ["S", "rest"]].map(([d, st]) => `<span class="${st}"><small>${d}</small><i>${st === "done" ? I("check") : st === "rest" ? I("moon") : st === "now" ? I("play") : st === "miss" ? I("repeat") : ""}</i></span>`).join("")}</div><div class="lp-note">${I("repeat")}<p><b>Missed Thursday?</b> Run days on and off instead of fixed weekdays and the next session simply waits for you.</p></div><div class="lp-note">${I("clock")}<p><b>Short on time?</b> Cap your day and sessions are sized to fit. If a goal needs more, like a marathon long run, you are told.</p></div></div>`;
  const row = (art, icon, title, text, flip = false) => `<div class="lp-row ${flip ? "flip" : ""}"><div class="lp-row-text"><span class="lp-row-ic">${I(icon)}</span><h3>${title}</h3><p>${text}</p></div>${art}</div>`;

  const game = `<div class="lp-game">
      <div class="lp-card lp-hero-card">${ring(.71, 132, 9, "12", "LEVEL")}<div><b>Iron Disciple</b><small>1,340 of 1,900 XP to level 13</small><div class="lp-bar"><i style="width:71%"></i></div><div class="lp-tags"><span>${I("flame")} 18-day streak</span><span>${I("snowflake")} 1 freeze banked</span></div></div></div>
      <div class="lp-card"><h4>${I("sun")} Daily quests</h4><ul class="lp-quests">${[["Move 5,000 lb", "+60 XP", 100], ["Sleep 8 hours", "+40 XP", 100], ["100 reps", "+50 XP", 64]].map(([n, xp, p]) => `<li class="${p === 100 ? "done" : ""}"><b>${n}</b><em>${p === 100 ? I("check") : ""}${xp}</em><div class="lp-bar"><i style="width:${p}%"></i></div></li>`).join("")}</ul></div>
      <div class="lp-card"><h4>${I("medal")} Achievements</h4><div class="lp-medals">${medal("bolt", "First Blood")}${medal("flame", "One Week Strong")}${medal("dumbbell", "Volume King")}${medal("crown", "Legend", false)}</div></div>
      <div class="lp-card"><h4>${I("trophy")} Leaderboard <small>sample</small></h4><ol class="lp-board">${[["Sam", "14 days", ""], ["You", "12 days", "you"], ["Riley", "11 days", ""], ["Jordan", "9 days", ""]].map(([n, v, c], i) => `<li class="${c}"><span>${i + 1}</span><b>${n}</b><em>${v} trained</em></li>`).join("")}</ol></div>
    </div>
    <ul class="lp-checks">${["XP and levels earned by work you actually did", "Daily and weekly quests", "Achievements that unlock titles and badges", "Friends, a training feed and kudos", "Leaderboards scaled to body weight, plus groups and seasons"].map(x => `<li>${I("check")}<span>${x}</span></li>`).join("")}</ul>`;

  const fuel = `<div class="lp-fuel">
      <div class="lp-card lp-kcal">${ring(.62, 150, 9, "910", "KCAL LEFT")}<div class="lp-macros">${[["Protein", 96, 150], ["Fat", 48, 70], ["Carbs", 180, 260]].map(([n, a, b]) => `<div><b>${n}</b><div class="lp-bar"><i style="width:${Math.round(a / b * 100)}%"></i></div><small>${a} / ${b} g</small></div>`).join("")}</div></div>
      <ul class="lp-fuel-list">
        <li><span>${I("plate")}</span><div><b>Targets from your body and goal</b><p>Calories, protein, fat and carbs worked out for you, with a meal log and a plan for the day built from foods your rules allow.</p></div></li>
        <li><span>${I("sleep")}</span><div><b>Sleep is a quest</b><p>Claim your eight hours. Short nights are noticed, because recovery is where the training pays off.</p></div></li>
        <li><span>${I("scale")}</span><div><b>Weight trend, not noise</b><p>Weigh in when you like and follow the trend line, with calories adjusted to match.</p></div></li>
      </ul></div>`;

  const signin = `<a class="lp-btn" href="${google}">Sign in with Google</a>`;
  return `<main class="lp" id="main">
  <nav class="lp-nav" aria-label="Home page"><div class="lp-wrap"><button class="lp-brand" data-act="lpGo" data-to="main"><img src="./dragon-logo.webp" alt="" width="34" height="44"><b>Endgame Fitness</b></button>
    <div class="lp-links">${go("goals", "Goals")}${go("builder", "Sample weeks")}${go("app", "The app")}${go("how", "How it works")}${go("faq", "FAQ")}</div>
    <div class="lp-nav-cta"><a class="lp-signin" href="${google}">Sign in</a>${go("pick", "Start free", "lp-btn primary sm")}</div></div></nav>
  ${checking || error ? `<div class="lp-status" role="status">${checking ? `<span class="spinner"></span> Checking for your account…` : `<span class="error">Sign-in could not be completed. Please try again.</span>`}</div>` : ""}
  ${S.pendingInvite() ? `<div class="lp-status lp-invite" role="status">${I("arena")} A friend invited you to train together. Sign in, and their invite will be waiting in the Arena.</div>` : ""}

  <header class="lp-hero"><div class="lp-wrap lp-hero-grid">
    <div class="lp-hero-copy">
      <span class="lp-pill">${I("flame")} Open beta · free for life for beta members</span>
      <h1>What's your <span>endgame?</span></h1>
      <p class="lp-lead">Run your first 5K. Pull twice your body weight. Still be hiking at 70. Name it, and Endgame builds the program, the food targets and the daily quests to get you there.</p>
      ${pickerHtml()}
      <p class="lp-fine">Free. No card, no ads, no account needed. Already training with us? <a href="${google}">Sign in with Google</a>.<br>AI-built plans — not medical advice or a real coach, doctor, physical therapist or nutritionist. <a href="./terms.html">Terms of use</a>.</p>
      <dl class="lp-stats"><div><dt>${GL.PURSUIT_GOALS.length}</dt><dd>goals, four levels each</dd></div><div><dt>${EXERCISE_COUNT}</dt><dd>exercises</dd></div><div><dt>$0</dt><dd>for beta members, for life</dd></div></dl>
    </div>
    ${phone(plan)}
  </div></header>

  ${section("goals", "Goal first", "Your goal runs the whole show", "Most plans start with a workout. This one starts with where you want to end up. Your goal sets the priorities, picks the lifts, paces the weeks and gives you benchmarks to level up against.", `<div class="lp-cats">${cats}</div><div class="lp-area" id="lp-area">${areaHtml()}</div><p class="lp-all"><a href="./goals/">Read about every goal: what it trains and how you level up</a></p>`)}
  ${section("dragons", "Your dragon trains too", "Every goal has a dragon", "Pick the life you want and watch the week rebuild around it.", `<ul class="lp-mascots lp-dragons">${DRAGONS.map(([act, title, cat, text]) => `<li>${dragonSprite(act, `${title} dragon`)}<b>${title}</b><small>${text}</small><button class="lp-btn sm" data-act="lpDragon" data-v="${cat}">Train for this</button></li>`).join("")}</ul>`)}
  ${section("builder", "Sample weeks", "See what it would program", "This is the real program engine, running in your browser. Change anything and watch the week rebuild.", `<div class="lp-builder" id="lp-builder-box">${builderHtml()}</div>`, "alt")}
  ${section("app", "The app", "What you get the moment you pick", "Real screens from the app, on a phone.", shotsHtml())}
  ${section("how", "How it works", "From goal to done", "", `<ol class="lp-steps">${STEPS.map(([i, t, d], n) => `<li><span class="lp-step-n">${n + 1}</span><span class="lp-step-ic">${I(i)}</span><h3>${t}</h3><p>${d}</p></li>`).join("")}</ol>`)}
  ${section("adapts", "What makes it different", "A plan that pays attention", "A template cannot tell that your knee hurts or your week fell apart. This can, because you tell it as you train.", `<div class="lp-rows">
      ${row(effort, "chart", "It learns from every set", "Say how many reps you had left. Loads and reps move next time, fatigue on a lift gets flagged, and every block ends in a deload.")}
      ${row(pain, "shield", "It works around pain, not through it", "Log pain on a lift and the program eases off: a set fewer and the load held for a mild ache, a substitute for serious or repeated pain, with the reason shown. Injuries and stiff joints shape the plan from day one.", true)}
      ${row(life, "calendar", "It bends around your life", "Shift work, travel, two weeks off: choose fixed days or a rolling cycle, log a session you did on your own, and pick up from where you really are.")}
    </div>`, "alt")}
  ${section("game", "A game you play with your body", "Real training. Real levels.", "No points for tapping a button. Your hero grows when you do.", game, "ember")}
  ${section("fuel", "Food and recovery", "The other 23 hours", "Training is one hour. Food and sleep are in the same app, pointed at the same goal.", fuel)}
  ${section("features", "Everything included", "Nothing held back", "", `<ul class="lp-features">${FEATURES.map(([i, t, d]) => `<li><span>${I(i)}</span><div><b>${t}</b><p>${d}</p></div></li>`).join("")}</ul>`, "alt")}
  ${section("price", "Price", "Free while we build it with you", "", `<div class="lp-price"><div class="lp-amount"><b>$0</b><small>Free for life for beta members</small></div>
      <ul>${["Your custom program and training blocks", "All goals, levels and benchmarks", "Nutrition, sleep and weight tracking", "Quests, achievements, friends and groups", "No ads, no card, no trial clock"].map(x => `<li>${I("check")}<span>${x}</span></li>`).join("")}</ul>
      <div class="lp-price-cta">${go("pick", "Pick my goal", "lp-btn primary lg")}${signin}</div></div>
    <p class="lp-privacy">${I("lock")} Start without an account and your training stays on your device. Source code is public on <a href="${SOURCE_URL}" rel="noopener">GitHub</a>.</p>`)}
  ${section("faq", "Questions", "Fair things to ask", "", `<div class="lp-faq">${FAQ.map(([q, a]) => `<details><summary>${q}${I("chevdown")}</summary><p>${a}</p></details>`).join("")}</div>`, "alt")}

  <section class="lp-sec lp-mascots-sec" aria-label="Inside Endgame Fitness"><div class="lp-wrap"><div class="lp-sec-head"><small>Every phase covered</small><h2>Train, plan, grow, fuel, compete</h2></div><ul class="lp-mascots">${[["./dragon-train.webp?v=px831", "Workouts", "Adaptive sessions and warm-up ramps", 130, 112], ["./dragon-plan.webp?v=px831", "Program", "Custom blocks built for your goals", 95, 112], ["./dragon-progress.webp?v=px831", "Progress", "Levels, PRs and weekly trends", 80, 112], ["./dragon-nutrition.webp?v=px831", "Nutrition", "Daily targets aligned to training", 106, 112], ["./dragon-community.webp?v=px831", "Arena", "Friends, quests, rivals and leaderboards", 166, 112]].map(([src, lab, desc, w, h]) => `<li><img src="${src}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async"><b>${lab}</b><small>${desc}</small></li>`).join("")}</ul></div></section>

  <section class="lp-final"><div class="lp-wrap"><img src="./dragon-logo.webp" alt="" width="120" height="156" loading="lazy"><h2>Your endgame starts with one session</h2><p>Two minutes of questions. A program that is yours. Free.</p>
    <div class="lp-cta">${go("pick", `Pick my goal ${I("arrow")}`, "lp-btn primary lg")}${signin}${apple ? `<a class="lp-btn" href="${apple}">Sign in with Apple</a>` : ""}</div>
    <p class="lp-fine">Signing in uses a BatesAI account, so any device can restore your training.${apple ? "" : " Apple sign-in lives on batesai.org for now; Google signs you into the same account here."}</p>
    <button class="btn link" data-act="deviceOnly">Continue on this device without signing in</button>
    <p class="lp-share"><button class="btn link" data-act="lpShareSite">${I("share")} Know someone who would like this? Share it</button></p></div></section>

  <footer class="lp-foot"><div class="lp-wrap"><p>© 2026 Daniel Bates / Bates LLC. All rights reserved.</p><nav aria-label="Footer"><a href="./goals/">All goals</a><a href="./terms.html">Terms of use</a><a href="./privacy.html">Privacy and data</a><a href="${SOURCE_URL}" rel="noopener">Source on GitHub</a><a href="mailto:help@batesai.org">help@batesai.org</a><a href="https://batesai.org" rel="noopener">batesai.org</a></nav><small>${NOT_A_PRO}</small></div></footer>
  </main>`;
}

// ---------- Actions ----------
function redraw() {
  const box = document.getElementById("lp-builder-box");
  if (box) box.innerHTML = iconizeHtml(builderHtml());
}
/** A change to the sample: the chips answer at once, the week is "built" for a second, then shown. */
let busyTimer = null;
function rebuild(after = () => {}) {
  view.busy = `Programming ${GL.goalById(pick.goal).name}`;
  redraw(); after();
  clearTimeout(busyTimer);
  busyTimer = setTimeout(() => { view.busy = null; const box = document.querySelector("#lp-builder-box .lp-week"); if (box) box.innerHTML = iconizeHtml(weekHtml(previewPlan())); }, THINK_MS);
}
const reduced = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const scrollToId = id => document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
function setCat(cat) {
  if (!GOAL_TREE.some(c => c.id === cat)) return;
  pick.cat = cat;
  if (GL.pathTo(pick.goal)[0]?.id !== cat) pick.goal = goalsIn(cat)[0].id;
  rebuild();
}
/** Redraws keep the button the visitor pressed focused, so keyboard users don't lose their place. */
function choose(el, key, value) {
  pick[key] = value;
  rebuild(() => document.querySelector(`#lp-builder-box [data-act="${el.dataset.act}"][data-v="${el.dataset.v}"]`)?.focus({ preventScroll: true }));
}

/** Onboarding answers carried over from the preview ({} when the visitor didn't come from it). */
export function landingPlan(storage = globalThis.localStorage) {
  try {
    const p = JSON.parse(storage?.getItem(PLAN_KEY) || "null");
    const goal = p && GL.normalizePursuitGoal(p.pursuit);
    if (!goal) return {};
    const picked = Object.fromEntries(["daysPerWeek", "dailyMinutes", "equipment"].filter(k => p[k] !== undefined).map(k => [k, p[k]]));
    return { pursuit: { ...goal, level: GL.LEVEL_IDS[0] }, ...picked, fromLanding: true }; // the app's rule: every goal starts at level 1
  } catch { return {}; }
}
export function clearLandingPlan(storage = globalThis.localStorage) { try { storage?.removeItem(PLAN_KEY); } catch { /* storage off: nothing to clear */ } }

/** A shared link sets up the preview, starts a goal or keeps a friend's invite, then leaves the address clean.
 *  Returns "plan", "goal", "invite" or null; for "goal" the id is in `pick.goal`. */
export function takeLink(loc = globalThis.location, history = globalThis.history, storage = globalThis.localStorage) {
  const plan = S.readPlan(loc?.hash), code = S.readInvite(loc?.hash), goal = GL.goalById(S.readGoal(loc?.hash));
  if (!plan && !code && !goal) return null;
  if (code) S.saveInvite(code, storage);
  if (goal) Object.assign(pick, { goal: goal.id, cat: GL.pathTo(goal.id)[0].id });
  const cat = plan && GL.pathTo(plan.goal)[0]?.id;
  if (cat && DAY_CHOICES.includes(plan.days) && MINUTE_CHOICES.some(([m]) => m === plan.minutes))
    Object.assign(pick, plan, { cat, level: GL.LEVEL_IDS[0] });
  history?.replaceState(history.state, "", loc.pathname + loc.search);
  return goal ? "goal" : plan ? "plan" : "invite";
}
const shareOut = async (url, text) => { const msg = S.shareNote(await S.share({ text, url }), url); if (msg) note(msg); };

const savePlan = plan => { try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch { /* storage off: setup still works, it just starts blank */ } };

/** Wires the page's buttons. `route` shows the next screen and `ready` resolves once the account check has (app.mjs owns both). */
export function initLanding(route, ready = async () => {}) {
  /** Opens setup with the saved pick: the programming itself. */
  const enter = () => {
    if (ui.user) { // an account was found: restore it; a new account keeps the picks for setup
      if (store.currentPlayerId && L.game(store, store.currentPlayerId).onboarded) clearLandingPlan();
      route(); return;
    }
    store.deviceOnly = true;
    if (!store.players.length) store.currentPlayerId = L.addPlayer(store, { name: PLACEHOLDER }).id;
    persist(); ui.onboarding = null; route(); globalThis.scrollTo?.(0, 0);
  };
  /** One tap on a goal: a second of "programming it", then setup with that goal already chosen. */
  const start = async (id, extra = {}) => {
    const goal = GL.goalById(id);
    if (!goal) return;
    savePlan({ pursuit: { id: goal.id, level: GL.LEVEL_IDS[0] }, ...extra });
    view.query = "";
    const known = ready();
    const done = thinking(`Programming for ${goal.name}`, { steps: THINK.goal, until: known });
    await known;
    if (store.currentPlayerId && L.game(store, store.currentPlayerId).onboarded) { // a returning player keeps their program: open the goal
      clearLandingPlan(); route(); actions.tab?.({ dataset: { tab: "goals" } }); actions.goalBrowse?.({ dataset: { mode: "all" } }); actions.goalOpen?.({ dataset: { id: goal.id } });
    } else enter();
    await done;
  };
  const linked = () => {
    const kind = takeLink();
    if (kind === "goal") start(pick.goal);
    return kind;
  };
  Object.assign(actions, {
    lpGo(el) { scrollToId(el.dataset.to); if (el.dataset.to === "lp-pick") document.getElementById("lp-pick")?.focus({ preventScroll: true }); },
    lpShare() { return shareOut(S.planLink(pick), `A ${GL.goalById(pick.goal).name} plan from Endgame Fitness`); },
    lpShareSite() { return shareOut(S.HOME, "Name your goal and get the training program for it. Free for beta members."); },
    lpArea(el) {
      view.area = view.area === el.dataset.v ? null : el.dataset.v;
      const box = document.getElementById("lp-area");
      if (box) box.innerHTML = iconizeHtml(areaHtml());
      document.querySelectorAll(".lp-cat").forEach(b => { const on = b.dataset.v === view.area; b.classList.toggle("on", on); b.setAttribute("aria-expanded", on); });
      if (view.area) box?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    },
    lpPick(el) { return start(el.dataset.id); },
    lpDays(el) { choose(el, "days", Number(el.dataset.v)); },
    lpMin(el) { choose(el, "minutes", Number(el.dataset.v)); },
    lpGear(el) { choose(el, "gear", el.dataset.v); },
    lpStart() { return start(pick.goal, { daysPerWeek: pick.days, dailyMinutes: pick.minutes, equipment: pick.gear }); },
    lpDragon(el) { setCat(el.dataset.v); scrollToId("lp-builder-box"); },
  });
  globalThis.__changes = Object.assign(globalThis.__changes || {}, {
    lpCat(el) { setCat(el.value); document.querySelector('[name="lpCat"]')?.focus({ preventScroll: true }); },
    lpGoal(el) { pick.goal = el.value; rebuild(() => document.querySelector('[name="lpGoal"]')?.focus({ preventScroll: true })); },
  });
  globalThis.__inputs = Object.assign(globalThis.__inputs || {}, {
    lpSearch(el) { view.query = el.value; const box = document.getElementById("lp-results"); if (box) box.innerHTML = iconizeHtml(resultsHtml(view.query)); },
  });
  globalThis.addEventListener?.("hashchange", () => { const kind = linked(); if (!kind || kind === "goal") return; render(); if (kind === "plan") scrollToId("lp-builder"); });
  // On load: the picks apply before the first draw; starting a goal waits until the app has finished setting up.
  const kind = takeLink();
  if (kind === "goal") setTimeout(() => start(pick.goal), 0);
  else if (kind === "plan") setTimeout(() => scrollToId("lp-builder"), 120);
}
