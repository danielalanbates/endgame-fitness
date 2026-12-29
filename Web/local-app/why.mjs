// why.mjs — "In-depth coaching" (Settings): one or two plain sentences on why a movement is in the workout and why a
// food is in the day's plan, shown above it. Pure: built only from the program, the day and the plan row it is given.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import * as PG from "./program-generator.mjs";
import * as SP from "./smart-planner.mjs";
import { goalById } from "./goals.mjs";
import { pauseFor } from "./program-model.mjs";
import { isEventName } from "./strongman.mjs";
import { tempoLine, isExplosiveName } from "./tempo.mjs";
import { speedKey, goalOf } from "./speed-guide.mjs"; // the same speed the exercise card shows (speed-guide.mjs, 8.11.0)

const listWords = xs => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const lower = s => String(s || "").toLowerCase();
/** A priority as the thing the player is after: "building muscle", "getting stronger". */
const AIM = { muscle: "building muscle", strength: "getting stronger", longevity: "longevity", mobility: "mobility", fatloss: "losing fat", conditioning: "conditioning", sport: "your sport" };
const SINGULAR = new Set(["chest", "back", "core"]);
/** The muscles a lift is mainly for: those it works fully, at most two; otherwise the one it works most. */
export function mainMuscles(muscles = {}) {
  const all = Object.entries(muscles).filter(([, k]) => k > 0).sort((a, b) => b[1] - a[1]);
  const full = all.filter(([, k]) => k >= 1).slice(0, 2);
  return (full.length ? full : all.slice(0, 1)).map(([g]) => lower(g));
}
const REGION = ["push", "pull", "leg"];
const LOADED = ["barbell", "dumbbell", "kettlebell", "cable", "machine", "landmine"];
const isLoaded = it => (it.gear || []).some(g => LOADED.includes(g)) && !(it.gear || []).includes("bodyweight");

function repsLine(it, program) {
  const reps = String(it.reps || ""), lo = parseInt(reps, 10), hi = parseInt(reps.split("-")[1] ?? reps, 10);
  if (!Number.isFinite(lo) || /[sm]$/.test(reps) || mainMuscles(it.muscles).every(g => g === "core")) return "";
  const floor = program?.config?.repFloor;
  if (program?.tier === "youth" && floor && isLoaded(it) && lo === floor) return `${reps} reps: under 18, lifts with weight on them stay at ${floor} reps or more.`;
  if (program?.tier === "55+" && lo === 8) return `${reps} reps: from 55, every lift stays at 8 reps or more to go easy on the joints.`;
  if (lo <= 5 && hi <= 6) return `${reps} reps with long rests: the range that builds strength fastest.`;
  if (lo <= 7) return `${reps} reps: heavy enough for strength, with enough reps for muscle.`;
  if (lo <= 9) return `${reps} reps: the middle range for building muscle.`;
  return `${reps} reps: lighter and longer, which builds muscle with little stress on the joints.`;
}
/** The other lifts of this lift's pair (or round of three) in the day. */
function partners(it, day) {
  return typeof it.superset === "string" && /^p\d+$/.test(it.superset) ? (day?.items || []).filter(x => x !== it && x.kind === "lift" && x.superset === it.superset) : [];
}
/** How a paired lift is done: "Paired with Rows: one set of each, then rest." */
function pairLine(it, day) {
  const mates = partners(it, day), names = listWords(mates.map(x => x.name));
  if (!mates.length) return "";
  if (mates.length > 1) return `One of a round of three with ${names}: a set of each, then rest.`;
  if (it.rides) return `Done in the rest after ${names}, so it adds almost no time.`;
  return `Paired with ${names}: one set of each, then rest.`;
}
const AREA = a => lower(a);
/**
 * The decision trail of a lift in words (smart-planner.mjs passedOver): what it was picked over, and why. Says nothing when
 * the reason can no longer be checked against the week as it stands.
 */
