// why.mjs — "In-depth coaching" (Settings): one or two plain sentences on why a movement is in the workout and why a
// food is in the day's plan, shown above it. Pure: built only from the program, the day and the plan row it is given.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
import * as PG from "./program-generator.mjs";
import * as SP from "./smart-planner.mjs";

const listWords = xs => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const lower = s => String(s || "").toLowerCase();
const rankWord = n => ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"][n] || "";
/** A priority as the thing the player is after: "building muscle", "getting stronger". */
const AIM = { muscle: "building muscle", strength: "getting stronger", longevity: "longevity", mobility: "mobility", fatloss: "losing fat", conditioning: "conditioning", sport: "your sport" };
/** "building muscle is your first priority" for the highest-ranked of these the player has in their top four, else "". */
function ranked(program, ids) {
  const order = program?.answers?.priorities || [];
  const best = ids.map(id => [id, order.indexOf(id)]).filter(([, i]) => i >= 0 && i <= 3).sort((a, b) => a[1] - b[1])[0];
  return best && AIM[best[0]] ? `${AIM[best[0]]} is your ${rankWord(best[1])} priority` : "";
}
const sentence = s => (s ? `${s[0].toUpperCase()}${s.slice(1)}.` : "");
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
    else if (top) because = `It brings your ${g} to ${Math.round(week[top])} sets this week${ranked(program, ["muscle", "strength"]) ? `, because ${ranked(program, ["muscle", "strength"])}` : ""}.`;
  }
  const pair = pairLine(it, day);
  if (!because && !pair && it.superset) because = "Done back to back with its partner to fit the session in less time.";
  const reps = repsLine(it, program) || (day?.intensity === "heavy" && !because ? "A heavier day for strength." : "");
  // Three sentences at most: what it is for, then why this lift, then how it is done.
  return [what, overLine(it, program, day), pair, because, reps].filter(Boolean).slice(0, 3).join(" ");
}
function warmupWhy(it) {
  const n = String(it.name || "");
  if (/Ramp-up Sets for/i.test(n)) return "Lighter sets of your first lift, so the first working set is not the first time today you feel the weight.";
  if (/Practice Set of/i.test(n)) return "An easy rehearsal of your first lift, to groove the movement before it counts.";
  if (/Easy Cardio|Pulse Raise|Easy Build|Easy Walk/i.test(n)) return "Raises your pulse and warms the muscles before the work starts.";
  if (/Build-up Efforts/i.test(n)) return "Short faster efforts, so the hard part is not a shock.";
  return "Loosens a joint that today's work uses.";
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
    case "mobility": why = it.rehab ? `Opens the day for your ${lower(it.rehab)}, which you marked as sore: gentle movement before any loading.` : `Keeps the joints you just used moving freely. ${sentence(ranked(program, ["mobility", "longevity"]))}`; break;
    case "balance": why = program?.tier === "55+" ? "Balance is trained on purpose from 55: it is what keeps you steady on your feet." : "Balance work, for steadier joints and a longer training life."; break;
    case "stability": why = "Trunk control without loading your spine, so the big lifts have something firm to push from."; break;
    case "walk": why = "Easy movement between hard days helps you recover for the next one."; break;
    case "cardio":
      why = /cool-down/i.test(it.name) ? "Brings your heart rate down gently before you stop."
        : `Easy, steady work you could talk through. ${it.why || sentence(ranked(program, ["conditioning", "longevity", "fatloss"]))}`;
      break;
    case "intervals": case "metcon":
      why = `Short, hard efforts: the quickest way to build fitness for work at speed. ${sentence(ranked(program, ["conditioning", "fatloss", "sport"]))}`; break;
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
