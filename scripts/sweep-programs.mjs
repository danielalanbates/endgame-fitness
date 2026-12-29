// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Builds thousands of programs from random answers and checks each one against the rules a program must never break
// (a day's set ceiling, the two-hour session, rep floors, owned gear, held injuries, the time the player gave) and the
// ones it should rarely miss (every muscle group served, few one-set lifts). Run it after any change to the generator.
//
// Usage: node scripts/sweep-programs.mjs [count] [seed]        default 3000 programs, seed 7
//   DUMP="text of a check" prints the answers behind each program that failed that check.
// Exits 1 when a rule that must hold was broken, or when fewer than CLEAN_FLOOR of the programs came out clean.
import { pathToFileURL } from "node:url";
import * as PG from "../Web/local-app/program-generator.mjs";
import * as SP from "../Web/local-app/smart-planner.mjs";
import * as GO from "../Web/local-app/goals.mjs";
import * as GY from "../Web/local-app/gymnastics.mjs";
import * as GP from "../Web/local-app/goal-plan.mjs";

/** The share of programs with nothing to report that a change to the generator must keep (8.5.0 measures 99.4 to 99.5%). */
export const CLEAN_FLOOR = 0.985;
/** Findings that are reported but allowed: the generator did the best the answers leave room for. */
export const SOFT = ["TOP group with no sets", "group with no sets", "group under half its minimum", "many one-set lifts"];
export const isExpected = (check) => check.startsWith("(expected)");
export const isHard = (check) => !isExpected(check) && !SOFT.includes(check);