export function overLine(it, program, day) {
  const over = it.over || [];
  if (!over.length) return "";
  const code = over[0][1], names = over.map(([n]) => n).filter(Boolean), list = listWords(names);
  if (code === "gear") return "It stands in for a kind of lift your equipment does not allow.";
  if (!names.length || code === "goal") return "";
  const lead = it.standIn ? `Stands in for ${list}` : `Picked over ${list}`;
  const elsewhere = (program?.days || []).filter(d => d !== day && d.items.some(x => x.kind === "lift" && names.includes(x.name)));
  switch (code) {
    case "pain": return `${lead}, which you stopped after pain.`;
    case "level": return `${lead} until you have trained longer.`;
    case "joints": case "gentler": return `${lead} because this is easier on the joints.`;
    case "week": return `${lead} to spread the load on your joints across the week.`;
    case "heavy": return `${lead} because today's sets are heavy.`;
    case "light": return `${lead}, kept for heavy days.`;
    case "made": {
      const area = (SP.CATALOG.find(m => m.name === it.name)?.safeFor || []).find(a => (program?.answers?.injuries || []).includes(a));
      return area ? `${lead} because this one is made for a sore ${AREA(area)}.` : "";
    }
    case "used": case "turn": {
      if (!elsewhere.length) return "";
      return `${elsewhere[0].weekday ? `${elsewhere[0].weekday}'s workout` : "Another workout"} has ${list}, so the week holds both.`;
    }
    default: return `${lead} because of your ${AREA(code)}.`;
  }
}
/**
 * What is true of the whole day, for the top of its list: that a short session is done in pairs, and which lifts were left
 * out to fit its minutes. "" when there is nothing to say.
 */
