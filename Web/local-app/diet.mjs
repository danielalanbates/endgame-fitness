// diet.mjs — what to eat, decided from the training goal and the body doing the training (7.90.0).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. https://batesai.org · help@batesai.org
//
// The numbers come from the Portion Daily engine (diet-*.mjs; rules in Docs/NUTRITION_SCIENCE.md).
// This file only answers the questions that engine leaves open inside Endgame:
//   1. which nutrition block suits this goal and this body right now (fat loss, lean gain,
//      recomposition or maintenance), and why;
//   2. how long it runs, in whole training mesocycles, so blocks end on a deload week;
//   3. what comes after it.
// Blocks change only at their end, when you change what you are after, or for safety.
import { addDays, diffDays, lastDays, weekdayOf, isDayKey } from "./diet-dates.mjs";
import { evaluate, monitor, startPause, enterEdSafe, resumeCheck, calorieFloor } from "./diet-safety.mjs";
import { computeTargets, recompEligible, deficitCap, waterContextFor } from "./diet-targets.mjs";
import { formulaTdee, observedTdee, blendTdee, energyDensity, fatMassKg } from "./diet-energy.mjs";
import { trendSeries, latest, weeklyRate, weighInsInWindow } from "./diet-trend.mjs";
import { waistToHeight, bodyFatRange } from "./diet-body.mjs";
import { weekShape, shapedTargets, isHighDay } from "./diet-week.mjs";
import { ENERGY, LOGGING, RATE, SAFETY } from "./diet-constants.mjs";
import { goalById, pathTo } from "./goals.mjs";

export const PURSUE = [["auto", "Chosen by the app (recommended)"], ["lose", "Lose fat"], ["gain", "Build muscle"], ["recomp", "Recomposition"], ["maintain", "Maintain"], ["habits", "Habits only, no numbers"]];
export const BLOCK_NAMES = { baseline: "Baseline", lose: "Fat loss", gain: "Lean gain", recomp: "Recomposition", maintain: "Maintenance", habits: "Habits", break: "Diet break", holiday: "Time off" };
const PHASE_OF = { baseline: "maintenance", lose: "loss", gain: "gain", recomp: "recomp", maintain: "maintenance", habits: "habits", break: "dietBreak", holiday: "maintenance" };

// ---------- the goal ----------
const BY_GOAL = { "build-muscle": "muscle", bodybuilding: "muscle", glutes: "muscle", "upper-body": "muscle", "athletic-look": "look", "fat-loss": "fatLoss", recomp: "recomp", gain: "muscle", restart: "health", calisthenics: "relative", "grip-arms": "strength", bouldering: "relative", "sport-climbing": "relative", gymnastics: "relative" };
const BY_CATEGORY = { running: "endurance", endurance: "endurance", strength: "strength", physique: "muscle", functional: "perform", combat: "weightClass", sports: "perform", outdoors: "perform", mobility: "health", health: "health", tactical: "perform" };
const BY_PRIORITY = { muscle: "muscle", strength: "strength", fatloss: "fatLoss", conditioning: "endurance", sport: "perform", longevity: "health", mobility: "health" };
export const KIND_TEXT = {
  muscle: "building muscle", strength: "getting stronger", relative: "strength for your bodyweight", endurance: "endurance",
  perform: "performance", weightClass: "a weight-class sport", fatLoss: "losing fat", recomp: "recomposition", look: "a leaner, athletic build", health: "health",
};
/** What the training goal asks of food. Falls back to the top training priority when there is no goal. */
export function goalKind(goalId, priorities = []) {
  if (goalById(goalId)) return BY_GOAL[goalId] || BY_CATEGORY[pathTo(goalId)[0]?.id] || "perform";
  return BY_PRIORITY[priorities?.[0]] || "perform";
}

// ---------- the body ----------
const round1 = n => Math.round(n * 10) / 10;
/**
 * Body markers. Body fat is the measured figure when given; otherwise an estimate from waist and height;
 * otherwise BMI alone, which is marked as rough. band: "under" | "lean" | "middle" | "elevated" | "high" | "unknown".
 */
