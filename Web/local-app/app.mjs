// app.mjs — Endgame Fitness web: a port of the Mac app (RootView, ContentView, Dashboard, Settings).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as AS from "./account-sync.mjs";
import { thinking } from "./thinking.mjs";
import { loadCloud, saveAnswersToAccount, saveSoon, syncSocialProfile, syncPainLog, retryPendingSync, syncPending, markSyncPending, isLinked, linkedName, linkAccountTo, forgetPlayer } from "./core.mjs";
import * as NV from "./native.mjs";
import * as PR from "./pain-rules.mjs";
import { icon as I, withIcon, stripEmoji, iconizeHtml } from "./icons.mjs";
import { initTheme, getTheme, setTheme, THEMES } from "./theme.mjs";
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, setRender, render, runAfterRender, openSheet, closeSheet, val, checked, api, setLibrary, relinkHistory, statusText, firstBanner, stripFades, bannerOff, bannerDismiss, emptyState, shimmer } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import { todaysWorkout, parseTarget } from "./plan-text.mjs";
import * as SR from "./skip-reasons.mjs";
import * as PM from "./program-model.mjs";
import * as CAL from "./calendar.mjs";
import { WAIVER, TERMS_VERSION, NOT_A_PRO } from "./waiver.mjs";
import { updateBusy, showUpdateBar, updateBarHtml } from "./update-bar.mjs";
import * as AV from "./avatar.mjs";
import { fmtWeight, sessionHeadline } from "./tools.mjs";
import { sessionDetail as cardioDetail } from "./cardio-log.mjs"; // "35 min · 11:17 /mi · 142 bpm" under a cardio session (7.61.0)
import { questsView, achievementsView, latestAchievement, achievementCard, playerProfile, unlockedBadges, sleepQuestCard } from "./views-game.mjs";
import { workoutsView, progressView, toolsView, trainSheets, startScheduled, plansFor, resumeScroll } from "./views-train.mjs";
import { todayModel, todayCardHtml } from "./today-card.mjs"; // Home's Today card: today's workout and one Start button (8.15.0)
import { countdownModel, endgameCardHtml } from "./endgame-countdown.mjs"; // Home's countdown notice toward the player's goal ("endgame")
import { goalStanding } from "./athlete-percentiles.mjs"; // Saved historical athlete percentile benchmarks
import { checkinSheets } from "./views-checkin.mjs";
import { painSheets } from "./views-pain.mjs";
import { rehabSheets, setupChoice, setupStep, setupReady, newIntake } from "./views-rehab.mjs";
import { communityView, communitySheets, handleDeepLinks, seenAsRow } from "./views-community.mjs";
import { intensityStep, profileStep, programmingDefaults, applyAnswers, progSheets, programView, equipmentView } from "./views-programming.mjs";
import { landingPage, initLanding, landingPlan, clearLandingPlan, PLACEHOLDER } from "./views-landing.mjs";
import { initKeys, holdPaint, keepPlace, typedFields, restoreTyped } from "./keys.mjs";
import { pendingInvite, clearInvite } from "./share.mjs";
import { coachView } from "./views-coach.mjs";
import { syncFood, nutritionView, nutritionSettingsCard, nutritionSheets, wearablesSettingsCard, weightCard, weeklyCheckinCard, fuelCard, waterCard, checkinCard, nutSheets, dietCountdown } from "./views-nutrition.mjs";
import { goalsView, goalLevelsSection } from "./views-goals.mjs";
import * as GL from "./goals.mjs";
import * as PG from "./program-generator.mjs";
import * as FL from "./fatigue-limiters.mjs";
import * as JOY from "./joy.mjs";
import * as TM from "./test-mode.mjs";
import { installDaySwipe } from "./day-swipe.mjs";
import { installWeightChips } from "./weight-chips.mjs";
import { installChartTips } from "./chart-tip.mjs";
import { onboardingGoalStep, onboardingNeedsStep, onboardingNeedsAnything, goalPromptCard, goalNeedsCard, goalSetupSheet, goalLevelUpSheet, goalAchievedSheet, goalProgressCheck } from "./views-goal-setup.mjs";

export const COPYRIGHT = "Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.";

// Desktop order; tags only matter for deep links. The Program section (one generated program + its mesocycle) replaces
// the Mac app's Programs and Mesocycle tabs: the only Mac-parity exception (standing decision 2026-11-29).
// Mac/desktop sidebar order (Daniel 2026-12-19): Program, Nutrition, Goals together, then Coach and
// Community above Quests; Equipment above Tools above Settings.
const SIDE_SUB = {};
// [id, label, phone label, icon name from icons.mjs, colour]. Forge (7.56.0): one accent for every section; icons are the app's own drawings.
export const TABS = [
  ["dashboard", "Home", "Home", "dashboard", "var(--accent)"], ["workouts", "Workout", "Workout", "dumbbell", "var(--accent)"],
  ["programs", "Program", "Program", "program", "var(--accent)"], ["nutrition", "Nutrition", "Nutrition", "plate", "var(--accent)"], ["goals", "Goals", "Goals", "trophy", "var(--accent)"],
  ["coach", "Coach", "Coach", "chat", "var(--accent)"], ["community", "Arena", "Arena", "arena", "var(--accent)"],
  ["quests", "Trials", "Trials", "target", "var(--accent)"], ["achievements", "Achievements", "Achievements", "medal", "var(--accent)"], ["progress", "Progress", "Progress", "chart", "var(--accent)"],
  ["equipment", "Equipment", "Equipment", "barbell", "var(--accent)"],
  ["tools", "Tools", "Tools", "stopwatch", "var(--accent)"], ["settings", "Settings", "Settings", "gear", "var(--accent)"],
];
// Phones: five bottom tabs, like sections grouped (Daniel 2026-12-02: bottom menu bar, combine categories to fit). A group
// with several sections shows a sub-tab strip at the top of the page; its bottom tab reopens the last section used.
// The dragon replaces the weightlifter on the phone's Home tab (Daniel 2026-12-15). It stays invisible until the image is decoded
// (the html.dragon-ready class, set once below), so a screen redraw can never show it blinking in and out.
const DRAGON_TAB = `<span class="tab-dragon"><img src="./dragon-logo.webp" alt="" width="28" height="28" decoding="sync"></span>`;
if (typeof Image !== "undefined" && typeof document !== "undefined") {
  const im = new Image(), ready = () => document.documentElement.classList.add("dragon-ready");
  im.src = "./dragon-logo.webp";
  (im.decode ? im.decode() : Promise.resolve()).then(ready, ready);
}
export const PHONE_GROUPS = [
  ["home", "Home", DRAGON_TAB, "var(--accent)", ["dashboard"]],
  ["train", "Train", "dumbbell", "var(--accent)", ["workouts", "programs", "progress", "goals", "coach", "tools"]],
  ["nutrition", "Nutrition", "plate", "var(--accent)", ["nutrition"]],
  ["community", "Arena", "arena", "var(--accent)", ["community", "quests", "achievements"]],
  ["settings", "Settings", "gear", "var(--accent)", ["settings", "equipment"]],
];
const groupOf = tab => PHONE_GROUPS.find(g => g[4].includes(tab)) || PHONE_GROUPS[0];
const groupLast = {};
const TAB_ALIASES = { mesocycle: "programs", program: "programs", arena: "community" };

export const AVATAR_MAX_KB = 50;
/** Player picture: the Google picture (signed-in account's own player, see L.googlePictureFor) sits on top of the
 *  player's own photo/emoji/symbol, which shows instead whenever there's no Google picture or it fails to load. */
const badge = (p, size = 84) => {
  if (!p) return "";
  const own = p.avatarImg && L.SAFE_PICTURE.test(p.avatarImg) ? `<img src="${p.avatarImg}" alt="" class="badge-img">` : I(p.avatarEmoji || L.SYMBOLS[p.symbol % 15], { fallback: L.SYMBOLS[p.symbol % 15] || "person" });
  const g = L.googlePictureFor(store, p, ui.user);
  const pic = g && !ui.failedPictures?.has(g) ? `<img src="${esc(g)}" alt="" class="badge-img gpic" referrerpolicy="no-referrer" loading="lazy">` : "";
  const pale = L.PALE_COLORS.has(p.colorIndex % 8) ? "color:var(--on-accent);" : ""; // a white symbol disappears on peach, mint and yellow
  return `<span class="badge-av" style="--c:${L.COLORS[p.colorIndex % 8]};${pale}width:${size}px;height:${size}px;font-size:${size * 0.45}px">${own}${pic}</span>`;
};
export { badge };
export const dragon = (size = 30) => `<span class="logo" style="width:${size}px;height:${size}px"><img src="./dragon-logo.webp" alt="" width="${size}" height="${size}"></span>`;
export const title = t => `<h1 class="page-title">${esc(t)}</h1>`;
const safeT = () => { try { return T(); } catch { return null; } }; // the update prompt asks whether a workout is in progress
/** Nudge a reload when a newer release is live: SPA pages otherwise keep running stale code for weeks. */
async function checkForUpdate() {
  const now = Date.now();
  if (now - (ui.updateCheckedAt || 0) < 15 * 60 * 1000) return;
  ui.updateCheckedAt = now;
  try {
    const r = await fetch("./version.json", { cache: "no-store" });
    if (!r.ok) return;
    const v = await r.json();
    if (!ui.bootCommit) ui.bootCommit = v.commit;
    else if (v.commit && v.commit !== ui.bootCommit) { ui.updateReady = true; ui.updateDismissed = false; render(); } // "Not now" lasts until the next check (15 min, on return to the app)
  } catch { /* dev has no version.json; stay silent */ }
}
if (globalThis.document) {
  // A tab left open for days: when it comes back, moves whose pain has aged out return and injury dates are kept (ensureProgram).
  // A workout left open across an update gets its open lifts prescribed again (views-train.mjs refreshStaleDay).
  const refreshProgram = () => { try { if (store.players?.length && cur() && (PM.ensureProgram(T(), G()) | !!actions.refreshStaleDay?.())) { persist(); render(); } } catch { /* the program is rebuilt at the next launch */ } };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { checkForUpdate(); refreshProgram(); retryPendingSync(); } syncFood(); }); // leaving the app sends what was just logged, coming back fetches; a workout logged with no signal syncs once the app is back (7.58.0)
  checkForUpdate();
  queueMicrotask(refreshProgram); // once at launch, after every view has registered its actions
}
export const hero = (icon, t, sub, act, done = false) => `<button class="hero ${done ? "done" : ""}" data-act="${act}"><span class="hero-icon">${I(icon)}</span><span class="hero-text"><b>${esc(t)}</b><small>${esc(sub)}</small></span><span class="hero-arrow">${I("arrow")}</span></button>`;
export const stepper = (name, value, min, max, step = 1, label = v => v) => `<div class="stepper" data-name="${name}" data-min="${min}" data-max="${max}" data-step="${step}"><button type="button" data-act="step" data-dir="-1" aria-label="Decrease">−</button><output>${esc(label(value))}</output><input type="hidden" name="${name}" value="${value}"><button type="button" data-act="step" data-dir="1" aria-label="Increase">+</button></div>`;
export const segmented = (name, options, value) => `<div class="seg" role="radiogroup">${options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<label><input type="radio" name="${name}" value="${esc(v)}" ${String(v) === String(value) ? "checked" : ""}><span>${esc(l)}</span></label>`; }).join("")}</div>`;

// ---------- Launch flow ----------
// New domain (7.86.0): the app lives at endgamefitness.app; batesai.org/endgamefitness redirects there.
// Google sign-in on the new domain goes through batesai.org (already registered with Google) and comes
// back with a one-use handoff code. Apple sign-in stays on batesai.org only.
const NEW_HOSTS = ["endgamefitness.app", "www.endgamefitness.app"];
const isNewHost = () => NEW_HOSTS.includes(location.hostname);
export function signInUrl(provider = "google") {
  const back = encodeURIComponent(location.pathname + location.hash);
  if (!isNewHost()) return `/api/auth/oauth/${provider}?return_to=${back}`;
  if (provider !== "google") return "";
  return `https://batesai.org/api/auth/oauth/google?return_to=${back}&web_handoff=${location.hostname}`;
}
const movedBanner = () => isNewHost() || bannerOff(T(), "moved") ? "" : `<section class="card banner"><div><b>Train on endgamefitness.app</b><small>Sign in with Google at <a href="https://endgamefitness.app/">endgamefitness.app</a> to pick up where you left off.</small></div><div class="row-end">${bannerDismiss("moved")}</div></section>`;
function signIn() {
  const err = new URLSearchParams(location.search).get("auth_error") || (ui.signinError ? "1" : "");
  // The home page for people without an account (views-landing.mjs, 7.87.0).
  return landingPage({ checking: !ui.authChecked, error: !!err, google: signInUrl("google"), apple: signInUrl("apple") });
}
function picker() {
  const tiles = store.players.map(p => { const g = L.game(store, p.id); return `<button class="ptile" data-act="pickPlayer" data-id="${p.id}">${badge(p)}${p.pinHash ? `<span class="lock">${I("lock")}</span>` : ""}<b>${esc(p.name)}</b><small>Level ${g.level} · ${R.rankBand(g.level)}</small></button>`; }).join("");
  return `<main class="center-card wide"><section class="card"><h1 class="grad">Who's training?</h1><p class="muted">Everyone on this device gets their own hero, quests and streak. Train together as a household group.</p>
  <div class="pgrid">${tiles}<button class="ptile add" data-act="editPlayer"><span class="badge-av dashed">+</span><b>Add player</b></button></div>
  <label class="btn">Import a player from a backup…<input type="file" accept="application/json,.json" hidden data-change="importPlayer"></label>
  ${store.players.length ? `<p class="caption">Long-press or right-click a player to edit or delete. <button class="btn link" data-act="managePlayers">Edit players</button></p>` : ""}</section></main>`;
}