export function dayWhy(program, dayIndex) {
  const day = program?.days?.[dayIndex];
  if (!day) return "";
  const paired = day.items.some(it => partners(it, day).length);
  const cut = (day.cut || []).filter(n => !day.items.some(it => it.name === n));
  return [paired ? "A short session, so the lifts are done back to back: a set of each, then rest." : "",
    cut.length ? `Left out to fit the time: ${listWords(cut)}.` : ""].filter(Boolean).join(" ");
}
function liftWhy(it, program, day) {
  const muscles = mainMuscles(it.muscles), compound = SP.isCompound(it.pattern), region = SP.region(it.pattern), t = program?.targets || {};
  const featured = new Set(program?.config?.featured || []), full = Object.keys(it.muscles || {}).filter(g => (it.muscles[g] || 0) >= 1);
  const what = it.essential && region != null ? `Today's main ${REGION[region]} lift, for your ${listWords(muscles)}.`
    : compound ? `More work for your ${listWords(muscles)}.` : `Direct work for your ${listWords(muscles)}.`;
  let because = "";
  if (it.name === PG.NEUTRAL_WRIST_PUSH) because = "Push-ups on fists or handles keep the wrist straight, so your chest still gets its work.";
  else if (featured.has(it.name)) because = "It is one of the lifts your goal is built around.";
  else if (!it.essential) {
    const week = PG.weeklySets(program), short = full.find(g => t[g]?.lo >= 1 && week[g] - it.sets * it.muscles[g] < t[g].lo - 0.01);
    const top = full.find(g => t[g]?.priority), g = lower(short || top || ""), one = SINGULAR.has(g);
    if (short) because = `Without it your ${g} would fall under the least ${one ? "it needs" : "they need"} in a week.`;
    else if (top) because = `It brings your ${g} to ${Math.round(week[top])} sets this week.`;
  }
  const pair = pairLine(it, day);
  if (!because && !pair && it.superset) because = "Done back to back with its partner to fit the session in less time.";
  const rangeWhy = (repsLine(it, program) || "").replace(/^\d+[\u2013-]\d+ reps: /, "");
  const heavy = !rangeWhy && day?.intensity === "heavy" && !because ? "A heavier day for strength." : "";
  // The numbers live beside the effort boxes on the workout screen; the tip keeps only why this range.
  return [what, overLine(it, program, day), pair, because, rangeWhy || heavy].filter(Boolean).slice(0, 3).join(" ");
}
function warmupWhy(it) {
  const n = String(it.name || "");
  if (/Ramp-up Sets for/i.test(n)) return "Lighter sets of your first lift, so the first working set is not the first time today you feel the weight.";
  if (/Practice Set of/i.test(n)) return "An easy rehearsal of your first lift, to groove the movement before it counts.";
  if (/Easy Cardio|Pulse Raise|Easy Build|Easy Walk/i.test(n)) return "Raises your pulse and warms the muscles before the work starts.";
  if (/Build-up Efforts/i.test(n)) return "Short faster efforts, so the hard part is not a shock.";
  return "Loosens a joint that today's work uses.";
}
// ---------- Goal fit: which of the player's ranked priorities a movement serves ----------
/** A priority as the thing the player is after, for the goal-fit line. */
const AIM_FIT = { ...AIM, mobility: "mobility and range of motion", sport: "sport performance" };
/** How strongly a kind of work serves each priority (0-3), on the same scale as STYLE_AFFINITIES. */
const AFFINITY = {
  strengthLift: { strength: 3, muscle: 2, sport: 1, longevity: 1, fatloss: 1 },
  muscleLift: { muscle: 3, strength: 1, longevity: 1, fatloss: 1 },
  enduranceLift: { muscle: 2, conditioning: 1, longevity: 1, fatloss: 1 },
  coreLift: { longevity: 2, sport: 1, strength: 1, muscle: 1 },
  olympic: { sport: 3, strength: 2, muscle: 1 },
  event: { strength: 3, sport: 2, muscle: 1, conditioning: 1 },
  skill: { sport: 2, mobility: 2, strength: 1 },
  power: { sport: 3, strength: 2, conditioning: 1 },
  mobility: { mobility: 3, longevity: 2 },
  balance: { longevity: 3, mobility: 1, sport: 1 },
  stability: { longevity: 2, strength: 1, sport: 1 },
  aerobic: { longevity: 3, conditioning: 2, fatloss: 2 },
  cooldown: { longevity: 2, mobility: 1 },
  hard: { conditioning: 3, fatloss: 3, longevity: 1, sport: 1 },
  outside: { sport: 3, conditioning: 1 },
};
/** The kind of work an item is, for AFFINITY. Null for a warm-up or rehab drill, which serve the work around them. */
function workKind(it) {
  switch (it?.kind) {
    case "lift": {
      if (mainMuscles(it.muscles).every(g => g === "core") && Object.keys(it.muscles || {}).length) return "coreLift";
      const lo = parseInt(String(it.reps ?? it.repMin ?? ""), 10);
      const base = !Number.isFinite(lo) ? "muscleLift" : lo <= 6 ? "strengthLift" : lo <= 12 ? "muscleLift" : "enduranceLift";
      return base;
    }
    case "power": return it.olympic ? "olympic" : it.event ? "event" : it.skill ? "skill" : "power";
    case "mobility": return it.rehab ? null : "mobility";
    case "balance": return "balance";
    case "stability": return "stability";
    case "walk": return "aerobic";
    case "cardio": return /cool-down/i.test(it.name || "") ? "cooldown" : "aerobic";
    case "intervals": case "metcon": return "hard";
    case "outside": return "outside";
    default: return null;
  }
}
function affinityOf(it) {
  const k = workKind(it);
  if (!k) return null;
  const a = { ...AFFINITY[k] };
  // A lift the catalog marks as easy on the body for the long run serves longevity on purpose; one it marks hard on the joints less so.
  const m = it.kind === "lift" ? SP.CATALOG.find(x => x.name === it.name) : null;
  if (m?.longevity > 0) a.longevity = Math.max(a.longevity || 0, 2);
  if (m?.longevity < 0) a.longevity = 0;
  // A big compound lift in the muscle range still builds real strength: it serves "getting stronger" too.
  if (k === "muscleLift" && it.pattern && SP.isCompound(it.pattern)) a.strength = Math.max(a.strength || 0, 2);
  return a;
}
const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"];
/**
 * The ranked priorities a movement serves, up to two: "your #1 priority, building muscle, and your #3, mobility and range
 * of motion", or for a goal, "Strongman, which ranks getting stronger first and sport performance second".
 */