export function bodyMarkers({ sex, heightCm, weightKg, bodyFatPct, waistCm } = {}) {
  const bmi = heightCm > 0 && weightKg > 0 ? round1(weightKg / (heightCm / 100) ** 2) : null;
  const whtr = waistCm > 0 && heightCm > 0 ? waistToHeight(waistCm, heightCm) : null;
  const range = whtr ? bodyFatRange(whtr, sex) : null;
  const measured = bodyFatPct >= 3 && bodyFatPct <= 70 ? Number(bodyFatPct) : null;
  const bf = measured ?? (range ? (range.low + range.high) / 2 : null);
  const female = sex === "female";
  let band = "unknown";
  if (bmi !== null && bmi < 18.5) band = "under";
  else if (bf !== null) band = bf >= (female ? RATE.RECOMP_BF_FEMALE : RATE.RECOMP_BF_MALE) || bmi >= 30 && measured === null ? "high"
    : bf >= (female ? 30 : 20) ? "elevated" : bf <= (female ? RATE.LEAN_BF_FEMALE : RATE.LEAN_BF_MALE) ? "lean" : "middle";
  else if (bmi !== null) band = bmi >= 30 ? "high" : bmi >= RATE.RECOMP_BMI ? "elevated" : bmi < 20 ? "lean" : "middle";
  const source = measured !== null ? "measured" : range ? "waist" : bmi !== null ? "bmi" : "none";
  const list = [];
  if (measured !== null) list.push({ label: "Body fat", value: `${round1(measured)}%`, note: "measured" });
  else if (range) list.push({ label: "Body fat", value: `${range.low}–${range.high}%`, note: "estimated from your waist" });
  if (bmi !== null) list.push({ label: "BMI", value: String(bmi), note: "weight for height; reads high for muscular people" });
  if (whtr) list.push({ label: "Waist ÷ height", value: whtr.toFixed(2), note: "public-health guide: under 0.50" });
  return { bmi, whtr, bodyFat: bf, measured, band, source, rough: source === "bmi" || source === "none", list };
}

// ---------- the recommendation ----------
/**
 * The block to run now. `safety` is evaluate()'s verdict, `choice` the user's override ("auto" to follow the goal).
 * Returns { kind, headline, why: [text], others: [{ kind, why }], needs: [text] }.
 */