let s = 7;
/** Starts the random answers over from a seed, so a run can be repeated exactly. */
export function seed(n) { s = n >>> 0; }
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p;
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const some = (a, max) => shuffle(a).slice(0, Math.floor(rnd() * (max + 1)));
const GOALS = GO.PURSUIT_GOALS, LEVELS = GO.LEVEL_IDS;
const GEAR_SETS = [null, null, null, ["dumbbell"], ["band"], ["kettlebell"], ["barbell"], ["barbell", "rack", "bench"], ["dumbbell", "bench"], ["pullupBar"], ["dumbbell", "band", "pullupBar"], ["machine", "cable"], ["treadmill"], []];
export function randomAnswers() {
  const a = { ...PG.defaultAnswers() };
  a.priorities = shuffle(PG.PRIORITY_IDS);
  a.age = pick([13, 14, 16, 17, 18, 22, 30, 35, 39, 40, 47, 54, 55, 62, 70, 80, 95]);
  a.sex = pick(["male", "female", "unspecified"]);
  a.trainingYears = pick([0, 0, 0.5, 1, 2, 3, 5, 8, 20]);
  a.equipment = pick(["Full Gym", "Full Gym", "Home Gym", "Minimal", "Bodyweight"]);
  const gs = pick(GEAR_SETS); if (gs) { a.gear = gs.filter(g => PG.GEAR_IDS.includes(g)); a.gearExact = true; }
  a.injuries = chance(0.45) ? some(PG.INJURY_AREAS, chance(0.2) ? 6 : 2) : [];
  a.focusAreas = chance(0.3) ? some(PG.FOCUS_IDS, 3) : [];
  if (chance(0.3)) { a.scheduleMode = "rolling"; a.daysOn = pick([1, 2, 3, 4, 5, 6, 7, 8]); a.daysOff = pick([0, 1, 1, 2, 3]); }
  else a.daysPerWeek = pick([2, 3, 4, 5, 6, 7]);
  a.sessionsPerDay = pick([1, 1, 2, 2, 3, 4]);
  if (chance(0.6)) a.dailyMinutes = pick([20, 30, 45, 60, 75, 90, 120, 180, 300]);
  else if (chance(0.3)) { a.sessionLengthAuto = false; a.sessionLength = pick([20, 30, 45, 60, 90, 120]); a.dailyMinutes = 0; }
  else a.dailyMinutes = 0;
  a.intensity = pick(["minimum", "light", "balanced", "balanced", "maxTime", "allOut", "maxTraining"]);
  if (chance(0.25)) a.rom = Object.fromEntries(PG.ROM_AREAS.map(([id]) => [id, pick(["pass", "fail", null])]));
  a.romAnswered = chance(0.5);
  if (chance(0.2)) { a.skills = some(GY.SKILL_IDS, 4); a.skillsAnswered = true; }
  if (chance(0.15)) a.sport = pick(["court", "mat"]);
  if (chance(0.1)) a.maxHR = pick([150, 185, 200]);
  const m = rnd();
  if (m < 0.4) { a.priorityMode = "goal"; const g = pick(GOALS); a.pursuitGoal = { id: g.id, level: pick(LEVELS) }; }
  else if (m < 0.6) { a.priorityMode = "custom"; a.styles = some(GP.STYLE_IDS, 3); if (chance(0.3)) { const g = pick(GOALS); a.trackedGoal = { id: g.id, level: pick(LEVELS) }; } }
  if (chance(0.08)) { const d = new Date(Date.UTC(2027, 0, 1) + Math.floor(rnd() * 200) * 864e5); a.peakDate = d.toISOString().slice(0, 10); }
  return a;
}
const short = a => { const d = PG.defaultAnswers(), o = {}; for (const k of Object.keys(a)) if (JSON.stringify(a[k]) !== JSON.stringify(d[k])) o[k] = a[k]; return JSON.stringify(o); };
const r1 = x => Math.round(x * 10) / 10;
/** One program built from these answers and what is wrong with it: { out: [{ check, detail }], p, audit }. */
export function inspect(a, opts = {}) {
  const out = [], bad = (check, detail = "") => out.push({ check, detail });
  let p;
  try { p = PG.generateProgram(a, opts); } catch (e) { bad("THROW generate", String(e.message).slice(0, 120)); return { out, p: null }; }
  const n = p.answers, ctx = SP.makeCtx(p.config || {}), gear = new Set(ctx.gear || []);
  const held = new Set([...(n.injuries || [])]);
  const mains = p.days.filter(d => !d.session || d.session === 1), extras = p.days.filter(d => d.session > 1);
  if (!p.days.length) bad("no days");
  const wantDays = n.scheduleMode === "rolling" ? n.daysOn : n.daysPerWeek;
  if (mains.length !== wantDays) bad("main day count", `${mains.length} vs ${wantDays} (${n.scheduleMode})`);
  const perDay = new Map();
  for (const d of p.days) {
    const key = d.day ?? d.weekday ?? d.label; perDay.set(key, (perDay.get(key) || 0) + 1);
    if (!d.label || /undefined|NaN|null/.test(d.label)) bad("bad day label", String(d.label));
    if (!d.items?.length) { bad("empty day", `${d.label} kind=${d.kind}`); continue; }
    const names = new Map();
    for (const it of d.items) {
      if (!it.name || /undefined|NaN|\bnull\b/.test(it.name)) bad("bad item name", String(it.name));
      if (it.kind === "lift") {
        if (!(it.sets >= 1) || !Number.isInteger(it.sets)) bad("lift sets not a whole number >= 1", `${it.name} ${it.sets}`);
        if (it.sets > 7) bad("lift with more than 7 sets", `${it.name} ${it.sets} (${n.intensity})`);
        if (!/^\d+(-\d+)?$|^\d+s$|^AMRAP|^\d+ each|^\d+-\d+s$|^\d+x\d+|^\d+m$/.test(String(it.reps))) bad("odd reps text", `${it.name}: "${it.reps}"`);
        if (it.gear?.length && !it.gear.some(g => gear.has(g) || g === "bodyweight")) bad("gear not owned", `${it.name} needs ${it.gear.join("/")} has ${[...gear].join(",")}`);
        const flags = PG.injuryFlags(it.name).filter(f => held.has(f));
        if (flags.length) bad("lift loads injured area", `${it.name} -> ${flags.join(",")}`);
        const lowReps = /^(\d+)/.exec(String(it.reps));
        if (p.tier === "55+" && lowReps && Number(lowReps[1]) < 8 && !/s$/.test(it.reps)) bad("55+ under 8 reps", `${it.name} ${it.reps}`);
        const loaded = it.gear?.some(g => ["barbell", "dumbbell", "kettlebell", "cable", "machine", "landmine"].includes(g)) && !it.gear.includes("bodyweight");
        if (n.age < 18 && loaded && lowReps && Number(lowReps[1]) < (n.age < 16 ? 8 : 6) && !/s$/.test(it.reps)) bad("under-18 loaded lift under its rep floor", `${it.name} ${it.reps} age ${n.age}`);
        names.set(it.name, (names.get(it.name) || 0) + 1);
      }
      if (!(it.minutes >= 0) || !Number.isFinite(it.minutes)) bad("bad minutes", `${it.name} ${it.minutes}`);
      if (it.kind !== "lift" && it.kind !== "warmup" && it.gear?.length && !it.gear.some(g => gear.has(g) || g === "bodyweight")) bad("non-lift gear not owned", `${it.kind} ${it.name} needs ${it.gear.join("/")}`);
    }
    for (const [name, c] of names) if (c > 1) bad("same lift twice in a session", `${name} x${c} in ${d.label}`);
    const lifts = d.items.filter(i => i.kind === "lift");
    if (lifts.length && !d.items.some(i => i.kind === "warmup") && !d.session) bad("lifting day without a warm-up", d.label);
    const mins = PG.minutesOf(d);
    if (!(mins > 0)) bad("day with no minutes", `${d.label}`);
    if (mins > 240) bad("session over 4 hours", `${d.label} ${Math.round(mins)}min`);
  }
  // time limits. A goal's one long cardio day may run to its own length (up to 120): that is a recorded override, by design.
  const GPm = GP.planFor(n), longOk = GPm?.goalId ? Math.min(GPm.longestMinutes || 0, 120) : 0;
  if (n.dailyMinutes > 0) {
    const byDay = new Map();
    for (const d of p.days) byDay.set(d.day ?? d.weekday, (byDay.get(d.day ?? d.weekday) || 0) + PG.minutesOf(d));
    const over = [...byDay.values()].filter(m => m > n.dailyMinutes + PG.SLACK + 0.5).sort((x, y) => y - x);
    const long = over.filter(m => m <= longOk + PG.SLACK + 0.5);
    if (over.length > long.length || long.length > 1) bad("over the daily time limit", `${over.map(Math.round).join(",")} > ${n.dailyMinutes} (goal long day ${longOk})`);
    if (long.length && !(p.overrides || []).some(o => o.key === "dailyMinutes")) bad("long day past the limit without a recorded override", `${Math.round(long[0])} > ${n.dailyMinutes}`);
  } else if (!n.sessionLengthAuto) {
    const over = mains.map(d => PG.minutesOf(d)).filter(m => m > n.sessionLength + PG.SLACK + 0.5).sort((x, y) => y - x);
    const long = over.filter(m => m <= longOk + PG.SLACK + 0.5);
    if (over.length > long.length || long.length > 1) bad("over the session length", `${over.map(Math.round).join(",")} > ${n.sessionLength} (goal long day ${longOk})`);
  }
  for (const [k, c] of perDay) if (c > Math.max(1, n.sessionsPerDay)) bad("more sessions in a day than asked", `${c} > ${n.sessionsPerDay}`);
  // volume
  const t = p.targets, lifted = PG.weeklySets(p), served = { ...lifted, Core: lifted.Core + PG.coreDrillSets(p) };
  for (const g of SP.MUSCLE_GROUPS) {
    if (lifted[g] > t[g].mrv + 1e-6) bad("over max recoverable volume", `${g} ${r1(lifted[g])} > ${t[g].mrv}`);
    // can this player train the group at all? some lift for it that their gear allows and no held area forbids
    const own = [...gear, "bodyweight"], isBeg = p.experience === "Beginner", sk = n.skillsAnswered ? n.skills : null;
    const can = SP.CATALOG.some(c => (c.muscles[g] || 0) >= 1 && SP.usableGear(c, own).length && !PG.injuryFlags(c.name).some(f => held.has(f)) && (!isBeg || c.beginner) && (!c.skill || (sk ? sk.includes(c.skill) : !c.skillOnly)) && !(n.avoid || []).length);
    if (t[g].lo >= 2 && served[g] <= 0) bad(!can ? "(expected) group ruled out by injury or gear" : t[g].priority ? "TOP group with no sets" : "group with no sets", `${g} lo ${t[g].lo}`);
    else if (can && t[g].lo >= 2 && served[g] < t[g].lo * 0.5) bad("group under half its minimum", `${g} ${r1(served[g])}/${t[g].lo}`);
  }
  // one day's lifting
  const lim = PG.dayLimits(n);
  for (const g of PG.dayGroups(p.days)) {
    const ls = g.flatMap(d => d.items.filter(i => i.kind === "lift" && !i.rehab)); if (!ls.length) continue;
    const tot = ls.reduce((x, i) => x + i.sets, 0), per = {}; for (const it of ls) for (const [m, k] of Object.entries(it.muscles)) per[m] = (per[m] || 0) + it.sets * k;
    if (tot > lim.sets) bad("day over its set ceiling", `${tot} > ${lim.sets} (${n.intensity})`);
    const top = Object.entries(per).sort((x, y) => y[1] - x[1])[0];
    if (top && top[1] > lim.group + 1e-6) bad("day over its per-muscle ceiling", `${top[0]} ${r1(top[1])} > ${lim.group} (${n.intensity})`);
    if (ls.length > lim.lifts) bad("day over its lift-count ceiling", `${ls.length} > ${lim.lifts}`);
    if (PG.minutesOf(g[0]) > 120 + PG.SLACK + 0.5) bad("main session over two hours", `${Math.round(PG.minutesOf(g[0]))}`);
  }
  const allLifts = p.days.flatMap(d => d.items.filter(i => i.kind === "lift"));
  const ones = allLifts.filter(i => i.sets === 1 && !i.protocol).length;
  if (allLifts.length >= 4 && ones / allLifts.length > 0.34) bad(n.intensity === "minimum" ? "(expected) one-set lifts in minimum mode" : (n.dailyMinutes && n.dailyMinutes <= 20) || n.sessionLength <= 20 ? "(expected) one-set lifts in 20-minute sessions" : "many one-set lifts", `${ones}/${allLifts.length} (${n.intensity})`);
  // meso
  try {
    if (!p.meso?.weeks?.length) bad("no mesocycle");
    else for (const w of p.meso.weeks) {
      const wk = { days: PG.weekForMeso(p, w.week) }, ws = PG.weeklySets(wk);
      for (const g of SP.MUSCLE_GROUPS) if (ws[g] > t[g].mrv * 1.25 + 2) bad("meso week far over max recoverable", `wk${w.week} ${g} ${r1(ws[g])} > ${t[g].mrv}`);
      for (const d of wk.days) for (const it of d.items) if (it.kind === "lift" && !(it.sets >= 1)) bad("meso lift without sets", `wk${w.week} ${it.name} ${it.sets}`);
    }
  } catch (e) { bad("THROW meso", String(e.message).slice(0, 120)); }
  try { const sch = PG.toSchedule(p); if (!Array.isArray(sch) || !sch.length) bad("empty schedule"); } catch (e) { bad("THROW toSchedule", String(e.message).slice(0, 120)); }
  let audit = null;
  try { audit = PG.auditProgram(p); } catch (e) { bad("THROW audit", String(e.message).slice(0, 120)); }
  return { out, p, audit };
}
/** Builds `count` programs from `seedNumber` and returns { count, clean, tally: Map(check -> programs) }. */
export function sweep(count, seedNumber = 7) {
  seed(seedNumber);
  const tally = new Map();
  let clean = 0;
  for (let i = 0; i < count; i++) {
    const checks = new Set(inspect(randomAnswers()).out.map((o) => o.check));
    if (![...checks].some((c) => !isExpected(c))) clean++;
    for (const c of checks) tally.set(c, (tally.get(c) || 0) + 1);
  }
  return { count, clean, tally };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const N = Number(process.argv[2]) || 3000, SEED = Number(process.argv[3]) || 7;
  seed(SEED);
  const t0 = Date.now(), tally = new Map(), examples = new Map(), defs = new Map(), scores = [], dims = new Map(), base = new Map();
  const dimOf = a => { const n = PG.normalizeAnswers(a); return { int: n.intensity, time: n.dailyMinutes ? "d" + n.dailyMinutes : n.sessionLengthAuto ? "auto" : "fix" + n.sessionLength, gear: a.gear?.length || a.gearExact ? "g:" + (a.gear || []).join("+") : n.equipment, inj: "inj" + Math.min(3, n.injuries.length), goal: n.pursuitGoal ? "goal:" + n.pursuitGoal.id : n.priorityMode === "custom" ? "custom" : "none", age: n.age < 18 ? "u18" : n.age >= 55 ? "55+" : n.age >= 40 ? "40+" : "u40", days: n.scheduleMode === "rolling" ? `roll${n.daysOn}/${n.daysOff}` : "d" + n.daysPerWeek, spd: "x" + n.sessionsPerDay, top: n.priorities[0], yrs: "y" + n.trainingYears }; };
  let clean = 0;
  const run = a => {
    const { out, audit } = inspect(a), dm = dimOf(a);
    for (const [k, v] of Object.entries(dm)) base.set(k + "=" + v, (base.get(k + "=" + v) || 0) + 1);
    for (const c of new Set(out.map(o => o.check))) for (const [k, v] of Object.entries(dm)) { const m = dims.get(c) || new Map(); m.set(k + "=" + v, (m.get(k + "=" + v) || 0) + 1); dims.set(c, m); }
    if (!out.filter(o => !o.check.startsWith("(expected)")).length) clean++;
    for (const f of new Map(out.map(o => [o.check, o])).values()) { tally.set(f.check, (tally.get(f.check) || 0) + 1); const ex = examples.get(f.check) || []; if (process.env.DUMP && f.check.includes(process.env.DUMP) && (ex.n = (ex.n || 0) + 1) % Number(process.env.EVERY || 1) === 0) console.error(JSON.stringify({ detail: f.detail, a })); if (ex.length < 3) { ex.push(`${f.detail}  <= ${short(a)}`); examples.set(f.check, ex); } }
    if (audit) { scores.push(audit.score); for (const d of audit.deficiencies) { const k = d.replace(/[\d.]+/g, "N").replace(/^[A-Z][a-z]+: /, "G: ").replace(/^.*(loads an injured area)/, "X $1").replace(/^"[^"]+"/, '"P"').slice(0, 70); defs.set(k, (defs.get(k) || 0) + 1); } }
  };
  let n = 0;
  for (; n < N; n++) run(randomAnswers());
  console.log(`${n} programs (seed ${SEED}) in ${((Date.now() - t0) / 1000).toFixed(1)}s · clean ${clean} (${(100 * clean / n).toFixed(1)}%)`);
  for (const [k, c] of [...tally].sort((a, b) => b[1] - a[1])) { console.log(`\n${String(c).padStart(6)}  ${k}`); const rate = [...(dims.get(k) || [])].map(([d, x]) => [d, x, x / base.get(d)]).filter(([d, x]) => x >= 3).sort((a, b) => b[2] - a[2]).slice(0, 8); console.log("          most often: " + rate.map(([d, x, r]) => `${d} ${(100 * r).toFixed(0)}% (${x})`).join(" · ")); for (const e of examples.get(k)) console.log("          " + e.slice(0, 380)); }
  scores.sort((a, b) => a - b);
  console.log(`\naudit score: min ${scores[0]} p5 ${scores[Math.floor(scores.length * 0.05)]} p25 ${scores[Math.floor(scores.length * 0.25)]} median ${scores[Math.floor(scores.length / 2)]}`);
  console.log("audit deficiencies:"); for (const [k, c] of [...defs].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`${String(c).padStart(6)}  ${k}`);
  const broken = [...tally].filter(([k]) => isHard(k));
  if (broken.length) console.log(`\nFAILED: ${broken.map(([k, c]) => `${k} (${c})`).join(", ")}`);
  if (clean / n < CLEAN_FLOOR) console.log(`\nFAILED: ${(100 * clean / n).toFixed(1)}% clean is under the ${(100 * CLEAN_FLOOR).toFixed(1)}% floor`);
  if (broken.length || clean / n < CLEAN_FLOOR) process.exit(1);
  console.log("\nPASSED");
}