function rankList(served, goal) {
  const [a, b] = served;
  if (goal) return `${goal.name}, which ranks ${AIM_FIT[a.id]} ${ORDINAL[a.rank]}${b ? ` and ${AIM_FIT[b.id]} ${ORDINAL[b.rank]}` : ""}`;
  const first = `your #${a.rank + 1} priority, ${AIM_FIT[a.id]}`;
  return b ? `${first}, and your #${b.rank + 1}, ${AIM_FIT[b.id]}` : first;
}
/** The muscles or energy system a movement trains that the player picked as focus areas (up to three in Goals). */
function focusHit(it, program) {
  const focus = program?.answers?.focusAreas || [];
  if (!focus.length || !it) return "";
  if ((it.kind === "power") && focus.includes("phosphagen")) return "It also trains explosive power, one of your focus areas.";
  if ((it.kind === "intervals" || it.kind === "metcon") && focus.includes("glycolytic")) return "It also trains lactate power, one of your focus areas.";
  const hit = Object.entries(it.muscles || {}).filter(([g, k]) => k >= 0.5 && focus.includes(g)).map(([g]) => lower(g));
  if (!hit.length) return "";
  return hit.length === 1 ? `It also trains your ${hit[0]}, one of your focus areas.` : `It also trains your ${listWords(hit)}, which are focus areas of yours.`;
}
/**
 * How this movement serves a priority, as a clause after a colon: what it does for that aim. "" when the priority alone says it.
 */
function howClause(id, it, kind) {
  const muscles = it.kind === "lift" ? listWords(mainMuscles(it.muscles)) : "";
  const compound = it.kind === "lift" && it.pattern ? SP.isCompound(it.pattern) : false;
  if (it.kind === "lift" && !muscles && !compound && (id === "muscle")) return "";
  switch (`${id}:${kind}`) {
    case "muscle:strengthLift": case "strength:strengthLift":
      return compound || !muscles ? `heavy sets on a big lift build strength and size together${muscles ? `, mostly in your ${muscles}` : ""}` : `heavy sets for your ${muscles}`;
    case "muscle:muscleLift": return muscles ? `hard sets in the range that grows your ${muscles} best` : "hard sets in the range that grows muscle best";
    case "muscle:enduranceLift": return muscles ? `higher reps grow your ${muscles} with little strain on the joints` : "higher reps grow muscle with little strain on the joints";
    case "strength:muscleLift": return compound ? "a big lift you can load more each week" : "";
    case "longevity:strengthLift": case "longevity:muscleLift": case "longevity:enduranceLift": return "a lift that is easy on the joints, so you can keep doing it for decades";
    case "strength:coreLift": case "sport:coreLift": case "muscle:coreLift": return "a strong trunk carries over to every big lift";
    case "longevity:coreLift": case "longevity:stability": return "a strong, steady trunk protects your back for the long run";
    case "mobility:mobility": return "it takes your joints through their full range so they keep it";
    case "longevity:mobility": return "joints that move well age better";
    case "longevity:balance": return "balance is what keeps you steady on your feet as the years go on";
    case "longevity:aerobic": return "easy aerobic work builds the heart and lungs that a long, healthy life depends on";
    case "conditioning:aerobic": return "it builds the aerobic base every harder effort sits on";
    case "fatloss:aerobic": return "it adds to what you burn each week without costing recovery";
    case "conditioning:hard": return "hard efforts raise the pace you can hold";
    case "fatloss:hard": return "it burns a lot in little time";
    case "sport:olympic": return "it trains speed and power through the whole body at once";
    case "sport:power": return "fast, explosive reps carry over to jumping, sprinting and throwing";
    case "strength:event": return "strongman events build strength you can use, under awkward loads";
    case "sport:event": return "it is part of the sport you are training for";
    case "sport:skill": case "mobility:skill": return "each practice brings the next step of the skill closer";
    case "strength:olympic": case "strength:power": return "fast lifts teach your body to use all of its strength at once";
    case "sport:outside": return "it is the sport itself, and the rest of the week is planned around it";
    case "longevity:cooldown": return "it lets your heart rate come down gently";
    default: return "";
  }
}
/** The served priorities of an item, best ranked first: those it serves strongly, else the one it serves at all. */
function servedBy(it, order) {
  const a = affinityOf(it);
  if (!a) return [];
  const all = order.map((id, rank) => ({ id, rank, k: a[id] || 0 })).filter(x => x.k > 0 && AIM_FIT[x.id]);
  const strong = all.filter(x => x.k >= 2);
  return (strong.length ? strong : all.sort((x, y) => y.k - x.k || x.rank - y.rank).slice(0, 1)).sort((x, y) => x.rank - y.rank);
}
/**
 * Why this movement suits this player: which of their ranked priorities it serves, named by rank, and the goal those
 * priorities come from. `slot` is the program item whose place a swapped-in movement took; the swap does that slot's job.
 * `day` lets a warm-up or rehab drill point at the work it prepares for. "" when the program holds no ranking.
 */