export function recommend({ kind: want, goalName, markers, profile, kg, safety, choice = "auto", priorities = [] }) {
  const why = [], needs = [], others = [];
  const band = markers.band, novice = !profile.resistanceTraining || (profile.trainingYears || 0) < RATE.RECOMP_NOVICE_YEARS;
  const lifts = !!profile.resistanceTraining, allow = safety?.allow || {};
  const prioWords = [...new Set(priorities || [])].slice(0, 3).map(p => KIND_TEXT[BY_PRIORITY[p]] || p).filter(Boolean);
  const bodyWords = markers.bodyFat != null ? `body fat around ${Math.round(markers.bodyFat)}%` : markers.bmi != null ? `BMI ${markers.bmi}` : "no body figures yet";
  const forGoal = goalName ? `Goal: ${goalName}. Food is set for ${KIND_TEXT[want]}.`
    : `Chosen by the app from your training${prioWords.length ? ` (leading with ${prioWords.join(", ")})` : ""} and your body (${bodyWords}). Food is set for ${KIND_TEXT[want]}.`;
  const fatNow = markers.bodyFat != null ? `body fat around ${Math.round(markers.bodyFat)}%` : markers.bmi != null ? `BMI ${markers.bmi}` : "no body figures yet";
  if (markers.rough) needs.push(markers.bmi == null ? "Add your height and weight." : "Add a waist measurement or a body fat figure: BMI alone cannot tell muscle from fat.");
  const rc = recompEligible(profile, kg);

  let pick;
  if (choice !== "auto") { pick = choice; why.push(`You chose ${BLOCK_NAMES[choice] || choice} in place of the recommendation.`); }
  else if (band === "under") { pick = lifts ? "gain" : "maintain"; why.push("Your weight is low for your height, so no deficit is offered. A clinician can tell you whether something else is going on."); }
  else {
    why.push(forGoal);
    const trim = ["fatLoss", "look", "relative", "endurance", "health"].includes(want);
    if (band === "high") {
      if (want === "recomp" && rc.eligible || want === "muscle" && novice && lifts) { pick = "recomp"; why.push(`With ${fatNow} and ${novice ? "under a year of lifting" : "body fat to spare"}, muscle and fat can move in opposite directions at a small deficit with high protein.`); }
      else { pick = "lose"; why.push(`With ${fatNow}, losing fat first pays off for health and for your goal. The first 5 to 10% of bodyweight is the block that counts.`); }
    } else if (band === "elevated") {
      if (want === "recomp") pick = "recomp";
      else if (want === "muscle") { pick = novice && lifts ? "recomp" : "lose"; why.push(pick === "recomp" ? `New to lifting with ${fatNow}: you can gain muscle while losing fat.` : `With ${fatNow}, a fat-loss block first leaves more room to gain afterwards. This order is coaching judgment, not a trial result.`); }
      else if (trim) { pick = "lose"; why.push(`${fatNow[0].toUpperCase() + fatNow.slice(1)} leaves fat to lose that costs you in ${KIND_TEXT[want]}.`); }
      else if (rc.eligible && lifts) { pick = "recomp"; why.push("You qualify for recomposition: fuel training while trimming slowly."); }
      else { pick = "maintain"; why.push("Performance comes first: eat enough to train hard."); }
    } else if (band === "lean") {
      if (want === "muscle" || want === "strength") { pick = "gain"; why.push("You are lean enough that a small surplus is the productive choice."); }
      else if (want === "fatLoss") { pick = "lose"; why.push("You are already lean, so the pace is gentle to protect muscle."); }
      else if (want === "recomp") { pick = novice ? "recomp" : "gain"; if (!novice) why.push("Recomposition is not offered to trained, lean lifters; a slow gain gets you there."); }
      else { pick = "maintain"; why.push("No weight change is needed for this goal. Eat to perform and recover."); }
    } else {
      if (want === "muscle") { pick = "gain"; why.push("A small surplus (about 0.25% of bodyweight a week) builds muscle without much fat."); }
      else if (want === "strength") { pick = novice ? "gain" : "maintain"; why.push(novice ? "Early strength comes fastest with a small surplus." : "Hold weight and push the lifts; gain later if progress stalls."); }
      else if (want === "fatLoss") pick = "lose";
      else if (want === "recomp" || want === "look") { pick = novice && lifts ? "recomp" : want === "look" ? "lose" : "maintain"; why.push(pick === "recomp" ? "New to lifting: recomposition works well here." : pick === "lose" ? "A short, gentle cut shows the muscle you have." : "Recomposition is not offered to trained lifters at this body fat; hold weight and train."); }
      else { pick = "maintain"; why.push("No weight change is needed for this goal. Eat to perform and recover."); }
    }
    if (pick === "gain" && !lifts) { pick = "maintain"; why.push("A surplus needs at least two strength sessions a week, so you hold weight for now."); }
  }
  if ((pick === "lose" || pick === "recomp") && allow.deficit === false) { pick = "maintain"; why.push(safety.reasons[0]?.message || "A deficit is not available right now."); }
  if (pick === "gain" && allow.surplus === false) { pick = "maintain"; why.push(safety.reasons[0]?.message || "A surplus is not available right now."); }

  if (pick !== "lose" && allow.deficit !== false && band !== "lean" && band !== "under") others.push({ kind: "lose", why: "Faster visible change; muscle gain slows or stops." });
  if (pick !== "gain" && lifts && allow.surplus !== false) others.push({ kind: "gain", why: band === "high" || band === "elevated" ? "More strength sooner, with more fat to lose later." : "More muscle and strength, with a little fat." });
  if (pick !== "maintain") others.push({ kind: "maintain", why: "No scale change; training still improves." });
  if (pick !== "recomp" && rc.eligible && lifts && allow.deficit !== false) others.push({ kind: "recomp", why: "Slow change in both directions; judge it by waist and strength." });
  const headline = { lose: "Lose fat, keep your strength", gain: "Build muscle with a small surplus", recomp: "Recomposition: trade fat for muscle", maintain: "Hold your weight and fuel the training", habits: "Habits first, no numbers" }[pick];
  return { kind: pick, headline, why, others, needs };
}