// ---------- Onboarding: goal first ----------
// Waiver → intro → GOAL → about you → what the goal needs (lifts, skills; skipped if it needs none) → equipment →
// training profile → stiff joints. The goal sets the priorities and the experience level; the questions after it
// only fill in the gaps. No goal (skipped) falls back to an experience question and all three lifts.
/** The heaviest-dumbbell choices on the equipment step, and the owned list it becomes (every size up to it). */
export const DB_MAX = { lb: [20, 30, 40, 50, 60, 75, 100], kg: [10, 14, 18, 24, 28, 34, 46] };
export function ownedDumbbells(o, metric) {
  const max = Number(o?.dbMax), u = metric ? "kg" : "lb";
  if (o?.equipment === "Bodyweight") return {};
  const missing = new Set((Array.isArray(o?.dbMissing) ? o.dbMissing : []).map(Number).filter(Number.isFinite));
  if (!(max > 0) && !missing.size) return {};
  const all = PG.WEIGHT_SETS.dumbbell[u];
  const base = max > 0 ? all.filter(x => x <= max) : (o?.equipment === "Full Gym" ? all : PG.defaultWeights("dumbbell", u, o?.equipment || "Home Gym"));
  const kept = base.filter(x => !missing.has(x));
  return kept.length ? { weights: { dumbbell: kept }, weightsUnit: u } : {};
}
const ob = () => (ui.onboarding ||= { step: 0, waiver: false, units: "imperial", name: cur()?.name || "", age: "", weight: "", ft: "", inch: "", cm: "", pursuit: null, goalSkipped: false, experience: "Beginner", equipment: "Full Gym", bench: "", squat: "", deadlift: "", medicalShown: false, ...programmingDefaults(), trainingYears: 0, ...landingPlan(), ...(cur()?.name === PLACEHOLDER ? { name: "" } : {}) });
// A goal picked on the home page is already chosen: setup goes straight to programming it (7.88.0).
// Height and weight start empty: a filled-in 150 lb and 5 ft 4 were being saved as real answers, and picking Metric turned them
// into 150 kg (8.0.0). `metric` picks which height boxes count. 0 means not answered yet.
const obHeight = o => (o.units === "metric" ? (Number(o.cm) || 0) / 2.54 : Number(o.ft) > 0 ? Number(o.ft) * 12 + (Number(o.inch) || 0) : 0);
function convertBody(o, metric) {
  if (Number(o.weight) > 0) o.weight = String(Math.round(Number(o.weight) * (metric ? 1 / 2.20462 : 2.20462) * 10) / 10);
  if (metric) { if (Number(o.ft) > 0) o.cm = Math.round((Number(o.ft) * 12 + (Number(o.inch) || 0)) * 2.54); }
  else if (Number(o.cm) > 0) { const inches = Math.round(Number(o.cm) / 2.54); o.ft = Math.floor(inches / 12); o.inch = inches % 12; }
}
const goalChosen = o => !!(o.fromLanding && o.pursuit && !o.changeGoal);
const stepIds = o => ["waiver", ...(o.fromLanding ? [] : ["intro"]), ...(goalChosen(o) ? [] : ["goal"]), ...(o.injured ? ["rehab"] : []), "about", ...(onboardingNeedsAnything(o) ? ["needs"] : []), "equipment", "profile"];
// Forge-style step header: "Step N of M · Title" plus one line on why the step is asked.
const STEP_INFO = {
  waiver: ["Safety first", "You need to accept these before you train."],
  intro: ["Welcome", "Training, nutrition and health in one plan."],
  goal: ["Your goal or your mix", "Pick a goal, or allocate exact percentages."],
  rehab: ["Your injury", "Your program works around it and rebuilds it step by step."],
  about: ["About you", "Used for your starting weights, calories and recovery."],
  needs: ["What your goal needs", "Recent lifts, so your first weights are right."],
  equipment: ["Equipment", "You only get moves you can do with what you have."],
  profile: ["Schedule and training", "Your week, your time, and anything to work around."],
};
function canContinue(o) {
  switch (stepIds(o)[o.step]) {
    case "waiver": return o.waiver;
    case "goal": return !!o.pursuit || o.goalSkipped || o.priorityMode === "custom" || !!o.injured;
    case "rehab": return setupReady(o);
    case "about": return o.name.trim() && /^\d+$/.test(o.age) && Number(o.weight) > 0 && obHeight(o) > 0;
    case "needs": return [o.bench, o.squat, o.deadlift].every(v => v === "" || Number(v) > 0);
    default: return true;
  }
}
function onboarding() {
  const o = ob(), metric = o.units === "metric", ids = stepIds(o), id = ids[o.step];
  const [stepTitle, why] = STEP_INFO[id] || ["", ""];
  const bar = `<div class="segbar">${ids.map((_, i) => `<span class="${i <= o.step ? "on" : ""}"></span>`).join("")}</div><div class="ob-head"><span class="ob-step">Step ${o.step + 1} of ${ids.length} · ${esc(stepTitle)}</span>${why ? `<small class="ob-why">${esc(why)}</small>` : ""}</div>`;
  const canSkip = o.waiver && o.step > 0 && id !== "profile"; // the waiver always comes first and can't be skipped
  const chosen = goalChosen(o) && GL.goalById(o.pursuit.id);
  const chosenHtml = chosen ? `<p class="ob-goal">${I("target")}<span>Programming for <b>${esc(chosen.name)}</b>, level 1</span>${o.step > 0 ? `<button class="btn link" data-act="obChangeGoal">Change</button>` : ""}</p>` : "";
  let body = "";
  if (id === "waiver") body = `<h2>${I("scale")} Before you train</h2><div class="waiver">${WAIVER.map(([t, c]) => `<h3>${esc(t)}</h3><p>${esc(c).replace(/\n/g, "<br>")}</p>`).join("")}</div><p class="muted">Read the full <a href="./terms.html" target="_blank" rel="noopener">Terms of use</a>.</p><label class="check"><input type="checkbox" data-ob="waiver" ${o.waiver ? "checked" : ""}> I have read this and I agree</label>`;
  if (id === "intro") body = `<div class="big-icon">${dragon(150)}</div><h1 class="grad center">Endgame Fitness</h1>${[["chart", "Smart Progression", "Next-session targets worked out from your own logged sets"], ["compass", "Your Own Program", "Built around your goal, then your age, schedule, equipment and injuries, with a mesocycle that ramps up and deloads"], ["book", "876 Exercises", "Searchable by muscle and equipment, with step-by-step instructions and animated demos of common moves"], ["calendar", "Progress Tracking", "Personal records, weekly sets per muscle and a 12-month calendar"]].map(([i, t, d]) => `<div class="feature"><span>${I(i)}</span><div><b>${t}</b><small>${d}</small></div></div>`).join("")}`;
  if (id === "goal") body = setupChoice(o) + onboardingGoalStep(o);
  if (id === "rehab") body = setupStep(o);
  if (id === "about") body = `<h2>Tell us about yourself</h2><p class="muted">Four quick answers to calibrate your programs.</p>
    <div class="seg" role="radiogroup">${[["imperial", "Imperial"], ["metric", "Metric"]].map(([v, l]) => `<label><input type="radio" name="obunits" data-ob="units" value="${v}" ${o.units === v ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
    <label class="field">Name<input data-ob="name" placeholder="Your name" value="${esc(o.name)}" autocomplete="given-name"></label>
    <label class="field">Age<input data-ob="age" placeholder="34" inputmode="numeric" maxlength="3" value="${esc(o.age)}"></label>
    <label class="field">${metric ? "Weight (kg)" : "Weight (lb)"}<input data-ob="weight" placeholder="${metric ? "68" : "150"}" inputmode="decimal" value="${esc(o.weight)}"></label>
    ${metric ? `<label class="field">Height (cm)<select data-ob="cm"><option value="">Choose</option>${Array.from({ length: 101 }, (_, i) => 120 + i).map(v => `<option ${v === o.cm ? "selected" : ""}>${v}</option>`).join("")}</select></label>`
      : `<div class="row2"><label class="field">Height (ft)<select data-ob="ft"><option value="">Choose</option>${[3, 4, 5, 6, 7].map(v => `<option ${v === o.ft ? "selected" : ""}>${v}</option>`).join("")}</select></label><label class="field">(in)<select data-ob="inch"><option value="">0</option>${Array.from({ length: 11 }, (_, i) => i + 1).map(v => `<option ${v === o.inch ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>`}`;
  if (id === "equipment") {
    const dbU = metric ? "kg" : "lb", dbMaxVal = Number(o.dbMax) || 0, dbMiss = new Set((o.dbMissing || []).map(Number));
    const dbRange = dbMaxVal > 0 ? PG.WEIGHT_SETS.dumbbell[dbU].filter(x => x <= dbMaxVal) : (o.equipment === "Full Gym" ? PG.WEIGHT_SETS.dumbbell[dbU].filter(x => x <= (metric ? 40 : 100)) : PG.defaultWeights("dumbbell", dbU, o.equipment || "Home Gym"));
    body = `<h2>${I("barbell")} Available Equipment</h2><p class="muted">We'll customize exercises for your setup</p><div class="cards2">${[["Full Gym", "barbell", "Full Gym Access"], ["Home Gym", "home", "Home Gym"], ["Minimal", "muscle", "Minimal Equipment"], ["Bodyweight", "mobility", "Bodyweight Only"]].map(([v, i, l]) => `<button class="goal ${o.equipment === v ? "on" : ""}" style="--c:var(--blue)" data-act="obPick" data-k="equipment" data-v="${v}"><span>${I(i)}</span><b>${l}</b></button>`).join("")}</div>${o.equipment && o.equipment !== "Bodyweight" ? `<h3 class="gear-group">Heaviest dumbbells you can use</h3><p class="muted">Weights are never written heavier than this. You can tick every pair you have under Equipment later.</p><div class="chips" role="group" aria-label="Heaviest dumbbells">${(metric ? DB_MAX.kg : DB_MAX.lb).map(w => `<button type="button" class="chip ${dbMaxVal === w ? "on" : ""}" data-act="obPick" data-k="dbMax" data-v="${w}" aria-pressed="${dbMaxVal === w}">${w} ${dbU}</button>`).join("")}<button type="button" class="chip ${!o.dbMax ? "on" : ""}" data-act="obPick" data-k="dbMax" data-v="" aria-pressed="${!o.dbMax}">Not sure</button></div><details class="db-missing"${dbMiss.size ? " open" : ""}><summary>Missing any dumbbell sizes?${dbMiss.size ? ` (${dbMiss.size} unticked)` : ""}</summary><p class="caption">Tap any weight you do not own so workouts never prescribe it.</p><div class="weights" role="group" aria-label="Owned dumbbell sizes">${dbRange.map(w => `<button type="button" class="wchip ${!dbMiss.has(w) ? "on" : ""}" data-act="obDbToggle" data-w="${w}" aria-pressed="${!dbMiss.has(w)}">${w}</button>`).join("")}<small class="muted">${dbU}</small></div></details>` : ""}`;
  }
  if (id === "needs") body = onboardingNeedsStep(o, PM.EXPERIENCE_OPTIONS);
  if (id === "profile") body = intensityStep(o) + profileStep(o);
  const last = id === "profile";
  return `<main class="onboard"><div class="card ob-card">${bar}${chosenHtml}<div class="ob-body">${body}</div><footer class="ob-foot">${o.step > 0 ? `<button class="btn" data-act="obBack">Back</button>` : o.fromLanding && !ui.user ? `<button class="btn" data-act="lpHome">Back</button>` : "<span></span>"}<button class="btn primary" data-act="obNext" ${canContinue(o) ? "" : "disabled"}>${last ? `${I("check")} Get Started` : "Continue"}</button></footer>${canSkip ? `<p class="ob-skip"><button class="btn link" data-act="obSkip">Skip setup and start with a starter plan</button><small>You can finish it any time from Home.</small></p>` : ""}</div>
  ${ui.sheet?.name === "medical" ? `<div class="alert-wrap"><div class="alert"><h3>${I("medical")} Medical Reminder</h3><p>Please consult with a healthcare provider before starting any new fitness program, especially if you have any health conditions or concerns.</p><button class="btn primary" data-act="closeSheet">I Understand</button></div></div>` : ""}</main>`;
}
function finishOnboarding({ skipped = false, testMode = false } = {}) {
  const o = ob(), metric = o.units === "metric", toLb = v => Math.round(metric ? Number(v) * 2.20462 : Number(v));
  const weight = metric ? Number(o.weight) * 2.20462 : Number(o.weight);
  const height = obHeight(o);
  if (!(weight > 0) || !(height > 0) || !(Number(o.age) > 0)) { alert("Error\n\nPlease enter valid numbers for all fields"); return; }
  const t = T(), g = G(), p = cur();
  const five = v => (Number(v) > 0 ? toLb(v) : 0); // optional: 0 = not given
  const custom = o.priorityMode === "custom"; // 7.63.0: they ranked their own priorities instead of picking a goal
  const goal = custom ? null : GL.normalizePursuitGoal(o.pursuit);
  const experience = goal ? GL.EXPERIENCE_FOR_LEVEL[goal.level] : o.experience; // a goal's level says how experienced you are in it
  const primaryGoals = GL.primaryGoalsFor(goal);
  t.profile = { name: o.name.trim(), age: Number(o.age), weight, height, experienceLevel: experience, primaryGoals, availableEquipment: o.equipment,
    healthConditions: [], benchPress5RM: five(o.bench), squat5RM: five(o.squat), deadlift5RM: five(o.deadlift), initialWeight: weight, unitPreference: metric ? "kg" : "lb", ...(o.assumed?.length ? { assumed: o.assumed } : {}) }; // assumed: numbers a skipped setup made up
  Object.assign(g, { onboarded: true, trainingGoal: primaryGoals[0], experienceLevel: experience, equipmentLevel: o.equipment, bodyWeight: weight, heightInches: height, units: metric ? "kg" : "lb" });
  applyAnswers(t, { ...GL.applyGoalToAnswers({ ...o, priorityMode: custom ? "custom" : "goal", age: Number(o.age), equipment: o.equipment, trainingYears: o.yearsAnswered ? o.trainingYears : PM.yearsFor(experience), yearsOwn: o.yearsAnswered === true }, goal), goalConfirmed: goal?.id ?? null, ...ownedDumbbells(o, metric) }); // onboarding just asked for these answers, so they count as confirmed; // the goal puts its priorities first
  if (!testMode) t.settings.terms = { v: TERMS_VERSION, at: Date.now() }; // test mode: nobody agreed, so Home keeps asking
  if (o.injured?.area) PM.startRehab(t, o.injured.area, o.injured);
  if (skipped) t.setupSkipped = true; else delete t.setupSkipped; // Home shows "Finish your setup" until the program is rebuilt from real answers
  if (p && o.name.trim() && !L.validatePlayerName(store, o.name.trim(), p.id)) p.name = o.name.trim();
  const reveal = !!o.fromLanding || !!o.injured?.area; // they came for a program or for rehab: show it
  clearLandingPlan(); ui.onboarding = null; ui.goalPath = []; ui.goalLevel = null; ui.goalTime = undefined; persist(); saveAnswersToAccount(); syncSocialProfile(); ui.tab = reveal ? "programs" : "dashboard"; route(); handleDeepLinks(); // strips old links once onboarding ends
  thinking("Building your program"); window.scrollTo(0, 0); // the last step is long: open the first page at its top
}

// ---------- Shell ----------
function sidebar() {
  const streak = cur() ? L.streakNow(store, cur().id).days : 0, week = L.workoutsThisWeek(T().sessions);
  return `<aside class="sidebar"><div class="side-brand"><img class="side-logo" src="./dragon-logo.webp" alt="" width="200" height="260"><b class="grad">Endgame Fitness</b></div><nav>${TABS.filter(([id]) => id !== "equipment").map(([id, label, , icon, color]) => `<button class="pill ${SIDE_SUB[id] ? "sub" : ""} ${ui.tab === id ? "on" : ""}" style="--c:${color}" data-act="tab" data-tab="${id}"><span>${I(icon)}</span>${label}</button>`).join("")}</nav>
  <div class="side-foot"><div><span class="sf-ic" aria-hidden="true">${I("flame")}</span> ${streak} day streak</div><div class="green"><span class="sf-ic" aria-hidden="true">${I("bars")}</span> ${plural(week, "workout")} this week</div><div class="caption">${esc(statusText())}</div></div></aside>`;
}
function tabbar() {
  const on = groupOf(ui.tab)[0];
  groupLast[on] = ui.tab; // also covers tabs opened from code (deep links, "Open my program" buttons)
  return `<nav class="tabbar" aria-label="Sections">${PHONE_GROUPS.map(([id, label, icon, color, tabs]) => `<button class="${on === id ? "on" : ""}" style="--c:${color}" data-act="tab" data-tab="${groupLast[id] || tabs[0]}" data-group="${id}"${on === id ? ' aria-current="page"' : ""}><span>${icon.startsWith("<") ? icon : I(icon)}</span>${label}</button>`).join("")}</nav>`;
}
/** Phone-only strip of the sections inside the current bottom tab (hidden when the sidebar shows). */
function subtabs() {
  const [, , , color, tabs] = groupOf(ui.tab);
  if (tabs.length < 2) return "";
  return `<nav class="subtabs" style="--c:${color}" aria-label="Pages"><div class="subtabs-in">${tabs.map(id => { const t = TABS.find(x => x[0] === id); return `<button class="${ui.tab === id ? "on" : ""}" data-act="tab" data-tab="${id}"${ui.tab === id ? ' aria-current="page"' : ""}>${t[2]}</button>`; }).join("")}</div></nav>`;
}
function content() {
  switch (ui.tab) {
    case "workouts": return workoutsView();
    case "programs": return programView(title);
    case "goals": return goalsView(goalNeedsCard(T()));
    case "equipment": return equipmentView(title);
    case "quests": return questsView();
    case "achievements": return achievementsView();
    case "progress": return progressView();
    case "tools": return toolsView();
    case "coach": return coachView();
    case "nutrition": return nutritionView();
    case "community": return communityView();
    case "settings": return settingsView();
    default: return dashboardView();
  }
}
function sheets() {
  const s = ui.sheet;
  if (!s) return "";
  if (s.name === "account") return accountSheet();
  if (s.name === "deleteAccount") return `<div class="sheet-wrap"><div class="sheet small form"><header><h2>Delete your account?</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <p>This deletes your saved workouts, answers, food diary, friends and groups from your Endgame account, and removes ${esc(linkedName() || "that player")} from this device and from any other device the next time it opens. It can't be undone, and signing in again starts from nothing.</p><p class="caption">Want a copy first? Close this and use Export backup. Other players on this device are not touched. Your BatesAI membership is not deleted.</p>
    <label class="field">Type DELETE to confirm<input name="delConfirm" autocomplete="off" autocapitalize="characters"></label>
    <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="deleteAccount">Delete My Account</button></footer></div></div>`;
  if (s.name === "levelup") return `<div class="alert-wrap"><div class="alert levelup"><small>${I("confetti")} LEVEL UP!</small><div class="lv">${s.level}</div><button class="btn primary" data-act="closeSheet">Nice</button></div></div>`;
  if (s.name === "playerEditor") return playerEditor(s);
  if (s.name === "playerProfile") return playerProfile(s.id, badge, unit(), fmtWeight);
  if (s.name === "avatar") return avatarSheet(s);
  if (s.name === "pin") return pinSheet(s);
  if (s.name === "managePlayers") return managePlayers();
  if (s.name === "goalSetup") return goalSetupSheet(s);
  if (s.name === "goalLevelUp") return goalLevelUpSheet(s);
  if (s.name === "goalAchieved") return goalAchievedSheet(s);
  if (s.name === "shortcuts") return shortcutsSheet();
  return progSheets(s) || nutritionSheets(s) || trainSheets(s) || checkinSheets(s) || painSheets(s) || rehabSheets(s) || nutSheets(s) || communitySheets(s) || "";
}

/** Keyboard shortcuts (? opens this panel). */
function shortcutsSheet() {
  const rows = [["/", "Jump to the search box"], ["↓ ↑", "Move through search results"], ["Enter", "Search, save or continue. On a highlighted result, pick it. In a workout, go to the next box"], ["Tab", "Next control"], ["Esc", "Clear the search, then close the panel"], ["?", "Show this list"]];
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Keyboard shortcuts</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header><ul class="keys">${rows.map(([k, d]) => `<li><kbd>${k}</kbd><span>${d}</span></li>`).join("")}</ul></div></div>`;
}

// ---------- Dashboard ----------
/** Home cards for a player who skipped setup, and for a device-only player who might want to save their progress. */
function setupCards() {
  const t = T();
  const finish = t.setupSkipped ? `<section class="card banner setup-card"><div><b>Finish your setup</b><small>Two minutes of questions and the program fits you.</small></div><div class="row-end"><button class="btn primary" data-act="pfEdit">Finish Setup</button><button class="btn" data-act="dismissSetup">Dismiss</button></div></section>` : "";
  const save = !ui.user && store.deviceOnly && !store.saveHintDismissed && t.sessions.length > 0
    ? `<section class="card banner save-card"><div><b>Save your progress</b><small>Your training is only on this device. Sign in with Google to back it up and pick it up on your other devices.</small></div><div class="row-end"><a class="btn primary" href="${signInUrl("google")}">Sign In with Google</a><button class="btn" data-act="dismissSaveHint">Not Now</button></div></section>` : "";
  const invite = ui.user && pendingInvite() && pendingInvite() !== ui.user.friend_code
    ? `<section class="card banner save-card"><div><b>A friend invited you</b><small>Send them a request to see each other's training and climb the same leaderboard.</small></div><div class="row-end"><button class="btn primary" data-act="tab" data-tab="community">Add your friend</button><button class="btn" data-act="dismissInvite">Not Now</button></div></section>` : "";
  const terms = t.settings.terms?.v === TERMS_VERSION ? "" : `<section class="card banner save-card"><div><b>Our terms changed</b><small>${NOT_A_PRO}</small></div><div class="row-end"><a class="btn" href="./terms.html" target="_blank" rel="noopener">Read</a><button class="btn primary" data-act="agreeTerms">I Agree</button></div></section>`;
  return [terms, finish, save, invite];
}
/** GUI idea 4 (8.16.0): Home shows one setup banner at a time, the most important first: terms, finish setup, save
 *  progress, a friend's invite, check your answers, then pick a goal. The next one shows once that one is done or dismissed. */
const setupBanner = () => firstBanner([...setupCards(), reviewCard(), goalPromptCard()]);
const reviewCard = () => T().programmingReview === "pending" ? `<section class="card banner review-card"><div><b>Check your answers</b><small>Make sure your priorities, experience and injuries are right.</small></div><div class="row-end"><button class="btn primary" data-act="reviewProgramming">Review</button><button class="btn" data-act="dismissReview">Dismiss</button></div></section>` : "";
function dashboardView() {
  const t = T(), g = G(), p = cur();
  const firstName = (t.profile?.name || p?.name || "").split(" ")[0];
  const streakState = p ? L.streakNow(store, p.id) : { days: 0, freezes: 0 }, streak = streakState.days;
  if (!t.sessions.length && !t.schedule.length && !t.active) {
    return `<div class="page">${movedBanner()}<div class="getsetup"><div class="big-icon">${dragon(140)}</div><h1 class="grad center">Welcome, ${esc(firstName)}</h1><p class="muted center">One step left: build the program you'll train on.</p>${setupBanner()}
    ${hero("compass", "Build Your Program", "A few questions: priorities, schedule, equipment and injuries", "pfEdit")}
    <div class="chips"><span class="chip">${I("flame")} ${streak}-day streak</span><span class="chip">${I("star")} Level ${g.level}</span></div></div></div>`;
  }
  const xpNow = g.xp - R.xpForLevel(g.level), xpNeed = R.xpForLevel(g.level + 1) - R.xpForLevel(g.level);
  const quests = p ? L.activeQuests(store, p.id, now()).filter(q => q.kind === "daily") : [];
  const pos = PM.mesoPosition(t);
  const weekDone = pos ? t.sessions.filter(s => !L.isRecovery(s) && new Date(s.date).getTime() >= pos.weekStartMs).length : 0;
  const recent = [...t.sessions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  const ans = t.customProgram?.answers, prio = id => PRIORITY_LABEL[id] || id;
  const focus = ans ? prio(ans.priorities[0]) : "General Fitness";
  let desc = ans?.pursuitGoal ? `Built around your goal, ${GL.goalById(ans.pursuitGoal.id).name}: it leads with ${ans.priorities.slice(0, 3).map(prio).join(" > ")}.`
    : ans?.priorityMode === "custom" && ans.priorityPercents ? `Custom mix: ${ans.priorities.filter(id => ans.priorityPercents[id] > 0).slice(0, 4).map(id => `${prio(id)} ${ans.priorityPercents[id]}%`).join(", ")}.`
    : ans ? `Built from your answers: ${(ans.priorityMode === "custom" ? ans.priorities : ans.priorities.slice(0, 3)).map(prio).join(" > ")}.` : "A program built from your answers.";
  const fives = [["bench", "benchPress5RM"], ["squat", "squat5RM"], ["deadlift", "deadlift5RM"]].filter(([, k]) => t.profile?.[k] > 0);
  if (fives.length) desc += ` Starting 5-rep maxes: ${fives.map(([n, k]) => `${n} ${fmtWeight(t.profile[k], unit())}`).join(", ")}.`;
  const perWeek = t.scheduleMode === "rolling" ? t.cycleDaysOn * 7 / (t.cycleDaysOn + t.cycleDaysOff) : t.schedule.length / Math.max(1, ...t.schedule.map(w => Number(/Wk (\d+)/.exec(w.dayOfWeek)?.[1] || 1)));
  const perWeekText = Math.abs(perWeek - Math.round(perWeek)) < 0.05 ? String(Math.round(perWeek)) : perWeek.toFixed(1);
  const avgMin = t.schedule.length ? t.schedule.reduce((s, w) => s + w.estimatedDuration, 0) / t.schedule.length : 0;
  const weekdayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const todayName = weekdayNames[new Date().getDay()];
  const upcoming = t.schedule.filter(w => !w.dayOfWeek.startsWith(todayName)).slice(0, 6);
  return `<div class="page">${movedBanner()}<h1 class="page-title home-greet">${esc(firstName ? `Welcome back, ${firstName}` : "Home")}</h1>${setupBanner()}
  ${todayCardHtml(todayModel(t, { plan: w => plansFor(t, w) }))}
  ${((gid, gName) => endgameCardHtml(countdownModel(t, { mesoPos: pos, dietGoal: dietCountdown(), goalName: gName }), goalStanding(t, { goalId: gid, goalName: gName })))(ans?.pursuitGoal?.id || ans?.trackedGoal?.id || null, (gid => (gid ? GL.goalById(gid)?.name || null : null))(ans?.pursuitGoal?.id || ans?.trackedGoal?.id))}
  ${!t.schedule.length ? hero("compass", "Build Your Program", "A few questions: priorities, schedule, equipment and injuries", "pfEdit") : ""}
  <div class="dash"><div class="dash-main">
  ${streakCard(t, streakState)}
  <section class="card dash-quests"><div class="row-between"><h3>${I("sun")} Daily Trials</h3><button class="btn link" data-act="tab" data-tab="quests">All trials</button></div>${quests.map(questRow).join("") || `<p class="muted">Pick a player to pick up trials</p>`}</section>
  <div class="dash-recent"><div class="row-between"><h3>Recent Workouts</h3><button class="btn link" data-act="tab" data-tab="progress">See All</button></div>
  ${recent.map(s => `<button class="session-row" data-act="sessionDetail" data-id="${s.id}"><div><b>${esc(s.programName || "Workout")}</b><small>${whenText(s.date)}</small></div><div class="right"><b>${esc(sessionHeadline(s, unit()).value)}</b><small>${esc(CAL.partlyText(s, t.sessions) || cardioDetail(s, unit()) || `${plural(setsOf(s), "set")} · ${plural(s.exercises.length, "exercise")}`)}</small></div></button>`).join("") || emptyState("dumbbell", "No workouts yet. Your first one shows here.", `<button class="btn sm primary" data-act="tab" data-tab="workouts">Start a workout</button>`)}</div>
  </div><div class="dash-side">
  <div class="dash-fuel">${fuelCard()}</div>
  <div class="dash-water">${waterCard()}</div>
  <div class="dash-checkin">${checkinCard()}</div>
  <div class="dash-sleep">${sleepQuestCard()}</div>
  <div class="dash-weight">${weeklyCheckinCard()}${weightCard()}</div>
  ${(la => la ? `<section class="card dash-ach"><div class="row-between"><h3>${I("medal")} Latest Achievement</h3><button class="btn link" data-act="tab" data-tab="achievements">See all</button></div>${achievementCard(la.a, la.at)}</section>` : `<section class="card dash-ach"><div class="row-between"><h3>${I("medal")} Achievements</h3><button class="btn link" data-act="tab" data-tab="achievements">See all</button></div><p class="muted">Finish your first workout to unlock First Blood.</p></section>`)(latestAchievement(g))}
  <section class="card soft dash-comm"><h3>${I("arena")} Arena</h3><div class="lvl-row">
    <div class="lvl-ring" style="--p:${p ? Math.round(xpNow / Math.max(1, xpNeed) * 100) : 0}"><b>${p ? g.level : "–"}</b></div>
    <div class="lvl-info">${p ? `<b>${esc(g.title || R.rankBand(g.level))}</b><div class="meter"><i style="width:${Math.min(100, Math.round(xpNow / Math.max(1, xpNeed) * 100))}%"></i></div><small>${fmt(xpNow)} of ${fmt(xpNeed)} XP to level ${g.level + 1}</small>` : `<small>Pick a player to earn XP</small>`}</div>
  </div><div class="friends-strip">${store.players.filter(x => x.id !== p?.id).slice(0, 6).map(x => `<button class="av-btn" data-act="viewPlayer" data-id="${x.id}" aria-label="See progress for ${esc(x.name)}">${badge(x, 32)}</button>`).join("")}<button class="btn link" data-act="tab" data-tab="community">${I("arena")} Arena: friends, quests &amp; leaderboard</button></div></section>
  </div></div>
  </div>`;
}
/** "Today, 3:47 PM", "Yesterday, 7:10 AM", then "Tue, Dec 15" (with the year once it is not this one). */
export function whenText(date, now = new Date()) {
  const d = new Date(date), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  if (days === 0 || days === 1) return `${days ? "Yesterday" : "Today"}, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
/** The streak and the week it is made of: Monday to Sunday, a tick for each day trained, a ring for the days still planned. */
export function streakCard(t, { days, freezes }, now = new Date()) {
  const at = new Date(now); at.setHours(12, 0, 0, 0);
  const monday = new Date(at); monday.setDate(at.getDate() - ((at.getDay() + 6) % 7));
  const trained = new Set(t.sessions.filter(s => !L.isRecovery(s)).map(s => new Date(s.date).toDateString()));
  const status = CAL.dayStatuses(t, monday.getTime(), at.getTime(), at.getTime()), partOn = d => status.get(CAL.dayKey(d.getTime()))?.status === CAL.STATUS.partly; // a day trained but not finished shows as half
  const planned = t.scheduleMode === "rolling" ? new Set() : new Set((t.schedule || []).map(w => String(w.dayOfWeek || "").split(/[ ·]/)[0]));
  const strip = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday); d.setDate(monday.getDate() + i);
    const long = d.toLocaleDateString("en-US", { weekday: "long" }), done = trained.has(d.toDateString()), part = done && partOn(d), today = d.toDateString() === at.toDateString(), plan = !done && d >= at && planned.has(long);
    return `<li class="${[done && (part ? "ws-part" : "ws-done"), today && "ws-today", plan && "ws-plan"].filter(Boolean).join(" ")}"${today ? ' aria-current="date"' : ""}><i aria-hidden="true">${done && !part ? I("check") : ""}</i><span aria-hidden="true">${long.slice(0, 1)}</span><span class="sr-only">${long}: ${part ? "partly done" : done ? "trained" : plan ? "planned" : today ? "today" : d < at ? "no workout" : "open"}</span></li>`;
  }).join("");
  const week = L.workoutsThisWeek(t.sessions, now), doneToday = trained.has(at.toDateString());
  const partToday = doneToday && partOn(at) ? status.get(CAL.dayKey(at.getTime())) : null;
  const line = partToday ? `Today is partly done${partToday.sets ? `: ${partToday.sets}` : ""}` : days === 0 ? "Your next workout starts a new streak" : doneToday ? "Today is done" : "Train today to keep it burning";
  return `<section class="card streak-hero ${days ? "" : "cold"}"><div class="streak-flame" aria-hidden="true">${I("flame")}</div><div class="streak-body"><b>${days}-day streak</b><small>${line} · ${plural(week, "workout")} this week${freezes ? ` · ${plural(freezes, "freeze")} banked ${I("snowflake", { cls: "ico-sm" })}` : ""}</small></div><ul class="week-strip" aria-label="This week">${strip}</ul></section>`;
}
// ---------- Dashboard cards: Your Training (TrainingInsightCard), Warm-up (SmartTodayCard) ----------
const PRIORITY_LABEL = { muscle: "Build muscle", strength: "Get stronger", longevity: "Longevity", mobility: "Mobility", fatloss: "Lose fat", conditioning: "Conditioning", sport: "Sport performance" };
/** TrainingInsightCard.insights: streak, week, mesocycle phase, total. The phase comes from the real generated mesocycle
 *  (`pos` from program-model.mesoPosition); without a program it falls back to the Swift 12-week rotation. */
export function trainingInsights(streak, weekly, total, pos = null) {
  const m = [], s = n => (n === 1 ? "" : "s");
  if (streak === 0) m.push(["target", "Time to Build Momentum!", "Every champion started with their first workout. Today is your day to begin something incredible."]);
  else if (streak < 3) m.push(["flame", "Great Start!", `You're building consistency! ${streak} day${s(streak)} down. Each workout is a step toward your best self.`]);
  else if (streak < 7) m.push(["muscle", "Momentum Building!", `${streak} days strong! You're proving to yourself what you're capable of. This is where habits form.`]);
  else if (streak < 14) m.push(["rocket", "On Fire!", `${streak} days! Your consistency is incredible. Your body is adapting, getting stronger every single day.`]);
  else if (streak < 30) m.push(["bolt", "Unstoppable!", `${streak} day streak! You're in beast mode. This level of dedication separates good from great.`]);
  else m.push(["crown", "Legend Status!", `${streak} days! You're not just working out - you're living a lifestyle. You're an inspiration.`]);
  if (weekly === 0) m.push(["calendar", "Fresh Week Ahead", "This week is a blank canvas. How will you paint your fitness story?"]);
  else if (weekly < 3) m.push(["chart", "Building the Week", `${weekly} workout${s(weekly)} completed. You're making progress, one rep at a time.`]);
  else m.push(["sparkle", "Crushing It This Week!", `${weekly} workouts! You're exceeding expectations and building real strength.`]);
  const wk = Math.floor(total / 3) % 12, phase = wk < 4 ? "Hypertrophy" : wk < 8 ? "Strength" : "Endurance";
  if (pos?.phase) m.push([pos.deload ? "moon" : pos.phase.emoji || "chart", `${pos.deload ? "Deload Week" : pos.phase.name + " Phase"} Active`, `Week ${pos.week} of ${pos.total}: ${pos.phase.focus} Aim for ${pos.rir} reps in reserve on working sets.`]);
  else m.push({ Hypertrophy: ["gem", "Hypertrophy Phase Active", "Right now, your muscles are primed for growth. Every rep is building your physique."],
    Strength: ["swords", "Strength Phase Active", "This is where you build real power. Heavy weights, low reps, maximum intensity."],
    Endurance: ["run", "Endurance Phase Active", "Building your cardiovascular base and muscular endurance. This phase improves everything."] }[phase]);
  if (total === 0) m.push(["star", "Your Journey Begins", "Welcome to your transformation! Every expert was once a beginner. You've got this."]);
  else if (total < 10) m.push(["sprout", "Building Your Foundation", `${total} workouts completed! Your body is learning, adapting, growing stronger.`]);
  else if (total < 50) m.push(["hammer", "Forging Strength", `${total} workouts! You're past the beginner phase. Real gains are happening now.`]);
  else if (total < 100) m.push(["target", "Approaching Mastery", `${total} workouts! You're becoming an athlete. Your dedication shows in every lift.`]);
  else m.push(["trophy", "Elite Athlete", `${total} workouts! You've built something extraordinary. Your consistency is world-class.`]);
  return m;
}
function trainingCard(t) {
  const list = trainingInsights(L.calculateStreak(t.sessions), L.workoutsThisWeek(t.sessions), t.sessions.filter(s => !L.isRecovery(s)).length, PM.mesoPosition(t));
  const [icon, head, msg] = list[(ui.insightIdx || 0) % list.length];
  return `<section class="card soft insight"><div class="row-between"><div class="insight-head"><span class="insight-icon">${I(icon)}</span><div><small class="muted">Your Training</small><h3>${esc(head)}</h3></div></div><button class="btn sm" data-act="nextInsight" aria-label="Next insight">›</button></div><p>${esc(msg)}</p></section>`;
}
/** SmartTodayCard.warmupSteps: the warm-up items of today's workout, in order, with their minutes. */
export function warmupSteps(w) {
  return (w?.exercises || []).map(e => (typeof e === "string" ? e : e?.name || "")).filter(n => /^warm-up\b|warm-up|dynamic drills|ramp-up sets|practice set/i.test(n)).map(raw => {
    const p = parseTarget(raw), name = p.name.replace(/^Warm-up:\s*/i, "");
    const secs = p.seconds || 0;
    return { name, time: secs >= 60 ? `${Math.round(secs / 60)} min` : secs > 0 ? `${secs}s` : "" };
  });
}
function warmupCard(w) {
  const steps = warmupSteps(w);
  if (!steps.length) return "";
  return `<section class="card warm"><h3>${I("flame")} Warm-up</h3>${steps.map(s => `<div class="row-between"><span>${esc(s.name)}</span><small>${esc(s.time)}</small></div>`).join("")}<p class="caption">Before ${esc(w.workoutType)}.</p></section>`;
}
export const volumeOf = s => s.exercises.filter(e => !e.ramp).reduce((v, e) => v + e.sets.reduce((a, x) => a + (x.completed ? (x.reps || 0) * (x.weight || 0) : 0), 0), 0);
export const setsOf = s => s.exercises.reduce((n, e) => n + e.sets.filter(x => x.completed).length, 0);
export function relTime(d) {
  const days = Math.floor((Date.now() - new Date(d)) / 864e5);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}
export function questRow(q) {
  return `<div class="quest"><div><b>${esc(q.title)}</b><small>${esc(q.desc)}</small><div class="bar"><span style="width:${Math.round(q.progress / q.target * 100)}%"></span></div></div><div class="right"><small>+${q.xpReward} XP</small>${q.claimed ? `<span class="done">Done</span>` : q.completedAt ? `<button class="btn primary sm" data-act="claimQuest" data-id="${esc(q.id)}">Claim</button>` : `<small>${fmt(q.progress)}/${fmt(q.target)}</small>`}</div></div>`;
}

// ---------- Settings ----------
/** GUI idea 10: on a Mac or wide screen, Settings gets a side index that jumps to each section. Phones never show it.
 *  Each `<section class="card form…"><h3>Name` gets an id, and the index lists those names in order. */
export function withSettingsIndex(html) {
  const names = [];
  const body = html.replace(/<section class="card form([^"]*)"><h3>([^<]+)<\/h3>/g, (m, cls, name) => { names.push(name.trim()); return `<section class="card form${cls}" id="set-${names.length}"><h3>${name}</h3>`; });
  if (names.length < 4) return html;
  const nav = `<nav class="set-index" aria-label="Settings sections">${names.map((n, i) => `<button class="set-jump" data-act="settingsJump" data-id="set-${i + 1}">${n}</button>`).join("")}</nav>`;
  return `<div class="settings-wrap">${nav}<div class="settings-main">${body}</div></div>`;
}
function settingsView() {
  const s = T().settings, p = cur();
  return `<div class="page">${title("Settings")}${withSettingsIndex(`
  <section class="card form"><h3>Account</h3><button class="row-btn" data-act="openAccount">${badge(p, 36)}${esc(p?.name || "Player")}<em>Manage</em></button><p class="caption">${esc(statusText())}</p></section>
  <section class="card form"><h3>Appearance</h3><label class="field">Theme${segmented("appTheme", THEMES, getTheme())}</label></section>
  ${phoneAppCard(s)}
  <section class="card form"><h3>Units</h3><label class="field">Weight${segmented("units", [["lb", "Pounds (lb)"], ["kg", "Kilograms (kg)"]], unit())}</label></section>
  <section class="card form"><h3>Equipment</h3><button class="row-btn" data-act="tab" data-tab="equipment">${I("barbell")}Where you train and what you have<em>Manage</em></button></section>
  <section class="card form"><h3>Workout Settings</h3>
  <p class="caption">Rest is set by your program: heavy compounds rest longer, supersets flow, easy work skips the timer.</p>
  ${[["autoRest", "Rest timers during workouts"], ["xpPopups", "XP pop-ups and sparkles"], ["joySound", "Celebration sounds"], ["vibration", "Vibration (phones)"], ["restSound", "Timer sounds"], ["beepOnSilent", "Beep on silent (pauses your music)"], ["checkins", "Quick check-in before and after workouts"]].map(([k, l]) => `<label class="toggle"><span>${l}</span><input type="checkbox" name="${k}" ${(k === "checkins" || k === "joySound" || k === "restSound" ? s[k] !== false : s[k]) ? "checked" : ""} data-change="setting"></label>`).join("")}
  </section>
  <section class="card form"><h3>Coaching</h3><label class="toggle"><span>In-depth coaching</span><input type="checkbox" name="deepCoaching" ${s.deepCoaching ? "checked" : ""} data-change="setting"></label>
  <p class="caption">Shows the reason above each movement in your workouts and each food in your meal plan. ${NOT_A_PRO}</p>
  <label class="toggle"><span>In-depth training</span><input type="checkbox" name="inDepthTraining" ${s.inDepthTraining ? "checked" : ""} data-change="setting"></label>
  <p class="caption">After each exercise, asks which muscle group fatigued to your RIR or RPE. Your choices guide future exercises, sets, reps, and rest.</p></section>
  <section class="card form"><h3>Injury and pain</h3><button class="btn" data-act="painPlan">Injury and pain guide</button><p class="caption">See or cancel injury protection in the guide. To log pain, open an exercise's menu (the three dots) during a workout.</p></section>
  <section class="card form"><h3>Your Data</h3><button class="btn" data-act="exportWorkouts">Export Workouts…</button><label class="btn">Import Workouts…<input type="file" accept="application/json,.json" hidden data-change="importWorkouts"></label></section>
  ${nutritionSettingsCard()}
  ${wearablesSettingsCard()}
  <section class="card form"><h3>About and support</h3><a class="btn" href="./terms.html">Terms of use</a>
  <a class="btn" href="./privacy.html">Privacy and data</a>
  <p class="caption">${NOT_A_PRO}</p>
  <a class="btn" href="https://batesai.org" target="_blank" rel="noopener">Learn more at batesai.org</a>
  <a class="btn" href="mailto:help@batesai.org?subject=Endgame%20Fitness%20support">Email support: help@batesai.org</a></section>`)}
  <footer class="copyright">${COPYRIGHT}<br><a href="./terms.html">Terms of use</a> · <a href="./privacy.html">Privacy and data</a></footer></div>`;
}
// ---------- Phone app (7.58.0): install, offline, screen on, background alerts. Rules and limits: native.mjs, Docs/NATIVE_FEEL.md ----------
/** Preview builds only: says the data is made up, so a screenshot is never mistaken for a real player's (test-mode.mjs). */
const testModeBar = () => (store.testMode && TM.isPreviewHost(location.hostname) ? `<div class="test-bar" role="status">${I("info")}<span><b>Test mode.</b> Sample data on a draft build. The live app never shows this.</span></div>` : "");
/** A preview build opened with ?testmode=1 and nothing saved yet: a sample athlete past setup, with sample workouts.
 *  The safety terms stay unaccepted (Home keeps its "I Agree" banner). Never runs on the live app (TM.testModeAllowed). */
function seedTestMode() {
  store.deviceOnly = true; store.testMode = true;
  store.currentPlayerId = L.addPlayer(store, { name: TM.SAMPLE_ANSWERS.name, symbol: 4, colorIndex: 3 }).id;
  ui.onboarding = null; Object.assign(ob(), TM.SAMPLE_ANSWERS);
  finishOnboarding({ skipped: true, testMode: true });
  const t = T();
  for (const s of TM.sampleSessions(Date.now())) { t.sessions.push(s); try { L.applySession(store, cur().id, s); } catch {} }
  persist(); route();
}
function offlineBar() {
  if (ui.online || ui.offlineBarOff) return "";
  const waiting = ui.user && syncPending();
  return `<div class="offline-bar" role="status">${I("wifiOff")}<span><b>Offline.</b> ${waiting ? "Your workouts are saved on this device and sync to your account when you're back online." : "Everything still works and saves on this device."}</span><button class="x" data-act="offlineBarOff" aria-label="Dismiss">${I("close")}</button></div>`;
}
function alertsLine(s) {
  const perm = NV.alertPermission();
  if (perm === "unsupported") return NV.isIOS() && !NV.isStandalone() ? "On iPhone, timer alerts need the app on your home screen first (Share, then Add to Home Screen)." : "This browser can't show timer alerts.";
  if (perm === "denied") return "Notifications are blocked for this site. Turn them on in your phone's settings for Endgame Fitness, then switch this on again.";
  if (s.bgAlerts && perm === "granted") return NV.isIOS() ? "On: the time your rest ends shows when you leave the app. iPhone pauses web apps in the background, so the end-of-rest alert can't ring there; keep the screen on instead." : "On: leave the app mid-rest and you get the time it ends, then an alert when it's over.";
  return "Leave the app mid-rest and get the time it ends, then an alert when it's over. Your phone asks first.";
}
function phoneAppCard(s) {
  const adv = NV.installState();
  const install = adv.show ? `<div class="install-row">${I("download")}<span><b>${esc(adv.title)}</b><small>${esc(adv.text)}</small></span>${adv.button ? `<button class="btn primary sm" data-act="installApp">${esc(adv.button)}</button>` : ""}</div>` : "";
  return `<section class="card form phone-app"><h3>Phone App</h3>${install}
  <label class="toggle"><span>Keep the screen on during workouts</span><input type="checkbox" name="keepAwake" ${s.keepAwake !== false ? "checked" : ""} data-change="setting"></label>
  <label class="toggle"><span>Timer alerts when you leave the app</span><input type="checkbox" name="bgAlerts" ${s.bgAlerts && NV.alertPermission() === "granted" ? "checked" : ""} data-change="setting"></label>
  <p class="caption">${esc(alertsLine(s))}</p>
  <p class="caption">Works offline. Workouts sync when you're back online.</p></section>`;
}
async function askForAlerts() {
  const r = await NV.askAlertPermission();
  if (r !== "granted") { T().settings.bgAlerts = false; persist(); note(r === "unsupported" ? alertsLine(T().settings) : "Notifications weren't allowed, so timer alerts stay off."); }
  else note("Timer alerts are on.");
  render();
}
function accountSheet() {
  const p = cur(), g = G();
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>Player</h2><button class="btn primary sm" data-act="closeSheet">Done</button></header>
  <section class="form"><h3>Player</h3><div class="row-between">${badge(p, 48)}<b>${esc(p?.name)}</b><button class="btn sm" data-act="editPlayer" data-id="${p?.id}">Edit</button></div>
  <button class="btn" data-act="switchPlayer">Switch player</button>
  ${ui.user && cur() && !isLinked() ? `<p class="caption">Your account saves <b>${esc(linkedName())}</b>. ${esc(p?.name)} is saved on this device only.</p><button class="btn" data-act="linkAccount">Use My Account for ${esc(p?.name)}</button>` : ""}
  ${ui.user ? `<button class="btn" data-act="signOut">Sign out of BatesAI</button><button class="btn" data-act="deleteAccountOpen">Delete My Endgame Account</button>` : `<a class="btn" href="${signInUrl("google")}">Sign in to BatesAI (optional)</a>`}</section>
  <section class="form"><h3>Backup</h3><button class="btn" data-act="exportMove">Move to endgamefitness.app…</button><label class="btn">Import move file…<input type="file" accept="application/json,.json" hidden data-change="importMove"></label><p class="caption">Takes your program, training log and food diary with you.</p><div class="row"><button class="btn" data-act="shortcuts">Keyboard shortcuts…</button></div><button class="btn" data-act="exportPlayer">Export backup…</button><label class="btn">Import a player from a backup…<input type="file" accept="application/json,.json" hidden data-change="importPlayer"></label><p class="caption">Saves this player's whole history. Import it on any device.</p></section>
  <section class="form"><h3>Avatar</h3>${g.avatar ? `<div class="row-between">${AV.blobSvg(AV.evolved(g.avatar, g.level, g.totalVolume), 96)}<p class="caption">${esc(AV.progressDescription(AV.evolved(g.avatar, g.level, g.totalVolume)))}</p></div><label class="field">Colour<select name="avColor" data-change="avColor">${Object.entries(AV.COLORS).map(([c, [, lv]]) => `<option value="${c}" ${g.avatar.skinColor === c ? "selected" : ""} ${lv > g.level ? "disabled" : ""}>${c}${lv > g.level ? ` (level ${lv})` : ""}</option>`).join("")}</select></label>` : `<p class="caption">Make a blob avatar roughly like you. It grows with the volume you lift.</p>`}<button class="btn" data-act="avatarStart">${g.avatar ? "Edit avatar" : "Create your avatar"}</button></section>
  <section class="form"><h3>Hero</h3><p>Level ${g.level} · ${R.rankBand(g.level)} · ${R.HERO_CLASSES[L.heroClassFor(g)][2]}</p></section>
  <section class="form"><h3>Profile</h3><label class="field">Hero name<input name="heroName" value="${esc(p?.name)}"></label><label class="field">Bio (optional)<input name="bio" maxlength="160" value="${esc(g.bio)}"></label>
  <label class="field">Title<select name="titlePick"><option value="">Rank: ${R.rankBand(g.level)}</option>${g.titles.map(t => `<option ${g.title === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
  <label class="field">Aura<select name="auraPick"><option value="">None</option>${g.cosmetics.map(c => `<option ${g.cosmetic === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
  <p class="caption">Earn more from levels, achievements and seasons.</p><button class="btn" data-act="saveProfile">Save profile</button></section>
  ${goalLevelsSection(PG.normalizeAnswers(T().programming || {}), g.isPublic)}
  <section class="form"><h3>Privacy</h3><label class="toggle"><span>Public profile</span><input type="checkbox" name="isPublic" ${g.isPublic ? "checked" : ""} data-change="isPublic"></label><p class="caption">On: you are listed on the public leaderboard. Off: only friends and groupmates see you.</p>${ui.user && isLinked() ? `${seenAsRow()}<p class="caption">Leaderboards, the feed and friends show this name only. Never your full account name or your account picture.</p>` : ""}</section>
  <section class="form"><h3>Safety and help</h3><button class="btn" data-act="painPlan">Injury and pain guide</button><p class="caption">Questions? <a href="mailto:help@batesai.org">help@batesai.org</a></p></section>
  <section class="form"><button class="btn danger" data-act="deletePlayer" data-id="${p?.id}">Delete player…</button></section></div></div>`;
}
function avatarSheet(s) {
  const d = s.draft, step = AV.STEPS[s.step];
  if (!step) return `<div class="sheet-wrap"><div class="sheet small center"><h2>Meet Your Avatar!</h2><p class="muted">This is your starting point. Watch it transform as you get stronger!</p>${AV.blobSvg(AV.evolved(d, G().level, G().totalVolume), 160)}<p class="caption">It gains muscle as you lift. New colours unlock with levels.</p><footer class="row-end"><button class="btn" data-act="avatarBack">Back</button><button class="btn primary" data-act="avatarSave">Save avatar</button></footer></div></div>`;
  const [key, q, sub, opts] = step;
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Create Your Avatar</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header><p class="muted">Make your avatar roughly similar to yourself to get started!</p><div class="center">${AV.blobSvg(d, 120)}</div><h3>${q}</h3>${sub ? `<p class="caption">${sub}</p>` : ""}
  <div class="cards2">${opts.map(o => `<button class="goal ${d[key] === o ? "on" : ""}" data-act="avatarPick" data-k="${key}" data-v="${o}"><b>${o}</b></button>`).join("")}</div>
  <footer class="row-end">${s.step ? `<button class="btn" data-act="avatarBack">Back</button>` : ""}<button class="btn primary" data-act="avatarNext">${s.step === AV.STEPS.length - 1 ? "See My Avatar!" : "Next"}</button></footer></div></div>`;
}
function playerEditor(s) {
  const p = store.players.find(x => x.id === s.id);
  const sym = s.symbol ?? p?.symbol ?? 0, col = s.color ?? p?.colorIndex ?? L.DEFAULT_COLOR;
  const emoji = s.emoji !== undefined ? s.emoji : p?.avatarEmoji || "", img = s.img !== undefined ? s.img : p?.avatarImg || "";
  const badges = p ? unlockedBadges(L.game(store, p.id)) : [];
  const canGoogle = !!L.googlePictureFor(store, p, ui.user, { ignoreSetting: true }), useG = s.gpic ?? p?.useGooglePic !== false;
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>${p ? "Edit player" : "New player"}</h2></header>
  <div class="center">${badge({ id: p?.id, useGooglePic: canGoogle && useG, symbol: sym, colorIndex: col, avatarEmoji: emoji, avatarImg: img }, 84)}</div>
  ${canGoogle ? `<label class="toggle"><span>Use my Google picture</span><input type="checkbox" name="useGooglePic" data-change="pedGoogle" ${useG ? "checked" : ""}></label><p class="caption">From the Google account you signed in with. Turn it off to use the picture below.</p>` : ""}
  <h3>Profile picture</h3><div class="row2"><label class="btn file-btn">${I("camera")} Upload photo<input type="file" accept="image/png,image/jpeg,image/webp" data-change="pedPhoto" hidden></label></div>
  ${img ? `<button class="btn sm" data-act="pedClearPhoto">Remove photo</button>` : ""}<p class="caption">Stays on this device and in your account backup.</p>
  ${badges.length ? `<p class="caption">Achievement badges you've unlocked:</p><div class="symgrid">${badges.map(b => `<button data-act="pedBadge" data-e="${b}" aria-label="Badge ${b}">${I(b)}</button>`).join("")}</div>` : ""}
  <label class="field">Name<input name="pname" value="${esc(s.draftName ?? p?.name ?? "")}" maxlength="40"></label>${s.error ? `<p class="error">${esc(s.error)}</p>` : ""}
  <h3>Avatar</h3><div class="symgrid">${L.SYMBOLS.map((e, i) => `<button class="${i === sym ? "on" : ""}" data-act="pedSym" data-i="${i}" aria-label="Symbol ${e}">${I(e)}</button>`).join("")}</div>
  <div class="dots">${L.COLOR_ORDER.map((i, n) => `<button class="${i === col ? "on" : ""}" style="--c:${L.COLORS[i]}" data-act="pedCol" data-i="${i}" aria-label="Colour ${n + 1}"></button>`).join("")}</div>
  <label class="toggle"><span>Lock with a PIN</span><input type="checkbox" name="usePin" ${s.usePin ?? !!p?.pinHash ? "checked" : ""}></label>
  <label class="field pin-new">${p?.pinHash ? "New PIN (leave empty to keep)" : "4-digit PIN"}<input name="pin" inputmode="numeric" maxlength="4" autocomplete="off"></label>
  ${p?.pinHash ? `<label class="field">Current PIN (to change or remove it)<input name="oldPin" inputmode="numeric" maxlength="4" autocomplete="off"></label>` : ""}
  <p class="caption">Optional. Keeps someone else from logging sets as you.</p>
  <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="savePlayer" data-id="${p?.id || ""}">${p ? "Save" : "Create"}</button></footer></div></div>`;
}
function managePlayers() {
  return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Players</h2><button class="btn primary sm" data-act="closeSheet">Done</button></header>${store.players.map(p => `<div class="row-between">${badge(p, 36)}<b>${esc(p.name)}</b><button class="btn sm" data-act="editPlayer" data-id="${p.id}">Edit…</button><button class="btn sm danger" data-act="deletePlayer" data-id="${p.id}">Delete…</button></div>`).join("")}</div></div>`;
}
function pinSheet(s) {
  const p = store.players.find(x => x.id === s.id);
  return `<div class="sheet-wrap"><div class="sheet small"><div class="center">${badge(p, 64)}</div><h2 class="center">Enter ${esc(p.name)}'s PIN</h2><label class="field">PIN<input name="pinEntry" inputmode="numeric" maxlength="4" autocomplete="off" autofocus></label>${s.error ? `<p class="error">That PIN doesn't match.</p>` : ""}<footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="unlock" data-id="${p.id}">Unlock</button></footer></div></div>`;
}

function restoreFailed() {
  return `<main class="center-card"><section class="card signin">${dragon(120)}<h1 class="grad">Couldn't load your account</h1>
  <p class="muted">Your answers didn't load. Check your connection and try again.</p>
  <button class="btn primary wide" data-act="retryRestore">Try again</button>
  <button class="btn link" data-act="skipRestore">Answer the questions instead</button></section></main>`;
}

// ---------- Routing ----------
function route() {
  const p = cur();
  if (!p) ui.stage = "picker";
  else if (!L.game(store, p.id).onboarded) ui.stage = ui.restoreFailed ? "restorefail" : "onboarding";
  else ui.stage = "app";
  if (ui.stage === "app" && PM.keepAge(T())) saveSoon(); // a year on, a year older
  render();
  if (ui.stage === "app" && !ui.goalChecked) { ui.goalChecked = true; goalProgressCheck(); } // once per launch: level-up earned? new mesocycle to step up into?
}
export function selectPlayer(id) {
  store.currentPlayerId = id;
  persist(); ui.sheet = null; route(); handleDeepLinks();
}
// Replacing the DOM blurs a focused input, and a changed number box fires "change" on blur: that handler's render must
// wait for this one to finish (a nested innerHTML set throws "The node to be removed is no longer a child").
let rendering = false, renderAgain = false;
/** How many things the player started are still running. While one is, the screen is its to redraw as it likes. */
let acting = 0;
function act(fn, ...args) {
  acting++;
  let out;
  try { out = fn(...args); } catch (e) { acting--; throw e; }
  return Promise.resolve(out).finally(() => { acting--; });
}
function doRender() {
  if (rendering) { renderAgain = true; return; }
  if (holdPaint()) return; // the keyboard or finger is still on its way somewhere (keys.mjs)
  rendering = true;
  try { paint(); }
  catch (e) { if (typeof window !== "undefined" && !window.__egfReady && window.__egfLaunchProblem) { console.error(e); window.__egfLaunchProblem(e); } else throw e; } // never a silent "Loading…"
  finally { rendering = false; }
  if (renderAgain) { renderAgain = false; doRender(); }
}
/** GUI idea 8 (8.16.0): the sub-tab strip fades at an edge that has more pages past it (core.mjs stripFades). */
function stripEdges(strip) {
  const f = stripFades(strip), nav = strip.parentElement;
  nav?.classList.toggle("fade-l", f.left); nav?.classList.toggle("fade-r", f.right);
}
/** Persistent Resume Workout bar shown on every page while a workout is open and not currently on screen.
 *  Home's Today card and the Workout page's own banner already carry End and Resume, so the bar stays off those two (8.53.0). */
export function resumeBar(t = safeT()) {
  const a = t?.active;
  if (!a || ui.tab === "workouts" || ui.tab === "dashboard") return "";
  const done = (a.exercises || []).reduce((n, e) => n + (e.sets || []).filter(s => s.completed).length, 0);
  const total = (a.exercises || []).reduce((n, e) => n + (e.skipped ? 0 : (e.sets || []).length), 0);
  const secs = Math.max(0, Math.floor((Date.now() - (a.startedAt || Date.now())) / 1000));
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  return `<div class="resume-bar" role="region" aria-label="Active workout"><span class="resume-ic" aria-hidden="true">${I("dumbbell", { size: 16 })}</span><div class="resume-info"><b>${esc(a.name || "Workout in progress")}</b><small><span id="resumeElapsed">${clock}</span> · ${done}${total ? `/${total}` : ""} sets</small></div><div class="resume-btns"><button type="button" class="btn sm" data-act="endWorkoutAsk">End</button><button type="button" class="btn sm primary" data-act="resumeWorkout">Resume</button></div></div>`;
}
function paint() {
  const root = document.getElementById("app");
  if (!root) return;
  // The launch screen (a plain "loading" line, no logo: the dragon never flashes while the app starts) never changes once
  // shown. Background calls that finish meanwhile all call render(); leave it as it is until the stage moves on.
  if (ui.stage === "start" && ui.paintedStage === ui.stage && root.firstElementChild) return;
  let html;
  if (ui.stage === "start") html = `<main class="center-card launch">${shimmer("the app", 4)}</main>`; // idea 39
  else if (ui.stage === "signin") html = signIn();
  else if (ui.stage === "picker") html = picker() + sheets();
  else if (ui.stage === "restorefail") html = restoreFailed();
  else if (ui.stage === "onboarding") html = onboarding();
  else html = `<div class="shell">${showUpdateBar(ui, safeT()) ? updateBarHtml() : ""}${sidebar()}<main class="content" id="content" data-tab="${ui.tab}">${subtabs()}${testModeBar()}${offlineBar()}${resumeBar()}${content()}</main>${tabbar()}</div>${sheets()}`;
  // Keep every scroll position (page, sheets, onboarding) across re-renders so answer edits don't jump to the top.
  const SCROLLERS = ["#content", ".sheet", ".sheet-wrap", ".onboarding", "main"];
  const saved = SCROLLERS.map(q => document.querySelector(q)?.scrollTop || 0), winY = window.scrollY;
  // A redraw nobody asked for (a sync finished, a list loaded) keeps what is typed in fields that are only read on a button press.
  const typed = acting || ui.paintedStage !== ui.stage ? [] : typedFields(root);
  // The fixed bottom menu is rebuilt on every action; on mobile that flickers and can land it higher up for a frame.
  // Its markup only changes with the tab, so an unchanged bar keeps its live node instead of a fresh one.
  const oldBar = root.querySelector("nav.tabbar");
  keepPlace(root, ui.sheet?.name, () => { root.innerHTML = iconizeHtml(html); restoreTyped(root, typed);
    const cur = root.querySelector("nav.tabbar");
    if (oldBar && cur && cur.outerHTML === oldBar.outerHTML) cur.replaceWith(oldBar); }); ui.paintedStage = ui.stage;
  { const t = safeT(); NV.keepScreenOn(ui.stage === "app" && !!t?.active && t.settings?.keepAwake !== false); } // screen stays on during a workout (7.58.0)
  if (ui.stage !== "start" && typeof window !== "undefined") window.__egfReady = true; // launch-guard.mjs: a real screen is up
  SCROLLERS.forEach((q, i) => { const el = document.querySelector(q); if (el && saved[i]) el.scrollTop = saved[i]; });
  if (winY) window.scrollTo(0, winY);
  { const strip = document.querySelector(".subtabs-in"), on = strip?.querySelector(".on"); if (on) strip.scrollLeft = Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2); // the open page's name is always readable in the strip
    if (strip) { const edges = () => stripEdges(strip); strip.onscroll = edges; edges(); } }
  runAfterRender();
}
setRender(doRender);
initLanding(route, checkAuth);

// ---------- Actions ----------
Object.assign(actions, {
  async deviceOnly() { await checkAuth(); if (!ui.user) { store.deviceOnly = true; persist(); } route(); },
  dismissInvite() { clearInvite(); render(); },
  lpHome() { // back from setup to the home page: drop the unused player the "Start" button made
    const p = cur();
    if (p && !L.game(store, p.id).onboarded && !L.training(store, p.id).sessions.length) L.deletePlayer(store, p.id);
    if (!store.players.length) store.deviceOnly = false;
    persist(); clearLandingPlan(); ui.onboarding = null; ui.stage = store.players.length ? "picker" : "signin"; render(); window.scrollTo(0, 0);
  },
  async retryRestore() { authPromise = null; ui.authChecked = false; ui.stage = "start"; render(); await checkAuth(); route(); },
  skipRestore() { ui.restoreFailed = false; route(); },
  tab(el) { ui.tab = TAB_ALIASES[el.dataset.tab] || el.dataset.tab; ui.sheet = null; render(); if (ui.tab === "workouts" && T().active) resumeScroll(); else { document.getElementById("content")?.scrollTo(0, 0); window.scrollTo(0, 0); } },
  reloadApp() { location.reload(); },
  async installApp() { const r = await NV.promptInstall(); if (r === "accepted") note("Endgame Fitness is going on your home screen."); render(); },
  dismissUpdate() { ui.updateDismissed = true; render(); },
  closeSheet, closeSheetBg(el, ev) { if (ev.target === el) closeSheet(); },
  shortcuts() { openSheet("shortcuts"); },
  communityTo(el) { ui.tab = "community"; ui.community = el.dataset.s; render(); },
  pickPlayer(el) { const p = store.players.find(x => x.id === el.dataset.id); if (p.pinHash) openSheet("pin", { id: p.id }); else selectPlayer(p.id); },
  async unlock(el) { const id = el.dataset.id; const p = store.players.find(x => x.id === id); if (await L.pinMatches(p, val("pinEntry"))) selectPlayer(id); else openSheet("pin", { id, error: true }); },
  viewPlayer(el) { openSheet("playerProfile", { id: el.dataset.id }); },
  pedBadge(el) { Object.assign(ui.sheet, { emoji: el.dataset.e, img: "", draftName: val("pname") }); render(); },
  pedClearPhoto() { Object.assign(ui.sheet, { img: "", draftName: val("pname") }); render(); },
  editPlayer(el) { openSheet("playerEditor", { id: el.dataset.id || null }); },
  managePlayers() { openSheet("managePlayers"); },
  pedSym(el) { Object.assign(ui.sheet, { emoji: "", img: "", symbol: Number(el.dataset.i), draftName: val("pname"), usePin: checked("usePin") }); render(); },
  pedCol(el) { Object.assign(ui.sheet, { color: Number(el.dataset.i), draftName: val("pname"), usePin: checked("usePin") }); render(); },
  async savePlayer(el) {
    const id = el.dataset.id || null, name = val("pname").trim(), pin = val("pin"), usePin = checked("usePin"), s = ui.sheet;
    const existing = store.players.find(x => x.id === id);
    const err = L.validatePlayerName(store, name, id) || (usePin && (pin || !existing?.pinHash) && !/^\d{4}$/.test(pin) ? "A PIN is 4 digits." : null); // turning the lock on needs a PIN; an empty box only keeps one that is already set
    if (err) { Object.assign(s, { error: err, draftName: name, usePin }); return render(); }
    if (existing?.pinHash && (!usePin || pin) && !(await L.pinMatches(existing, val("oldPin")))) { Object.assign(s, { error: "Enter the current PIN to change or remove it.", draftName: name, usePin }); return render(); }
    const symbol = s.symbol ?? existing?.symbol ?? 0, colorIndex = s.color ?? existing?.colorIndex ?? L.DEFAULT_COLOR;
    const avatarEmoji = (s.emoji !== undefined ? s.emoji : existing?.avatarEmoji || "").trim() || null, avatarImg = (s.img !== undefined ? s.img : existing?.avatarImg) || null;
    if (existing) {
      Object.assign(existing, { name, symbol, colorIndex, avatarEmoji, avatarImg });
      if (document.querySelector('[name="useGooglePic"]')) existing.useGooglePic = checked("useGooglePic"); // only offered on the signed-in account's player
      if (!usePin) existing.pinHash = null; else if (pin) { existing.pinHash = await L.pinHash(existing.id, pin); delete existing.pinSalt; }
    } else {
      const p = L.addPlayer(store, { name, symbol, colorIndex }); Object.assign(p, { avatarEmoji, avatarImg });
      if (usePin) p.pinHash = await L.pinHash(p.id, pin);
      if (ui.stage === "picker") { persist(); return selectPlayer(p.id); }
    }
    persist(); closeSheet();
  },
  deletePlayer(el) {
    const p = store.players.find(x => x.id === el.dataset.id);
    if (!p || !confirm(`Delete ${p.name}?\n\nTheir progress, workout log and food diary are erased from this device.${ui.user && isLinked(p.id) ? " Their account copy stays in the cloud, but it will not come back to this device." : ""}`)) return;
    forgetPlayer(p.id); ui.sheet = null; route();
  },
  switchPlayer() { store.currentPlayerId = null; persist(); ui.sheet = null; route(); },
  obPick(el) { ob()[el.dataset.k] = el.dataset.v; render(); },
  obDbToggle(el) {
    const o = ob(), w = Number(el.dataset.w), list = new Set((o.dbMissing || []).map(Number));
    list.has(w) ? list.delete(w) : list.add(w);
    o.dbMissing = [...list].sort((a, b) => a - b); render();
  },
  obExperience(el) { const o = ob(); o.trainingYears = Number(el.dataset.v) || 0; o.yearsAnswered = true; o.experience = PM.levelFor(o.trainingYears); render(); },
  obBack() { ob().step = Math.max(0, ob().step - 1); render(); },
  obChangeGoal() { const o = ob(); o.changeGoal = true; o.step = stepIds(o).indexOf("goal"); render(); },
  obRehab() { const o = ob(); o.injured = o.injured ? null : newIntake(null); render(); },
  settingsJump(el) { // idea 10: the Mac side index; no smooth scroll under Reduce Motion (idea 48)
    const to = document.getElementById(el.dataset.id); if (!to) return;
    try { to.scrollIntoView({ behavior: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ? "auto" : "smooth", block: "start" }); } catch { to.scrollIntoView(); }
    to.classList.remove("set-flash"); void to.offsetWidth; to.classList.add("set-flash");
  },
  agreeTerms() { T().settings.terms = { v: TERMS_VERSION, at: Date.now() }; persist(); render(); },
  obSkip() { // after the waiver: build a starter plan from what's filled in so far plus safe defaults
    const o = ob(); if (!o.waiver) return;
    if (!o.name.trim()) o.name = cur()?.name || "Athlete";
    // The program needs numbers to start from. They are remembered as guesses, so nothing presents them as yours (nutrition asks instead).
    o.assumed = [];
    if (!/^\d+$/.test(o.age) || !(Number(o.age) > 0)) { o.age = "30"; o.assumed.push("age"); }
    if (!(Number(o.weight) > 0)) { o.weight = o.units === "metric" ? "77" : "170"; o.assumed.push("weight"); }
    if (!(obHeight(o) > 0)) { Object.assign(o, { ft: 5, inch: 7, cm: 170 }); o.assumed.push("height"); }
    if (!o.pursuit) o.goalSkipped = true;
    finishOnboarding({ skipped: true });
  },
  dismissSetup() { delete T().setupSkipped; persist(); render(); },
  dismissSaveHint() { store.saveHintDismissed = true; persist(); render(); },
  offlineBarOff() { ui.offlineBarOff = true; render(); },
  obNext() {
    const o = ob(); if (!canContinue(o)) return;
    const id = stepIds(o)[o.step];
    if (id === "profile") return finishOnboarding();
    if (id === "needs" && o.pursuit && GL.goalNeeds(o.pursuit.id, o.pursuit.level).skills.length) o.skillsAnswered = true; // they were asked: none ticked means none yet
    if (id === "equipment") o.equipment = o.equipment || "Full Gym";
    if ((id === "rehab" || (id === "waiver" && goalChosen(o))) && !o.medicalShown) { o.medicalShown = true; ui.sheet = { name: "medical" }; } // the goal step shows it otherwise
    o.step++; render();
  },
  avatarStart() { openSheet("avatar", { step: 0, draft: AV.decodeAvatar(G().avatar), back: "account" }); },
  avatarPick(el) { ui.sheet.draft[el.dataset.k] = el.dataset.v; render(); },
  avatarNext() { ui.sheet.step++; render(); },
  avatarBack() { ui.sheet.step = Math.max(0, ui.sheet.step - 1); render(); },
  avatarSave() { G().avatar = AV.evolved(ui.sheet.draft, G().level, G().totalVolume); persist(); openSheet("account"); note("Avatar saved."); },
  nextInsight() { ui.insightIdx = (ui.insightIdx || 0) + 1; render(); },
  startToday() { const w = todaysWorkout(T()); startScheduled(w || null); },
  missDoToday() { const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(12, 0, 0, 0); startScheduled(todaysWorkout(T(), y) || null); },
  missSkipIt() {
    const t = T(), y = new Date(); y.setDate(y.getDate() - 1); y.setHours(12, 0, 0, 0);
    const w = todaysWorkout(t, y); if (!w) return;
    const e = SR.skipEntry({ at: y.getTime(), label: w.workoutType, dayIndex: w.dayIndex ?? null, reason: "other", note: "Missed yesterday, left skipped" });
    if (!e) return;
    t.workoutSkips = [...(t.workoutSkips || []), e].slice(-SR.MAX_LOG);
    persist(); saveAnswersToAccount(); render(); note(`Yesterday's ${w.workoutType} is marked skipped. Your next workout stays on its usual day.`);
  },
  claimQuest(el) { const r = L.claimQuest(store, cur().id, el.dataset.id, now()); persist(); saveSoon(); if (T().settings.xpPopups && r.xp > 0) JOY.cheerSet({ el, gain: r.xp, counter: false }); else note(`+${r.xp} XP`); if (r.levelUp) openSheet("levelup", { level: r.levelUp }); else render(); },
  logPain(el) { const ei = Number(el.dataset.ei), e = T().active?.exercises?.[ei]; if (e) openSheet("logPain", { exercise: e.baseName || e.name, ei }); }, // from a workout: "during this exercise" is the default and the exercise (and later ones that load the joint) are skipped or swapped
  limitEx(el) { const ei = Number(el.dataset.ei); if (T().active?.exercises?.[ei]) openSheet("limitForm", { ei }); },
  quickLimiter(el) {
    const ei = Number(el.dataset.ei), e = Number.isInteger(ei) ? T().active?.exercises?.[ei] : null; if (!e) return;
    const muscle = el.dataset.muscle || "";
    if (!muscle) return;
    const cls = FL.classifyLimiter(muscle, e);
    const rating = FL.exerciseRating(e);
    e.limiter = muscle;
    e.fatigue = FL.normalizeFatigue({ muscle, ...(rating || {}), role: cls.role, target: cls.role === "target" }, muscle);
    persist(); render();
    note(`Logged: ${FL.formatFatigue(e.fatigue, e.limiter)}.`);
  },
  saveLimiter() {
    const ei = ui.sheet?.ei, e = Number.isInteger(ei) ? T().active?.exercises?.[ei] : null; if (!e) return;
    const v = val("limiter") || "";
    if (v) {
      const cls = FL.classifyLimiter(v, e);
      const rawEff = val("limiterEffort") || "";
      let rating = FL.exerciseRating(e);
      if (rawEff.startsWith("rir:")) {
        const n = Math.max(0, Math.min(5, Math.round(Number(rawEff.slice(4)))));
        if (Number.isFinite(n)) rating = { mode: "rir", value: n, rir: n };
      } else if (rawEff.startsWith("rpe:")) {
        const n = Math.max(5, Math.min(10, Math.round(Number(rawEff.slice(4)))));
        if (Number.isFinite(n)) rating = { mode: "rpe", value: n, rir: Math.max(0, Math.min(5, 10 - n)) };
      }
      e.limiter = v;
      e.fatigue = FL.normalizeFatigue({ muscle: v, ...(rating || {}), role: cls.role, target: cls.role === "target" }, v);
    } else {
      delete e.limiter;
      delete e.fatigue;
    }
    persist(); closeSheet(); note(v ? `Logged: ${FL.formatFatigue(e.fatigue, e.limiter)}. Future workouts will adapt from this.` : "Cleared.");
  },
  deletePain(el) {
    L.removePain(store, cur().id, el.dataset.id);
    const acc = PM.accommodatePain(T(), Date.now());
    persist(); syncPainLog(cur().id); if (acc.changed) saveAnswersToAccount({ edited: false, reason: "answers" });
    render(); if (acc.changed) note(acc.notes[0]);
  },
  openAccount() { openSheet("account"); },
  reviewProgramming() { T().programmingReview = null; persist(); actions.pfEdit(); },
  dismissReview() { T().programmingReview = null; persist(); render(); saveAnswersToAccount(); },
  saveProfile() {
    const p = cur(), g = G(), name = val("heroName").trim();
    const err = L.validatePlayerName(store, name, p.id); if (err) return note(err);
    p.name = name; g.bio = val("bio").trim().slice(0, 160); g.title = val("titlePick") || null; g.cosmetic = val("auraPick") || null; persist(); note("Profile saved."); render(); saveAnswersToAccount(); syncSocialProfile();
  },
  exportPlayer() { download(`endgame-fitness-${cur().name}.json`, L.exportPlayer(store, cur().id)); },
  exportWorkouts() { try { download("endgame-fitness-workouts.json", L.exportWorkouts(T().sessions)); note(`Exported ${plural(T().sessions.length, "workout")}.`); } catch { note("Export failed."); } },
  exportMove() {
    try {
      const keys = {};
      for (let i = 0; i < globalThis.localStorage.length; i++) {
        const k = globalThis.localStorage.key(i);
        if (/^(endgamefitness[.-]|endgame-fitness|portiondaily\.)/.test(k || "")) keys[k] = globalThis.localStorage.getItem(k);
      }
      if (!Object.keys(keys).length) return note("Nothing saved on this device yet.");
      download("endgamefitness-move.json", JSON.stringify({ app: "endgamefitness-move", v: 1, exportedAt: Date.now(), origin: location.origin, keys }));
      note(`Move file downloaded (${Object.keys(keys).length} saved items). Open the new address and import it there.`);
    } catch { note("Export failed."); }
  },
  linkAccount() {
    const p = cur(); if (!p || !confirm(`Use your account for ${p.name}?\n\nIt stops saving ${linkedName()}. The workouts already in the account are added to ${p.name}.`)) return;
    if (linkAccountTo(p.id)) saveAnswersToAccount({ edited: false, reason: "workouts" }).finally(render);
  },
  deleteAccountOpen() { openSheet("deleteAccount", {}); },
  async deleteAccount() {
    if (val("delConfirm").trim().toUpperCase() !== "DELETE") return note("Type DELETE to confirm.");
    try { await api("account", "DELETE", { confirm: "DELETE" }); }
    catch { return note("Couldn't delete it. Check your connection and try again."); }
    // A deleted account is never restored: its player leaves this device too, so signing in again cannot upload it back.
    forgetPlayer(store.membershipLinks?.[ui.user.membership_user_id || ui.user.id], { unlink: true });
    ui.user = null; ui.cloud = null; ui.cloudStatus = ""; ui.srv = {}; ui.social = null; markSyncPending(false); ui.sheet = null; route();
    note("Your Endgame account is deleted.");
  },
  async signOut() { try { await api("logout", "POST", {}); } catch {} try { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }); } catch {} ui.user = null; ui.srv = {}; ui.social = null; render(); },
  step(el) {
    const box = el.closest(".stepper"), input = box.querySelector("input"), out = box.querySelector("output");
    const v = Math.min(Number(box.dataset.max), Math.max(Number(box.dataset.min), Number(input.value) + Number(el.dataset.dir) * Number(box.dataset.step)));
    input.value = v; out.textContent = (out.textContent.match(/[^\d.-]+$/) ? v + out.textContent.match(/[^\d.-]+$/)[0] : v);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  },
});
export function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const changes = {
  setting(el) {
    const s = T().settings; s[el.name] = el.type === "checkbox" ? el.checked : Math.max(0, Number(el.value) || 0); persist();
    if (el.name === "bgAlerts" && el.checked) askForAlerts(); // the phone's own permission question, from this tap (7.58.0)
    if (el.name === "keepAwake" || el.name === "deepCoaching") render();
    if (el.name === "inDepthTraining") { if (el.checked) PM.refreshFatigue(T()); saveSoon(); render(); }
  },
  isPublic(el) { G().isPublic = el.checked; saveAnswersToAccount(); }, // the board reads it from the account, so it has to get there
  avColor(el) { if (G().avatar) { G().avatar.skinColor = el.value; G().avatar = AV.evolved(G().avatar, G().level, G().totalVolume); persist(); render(); } },
  async importWorkouts(el) {
    const text = await el.files[0]?.text(); if (!text) return;
    const r = L.importWorkouts(T().sessions, text);
    if (r.error) return note(r.error);
    T().sessions = r.sessions; persist(); note(`Imported ${plural(r.added, "workout")}.`); render();
  },
  async importMove(el) {
    const text = await el.files?.[0]?.text(); if (!text) return;
    let doc; try { doc = JSON.parse(text); } catch { return note("That file could not be read."); }
    if (!doc || doc.app !== "endgamefitness-move" || typeof doc.keys !== "object") return note("That is not an Endgame Fitness move file.");
    const names = Object.keys(doc.keys);
    if (!names.length) return note("That move file is empty.");
    if (!confirm(`Import ${names.length} saved items from ${doc.origin || "the other address"}?\n\nThis overwrites what's saved here. This cannot be undone.`)) return;
    try { for (const [k, v] of Object.entries(doc.keys)) globalThis.localStorage.setItem(k, v); } catch { return note("Import failed: storage is full or blocked."); }
    location.reload();
  },
  async importPlayer(el) {
    const text = await el.files[0]?.text(); if (!text) return;
    try { const id = L.importPlayer(store, text); PM.ensureProgram(L.training(store, id), L.game(store, id)); persist(); note("Player imported."); if (ui.stage === "picker") selectPlayer(id); else render(); } catch (e) { note(e.message); }
  },
};
function onChange(ev) {
  const el = ev.target;
  if (el.name === "units" && ui.stage === "app" && ui.tab === "settings") { G().units = el.value; persist(); render(); return; }
  if (el.name === "appTheme") { setTheme(el.value); render(); return; } // Appearance (7.56.0): Dark, Light or match the device
  if (el.dataset.ob) { const o = ob(); if (el.dataset.ob === "units" && el.value !== o.units) convertBody(o, el.value === "metric"); o[el.dataset.ob] = el.type === "checkbox" ? el.checked : ["ft", "inch", "cm"].includes(el.dataset.ob) ? Number(el.value) : el.value; if (el.dataset.ob === "units" || el.type === "checkbox" || el.tagName === "SELECT") render(); return; }
  const fn = changes[el.dataset.change] || globalThis.__changes?.[el.dataset.change];
  if (fn) act(fn, el, ev).catch(e => note(e.message || String(e)));
}
function onInput(ev) {
  const el = ev.target;
  if (el.dataset.ob && el.tagName === "INPUT" && el.type !== "checkbox" && el.type !== "radio") {
    ob()[el.dataset.ob] = el.value;
    const btn = document.querySelector('[data-act="obNext"]'); if (btn) btn.disabled = !canContinue(ob());
  }
  const fn = globalThis.__inputs?.[el.dataset.input];
  if (fn) fn(el, ev);
}
function onClick(ev) {
  const el = ev.target.closest("[data-act]");
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  if (el.tagName === "A") return;
  if (el.tagName !== "INPUT") ev.preventDefault();
  act(fn, el, ev).catch(e => note(e.message || String(e)));
}
/** Site-wide keys: Esc closes a panel, ? lists shortcuts, / jumps to search. Never fires while typing. */
function onKey(e) {
  if (e.key === "Escape") {
    if (ui.sheet) { e.preventDefault(); closeSheet(); }
    else if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) document.activeElement.blur();
    return;
  }
  const t = e.target;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "?") { e.preventDefault(); openSheet("shortcuts"); }
  else if (e.key === "/") { const s = document.querySelector('.sheet-wrap input[type="search"]') || document.querySelector('input[type="search"]'); if (s) { e.preventDefault(); s.focus(); } }
}
function onContext(ev) {
  const el = ev.target.closest(".ptile[data-id]");
  if (el) { ev.preventDefault(); openSheet("managePlayers"); }
}

// ---------- Boot ----------
let authPromise = null;
/** Session check runs once and always finishes before sign-in, picker or onboarding is shown. */
function checkAuth() { return (authPromise ||= doCheckAuth()); }
async function doCheckAuth() {
  try { const r = await api("me"); ui.user = r.user; } catch { ui.user = null; }
  if (ui.user) try { // a restore/merge error must not block the launch: the app opens with what this device has
    const key = ui.user.membership_user_id || ui.user.id;
    // The account was deleted (here or on another device) since this copy was made: the copy goes, it is not uploaded again.
    const stale = AS.staleLinkedCopy(store, key, ui.user);
    if (stale) { forgetPlayer(store.membershipLinks[key], { unlink: true }); ui.accountWasDeleted = true; }
    let id = store.membershipLinks[key];
    if (!id || !store.players.some(p => p.id === id)) {
      // After a deleted account the new one always gets its own empty player: whoever else is on this device is not handed to it.
      const legacy = stale ? null : store.players.find(p => p.legacyAccountId === ui.user.id);
      if (legacy) id = legacy.id;
      else if (!stale && store.currentPlayerId && !Object.values(store.membershipLinks).includes(store.currentPlayerId)) id = store.currentPlayerId;
      else { // nobody here yet, or the player on screen belongs to someone else's account: this account gets its own player
        const first = ui.user.public_name || ui.user.display_name; // the first name: the whole account name is not copied into the player
        id = L.addPlayer(store, { name: L.validatePlayerName(store, first) ? first + " 2" : first }).id;
        store.currentPlayerId = id;
      }
      store.membershipLinks[key] = id; persist();
    }
    if ((store.accountIds ||= {})[key] !== ui.user.id) { store.accountIds[key] = ui.user.id; persist(); } // which account this copy saves to
    if (!store.currentPlayerId) store.currentPlayerId = id;
    // Returning user: restore onboarding answers from the account's cloud save instead of re-asking.
    const cloud = await loadCloud();
    const cloudPlayer = cloud?.state?.players?.[0];
    AS.prunePlayerDeletes(store, AS.answersTime(cloudPlayer?.port));
    // The linked player was deleted on this device: no relink, no restore — the account's copy of them stays gone here.
    // (A newer cloud copy, saved from another device after the delete, still wins and drops the tombstone.)
    const deletedHere = AS.pullBlockedByDelete(store, cloudPlayer) && store.membershipLinks[key] && !store.players.some(p => p.id === store.membershipLinks[key]);
    if (deletedHere) { delete store.membershipLinks[key]; persist(); }
    const mapped = !deletedHere && AS.mapLegacyPlayer(cloudPlayer);
    if (mapped && AS.applyMapped(store, id, mapped)) {
      const p = store.players.find(x => x.id === id);
      if (p && !L.validatePlayerName(store, mapped.name, id)) p.name = mapped.name;
      ui.cloudStatus = "answers restored from your account"; persist();
    } else if (!deletedHere) {
      const merged = cloudPlayer ? AS.mergeCloudSessions(store, id, cloudPlayer) : { added: 0, updated: 0, deleted: 0, needsPush: false };
      relinkHistory();
      if (merged.added || merged.updated || merged.deleted || merged.progress) persist();
      // Both sides have answers: the most recently edited copy wins on every device (only when the save was read).
      const way = cloud ? AS.syncDecision(store, id, cloudPlayer) : "none";
      if (way === "pull" && AS.adoptAnswers(store, id, mapped)) {
        const t = L.training(store, id);
        if (t.active) t.programModel = 0; // rebuilt by ensureProgram once the workout in progress is finished
        else PM.buildFromAnswers(t, t.programming, Date.now(), { continueMeso: true });
        ui.cloudStatus = "answers updated from your account"; persist();
      }
      if (way === "push" || (cloud && merged.needsPush && L.game(store, id).onboarded)) {
        saveAnswersToAccount({ edited: false, reason: merged.needsPush ? "workouts" : "answers" });
      }
    }
    retryPendingSync(true); // a save that didn't reach the account last time (no signal at the gym) goes now
    syncFood(); // the food diary, settings and plan follow the account (7.91.0)
    if (L.game(store, id).onboarded) {
      syncSocialProfile();
      syncPainLog(id);
      // achievements first: it persists new unlocks, which social/xp then totals (it still counts duels won before 7.60.0).
      api("social/achievements").catch(() => null).then(() => api("social/xp")).then(r => { const c = L.creditSocialXp(store, id, r.xp); if (c.granted) { persist(); note(`+${c.granted} XP from achievements`); } render(); }).catch(() => {});
    }
    // Signed in but the account save couldn't be read: offer Retry instead of starting onboarding over.
    ui.restoreFailed = !L.game(store, id).onboarded && !!ui.cloudError;
    // A restored account has answers but no program on this device yet: build it from them (never re-onboard).
    if (PM.ensureProgram(L.training(store, id), L.game(store, id))) persist();
  } catch (e) {
    console.error("Account restore failed; opening with this device's data", e);
    const id = store.currentPlayerId;
    ui.restoreFailed = !!id && !L.game(store, id).onboarded; // not onboarded yet: offer Try again instead of re-asking
  }
  ui.authChecked = true;
}
async function afterLaunch() {
  try {
    try {
      const q = new URLSearchParams(location.search), s = q.get("signin");
      if (s) { q.delete("signin"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); if (s === "ok") ui.justSignedIn = true; else ui.signinError = true; }
    } catch {}
    if (!ui.authChecked) await checkAuth();
    if (ui.justSignedIn) { ui.justSignedIn = false; if (ui.user) note(`Signed in. Welcome${ui.user.public_name ? `, ${ui.user.public_name}` : ""}.`); }
    if (ui.accountWasDeleted) { ui.accountWasDeleted = false; note("You deleted this account, so the old copy on this device is erased. You are starting fresh."); }
    try {
      const aq = new URLSearchParams(location.search);
      if (aq.get("auth_error") && !ui.user) { aq.delete("auth_error"); history.replaceState(null, location.pathname + (aq.toString() ? "?" + aq : "") + location.hash); note("Sign-in could not be completed. Please try again."); }
    } catch {}
    if (!ui.user && !store.deviceOnly && !store.players.length) { ui.stage = "signin"; render(); return; }
    route(); handleDeepLinks();
  } catch (e) { console.error(e); if (typeof window !== "undefined" && window.__egfLaunchProblem) window.__egfLaunchProblem(e); } // launch-guard.mjs shows it
}
/** A ⋯ menu opens below its button, lined up with the button's right edge. Near a screen edge it is moved or flipped so it
 *  stays fully visible, and scrolls if it is taller than the room it has. */
function keepMenuOnScreen(e) {
  const d = e.target;
  if (!d?.matches?.("details.menu") || !d.open) return;
  const panel = d.querySelector(":scope > div"), sum = d.querySelector("summary");
  if (!panel || !sum) return;
  const W = document.documentElement.clientWidth, H = innerHeight, M = 8;
  Object.assign(panel.style, { top: "", bottom: "", maxHeight: "", overflowY: "", transform: "" });
  let r = panel.getBoundingClientRect();
  if (r.bottom > H - M) {
    const s = sum.getBoundingClientRect(), up = s.top - M, down = H - M - s.bottom;
    if (up > down) { panel.style.top = "auto"; panel.style.bottom = "44px"; if (r.height > up) Object.assign(panel.style, { maxHeight: up + "px", overflowY: "auto" }); }
    else Object.assign(panel.style, { maxHeight: down + "px", overflowY: "auto" });
  }
  r = panel.getBoundingClientRect();
  if (r.left < M) panel.style.transform = `translateX(${M - r.left}px)`;
  else if (r.right > W - M) panel.style.transform = `translateX(${W - M - r.right}px)`;
}
function boot() {
  initTheme(); // Forge dark by default; Light or Match my device from Settings > Appearance
  initKeys(doRender); // before the app's own handlers, so a held redraw is released before a click acts
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  document.addEventListener("change", onChange);
  document.addEventListener("input", onInput);
  document.addEventListener("contextmenu", onContext);
  installDaySwipe(document); // idea 14: swipe the day card on a phone (the arrows stay)
  installWeightChips(document); // idea 25: a chip press keeps the weight box focused
  installChartTips(document); // idea 46: tap a chart point for its date and value
  // A Google picture that won't load (expired address, offline, blocked): drop it so the player's own picture shows,
  // and don't ask for it again this visit.
  document.addEventListener("error", e => { const im = e.target; if (im?.classList?.contains("gpic")) { (ui.failedPictures ||= new Set()).add(im.getAttribute("src")); im.remove(); } }, true);
  document.addEventListener("toggle", keepMenuOnScreen, true); // <details> menus (the ⋯ buttons): never open off the screen
  addEventListener("online", () => { ui.online = true; render(); retryPendingSync(true); syncFood(); }); // sync what was logged offline (7.58.0)
  addEventListener("offline", () => { ui.online = false; ui.offlineBarOff = false; render(); }); // each time the connection drops, the bar says so once
  NV.useSettings(() => safeT()?.settings); // background timer alerts follow Settings (native.mjs)
  NV.onInstallChange(() => { if (ui.tab === "settings") render(); }); // the Install button appears once the browser offers it
  addEventListener("hashchange", handleDeepLinks);
  fetch("./exercise_library.json").then(r => r.json()).then(d => setLibrary(d.exercises || [])).catch(() => {});
  if ("serviceWorker" in navigator) { navigator.serviceWorker.register("./sw.js").then(r => r.update()).catch(() => {}); let reloaded = false; const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener("controllerchange", () => { if (!had || reloaded) return; if (updateBusy(safeT(), ui)) { ui.updateReady = true; ui.updateDismissed = false; render(); return; } reloaded = true; location.reload(); }); } // mid-workout: wait and offer the update when it's done (update-bar.mjs)
  if (TM.testModeAllowed(location) && !store.players.length) seedTestMode(); // preview builds only (test-mode.mjs)
  // A first visit opens on the home page at once, not on "Loading…" while the account check runs.
  if (!store.players.length && !store.deviceOnly && !new URLSearchParams(location.search).has("signin")) ui.stage = "signin";
  checkAuth().then(() => { if (ui.stage === "signin" && ui.user) route(); else if (ui.stage === "signin") render(); });
  handleDeepLinks(); // strips old ?party= / #card= links (features removed in 7.60.0)
  render();
  afterLaunch(); // no splash screen: go straight to sign-in, the player picker or the app
}
if (typeof document !== "undefined" && document.getElementById?.("app")) boot();

/** Shrinks a chosen photo to a 128 × 128 JPEG data URL; rejects it if it is still over AVATAR_MAX_KB. */
export async function shrinkAvatar(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error("Pick a PNG, JPEG or WebP photo.");
  if (file.size > 15 * 1024 * 1024) throw Error("That photo is too big to open (over 15 MB).");
  const bmp = await createImageBitmap(file), c = document.createElement("canvas"); c.width = c.height = 128;
  const sq = Math.min(bmp.width, bmp.height), ctx = c.getContext("2d");
  ctx.drawImage(bmp, (bmp.width - sq) / 2, (bmp.height - sq) / 2, sq, sq, 0, 0, 128, 128);
  for (const q of [0.85, 0.7, 0.55, 0.4]) { const url = c.toDataURL("image/jpeg", q); if (url.length * 0.75 <= AVATAR_MAX_KB * 1024) return url; }
  throw Error(`Couldn't get that photo under ${AVATAR_MAX_KB} KB.`);
}
globalThis.__changes = Object.assign(globalThis.__changes || {}, {
  pedGoogle(el) { Object.assign(ui.sheet, { gpic: el.checked, draftName: val("pname"), usePin: checked("usePin") }); render(); },
  async pedPhoto(el) { const f = el.files?.[0]; if (!f) return; try { const img = await shrinkAvatar(f); Object.assign(ui.sheet, { img, emoji: "", draftName: val("pname") }); render(); } catch (e) { note(e.message); } },
});