export function fitLine(item, { program = null, day = null, slot = null } = {}) {
  const order = program?.answers?.priorities || [];
  if (!order.length || !(item || slot)) return "";
  const goalMode = program.answers.priorityMode !== "custom" && program.answers.pursuitGoal?.id;
  const goal = goalMode ? goalById(program.answers.pursuitGoal.id) : null;
  const it = slot || item;
  if (it.kind === "warmup" || (it.kind === "mobility" && it.rehab)) {
    const main = (day?.items || []).find(x => x.kind === "lift" && x.essential) || (day?.items || []).find(x => workKind(x) && x.kind !== "mobility");
    const s = main ? servedBy(main, order) : [];
    if (!s.length) return "";
    const target = main.kind === "lift" && main.essential ? main.name : "today's main work";
    const why = it.kind === "warmup" ? `It readies you for ${target}` : `It looks after your sore ${lower(it.rehab)} so you can keep training`;
    return goal ? `${why}, and that serves ${AIM_FIT[s[0].id]}, the ${ORDINAL[s[0].rank]} priority of your goal, ${goal.name}.` : `${why}, which serves ${rankList(s.slice(0, 1), null)}.`;
  }
  const served = servedBy(it, order);
  if (!served.length) return "";
  const top = served.slice(0, 2), focus = focusHit(item || it, program), kind = workKind(it);
  const how = howClause(top[0].id, it, kind) || (top[1] ? howClause(top[1].id, it, kind) : "");
  const parts = [goal ? `Picked for your goal, ${rankList(top, goal)}.` : `Picked for ${rankList(top, null)}.`];
  if (how) parts.push(`${how[0].toUpperCase()}${how.slice(1)}.`);
  if (top[0].rank >= 3) parts.push(goal ? "The goal's higher priorities get most of the time, so this stays short." : "Your higher priorities get most of the time, so this stays short.");
  if (focus) parts.push(focus);
  return parts.join(" ");
}
/**
 * A stand-in program item for a movement the player added themselves, built from the running exercise
 * (core.mjs makeExercise): enough for fitLine to say which priorities it serves. Null when it is too unclear to say.
 */
export function addedItem(ex) {
  if (!ex) return null;
  const name = ex.baseName || ex.name || "";
  const kind = isExplosiveName(name) && (!ex.kind || ex.kind === "lift") ? "power" : ex.kind || (ex.protocol ? "intervals" : ex.tracking === "timed" ? null : "lift");
  if (!kind) return null;
  const muscles = Object.fromEntries((ex.primaryMuscles || []).map(m => [m[0].toUpperCase() + m.slice(1), 1]));
  return { kind, name, reps: ex.targetRepMin ?? ex.repMin ?? null, muscles, olympic: kind === "power" && /snatch|clean|jerk/i.test(name), event: isEventName(name) };
}