// ---------- blocks in whole mesocycles ----------
/** A length in [min, max] closest to `target` that ends on a deload: (weeks already into the mesocycle + length) is a whole number of mesocycles. */
export function alignWeeks(target, min, max, meso, into = 0) {
  if (!(meso >= 3)) return target;
  let best = null;
  for (let n = min; n <= max; n++) if ((into + n) % meso === 0 && (best === null || Math.abs(n - target) < Math.abs(best - target))) best = n;
  return best ?? target;
}
const LENGTH = { baseline: [2, 2, 2], lose: [12, 8, 16], recomp: [12, 8, 16], gain: [16, 12, 26], maintain: [8, 4, 16] };
function blockWeeks(kind, meso, into, afterLossWeeks = 0) {
  let [t, min, max] = LENGTH[kind] || LENGTH.maintain;
  if (kind === "baseline") return 2;
  if (kind === "maintain" && afterLossWeeks) { const half = Math.ceil(afterLossWeeks / 2); t = Math.max(8, half); min = Math.max(4, half); max = t + 8; }
  return alignWeeks(t, min, max, meso, into);
}
/** What follows a block, as the plan stands today. */
function after(kind, rec, markers, want) {
  if (kind === "baseline") return rec.kind;
  if (kind === "lose" || kind === "recomp") return "maintain";
  if (kind === "gain") return "maintain";
  if (rec.kind !== "maintain") return rec.kind;
  return want === "muscle" || want === "strength" ? "gain" : markers.band === "high" ? "lose" : "maintain";
}
/** Current block and the two likely to follow, with dates. */
export function roadmap(block, rec, markers, want, meso) {
  if (!block) return [];
  const rows = [{ kind: block.kind, weeks: block.weeks, start: block.start, now: true }];
  let at = block.weeks ? addDays(block.start, block.weeks * 7) : null, prev = rows[0];
  for (let i = 0; i < 2 && at; i++) {
    let kind = after(prev.kind, rec, markers, want);
    // After the recovery block, say what the goal wants next, not the same maintenance again.
    if (prev.kind === "maintain") kind = after("maintain", rec, markers, want);
    if (kind === prev.kind && kind === "maintain") break;
    const weeks = blockWeeks(kind, meso, 0, prev.kind === "lose" || prev.kind === "recomp" ? prev.weeks : 0);
    prev = { kind, weeks, start: at, now: false };
    rows.push(prev);
    at = addDays(at, weeks * 7);
  }
  return rows.map(r => ({ ...r, name: BLOCK_NAMES[r.kind], end: r.weeks ? addDays(r.start, r.weeks * 7 - 1) : null, mesos: meso >= 3 && r.weeks && r.weeks % meso === 0 ? r.weeks / meso : null }));
}

/**
 * Move the stored plan to today. Mutates data.plan and returns true when it changed.
 * plan: { block: { kind, start, weeks, key }, history: [], committed }
 */
export function tickPlan(data, { rec, markers, want, meso, into, today, safety, skipBaseline, key }) {
  const plan = (data.plan ||= {});
  plan.history ||= [];
  const start = (kind, extra = {}) => {
    if (plan.block) plan.history = [...plan.history, { ...plan.block, end: today }].slice(-40);
    const afterLoss = kind === "maintain" && plan.block && (plan.block.kind === "lose" || plan.block.kind === "recomp") ? Math.max(1, Math.round(diffDays(plan.block.start, today) / 7)) : 0;
    plan.block = { kind, start: today, weeks: kind === "habits" ? null : blockWeeks(kind, meso, into, afterLoss), key, ...extra };
    return true;
  };
  const logged = Object.values(data.log || {}).filter(x => x?.length).length;
  if (!plan.block) return start(rec.kind === "habits" ? "habits" : skipBaseline || logged >= 14 || rec.kind === "maintain" ? rec.kind : "baseline");
  const block = plan.block;
  const deficit = block.kind === "lose" || block.kind === "recomp";
  if (deficit && safety?.allow?.deficit === false) return start("maintain", { reason: "safety" });
  if (block.kind === "gain" && safety?.allow?.surplus === false) return start("maintain", { reason: "safety" });
  if (block.kind === "baseline" && (skipBaseline || diffDays(block.start, today) >= 14)) return start(rec.kind);
  if (block.key !== key) { // the goal or the user's choice changed: a new block, except that the baseline runs out first
    if (block.kind === "baseline" && rec.kind !== "habits") { block.key = key; return true; }
    if (rec.kind === block.kind) { block.key = key; return true; }
    return start(rec.kind);
  }
  if (block.weeks && diffDays(block.start, today) >= block.weeks * 7) return start(after(block.kind, rec, markers, want));
  return false;
}