/**
 * Why this movement is in this workout. `item` is the program's own item (program.days[i].items[j]); a movement the
 * player added or swapped in has none, and `note` (coach-notes.mjs exerciseNote: a stand-in, a swap, a set held back for
 * pain) then says all there is to say. Returns "" when there is nothing true to add.
 */
export function movementWhy(item, { program = null, day = null, note = "" } = {}) {
  if (!item) return note || "";
  const it = item, w = program?.weights || {};
  let why = "";
  switch (it.kind) {
    case "lift": why = liftWhy(it, program, day); break;
    case "warmup": why = warmupWhy(it); break;
    case "mobility": why = it.rehab ? `Opens the day for your ${lower(it.rehab)}, which you marked as sore: gentle movement before any loading.` : "Keeps the joints you just used moving freely."; break;
    case "balance": why = program?.tier === "55+" ? "Balance is trained on purpose from 55: it is what keeps you steady on your feet." : "Balance work, for steadier joints and a longer training life."; break;
    case "stability": why = "Trunk control without loading your spine, so the big lifts have something firm to push from."; break;
    case "walk": why = "Easy movement between hard days helps you recover for the next one."; break;
    case "cardio":
      why = /cool-down/i.test(it.name) ? "Brings your heart rate down gently before you stop."
        : `Easy, steady work you could talk through. ${it.why || ""}`;
      break;
    case "intervals": case "metcon":
      why = "Short, hard efforts: the quickest way to build fitness for work at speed."; break;
    case "power":
      why = it.olympic ? "One of the Olympic lifts your goal trains, done first while you are fresh."
        : it.event ? "A strongman event for your goal, done before fatigue changes how you move."
          : it.skill ? "Practice for the next step of a skill you are working toward, done first while you are fresh."
            : "A few fast, crisp reps for power, done first while you are fresh. Stop when they slow down.";
      break;
    case "outside": why = "Your own sport or practice, counted in the week so the rest is planned around it."; break;
    default: why = "";
  }
  why = why.replace(/\.\.+/g, ".").replace(/\s+/g, " ").trim();
  return note ? `${note} ${why}`.trim() : why;
}

/**
 * Why this food is in the planned day. `row` is one row of nutrition.mjs planDay; `rows` the whole plan, `targets` the day's
 * targets and `settings` the nutrition settings.
 */
export function foodWhy(row, { rows = [], targets = null, settings = null } = {}) {
  if (!row) return "";
  const g = n => Math.round(Number(n) || 0), meal = rows.filter(r => r.meal === row.meal);
  const share = k => { const sum = meal.reduce((s, r) => s + (Number(r[k]) || 0), 0); return sum > 0 ? Math.round(100 * (Number(row[k]) || 0) / sum) : 0; };
  const low = settings?.dietStyle === "keto" || settings?.dietStyle === "lowCarb";
  const WORD = { protein: "protein", carbs: "carbohydrate", fat: "fat" }, TARGET = { protein: "proteinG", carbs: "carbsG", fat: "fatG" };
  const toward = k => (targets?.[TARGET[k]] ? ` toward your ${g(targets[TARGET[k]])} g for the day` : "");
  if (row.role === "produce") return `Fruit or vegetables for this meal: ${g(row.fiber)} g fiber and steady volume alongside your protein, carbs and fat.`;
  if (WORD[row.role]) {
    const k = row.role, first = meal.find(r => r.role === k);
    if (first && first !== row) return `More ${WORD[k]} for this meal: ${g(row[k])} g. The first ${WORD[k]} food alone left the meal short of its share.`;
    if (k === "protein") return `The protein of this meal: ${g(row.protein)} g${toward(k)}. Protein is spread across your meals, so each one feeds muscle repair.`;
    if (k === "carbs") return low ? `The carbohydrate of this meal, kept low for the way you eat: ${g(row.carbs)} g.` : `The carbohydrate of this meal: ${g(row.carbs)} g${toward(k)}. Carbohydrate is what fuels your training.`;
    return `The fat of this meal: ${g(row.fat)} g${toward(k)}. Enough fat keeps hormones and appetite steady.`;
  }
  const top = ["protein", "carbs", "fat"].map(k => [k, share(k)]).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] > 0 ? `Added because this meal was still short on ${WORD[top[0]]} without it.` : "Added to bring this meal up to its share of the day.";
}

/**
 * The program's own item behind a planned or running exercise: by its place in the day when that still matches, else by name.
 * `ex`: { name, baseName, kind }. Null for a movement the player added or swapped in.
 */
export function itemFor(program, dayIndex, ex, index = null) {
  const items = program?.days?.[dayIndex]?.items;
  if (!items || !ex) return null;
  const name = ex.baseName || ex.name || "", stem = n => String(n || "").replace(/^Warm-up:\s*/i, "").split(" (")[0];
  const same = it => it && (it.name === name || (it.kind === "warmup" && ex.kind === "warmup" && stem(it.name) === stem(name)));
  return (index != null && same(items[index]) ? items[index] : items.find(same)) || null;
}

/**
 * Everything In-depth coaching says about one planned or running movement, in three parts:
 *  - fit: which of the player's ranked priorities (and goal) it serves, named by rank (fitLine);
 *  - why: what it is for in this workout (movementWhy);
 *  - tempo: pause or not, how fast, and whether to stop or keep going when that breaks (tempo.mjs).
 * `ex` is a plan row or a running exercise ({ name, baseName, kind, swappedFrom, pause, targetRepMin, repMin, seconds, ... }).
 * A swap does the job of the slot it took, so its fit comes from that slot; a movement the player added says what it serves
 * from its own muscles and reps. Any part can be "".
 */
export function coachingFor(ex, { program = null, dayIndex = null, index = null, note = "" } = {}) {
  const generated = program?.source === "generated" && dayIndex != null;
  const day = generated ? program.days?.[dayIndex] : null;
  const item = generated ? itemFor(program, dayIndex, ex, index) : null;
  const slot = !item && generated && ex?.swappedFrom ? itemFor(program, dayIndex, { name: ex.swappedFrom, kind: ex.kind }) : null;
  const added = !item && !slot ? addedItem(ex) : null;
  const swapNote = !item && ex?.swappedFrom ? `Your substitute for ${ex.swappedFrom} today, doing the same job.` : "";
  const fit = generated || program?.answers ? fitLine(item || added, { program, day, slot: slot ? { ...slot, name: ex.baseName || ex.name } : null }) : "";
  const why = movementWhy(item, { program, day, note: note || swapNote });
  const base = item || slot || added || {};
  const name = ex?.baseName || ex?.name || base.name || "";
  const kind = ex?.kind || base.kind || null;
  const reps = item?.reps ?? ex?.targetRepMin ?? ex?.repMin ?? base.reps ?? null;
  const seconds = ex?.targetSeconds ?? ex?.seconds ?? null;
  const pause = typeof ex?.pause === "boolean" ? ex.pause
    : (kind === "lift" || (!kind && reps != null)) && !ex?.protocol && !/^(warm-?up|skill):/i.test(name) ? pauseFor(name, program?.primaryGoal) : false;
  const tempo = tempoLine({ ...base, name, kind, reps, seconds, protocol: ex?.protocol ?? base.protocol, speed: ex?.speed ?? base.speed ?? speedKey({ ...base, name, kind, reps, targetRepMax: ex?.targetRepMax, protocol: ex?.protocol ?? base.protocol, tracking: ex?.tracking, pause }, goalOf(program?.answers)) ?? undefined, event: base.event || isEventName(name) }, { pause });
  return { fit, why, tempo };
}