// ---------- everything for today ----------
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
export function engineProfile(body, settings, health, training, today) {
  const year = Number(String(today).slice(0, 4));
  return {
    sex: body.sex === "male" || body.sex === "female" ? body.sex : null,
    birthDate: body.age > 0 ? `${year - Math.round(body.age)}-01-01` : null,
    heightCm: num(body.heightCm), bodyFatPct: num(settings.bodyFatPct), activity: settings.activity || "light",
    trainingDaysPerWeek: training.daysPerWeek || 0, trainingHoursPerWeek: training.hoursPerWeek || 0, trainingYears: training.trainingYears || 0,
    resistanceTraining: (training.daysPerWeek || 0) >= 2, cycle: !!settings.cycle, screen: { ...(health || {}) },
  };
}
const logged = entries => entries?.length && (new Set(entries.map(e => e.meal)).size >= LOGGING.MIN_OCCASIONS || entries.reduce((n, e) => n + (e.kcal || 0), 0) >= LOGGING.MIN_KCAL);

/**
 * The day's nutrition: verdict, markers, recommendation, block, targets.
 * data: the stored nutrition document (mutated: data.plan). ctx: { body, training }.
 * Returns { missing: [text] } when height, weight or age are not known.
 */
export function runDiet(data, { body, training }, today) {
  const s = data.settings, series = trendSeries(data.weights || []);
  const kg = latest(series)?.trend ?? num(body.weightKg);
  const missing = [!num(body.age) && "age", !num(body.heightCm) && "height", !kg && "weight"].filter(Boolean);
  const profile = engineProfile(body, s, data.health, training, today);
  const want = goalKind(training.goalId, training.priorities);
  const meso = training.meso?.total || 0, into = training.meso ? training.meso.week - 1 : 0;
  const markers = bodyMarkers({ sex: profile.sex, heightCm: profile.heightCm, weightKg: kg, bodyFatPct: s.bodyFatPct, waistCm: s.waistCm });
  if (missing.length) return { missing, markers, want, changed: false };

  const choice = s.pursue || "auto";
  const goalType = { lose: "lose", gain: "gain", recomp: "recomp", maintain: "maintain", habits: "habits" };
  const state = { profile, goal: { type: goalType[choice] || "maintain", ratePctPerWeek: num(s.ratePct), targetWeightKg: num(s.goalWeightKg) }, weights: data.weights || [], plan: {} };
  // The safety screen needs to know whether weight loss is the aim, which the recommendation decides: check once, recommend, check again.
  let safety = evaluate(state, today, kg);
  let rec = recommend({ kind: want, goalName: goalById(training.goalId)?.name, markers, profile, kg, safety, choice, priorities: training.priorities });
  state.goal.type = rec.kind;
  safety = evaluate(state, today, kg);
  if (safety.allow.deficit === false && (rec.kind === "lose" || rec.kind === "recomp")) {
    rec = recommend({ kind: want, goalName: goalById(training.goalId)?.name, markers, profile, kg, safety, choice, priorities: training.priorities });
    state.goal.type = rec.kind;
  }
  const goalReached = rec.kind === "lose" && num(s.goalWeightKg) && kg <= s.goalWeightKg;
  if (goalReached) rec = { ...rec, kind: "maintain", headline: "Goal weight reached: hold it", why: [`Your trend weight is at your goal. Holding it now is the next job.`], others: [] };

  const key = `${training.goalId || want}|${choice}${goalReached ? "|reached" : ""}`;
  const changed = tickPlan(data, { rec, markers, want, meso, into, today, safety, skipBaseline: !!s.skipBaseline, key });
  const block = data.plan.block;

  // This week's kind: time off and the deload-week diet break sit on top of the block.
  let kind = block.kind;
  const deficit = kind === "lose" || kind === "recomp";
  if (isDayKey(s.holidayStart) && isDayKey(s.holidayEnd) && today >= s.holidayStart && today <= s.holidayEnd) kind = "holiday";
  else if (kind === "lose" && s.dietBreaks !== false && block.weeks >= 12) {
    const weeksIn = Math.floor(diffDays(block.start, today) / 7);
    const onDeload = training.meso ? training.meso.deload && weeksIn >= 3 : weeksIn > 0 && weeksIn % 7 === 6;
    if (onDeload) kind = "break";
  }
  // Losing too fast (D6 S6): more than 1.5% of bodyweight a week over two weeks puts the week at maintenance.
  const fortnight = weeklyRate(series, today, { windowDays: 14 });
  const rapid = (kind === "lose" || kind === "recomp") && diffDays(block.start, today) >= 14 && fortnight.ok && fortnight.pctPerWeek < -SAFETY.RAPID_LOSS_PCT;
  if (rapid) kind = "maintain";

  // In-use safety monitors (D6 S6 S10): logging far below the calorie floor all week,
  // losing too fast, or a crash in the first days of a cut pauses the deficit. A pause
  // holds maintenance for at least 14 days and lifts itself once no trigger is active
  // (S10 resume check; the health screen can be re-answered any time in Settings). The
  // pause is stored on the health screen, in place, so the diary save persists it.
  const intakeLast7 = lastDays(today, 7).map(date => ({ date, kcal: (data.log?.[date] || []).reduce((n, e) => n + (e.kcal || 0), 0), logged: !!logged(data.log?.[date]), alcoholKcal: 0 }));
  const rateNow = weeklyRate(series, today, { windowDays: 14 });
  const ratePrev = weeklyRate(series, addDays(today, -7), { windowDays: 14 });
  const rawVals = series.slice(-3).map(p => p.kg);
  const atStart = [...series].reverse().find(p => block.start && p.date <= block.start) || series[0];
  const monitors = monitor({
    state, today, bmi: safety.bmi,
    weeklyRates: [ratePrev.pctPerWeek, rateNow.pctPerWeek],
    dayInPhase: block.start ? diffDays(block.start, today) + 1 : null,
    intakeLast7, floorKcal: safety.limits.floorKcal ?? calorieFloor(profile.sex),
    last3MeanKg: rawVals.length === 3 ? rawVals.reduce((a, b) => a + b, 0) / 3 : null,
    phaseStartKg: atStart?.kg ?? null,
    flags: [],
  });
  let monitorChanged = false;
  const saveScreen = () => { Object.assign(data.health ||= {}, { paused: profile.screen.paused || null, pauses: profile.screen.pauses || [], edSafe: profile.screen.edSafe || null }); monitorChanged = true; };
  const pauseTrigger = monitors.some(m => m.action === "pause" || m.action === "edSafe");
  if (profile.screen.paused?.since && !pauseTrigger && resumeCheck(profile.screen, today, null).ok) {
    profile.screen.paused = null; saveScreen(); safety = evaluate(state, today, kg);
  }
  if (pauseTrigger && !profile.screen.paused?.since && !profile.screen.edSafe?.since) {
    if (monitors.some(m => m.action === "edSafe")) enterEdSafe(profile.screen, today, "compensatory");
    else startPause(profile.screen, today, monitors.filter(m => m.action === "pause").map(m => m.code));
    saveScreen(); safety = evaluate(state, today, kg);
  }
  if (profile.screen.paused?.since) kind = "maintain";
  const phaseKind = PHASE_OF[kind];

  // Energy use: the formula first, then your own intake and weight trend as they become usable.
  const rho = energyDensity(phaseKind === "gain" ? "gain" : "loss", fatMassKg(kg, profile.bodyFatPct));
  const formula = formulaTdee(profile, kg, today);
  const yesterday = addDays(today, -1);
  const intake = lastDays(yesterday, ENERGY.BLEND_LOOKBACK_DAYS).map(date => ({ date, kcal: (data.log?.[date] || []).reduce((n, e) => n + (e.kcal || 0), 0), logged: !!logged(data.log?.[date]) }));
  const observed = observedTdee({ intake, series, endDay: yesterday, rho, settleUntil: block.kind === "baseline" ? null : addDays(block.start, ENERGY.SETTLE_DAYS), weighIns: weighInsInWindow(data.weights || [], yesterday, ENERGY.OBS_WINDOW_DAYS) });
  const tdee = blendTdee({ formulaKcal: formula?.kcal ?? null, observedKcal: observed.ok ? observed.kcal : null, validDays: observed.ok ? intake.filter(d => d.logged).length : 0 });

  state.plan = {
    mode: s.targetMode === "manual" && num(s.manual?.kcal) ? "manual" : "auto",
    manualTargets: s.manual ? Object.fromEntries(Object.entries(s.manual).map(([k, v]) => [k, num(v)])) : null,
    manualClinician: !!s.manualClinician,
    custom: { proteinPerKg: num(s.proteinPerKg), fatPct: num(s.fatPct), waterMl: num(s.waterMl) },
  };
  state.prefs = { diet: { style: s.dietStyle || "balanced", carbPct: num(s.carbPct), fatPct: num(s.fatPct) ?? (num(s.carbPct) ? Math.max(20, 80 - s.carbPct) : null) } };
  state.goal.type = block.kind === "baseline" ? rec.kind : block.kind;
  const waterContext = waterContextFor(training.weekdays, kind, today);
  const args = { state, today, kg, tdeeKcal: tdee.kcal, phaseKind, safety, rho, waterContext };
  let plan = computeTargets(args);
  if (rapid) plan.notes = [{ rule: "S6", text: "Your weight has been falling by more than 1.5% a week. Eat at maintenance until it steadies. If you did not mean to lose this fast, or feel unwell, see a clinician." }, ...plan.notes];
  // Low-intake and GLP-1 prescriber monitors advise without pausing (askLog / prescriber).
  const monitorNotes = monitors.filter(m => m.action === "askLog" || m.action === "prescriber").map(m => ({ rule: m.rule, text: m.message }));
  if (monitorNotes.length) plan.notes = [...monitorNotes, ...plan.notes];

  // Weekly review: calories hold still between reviews unless something you control changes.
  const signature = JSON.stringify([key, kind, block.start, s.ratePct, s.dietStyle, s.carbPct, s.fatPct, s.proteinPerKg, s.activity, s.bodyFatPct, s.targetMode, safety.level, profile.sex, profile.heightCm, body.age]);
  const held = data.plan.committed;
  const reviewDue = !held || held.signature !== signature || diffDays(held.date, today) >= 7 || (weekdayOf(today) === Number(s.reviewDay ?? 1) && held.date !== today);
  let updated = changed || monitorChanged, review = null;
  if (plan.mode === "auto" && Number.isFinite(plan.targets.kcal)) {
    if (reviewDue) {
      if (held && held.signature === signature && held.kcal !== plan.targets.kcal) review = { from: held.kcal, to: plan.targets.kcal };
      data.plan.committed = { kcal: plan.targets.kcal, date: today, signature, ...(review ? { change: review } : {}) };
      updated = true;
    } else plan = computeTargets({ ...args, kcalOverride: held.kcal });
  }

  // Shape of the week.
  let targets = plan.targets, shape = null;
  if (s.weekShape && s.weekShape !== "even" && Number.isFinite(targets.kcal)) {
    const highDays = s.weekShape === "training" ? (training.weekdays || []).slice(0, 3) : (s.highDays || []).map(Number);
    shape = weekShape({
      cycling: { enabled: true, kind: s.weekShape === "refeed" ? "refeed" : "flex", highDays, highDeltaKcal: num(s.highDeltaKcal) || 300 },
      targets, tdeeKcal: tdee.kcal, floorKcal: profile.sex === "female" ? 1200 : 1500,
      maxDeficitKcal: deficitCap({ tdeeKcal: tdee.kcal, kg, profile, limits: safety.limits || {} }), phaseKind, safety, profile, mode: plan.mode, holiday: kind === "holiday",
    });
    if (shape) targets = shapedTargets(targets, shape, weekdayOf(today));
  }
  return {
    missing: [], changed: updated, rapid, monitors, rec, markers, want, safety, block, kind, plan, targets, weekTargets: plan.targets, shape, highDay: isHighDay(shape, weekdayOf(today)),
    weeksIn: Math.floor(diffDays(block.start, today) / 7) + 1, roadmap: roadmap(block, rec, markers, want, meso), meso,
    tdee: { kcal: tdee.kcal, source: tdee.source, formula: formula?.kcal ?? null, loggedDays: observed.loggedDays }, kg,
    trend: weeklyRate(series, today), rate: plan.rate, review: data.plan.committed?.change && diffDays(data.plan.committed.date, today) < 4 ? data.plan.committed.change : null,
  };
}
